-- Full feature upgrade:
-- 1. Offline/manual guests (nullable bill_participants.user_id) + paid status tracking
-- 2. Host payment note on bills + opt-in receipt memory flag on profiles
-- 3. Host claim management for offline guests and split-all
-- 4. Full per-person breakdown in get_bill_summary (tax, service, discount, tip, rounding)
-- 5. Auto-join persistent group when joining a grouped bill via invite
-- 6. AI usage log table for Edge Function rate limiting (service_role only)

-- 1. Schema additions
alter table public.bill_participants
  alter column user_id drop not null,
  add column if not exists is_paid boolean not null default false,
  add column if not exists paid_at timestamptz;

alter table public.bills
  add column if not exists payment_note text check (payment_note is null or char_length(payment_note) <= 160);

alter table public.profiles
  add column if not exists receipt_memory_opt_in boolean not null default false;

-- 2. Rate limiting table for Edge Functions (locked down to service_role only)
create table if not exists public.ai_usage_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  endpoint text not null check (endpoint in ('parse-receipt', 'dining-assistant')),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_logs_user_endpoint_idx
  on public.ai_usage_logs(user_id, endpoint, created_at desc);
create index if not exists ai_usage_logs_bill_endpoint_idx
  on public.ai_usage_logs(bill_id, endpoint);

alter table public.ai_usage_logs enable row level security;
revoke all on table public.ai_usage_logs from public, anon, authenticated;
grant select, insert on table public.ai_usage_logs to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- 3. Allow hosts to manage item_claims for any participant on their bill (for offline guests & split-all)
drop policy if exists "participants make their own claims" on public.item_claims;
drop policy if exists "participants change their own claims" on public.item_claims;
drop policy if exists "participants remove their own claims" on public.item_claims;

create policy "participants make their own claims" on public.item_claims
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.bill_participants p
      join public.bill_items i on i.id = item_id
      where p.id = participant_id
        and p.bill_id = i.bill_id
        and (p.user_id = (select auth.uid()) or private.is_bill_host(i.bill_id))
    )
  );

create policy "participants change their own claims" on public.item_claims
  for update to authenticated
  using (
    exists (
      select 1
      from public.bill_participants p
      where p.id = participant_id
        and (p.user_id = (select auth.uid()) or private.is_bill_host(p.bill_id))
    )
  )
  with check (
    exists (
      select 1
      from public.bill_participants p
      join public.bill_items i on i.id = item_id
      where p.id = participant_id
        and p.bill_id = i.bill_id
        and (p.user_id = (select auth.uid()) or private.is_bill_host(i.bill_id))
    )
  );

create policy "participants remove their own claims" on public.item_claims
  for delete to authenticated
  using (
    exists (
      select 1
      from public.bill_participants p
      where p.id = participant_id
        and (p.user_id = (select auth.uid()) or private.is_bill_host(p.bill_id))
    )
  );

-- 4. Auto-add guest to persistent group when joining a grouped bill
create or replace function public.join_bill_with_invitation(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  invite public.bill_invitations%rowtype;
  bill_group_id uuid;
  joined_bill_id uuid;
begin
  if auth.uid() is null then
    raise exception 'An authenticated anonymous session is required';
  end if;
  if char_length(trim(p_display_name)) not between 1 and 60 then
    raise exception 'Display name must be between 1 and 60 characters';
  end if;
  select * into invite
  from public.bill_invitations
  where token_hash = crypt(p_token, token_hash)
    and revoked_at is null
    and expires_at > now()
  order by created_at desc
  limit 1
  for update;
  if invite.id is null then
    raise exception 'This invitation is invalid, expired, or revoked';
  end if;

  insert into public.profiles (id, display_name)
  values (auth.uid(), trim(p_display_name))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();

  insert into public.bill_participants (bill_id, user_id, display_name, role)
  values (invite.bill_id, auth.uid(), trim(p_display_name), 'guest')
  on conflict (bill_id, user_id) do update set display_name = excluded.display_name
  returning bill_id into joined_bill_id;

  select group_id into bill_group_id from public.bills where id = invite.bill_id;
  if bill_group_id is not null then
    insert into public.group_members (group_id, user_id, role)
    values (bill_group_id, auth.uid(), 'member')
    on conflict (group_id, user_id) do nothing;
  end if;

  return joined_bill_id;
end;
$$;

revoke all on function public.join_bill_with_invitation(text, text) from public, anon;
grant execute on function public.join_bill_with_invitation(text, text) to authenticated, service_role;

-- 5. Upgrade get_bill_summary to return full per-person cost breakdown & paid state
create or replace function public.get_bill_summary(p_bill_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  b public.bills%rowtype;
  items_count integer := 0;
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
  if not (private.is_bill_participant(p_bill_id) or private.is_bill_host(p_bill_id)) then
    raise exception 'You are not allowed to view this bill';
  end if;
  select * into b from public.bills where id = p_bill_id;
  if b.id is null then
    raise exception 'Bill not found';
  end if;

  select count(*), coalesce(sum(line_total_cents), 0)
    into items_count, items_total
  from public.bill_items
  where bill_id = p_bill_id;

  items_difference := b.subtotal_cents - items_total;
  components_difference := b.total_cents - (b.subtotal_cents + b.tax_cents + b.service_charge_cents + b.tip_cents - b.discount_cents);

  with item_state as (
    select i.id, i.name, i.quantity, i.line_total_cents, coalesce(sum(c.claimed_quantity), 0) as claimed_quantity
    from public.bill_items i
    left join public.item_claims c on c.item_id = i.id
    where i.bill_id = p_bill_id
    group by i.id
  )
  select
    coalesce(sum(claimed_quantity), 0),
    coalesce(sum(greatest(quantity - claimed_quantity, 0)), 0),
    coalesce(sum(greatest(claimed_quantity - quantity, 0)), 0),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'name', name,
          'quantity', quantity,
          'claimed_quantity', claimed_quantity,
          'line_total_cents', line_total_cents,
          'state', case
            when claimed_quantity > quantity then 'overclaimed'
            when claimed_quantity < quantity then 'unclaimed'
            else 'balanced'
          end
        ) order by name
      ),
      '[]'::jsonb
    )
  into claimed_units, unclaimed_units, overclaimed_units, item_data
  from item_state;

  with bases as (
    select
      p.id,
      p.display_name,
      p.is_paid,
      (p.user_id is null) as is_offline,
      coalesce(sum(round(i.line_total_cents * c.claimed_quantity / nullif(i.quantity, 0)))::integer, 0) as item_subtotal_cents
    from public.bill_participants p
    left join public.item_claims c on c.participant_id = p.id
    left join public.bill_items i on i.id = c.item_id and i.bill_id = p_bill_id
    where p.bill_id = p_bill_id
    group by p.id, p.display_name, p.is_paid, p.user_id
  ), provisional as (
    select
      *,
      sum(item_subtotal_cents) over () as allocated_subtotal_cents,
      count(*) over () as participant_count,
      row_number() over (order by id) as allocation_order
    from bases
  ), parts as (
    select
      *,
      case when allocated_subtotal_cents = 0 then 0 else round(b.tax_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as tax_share_cents,
      case when allocated_subtotal_cents = 0 then 0 else round(b.service_charge_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as service_share_cents,
      case
        when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif(participant_count, 0))::integer
        when allocated_subtotal_cents = 0 then 0
        else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer
      end as tip_share_cents,
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as discount_share_cents
    from provisional
  )
  select coalesce(sum(item_subtotal_cents + tax_share_cents + service_share_cents + tip_share_cents - discount_share_cents), 0)
    into provisional_sum
  from parts;

  if items_count > 0 and unclaimed_units = 0 and overclaimed_units = 0 and items_difference = 0 and components_difference = 0 then
    rounding_cents := b.total_cents - provisional_sum;
  end if;

  with bases as (
    select
      p.id,
      p.display_name,
      p.is_paid,
      (p.user_id is null) as is_offline,
      coalesce(sum(round(i.line_total_cents * c.claimed_quantity / nullif(i.quantity, 0)))::integer, 0) as item_subtotal_cents
    from public.bill_participants p
    left join public.item_claims c on c.participant_id = p.id
    left join public.bill_items i on i.id = c.item_id and i.bill_id = p_bill_id
    where p.bill_id = p_bill_id
    group by p.id, p.display_name, p.is_paid, p.user_id
  ), provisional as (
    select
      *,
      sum(item_subtotal_cents) over () as allocated_subtotal_cents,
      count(*) over () as participant_count,
      row_number() over (order by id) as allocation_order
    from bases
  ), parts as (
    select
      *,
      case when allocated_subtotal_cents = 0 then 0 else round(b.tax_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as tax_share_cents,
      case when allocated_subtotal_cents = 0 then 0 else round(b.service_charge_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as service_share_cents,
      case
        when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif(participant_count, 0))::integer
        when allocated_subtotal_cents = 0 then 0
        else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer
      end as tip_share_cents,
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as discount_share_cents
    from provisional
  ), totals as (
    select
      *,
      (item_subtotal_cents + tax_share_cents + service_share_cents + tip_share_cents - discount_share_cents) as provisional_total_cents,
      case when allocation_order = 1 then rounding_cents else 0 end as applied_rounding_cents
    from parts
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'participant_id', id,
          'display_name', display_name,
          'is_paid', is_paid,
          'is_offline', is_offline,
          'item_subtotal_cents', item_subtotal_cents,
          'tax_cents', tax_share_cents,
          'service_charge_cents', service_share_cents,
          'discount_cents', discount_share_cents,
          'tip_cents', tip_share_cents,
          'rounding_cents', applied_rounding_cents,
          'total_cents', provisional_total_cents + applied_rounding_cents
        ) order by display_name
      ),
      '[]'::jsonb
    ),
    coalesce(sum(provisional_total_cents + applied_rounding_cents), 0)
  into participant_data, final_total
  from totals;

  is_balanced := items_count > 0
    and unclaimed_units = 0
    and overclaimed_units = 0
    and items_difference = 0
    and components_difference = 0
    and final_total = b.total_cents;

  return jsonb_build_object(
    'bill', jsonb_build_object(
      'id', b.id,
      'restaurant_name', b.restaurant_name,
      'currency', b.currency,
      'status', b.status,
      'subtotal_cents', b.subtotal_cents,
      'tax_cents', b.tax_cents,
      'service_charge_cents', b.service_charge_cents,
      'discount_cents', b.discount_cents,
      'tip_cents', b.tip_cents,
      'total_cents', b.total_cents
    ),
    'participants', participant_data,
    'items', item_data,
    'checks', jsonb_build_object(
      'balanced', is_balanced,
      'unclaimed_units', unclaimed_units,
      'overclaimed_units', overclaimed_units,
      'items_total_difference_cents', items_difference,
      'components_difference_cents', components_difference,
      'participant_total_cents', final_total,
      'rounding_cents', rounding_cents,
      'difference_cents', b.total_cents - final_total
    )
  );
end;
$$;

revoke all on function public.get_bill_summary(uuid) from public, anon;
grant execute on function public.get_bill_summary(uuid) to authenticated, service_role;
