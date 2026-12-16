-- Anti-abuse limits and security hardening:
-- 1. Revoke public/anon/authenticated execute on public.rls_auto_enable()
-- 2. Enforce per-user rate/quota limits on bills, groups, bill_items, bill_participants, and receipt uploads
-- 3. Prevent invited guests from assigning items exclusively to other people in add_table_item

-- 1. Lock down default Supabase event-trigger helper function
do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable' and p.pronargs = 0
  ) then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

-- 2. Per-user & per-bill quota triggers (stops anonymous DB flooding while staying invisible to real diners)
create or replace function private.enforce_bill_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count integer;
  total_count integer;
begin
  select count(*) into recent_count
  from public.bills
  where host_id = new.host_id
    and created_at > now() - interval '1 hour';

  if recent_count >= 25 then
    raise exception 'Rate limit exceeded: too many bills created recently. Please try again later.';
  end if;

  select count(*) into total_count
  from public.bills
  where host_id = new.host_id;

  if total_count >= 200 then
    raise exception 'Account limit reached: delete older bills before creating new ones.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_bill_rate_limit_trigger on public.bills;
create trigger enforce_bill_rate_limit_trigger
  before insert on public.bills
  for each row
  execute function private.enforce_bill_rate_limit();

create or replace function private.enforce_group_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total_count integer;
begin
  select count(*) into total_count
  from public.groups
  where owner_id = new.owner_id;

  if total_count >= 25 then
    raise exception 'Group limit reached: you can have up to 25 groups.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_group_limit_trigger on public.groups;
create trigger enforce_group_limit_trigger
  before insert on public.groups
  for each row
  execute function private.enforce_group_limit();

create or replace function private.enforce_bill_item_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  item_count integer;
begin
  select count(*) into item_count
  from public.bill_items
  where bill_id = new.bill_id;

  if item_count >= 100 then
    raise exception 'This bill already has the maximum of 100 items.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_bill_item_limit_trigger on public.bill_items;
create trigger enforce_bill_item_limit_trigger
  before insert on public.bill_items
  for each row
  execute function private.enforce_bill_item_limit();

create or replace function private.enforce_participant_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  person_count integer;
begin
  select count(*) into person_count
  from public.bill_participants
  where bill_id = new.bill_id;

  if person_count >= 50 then
    raise exception 'This bill already has the maximum of 50 participants.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_participant_limit_trigger on public.bill_participants;
create trigger enforce_participant_limit_trigger
  before insert on public.bill_participants
  for each row
  execute function private.enforce_participant_limit();

-- 3. Storage upload rate & quota helper for private receipts bucket (max 20/hr, max 100 stored per user)
create or replace function private.can_upload_receipt(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = storage, public
as $$
declare
  recent_uploads integer;
  total_uploads integer;
begin
  if p_user_id is null then
    return false;
  end if;

  select count(*) into recent_uploads
  from storage.objects
  where bucket_id = 'receipts'
    and (storage.foldername(name))[1] = p_user_id::text
    and created_at > now() - interval '1 hour';

  if recent_uploads >= 20 then
    return false;
  end if;

  select count(*) into total_uploads
  from storage.objects
  where bucket_id = 'receipts'
    and (storage.foldername(name))[1] = p_user_id::text;

  return total_uploads < 100;
end;
$$;

revoke all on function private.can_upload_receipt(uuid) from public, anon;
grant execute on function private.can_upload_receipt(uuid) to authenticated, service_role;

drop policy if exists "users upload own receipts" on storage.objects;
create policy "users upload own receipts" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_upload_receipt((select auth.uid()))
  );

-- 4. Harden add_table_item: guests cannot assign a dish exclusively to other people (must include themselves)
create or replace function public.add_table_item(
  p_bill_id uuid,
  p_name text,
  p_quantity numeric default 1,
  p_line_total_cents integer default 0,
  p_claimant_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bills%rowtype;
  caller_participant public.bill_participants%rowtype;
  is_host boolean;
  clean_name text;
  prev_items_total integer;
  next_items_total integer;
  next_pos integer;
  item_count integer;
  new_item_id uuid;
  valid_claimants uuid[];
  claimant_count integer;
  base_share numeric;
  first_share numeric;
  idx integer;
  next_tax integer;
  next_tip integer;
  next_total integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into b from public.bills where id = p_bill_id for update;
  if b.id is null then
    raise exception 'Bill not found';
  end if;

  is_host := (b.host_id = auth.uid());
  if not is_host then
    if b.status = 'settled' or not b.allow_guest_items then
      raise exception 'Only the host can add items to this bill';
    end if;
    if not private.is_bill_participant(p_bill_id) then
      raise exception 'You are not a participant of this bill';
    end if;
  end if;

  clean_name := trim(coalesce(p_name, ''));
  if char_length(clean_name) < 1 or char_length(clean_name) > 160 then
    raise exception 'Item name must be between 1 and 160 characters';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 9999 then
    raise exception 'Quantity must be positive';
  end if;
  if p_line_total_cents is null or p_line_total_cents < 0 or p_line_total_cents > 100000000 then
    raise exception 'Price is out of range';
  end if;

  select * into caller_participant
  from public.bill_participants
  where bill_id = p_bill_id and user_id = auth.uid()
  limit 1;

  select count(*), coalesce(sum(line_total_cents), 0), coalesce(max(position), -1) + 1
    into item_count, prev_items_total, next_pos
  from public.bill_items
  where bill_id = p_bill_id;

  if item_count >= 100 then
    raise exception 'This bill already has the maximum of 100 items.';
  end if;

  if p_claimant_ids is not null and array_length(p_claimant_ids, 1) > 0 then
    select array_agg(distinct p.id order by p.id)
      into valid_claimants
    from public.bill_participants p
    where p.bill_id = p_bill_id
      and p.id = any(p_claimant_ids);

    claimant_count := coalesce(array_length(valid_claimants, 1), 0);
    if not is_host and claimant_count > 0 then
      if caller_participant.id is null or not (caller_participant.id = any(valid_claimants)) then
        raise exception 'Guests can only assign dishes that include themselves';
      end if;
    end if;
  end if;

  insert into public.bill_items (bill_id, name, normalized_name, quantity, line_total_cents, position, added_by_user_id)
  values (p_bill_id, clean_name, lower(clean_name), p_quantity, p_line_total_cents, next_pos, auth.uid())
  returning id into new_item_id;

  if coalesce(claimant_count, 0) > 0 then
    base_share := round(p_quantity / claimant_count, 3);
    first_share := round(p_quantity - base_share * (claimant_count - 1), 3);
    for idx in 1..claimant_count loop
      insert into public.item_claims (item_id, participant_id, claimed_quantity)
      values (new_item_id, valid_claimants[idx], case when idx = 1 then greatest(first_share, 0.001) else greatest(base_share, 0.001) end)
      on conflict (item_id, participant_id) do update set claimed_quantity = excluded.claimed_quantity;
    end loop;
  end if;

  next_items_total := prev_items_total + p_line_total_cents;
  if b.auto_estimate_rates or b.subtotal_cents = prev_items_total then
    next_tax := case when b.auto_estimate_rates then round(next_items_total * b.estimated_tax_rate / 100.0)::integer else b.tax_cents end;
    next_tip := case when b.auto_estimate_rates then round(next_items_total * b.estimated_tip_rate / 100.0)::integer else b.tip_cents end;
    next_total := greatest(0, next_items_total + next_tax + b.service_charge_cents + next_tip - b.discount_cents);
    update public.bills
    set
      subtotal_cents = next_items_total,
      tax_cents = next_tax,
      tip_cents = next_tip,
      total_cents = next_total,
      status = case when status = 'draft' and next_items_total > 0 then 'open' else status end
    where id = p_bill_id;
  end if;

  if caller_participant.id is not null then
    perform private.log_bill_activity(
      p_bill_id,
      caller_participant.id,
      'item_updated'::public.activity_kind,
      caller_participant.display_name || ' agregó ' || clean_name || '.',
      caller_participant.display_name || ' added ' || clean_name || '.',
      jsonb_build_object('item_id', new_item_id)
    );
  end if;

  return new_item_id;
end;
$$;

revoke all on function public.add_table_item(uuid, text, numeric, integer, uuid[]) from public, anon;
grant execute on function public.add_table_item(uuid, text, numeric, integer, uuid[]) to authenticated, service_role;
