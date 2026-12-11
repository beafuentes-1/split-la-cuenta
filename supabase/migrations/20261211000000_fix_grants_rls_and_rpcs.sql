-- Fix Data API grants, infinite recursion on group_members RLS, pgcrypto search_path,
-- cascade-delete safety on activity_claim_changed, and SECURITY DEFINER hardening.

-- 1. Private schema for internal SECURITY DEFINER helpers (not exposed by PostgREST)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role, authenticated;

create or replace function private.is_bill_host(p_bill_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.bills
    where id = p_bill_id
      and host_id = (select auth.uid())
  );
$$;

create or replace function private.is_bill_participant(p_bill_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.bill_participants
    where bill_id = p_bill_id
      and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members
    where group_id = p_group_id
      and user_id = (select auth.uid())
  );
$$;

create or replace function private.log_bill_activity(
  p_bill_id uuid,
  p_actor uuid,
  p_kind public.activity_kind,
  p_es text,
  p_en text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.activity_events (bill_id, actor_participant_id, kind, message_es, message_en, metadata)
  values (p_bill_id, p_actor, p_kind, p_es, p_en, coalesce(p_metadata, '{}'::jsonb));
$$;

revoke all on function private.is_bill_host(uuid) from public, anon, authenticated;
grant execute on function private.is_bill_host(uuid) to authenticated, service_role;

revoke all on function private.is_bill_participant(uuid) from public, anon, authenticated;
grant execute on function private.is_bill_participant(uuid) to authenticated, service_role;

revoke all on function private.is_group_member(uuid) from public, anon, authenticated;
grant execute on function private.is_group_member(uuid) to authenticated, service_role;

revoke all on function private.log_bill_activity(uuid, uuid, public.activity_kind, text, text, jsonb) from public, anon, authenticated;
grant execute on function private.log_bill_activity(uuid, uuid, public.activity_kind, text, text, jsonb) to service_role;

-- 2. Harden set_updated_at search_path
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 3. Fix pgcrypto search_path on invitation RPCs (pgcrypto lives in extensions schema on Supabase)
create or replace function public.issue_bill_invitation(p_bill_id uuid, p_expires_in_hours integer default 48)
returns table(token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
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

create or replace function public.join_bill_with_invitation(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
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

  return joined_bill_id;
end;
$$;

-- 4. Update activity triggers to use private.log_bill_activity and handle cascade deletes safely
create or replace function public.activity_participant_joined()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.log_bill_activity(
    new.bill_id,
    new.id,
    'participant_joined',
    new.display_name || ' se unió a la cuenta.',
    new.display_name || ' joined the bill.',
    jsonb_build_object('participant_id', new.id)
  );
  return new;
end;
$$;

create or replace function public.activity_claim_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

  select i.name, i.bill_id, p.display_name
    into item_name, bill, person_name
  from public.bill_items i
  join public.bill_participants p on p.id = claim_row.participant_id
  where i.id = claim_row.item_id;

  -- Skip logging when parent item or participant was already cascade-deleted
  if not found or bill is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform private.log_bill_activity(
      bill,
      claim_row.participant_id,
      'item_updated',
      person_name || ' dejó de reclamar ' || item_name || '.',
      person_name || ' unclaimed ' || item_name || '.',
      jsonb_build_object('item_id', claim_row.item_id)
    );
  elsif tg_op = 'INSERT' then
    perform private.log_bill_activity(
      bill,
      claim_row.participant_id,
      'item_claimed',
      person_name || ' reclamó ' || claim_row.claimed_quantity || ' de ' || item_name || '.',
      person_name || ' claimed ' || claim_row.claimed_quantity || ' of ' || item_name || '.',
      jsonb_build_object('item_id', claim_row.item_id, 'quantity', claim_row.claimed_quantity)
    );
  else
    perform private.log_bill_activity(
      bill,
      claim_row.participant_id,
      'item_updated',
      person_name || ' actualizó su parte de ' || item_name || '.',
      person_name || ' updated their share of ' || item_name || '.',
      jsonb_build_object('item_id', claim_row.item_id, 'quantity', claim_row.claimed_quantity)
    );
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.activity_bill_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  host_participant uuid;
begin
  if new.tip_cents is distinct from old.tip_cents
     or new.tax_cents is distinct from old.tax_cents
     or new.service_charge_cents is distinct from old.service_charge_cents
     or new.discount_cents is distinct from old.discount_cents then
    select id into host_participant
    from public.bill_participants
    where bill_id = new.id and user_id = new.host_id;

    perform private.log_bill_activity(
      new.id,
      host_participant,
      'bill_updated',
      'La persona anfitriona actualizó los ajustes de la cuenta.',
      'The host updated bill adjustments.',
      '{}'::jsonb
    );
  end if;
  return new;
end;
$$;

-- 5. Update get_bill_summary to use private.is_bill_participant and require at least 1 item to be balanced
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
  if not private.is_bill_participant(p_bill_id) then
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
      case
        when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif((select count(*) from bases), 0))::integer
        when allocated_subtotal_cents = 0 then 0
        else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer
      end -
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as provisional_total_cents
    from provisional
  )
  select coalesce(sum(provisional_total_cents), 0) into provisional_sum from with_adjustments;

  if items_count > 0 and unclaimed_units = 0 and overclaimed_units = 0 and items_difference = 0 and components_difference = 0 then
    rounding_cents := b.total_cents - provisional_sum;
  end if;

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
  ), totals as (
    select *,
      item_subtotal_cents +
      case when allocated_subtotal_cents = 0 then 0 else round(b.tax_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case when allocated_subtotal_cents = 0 then 0 else round(b.service_charge_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end +
      case
        when b.tip_allocation_method = 'equal' then round(b.tip_cents::numeric / nullif((select count(*) from bases), 0))::integer
        when allocated_subtotal_cents = 0 then 0
        else round(b.tip_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer
      end -
      case when allocated_subtotal_cents = 0 then 0 else round(b.discount_cents::numeric * item_subtotal_cents / allocated_subtotal_cents)::integer end as provisional_total_cents
    from provisional
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'participant_id', id,
          'display_name', display_name,
          'item_subtotal_cents', item_subtotal_cents,
          'total_cents', provisional_total_cents + case when allocation_order = 1 then rounding_cents else 0 end,
          'rounding_cents', case when allocation_order = 1 then rounding_cents else 0 end
        ) order by display_name
      ),
      '[]'::jsonb
    ),
    coalesce(sum(provisional_total_cents + case when allocation_order = 1 then rounding_cents else 0 end), 0)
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

-- 6. Replace RLS policies to fix group_members infinite recursion, scope to authenticated, and use (select auth.uid())
drop policy if exists "profiles are visible to their owner" on public.profiles;
drop policy if exists "profiles can be updated by their owner" on public.profiles;
create policy "profiles are visible to their owner" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles can be updated by their owner" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "group members can read groups" on public.groups;
drop policy if exists "users create their groups" on public.groups;
drop policy if exists "owners manage groups" on public.groups;
create policy "group members can read groups" on public.groups
  for select to authenticated using (owner_id = (select auth.uid()) or private.is_group_member(id));
create policy "users create their groups" on public.groups
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "owners manage groups" on public.groups
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "members see memberships" on public.group_members;
drop policy if exists "owners add members" on public.group_members;
create policy "members see memberships" on public.group_members
  for select to authenticated using (user_id = (select auth.uid()) or private.is_group_member(group_id));
create policy "owners add members" on public.group_members
  for insert to authenticated with check (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

drop policy if exists "participants read bills" on public.bills;
drop policy if exists "users create hosted bills" on public.bills;
drop policy if exists "hosts update bills" on public.bills;
drop policy if exists "hosts delete bills" on public.bills;
create policy "participants read bills" on public.bills
  for select to authenticated using (host_id = (select auth.uid()) or private.is_bill_participant(id));
create policy "users create hosted bills" on public.bills
  for insert to authenticated with check (host_id = (select auth.uid()));
create policy "hosts update bills" on public.bills
  for update to authenticated using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy "hosts delete bills" on public.bills
  for delete to authenticated using (host_id = (select auth.uid()));

drop policy if exists "participants read bill participants" on public.bill_participants;
drop policy if exists "hosts add participants directly" on public.bill_participants;
drop policy if exists "hosts update participants" on public.bill_participants;
drop policy if exists "hosts remove participants" on public.bill_participants;
create policy "participants read bill participants" on public.bill_participants
  for select to authenticated using (user_id = (select auth.uid()) or private.is_bill_host(bill_id) or private.is_bill_participant(bill_id));
create policy "hosts add participants directly" on public.bill_participants
  for insert to authenticated with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));
create policy "hosts update participants" on public.bill_participants
  for update to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())))
  with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));
create policy "hosts remove participants" on public.bill_participants
  for delete to authenticated using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));

drop policy if exists "participants read bill items" on public.bill_items;
drop policy if exists "hosts create bill items" on public.bill_items;
drop policy if exists "hosts update bill items" on public.bill_items;
drop policy if exists "hosts delete bill items" on public.bill_items;
create policy "participants read bill items" on public.bill_items
  for select to authenticated using (private.is_bill_participant(bill_id));
create policy "hosts create bill items" on public.bill_items
  for insert to authenticated with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));
create policy "hosts update bill items" on public.bill_items
  for update to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())))
  with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));
create policy "hosts delete bill items" on public.bill_items
  for delete to authenticated using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));

drop policy if exists "participants read claims" on public.item_claims;
drop policy if exists "participants make their own claims" on public.item_claims;
drop policy if exists "participants change their own claims" on public.item_claims;
drop policy if exists "participants remove their own claims" on public.item_claims;
create policy "participants read claims" on public.item_claims
  for select to authenticated using (exists (select 1 from public.bill_items i where i.id = item_id and private.is_bill_participant(i.bill_id)));
create policy "participants make their own claims" on public.item_claims
  for insert to authenticated with check (exists (select 1 from public.bill_participants p join public.bill_items i on i.id = item_id where p.id = participant_id and p.user_id = (select auth.uid()) and p.bill_id = i.bill_id));
create policy "participants change their own claims" on public.item_claims
  for update to authenticated
  using (exists (select 1 from public.bill_participants p where p.id = participant_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.bill_participants p join public.bill_items i on i.id = item_id where p.id = participant_id and p.user_id = (select auth.uid()) and p.bill_id = i.bill_id));
create policy "participants remove their own claims" on public.item_claims
  for delete to authenticated using (exists (select 1 from public.bill_participants p where p.id = participant_id and p.user_id = (select auth.uid())));

drop policy if exists "hosts manage invitations" on public.bill_invitations;
create policy "hosts manage invitations" on public.bill_invitations
  for all to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())))
  with check (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));

drop policy if exists "participants read activity" on public.activity_events;
create policy "participants read activity" on public.activity_events
  for select to authenticated using (private.is_bill_participant(bill_id));

drop policy if exists "hosts read receipt extractions" on public.receipt_extractions;
drop policy if exists "hosts add receipt extractions" on public.receipt_extractions;
create policy "hosts read receipt extractions" on public.receipt_extractions
  for select to authenticated using (exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));
create policy "hosts add receipt extractions" on public.receipt_extractions
  for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from public.bills b where b.id = bill_id and b.host_id = (select auth.uid())));

drop policy if exists "owners manage receipt memory" on public.receipt_memory;
create policy "owners manage receipt memory" on public.receipt_memory
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- 7. Remove public-exposed internal SECURITY DEFINER helpers and lock down function EXECUTE privileges
drop function if exists public.log_bill_activity(uuid, uuid, public.activity_kind, text, text, jsonb);
drop function if exists public.is_bill_participant(uuid);

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.activity_participant_joined() from public, anon, authenticated;
revoke all on function public.activity_claim_changed() from public, anon, authenticated;
revoke all on function public.activity_bill_updated() from public, anon, authenticated;

revoke all on function public.issue_bill_invitation(uuid, integer) from public, anon;
revoke all on function public.revoke_bill_invitation(uuid) from public, anon;
revoke all on function public.join_bill_with_invitation(text, text) from public, anon;
revoke all on function public.get_bill_summary(uuid) from public, anon;

grant execute on function public.issue_bill_invitation(uuid, integer) to authenticated, service_role;
grant execute on function public.revoke_bill_invitation(uuid) to authenticated, service_role;
grant execute on function public.join_bill_with_invitation(text, text) to authenticated, service_role;
grant execute on function public.get_bill_summary(uuid) to authenticated, service_role;

-- 8. Explicit table, view, and sequence grants for the Data API (opt-in on modern Supabase projects)
grant usage on schema public to authenticated, service_role;

grant select, update on public.profiles to authenticated;
grant select, insert, update on public.groups to authenticated;
grant select, insert on public.group_members to authenticated;
grant select, insert, update, delete on public.bills to authenticated;
grant select, insert, update, delete on public.bill_participants to authenticated;
grant select, insert, update, delete on public.bill_items to authenticated;
grant select, insert, update, delete on public.item_claims to authenticated;
grant select, insert, update, delete on public.bill_invitations to authenticated;
grant select on public.activity_events to authenticated;
grant select, insert on public.receipt_extractions to authenticated;
grant select, insert, update, delete on public.receipt_memory to authenticated;
grant select on public.group_spending_analytics to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
