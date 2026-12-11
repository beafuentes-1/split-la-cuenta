-- Split la Cuenta MVP
-- All money is stored in integer cents. The database, never the LLM, is the source of truth.
create extension if not exists pgcrypto;

create type public.bill_status as enum ('draft', 'open', 'settled', 'archived');
create type public.participant_role as enum ('host', 'guest');
create type public.activity_kind as enum ('participant_joined', 'item_claimed', 'item_updated', 'bill_updated', 'fairness_alert', 'bill_balanced');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_locale text not null default 'es' check (preferred_locale in ('es', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete restrict,
  group_id uuid references public.groups(id) on delete set null,
  status public.bill_status not null default 'draft',
  restaurant_name text,
  restaurant_normalized text,
  currency char(3) not null default 'USD' check (currency = upper(currency)),
  receipt_path text,
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  tax_cents integer not null default 0 check (tax_cents >= 0),
  service_charge_cents integer not null default 0 check (service_charge_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  tip_cents integer not null default 0 check (tip_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  tip_allocation_method text not null default 'proportional' check (tip_allocation_method in ('proportional', 'equal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bill_participants (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  role public.participant_role not null default 'guest',
  joined_at timestamptz not null default now(),
  unique (bill_id, user_id)
);

create table public.bill_items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  normalized_name text,
  quantity numeric(10,3) not null default 1 check (quantity > 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.item_claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.bill_items(id) on delete cascade,
  participant_id uuid not null references public.bill_participants(id) on delete cascade,
  claimed_quantity numeric(10,3) not null check (claimed_quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, participant_id)
);

create table public.bill_invitations (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.activity_events (
  id bigint generated always as identity primary key,
  bill_id uuid not null references public.bills(id) on delete cascade,
  actor_participant_id uuid references public.bill_participants(id) on delete set null,
  kind public.activity_kind not null,
  message_es text not null,
  message_en text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.receipt_extractions (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  source_path text not null,
  result jsonb not null,
  model text,
  created_at timestamptz not null default now()
);

create table public.receipt_memory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  restaurant_normalized text not null,
  item_normalized text not null,
  observed_price_cents integer not null check (observed_price_cents >= 0),
  currency char(3) not null default 'USD',
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index bill_participants_bill_id_idx on public.bill_participants(bill_id);
create index bill_items_bill_id_idx on public.bill_items(bill_id);
create index item_claims_item_id_idx on public.item_claims(item_id);
create index activity_events_bill_created_idx on public.activity_events(bill_id, created_at desc);
create index receipt_memory_lookup_idx on public.receipt_memory(owner_id, restaurant_normalized, item_normalized);

-- A deliberately small first analytics surface. Its security is inherited from bill RLS.
create view public.group_spending_analytics with (security_invoker = true) as
select
  b.group_id,
  date_trunc('month', b.created_at) as month,
  count(*) as bill_count,
  sum(b.total_cents) as total_spend_cents,
  round(avg(b.total_cents))::integer as average_bill_cents,
  round(avg(case when b.subtotal_cents > 0 then (b.tip_cents::numeric / b.subtotal_cents) * 100 end), 1) as average_tip_percent
from public.bills b
where b.group_id is not null and b.status in ('open', 'settled')
group by b.group_id, date_trunc('month', b.created_at);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger bills_updated_at before update on public.bills for each row execute function public.set_updated_at();
create trigger bill_items_updated_at before update on public.bill_items for each row execute function public.set_updated_at();
create trigger item_claims_updated_at before update on public.item_claims for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', null))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_bill_participant(p_bill_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bill_participants
    where bill_id = p_bill_id and user_id = auth.uid()
  );
$$;

grant execute on function public.is_bill_participant(uuid) to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.bills enable row level security;
alter table public.bill_participants enable row level security;
alter table public.bill_items enable row level security;
alter table public.item_claims enable row level security;
alter table public.bill_invitations enable row level security;
alter table public.activity_events enable row level security;
alter table public.receipt_extractions enable row level security;
alter table public.receipt_memory enable row level security;

create policy "profiles are visible to their owner" on public.profiles for select using (id = auth.uid());
create policy "profiles can be updated by their owner" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "group members can read groups" on public.groups for select using (owner_id = auth.uid() or exists (select 1 from public.group_members gm where gm.group_id = id and gm.user_id = auth.uid()));
create policy "users create their groups" on public.groups for insert with check (owner_id = auth.uid());
create policy "owners manage groups" on public.groups for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "members see memberships" on public.group_members for select using (exists (select 1 from public.group_members mine where mine.group_id = public.group_members.group_id and mine.user_id = auth.uid()));
create policy "owners add members" on public.group_members for insert with check (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));

create policy "participants read bills" on public.bills for select using (host_id = auth.uid() or public.is_bill_participant(id));
create policy "users create hosted bills" on public.bills for insert with check (host_id = auth.uid());
create policy "hosts update bills" on public.bills for update using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "hosts delete bills" on public.bills for delete using (host_id = auth.uid());

create policy "participants read bill participants" on public.bill_participants for select using (public.is_bill_participant(bill_id));
create policy "hosts add participants directly" on public.bill_participants for insert with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "hosts update participants" on public.bill_participants for update using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "hosts remove participants" on public.bill_participants for delete using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));

create policy "participants read bill items" on public.bill_items for select using (public.is_bill_participant(bill_id));
create policy "hosts create bill items" on public.bill_items for insert with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "hosts update bill items" on public.bill_items for update using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid())) with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "hosts delete bill items" on public.bill_items for delete using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));

create policy "participants read claims" on public.item_claims for select using (exists (select 1 from public.bill_items i where i.id = item_id and public.is_bill_participant(i.bill_id)));
create policy "participants make their own claims" on public.item_claims for insert with check (exists (select 1 from public.bill_participants p join public.bill_items i on i.id = item_id where p.id = participant_id and p.user_id = auth.uid() and p.bill_id = i.bill_id));
create policy "participants change their own claims" on public.item_claims for update using (exists (select 1 from public.bill_participants p where p.id = participant_id and p.user_id = auth.uid())) with check (exists (select 1 from public.bill_participants p join public.bill_items i on i.id = item_id where p.id = participant_id and p.user_id = auth.uid() and p.bill_id = i.bill_id));
create policy "participants remove their own claims" on public.item_claims for delete using (exists (select 1 from public.bill_participants p where p.id = participant_id and p.user_id = auth.uid()));

create policy "hosts manage invitations" on public.bill_invitations for all using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid())) with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "participants read activity" on public.activity_events for select using (public.is_bill_participant(bill_id));
create policy "hosts read receipt extractions" on public.receipt_extractions for select using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "hosts add receipt extractions" on public.receipt_extractions for insert with check (created_by = auth.uid() and exists (select 1 from public.bills b where b.id = bill_id and b.host_id = auth.uid()));
create policy "owners manage receipt memory" on public.receipt_memory for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- A token is returned only once; only its bcrypt hash is stored.
create or replace function public.issue_bill_invitation(p_bill_id uuid, p_expires_in_hours integer default 48)
returns table(token text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  plain_token text;
begin
  if p_expires_in_hours not between 1 and 720 then
    raise exception 'Invitation expiration must be between 1 hour and 30 days';
  end if;
  if not exists (select 1 from public.bills where id = p_bill_id and host_id = auth.uid()) then
    raise exception 'Only the host can create an invitation';
  end if;
  update public.bill_invitations set revoked_at = now() where bill_id = p_bill_id and revoked_at is null;
  plain_token := encode(gen_random_bytes(32), 'hex');
  expires_at := now() + make_interval(hours => p_expires_in_hours);
  insert into public.bill_invitations (bill_id, token_hash, expires_at, created_by)
  values (p_bill_id, crypt(plain_token, gen_salt('bf')), expires_at, auth.uid());
  token := plain_token;
  return next;
end;
$$;

create or replace function public.revoke_bill_invitation(p_bill_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.bills where id = p_bill_id and host_id = auth.uid()) then
    raise exception 'Only the host can revoke an invitation';
  end if;
  update public.bill_invitations set revoked_at = now() where bill_id = p_bill_id and revoked_at is null;
end;
$$;

-- Call this only after Supabase anonymous auth has created an authenticated user identity.
create or replace function public.join_bill_with_invitation(p_token text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  invite public.bill_invitations%rowtype;
  joined_bill_id uuid;
begin
  if auth.uid() is null then
    raise exception 'An authenticated anonymous session is required';
  end if;
  if char_length(trim(p_display_name)) not between 1 and 60 then
    raise exception 'Display name must be between 1 and 60 characters';
  end if;
  select * into invite from public.bill_invitations
  where token_hash = crypt(p_token, token_hash) and revoked_at is null and expires_at > now()
  order by created_at desc limit 1 for update;
  if invite.id is null then
    raise exception 'This invitation is invalid, expired, or revoked';
  end if;
  insert into public.profiles (id, display_name) values (auth.uid(), trim(p_display_name))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();
  insert into public.bill_participants (bill_id, user_id, display_name, role)
  values (invite.bill_id, auth.uid(), trim(p_display_name), 'guest')
  on conflict (bill_id, user_id) do update set display_name = excluded.display_name
  returning bill_id into joined_bill_id;
  return joined_bill_id;
end;
$$;

create or replace function public.log_bill_activity(p_bill_id uuid, p_actor uuid, p_kind public.activity_kind, p_es text, p_en text, p_metadata jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.activity_events (bill_id, actor_participant_id, kind, message_es, message_en, metadata)
  values (p_bill_id, p_actor, p_kind, p_es, p_en, coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function public.activity_participant_joined()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.log_bill_activity(new.bill_id, new.id, 'participant_joined', new.display_name || ' se unió a la cuenta.', new.display_name || ' joined the bill.', jsonb_build_object('participant_id', new.id));
  return new;
end;
$$;
create trigger activity_after_participant_insert after insert on public.bill_participants for each row execute function public.activity_participant_joined();

create or replace function public.activity_claim_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  claim_row public.item_claims%rowtype;
  item_name text;
  person_name text;
  bill uuid;
begin
  if tg_op = 'DELETE' then
    claim_row := old;
  else
    claim_row := new;
  end if;
  select i.name, i.bill_id, p.display_name into item_name, bill, person_name from public.bill_items i join public.bill_participants p on p.id = claim_row.participant_id where i.id = claim_row.item_id;
  if tg_op = 'DELETE' then
    perform public.log_bill_activity(bill, claim_row.participant_id, 'item_updated', person_name || ' dejó de reclamar ' || item_name || '.', person_name || ' unclaimed ' || item_name || '.', jsonb_build_object('item_id', claim_row.item_id));
  elsif tg_op = 'INSERT' then
    perform public.log_bill_activity(bill, claim_row.participant_id, 'item_claimed', person_name || ' reclamó ' || claim_row.claimed_quantity || ' de ' || item_name || '.', person_name || ' claimed ' || claim_row.claimed_quantity || ' of ' || item_name || '.', jsonb_build_object('item_id', claim_row.item_id, 'quantity', claim_row.claimed_quantity));
  else
    perform public.log_bill_activity(bill, claim_row.participant_id, 'item_updated', person_name || ' actualizó su parte de ' || item_name || '.', person_name || ' updated their share of ' || item_name || '.', jsonb_build_object('item_id', claim_row.item_id, 'quantity', claim_row.claimed_quantity));
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
create trigger activity_after_claim_change after insert or update or delete on public.item_claims for each row execute function public.activity_claim_changed();

create or replace function public.activity_bill_updated()
returns trigger language plpgsql security definer set search_path = public as $$
declare host_participant uuid;
begin
  if new.tip_cents is distinct from old.tip_cents or new.tax_cents is distinct from old.tax_cents or new.service_charge_cents is distinct from old.service_charge_cents or new.discount_cents is distinct from old.discount_cents then
    select id into host_participant from public.bill_participants where bill_id = new.id and user_id = new.host_id;
    perform public.log_bill_activity(new.id, host_participant, 'bill_updated', 'La persona anfitriona actualizó los ajustes de la cuenta.', 'The host updated bill adjustments.', '{}'::jsonb);
  end if;
  return new;
end;
$$;
create trigger activity_after_bill_update after update on public.bills for each row execute function public.activity_bill_updated();

-- Trusted, deterministic calculation. Any rounding residual goes to the first participant UUID only when all items are claimed exactly.
create or replace function public.get_bill_summary(p_bill_id uuid)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  b public.bills%rowtype;
  items_total integer := 0;
  claimed_units numeric := 0;
  unclaimed_units numeric := 0;
  overclaimed_units numeric := 0;
  components_difference integer := 0;
  items_difference integer := 0;
  provisional_sum integer := 0;
  rounding_cents integer := 0;
  final_total integer := 0;
  participant_data jsonb := '[]'::jsonb;
  item_data jsonb := '[]'::jsonb;
  is_balanced boolean := false;
begin
  if not public.is_bill_participant(p_bill_id) then
    raise exception 'You are not allowed to view this bill';
  end if;
  select * into b from public.bills where id = p_bill_id;
  if b.id is null then raise exception 'Bill not found'; end if;

  select coalesce(sum(line_total_cents), 0) into items_total from public.bill_items where bill_id = p_bill_id;
  items_difference := b.subtotal_cents - items_total;
  components_difference := b.total_cents - (b.subtotal_cents + b.tax_cents + b.service_charge_cents + b.tip_cents - b.discount_cents);

  with item_state as (
    select i.id, i.name, i.quantity, i.line_total_cents, coalesce(sum(c.claimed_quantity), 0) as claimed_quantity
    from public.bill_items i left join public.item_claims c on c.item_id = i.id
    where i.bill_id = p_bill_id group by i.id
  )
  select coalesce(sum(claimed_quantity), 0), coalesce(sum(greatest(quantity - claimed_quantity, 0)), 0), coalesce(sum(greatest(claimed_quantity - quantity, 0)), 0),
    coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'quantity', quantity, 'claimed_quantity', claimed_quantity, 'line_total_cents', line_total_cents, 'state', case when claimed_quantity > quantity then 'overclaimed' when claimed_quantity < quantity then 'unclaimed' else 'balanced' end) order by name), '[]'::jsonb)
  into claimed_units, unclaimed_units, overclaimed_units, item_data from item_state;

  with bases as (
    select p.id, p.display_name,
      coalesce(sum(round(i.line_total_cents * c.claimed_quantity / nullif(i.quantity, 0)))::integer, 0) as item_subtotal_cents
    from public.bill_participants p
    left join public.item_claims c on c.participant_id = p.id
    left join public.bill_items i on i.id = c.item_id and i.bill_id = p_bill_id
    where p.bill_id = p_bill_id
    group by p.id, p.display_name
  ), provisional as (
    select *, sum(item_subtotal_cents) over () as allocated_subtotal_cents,
      row_number() over (order by id) as allocation_order
    from bases
  ), with_adjustments as (
    select *,
      item_subtotal_cents +
      case when allocated_subtotal_cents = 0 then 0 else round(b.tax_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case when allocated_subtotal_cents = 0 then 0 else round(b.service_charge_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif((select count(*) from bases), 0))::integer when allocated_subtotal_cents = 0 then 0 else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end -
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as provisional_total_cents
    from provisional
  )
  select coalesce(sum(provisional_total_cents), 0) into provisional_sum from with_adjustments;

  if unclaimed_units = 0 and overclaimed_units = 0 and items_difference = 0 and components_difference = 0 then
    rounding_cents := b.total_cents - provisional_sum;
  end if;

  with bases as (
    select p.id, p.display_name,
      coalesce(sum(round(i.line_total_cents * c.claimed_quantity / nullif(i.quantity, 0)))::integer, 0) as item_subtotal_cents
    from public.bill_participants p
    left join public.item_claims c on c.participant_id = p.id
    left join public.bill_items i on i.id = c.item_id and i.bill_id = p_bill_id
    where p.bill_id = p_bill_id group by p.id, p.display_name
  ), provisional as (
    select *, sum(item_subtotal_cents) over () as allocated_subtotal_cents, row_number() over (order by id) as allocation_order from bases
  ), totals as (
    select *, item_subtotal_cents +
      case when allocated_subtotal_cents = 0 then 0 else round(b.tax_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case when allocated_subtotal_cents = 0 then 0 else round(b.service_charge_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif((select count(*) from bases), 0))::integer when allocated_subtotal_cents = 0 then 0 else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end -
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as provisional_total_cents
    from provisional
  )
  select coalesce(jsonb_agg(jsonb_build_object('participant_id', id, 'display_name', display_name, 'item_subtotal_cents', item_subtotal_cents, 'total_cents', provisional_total_cents + case when allocation_order = 1 then rounding_cents else 0 end, 'rounding_cents', case when allocation_order = 1 then rounding_cents else 0 end) order by display_name), '[]'::jsonb),
    coalesce(sum(provisional_total_cents + case when allocation_order = 1 then rounding_cents else 0 end), 0)
  into participant_data, final_total from totals;

  is_balanced := unclaimed_units = 0 and overclaimed_units = 0 and items_difference = 0 and components_difference = 0 and final_total = b.total_cents;
  return jsonb_build_object(
    'bill', jsonb_build_object('id', b.id, 'restaurant_name', b.restaurant_name, 'currency', b.currency, 'subtotal_cents', b.subtotal_cents, 'tax_cents', b.tax_cents, 'service_charge_cents', b.service_charge_cents, 'discount_cents', b.discount_cents, 'tip_cents', b.tip_cents, 'total_cents', b.total_cents),
    'participants', participant_data,
    'items', item_data,
    'checks', jsonb_build_object('balanced', is_balanced, 'unclaimed_units', unclaimed_units, 'overclaimed_units', overclaimed_units, 'items_total_difference_cents', items_difference, 'components_difference_cents', components_difference, 'participant_total_cents', final_total, 'rounding_cents', rounding_cents, 'difference_cents', b.total_cents - final_total)
  );
end;
$$;

grant execute on function public.issue_bill_invitation(uuid, integer) to authenticated;
grant execute on function public.revoke_bill_invitation(uuid) to authenticated;
grant execute on function public.join_bill_with_invitation(text, text) to authenticated;
grant execute on function public.get_bill_summary(uuid) to authenticated;

insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
create policy "users upload own receipts" on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users read own uploaded receipts" on storage.objects for select to authenticated using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

alter table public.bills replica identity full;
alter table public.bill_items replica identity full;
alter table public.bill_participants replica identity full;
alter table public.item_claims replica identity full;
alter table public.activity_events replica identity full;
alter publication supabase_realtime add table public.bills, public.bill_items, public.bill_participants, public.item_claims, public.activity_events;
