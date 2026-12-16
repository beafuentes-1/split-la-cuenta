-- Fix schema reference: log_bill_activity lives in the private schema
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

  select coalesce(sum(line_total_cents), 0), coalesce(max(position), -1) + 1
    into prev_items_total, next_pos
  from public.bill_items
  where bill_id = p_bill_id;

  insert into public.bill_items (bill_id, name, normalized_name, quantity, line_total_cents, position, added_by_user_id)
  values (p_bill_id, clean_name, lower(clean_name), p_quantity, p_line_total_cents, next_pos, auth.uid())
  returning id into new_item_id;

  if p_claimant_ids is not null and array_length(p_claimant_ids, 1) > 0 then
    select array_agg(distinct p.id order by p.id)
      into valid_claimants
    from public.bill_participants p
    where p.bill_id = p_bill_id
      and p.id = any(p_claimant_ids);

    claimant_count := coalesce(array_length(valid_claimants, 1), 0);
    if claimant_count > 0 then
      base_share := round(p_quantity / claimant_count, 3);
      first_share := round(p_quantity - base_share * (claimant_count - 1), 3);
      for idx in 1..claimant_count loop
        insert into public.item_claims (item_id, participant_id, claimed_quantity)
        values (new_item_id, valid_claimants[idx], case when idx = 1 then greatest(first_share, 0.001) else greatest(base_share, 0.001) end)
        on conflict (item_id, participant_id) do update set claimed_quantity = excluded.claimed_quantity;
      end loop;
    end if;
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
