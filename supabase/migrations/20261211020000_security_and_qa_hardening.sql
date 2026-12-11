-- Security & QA hardening:
-- 1. Enforce server-side size limit (8 MB) & image MIME allowlist on `receipts` storage bucket + own-delete policy
-- 2. Prevent cross-tenant group_id IDOR on bills INSERT/UPDATE
-- 3. Prevent O(N) bcrypt CPU DoS on join_bill_with_invitation via indexed token_prefix + strict hex token validation
-- 4. Explicit deny-all RLS policy on ai_usage_logs for client roles
-- 5. Add covering indexes for all unindexed foreign keys

-- 1. Storage bucket enforcement & own-delete policy
update storage.buckets
set
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'receipts';

drop policy if exists "users delete own uploaded receipts" on storage.objects;
create policy "users delete own uploaded receipts" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2. Prevent attaching another user's group_id to a bill (IDOR fix)
drop policy if exists "users create hosted bills" on public.bills;
drop policy if exists "hosts update bills" on public.bills;

create policy "users create hosted bills" on public.bills
  for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and (
      group_id is null
      or private.is_group_member(group_id)
      or exists (
        select 1 from public.groups g
        where g.id = group_id and g.owner_id = (select auth.uid())
      )
    )
  );

create policy "hosts update bills" on public.bills
  for update to authenticated
  using (host_id = (select auth.uid()))
  with check (
    host_id = (select auth.uid())
    and (
      group_id is null
      or private.is_group_member(group_id)
      or exists (
        select 1 from public.groups g
        where g.id = group_id and g.owner_id = (select auth.uid())
      )
    )
  );

-- 3. Indexed token prefix for O(1) invitation lookup (prevents full-table bcrypt DoS)
alter table public.bill_invitations
  add column if not exists token_prefix text;

create index if not exists bill_invitations_active_prefix_idx
  on public.bill_invitations(token_prefix)
  where revoked_at is null and token_prefix is not null;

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
  insert into public.bill_invitations (bill_id, token_prefix, token_hash, expires_at, created_by)
  values (p_bill_id, left(plain_token, 12), crypt(plain_token, gen_salt('bf')), expires_at, auth.uid());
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
  bill_group_id uuid;
  joined_bill_id uuid;
begin
  if auth.uid() is null then
    raise exception 'An authenticated anonymous session is required';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'This invitation is invalid, expired, or revoked';
  end if;
  if char_length(trim(p_display_name)) not between 1 and 60 then
    raise exception 'Display name must be between 1 and 60 characters';
  end if;

  select * into invite
  from public.bill_invitations
  where (token_prefix = left(p_token, 12) or token_prefix is null)
    and revoked_at is null
    and expires_at > now()
    and token_hash = crypt(p_token, token_hash)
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

revoke all on function public.issue_bill_invitation(uuid, integer) from public, anon;
revoke all on function public.join_bill_with_invitation(text, text) from public, anon;
grant execute on function public.issue_bill_invitation(uuid, integer) to authenticated, service_role;
grant execute on function public.join_bill_with_invitation(text, text) to authenticated, service_role;

-- 4. Explicit deny-all RLS policy on ai_usage_logs for client roles
drop policy if exists "deny client access to ai_usage_logs" on public.ai_usage_logs;
create policy "deny client access to ai_usage_logs" on public.ai_usage_logs
  for all to anon, authenticated
  using (false)
  with check (false);

-- 5. Covering indexes for foreign keys (performance & cascade delete speed)
create index if not exists activity_events_actor_participant_id_idx on public.activity_events(actor_participant_id);
create index if not exists bill_invitations_bill_id_idx on public.bill_invitations(bill_id);
create index if not exists bill_invitations_created_by_idx on public.bill_invitations(created_by);
create index if not exists bill_participants_user_id_idx on public.bill_participants(user_id);
create index if not exists bills_group_id_idx on public.bills(group_id);
create index if not exists bills_host_id_idx on public.bills(host_id);
create index if not exists group_members_user_id_idx on public.group_members(user_id);
create index if not exists groups_owner_id_idx on public.groups(owner_id);
create index if not exists item_claims_participant_id_idx on public.item_claims(participant_id);
create index if not exists receipt_extractions_bill_id_idx on public.receipt_extractions(bill_id);
create index if not exists receipt_extractions_created_by_idx on public.receipt_extractions(created_by);
create index if not exists receipt_memory_bill_id_idx on public.receipt_memory(bill_id);
