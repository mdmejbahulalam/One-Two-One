-- 0017 · Phase 2: workspace creation, invitations, team management, MFA assurance,
-- branding storage and audit triggers.
--
-- Browser-callable RPCs live in `public` as thin wrappers (PostgREST does not expose
-- `app`); the logic is in `app` as SECURITY DEFINER functions that re-check the caller.

-- ------------------------------------------------------------------ MFA (AAL) ----

/* True when the user has at least one verified MFA factor. */
create or replace function app.has_verified_mfa(uid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.mfa_factors f where f.user_id = uid and f.status::text = 'verified'
  )
$$;

/*
 * Sensitive actions (role change, member removal, ownership transfer) need AAL2 when
 * the caller has MFA enrolled (§9). Users without MFA pass at AAL1.
 */
create or replace function app.aal_ok()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not app.has_verified_mfa(auth.uid())
$$;

revoke all on function app.has_verified_mfa(uuid), app.aal_ok() from public;
grant execute on function app.has_verified_mfa(uuid), app.aal_ok() to authenticated, service_role;

-- Role changes require AAL2 when enrolled. Removal goes only through remove_member()
-- (which reassigns work first), so the direct DELETE policy is dropped.
drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
  using (app.has_role(workspace_id, array['owner', 'admin']::public.member_role[])
         and role <> 'owner' and app.aal_ok())
  with check (app.has_role(workspace_id, array['owner', 'admin']::public.member_role[])
              and role <> 'owner' and app.aal_ok());
drop policy memberships_delete on public.memberships;

-- ------------------------------------------------------------- workspaces --------

/*
 * Owner-only and system-only workspace columns. Admins may edit name, slug, branding,
 * timezone and currency; only the owner may toggle require_mfa; owner_id changes only
 * through transfer_ownership(); deletion fields only through the Phase 7 flow.
 */
create or replace function app.guard_workspace_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new; -- service role / migrations
  end if;
  if new.require_mfa is distinct from old.require_mfa
     and not app.has_role(old.id, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN: only the owner can change the 2FA requirement' using errcode = '42501';
  end if;
  if new.owner_id is distinct from old.owner_id
     and coalesce(current_setting('app.ownership_transfer', true), '') <> 'on' then
    raise exception 'FORBIDDEN: use ownership transfer' using errcode = '42501';
  end if;
  if new.deletion_requested_at is distinct from old.deletion_requested_at
     or new.deleted_at is distinct from old.deleted_at
     or new.custom_domain is distinct from old.custom_domain then
    raise exception 'FORBIDDEN: not allowed' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger workspaces_guard before update on public.workspaces
  for each row execute function app.guard_workspace_update();

/*
 * Sign-up → verify email → create workspace (§11 Phase 2). One transaction creates the
 * workspace, the owner membership and (via app.init_workspace) the free subscription.
 */
create or replace function app.create_workspace(p_name text, p_slug text, p_timezone text, p_currency text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  ws uuid;
begin
  if uid is null then
    raise exception 'UNAUTHENTICATED: sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then
    raise exception 'FORBIDDEN: verify your email before creating a workspace' using errcode = '42501';
  end if;
  if (select count(*) from public.workspaces w where w.owner_id = uid and w.deleted_at is null) >= 10 then
    raise exception 'PLAN_LIMIT: you can own at most 10 workspaces' using errcode = 'P0001';
  end if;

  insert into public.workspaces (name, slug, timezone, currency, owner_id, created_by)
  values (btrim(p_name), lower(btrim(p_slug)), p_timezone, upper(p_currency), uid, uid)
  returning id into ws;

  insert into public.memberships (workspace_id, user_id, role, created_by)
  values (ws, uid, 'owner', uid);

  return ws;
end $$;

create or replace function public.create_workspace(p_name text, p_slug text, p_timezone text, p_currency text)
returns uuid
language sql security invoker set search_path = ''
as $$ select app.create_workspace(p_name, p_slug, p_timezone, p_currency) $$;

-- --------------------------------------------------------------- invitations ----

/* Seat limit counts members plus pending, unexpired invitations; no duplicate members. */
create or replace function app.check_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.plans := app.plan_for(new.workspace_id);
  used bigint;
begin
  -- BEFORE triggers run before RLS WITH CHECK: refuse outsiders first so the errors below
  -- never reveal another workspace's members or seat usage.
  if auth.uid() is not null
     and not app.has_role(new.workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'FORBIDDEN: not allowed' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.memberships m join auth.users u on u.id = m.user_id
    where m.workspace_id = new.workspace_id and lower(u.email) = lower(new.email::text)
  ) then
    raise exception 'CONFLICT: this person is already a member' using errcode = '23505';
  end if;
  select (select count(*) from public.memberships m where m.workspace_id = new.workspace_id)
       + (select count(*) from public.invitations i
          where i.workspace_id = new.workspace_id and i.accepted_at is null
            and i.revoked_at is null and i.expires_at > now())
    into used;
  if plan.max_seats is not null and used >= plan.max_seats then
    raise exception 'PLAN_LIMIT: your plan allows % seats (including pending invitations)', plan.max_seats
      using errcode = 'P0001';
  end if;
  new.invited_by := coalesce(new.invited_by, auth.uid());
  return new;
end $$;

create trigger invitations_zz_check before insert on public.invitations
  for each row execute function app.check_invitation();

/* Only revocation may change an invitation from the API; acceptance runs in accept_invitation(). */
create or replace function app.guard_invitation_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(current_setting('app.accepting_invitation', true), '') = 'on' then
    return new;
  end if;
  if new.email is distinct from old.email or new.role is distinct from old.role
     or new.token_hash is distinct from old.token_hash or new.expires_at is distinct from old.expires_at
     or new.accepted_at is distinct from old.accepted_at or new.accepted_by is distinct from old.accepted_by
     or new.workspace_id is distinct from old.workspace_id then
    raise exception 'FORBIDDEN: invitations can only be revoked' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger invitations_guard before update on public.invitations
  for each row execute function app.guard_invitation_update();

create or replace function app.token_hash(p_token text)
returns text
language sql immutable set search_path = ''
as $$ select encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex') $$;

/*
 * Shown on /invite/[token] before sign-in. Possession of the 256-bit token is the
 * credential; only the workspace name, role, invited email and status are returned.
 */
create or replace function app.invitation_preview(p_token text)
returns table (workspace_name text, role public.member_role, email text, status text)
language sql stable security definer set search_path = ''
as $$
  select w.name, i.role, i.email::text,
         case
           when i.revoked_at is not null then 'revoked'
           when i.accepted_at is not null then 'accepted'
           when i.expires_at <= now() then 'expired'
           else 'pending'
         end
  from public.invitations i
  join public.workspaces w on w.id = i.workspace_id and w.deleted_at is null
  where p_token ~ '^[A-Za-z0-9_-]{43}$' and i.token_hash = app.token_hash(p_token)
$$;

-- Definer so anon needs EXECUTE on this one function only, not USAGE on schema app.
create or replace function public.invitation_preview(p_token text)
returns table (workspace_name text, role public.member_role, email text, status text)
language sql stable security definer set search_path = ''
as $$ select * from app.invitation_preview(p_token) $$;

/* Accept: single use, unexpired, email must match the verified account. Returns the workspace. */
create or replace function app.accept_invitation(p_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  inv public.invitations;
  user_email text;
begin
  if uid is null then
    raise exception 'UNAUTHENTICATED: sign in first' using errcode = '42501';
  end if;
  select u.email into user_email from auth.users u where u.id = uid and u.email_confirmed_at is not null;
  if user_email is null then
    raise exception 'FORBIDDEN: verify your email first' using errcode = '42501';
  end if;

  select * into inv from public.invitations i
  where p_token ~ '^[A-Za-z0-9_-]{43}$' and i.token_hash = app.token_hash(p_token)
  for update;
  if inv.id is null or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at <= now() then
    raise exception 'NOT_FOUND: this invitation is invalid or has expired' using errcode = 'P0002';
  end if;
  if lower(inv.email::text) <> lower(user_email) then
    raise exception 'FORBIDDEN: this invitation was sent to a different email address' using errcode = '42501';
  end if;

  perform set_config('app.accepting_invitation', 'on', true);
  -- Mark accepted first so the pending invite no longer counts against the seat it fills.
  update public.invitations set accepted_at = now(), accepted_by = uid where id = inv.id;
  insert into public.memberships (workspace_id, user_id, role, created_by)
  values (inv.workspace_id, uid, inv.role, inv.invited_by)
  on conflict (workspace_id, user_id) do nothing;
  perform set_config('app.accepting_invitation', '', true);

  return inv.workspace_id;
end $$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language sql security invoker set search_path = ''
as $$ select app.accept_invitation(p_token) $$;

-- ------------------------------------------------------------- team changes -----

/*
 * Remove a member (owner/admin, AAL2 if enrolled). Their client assignments and tasks
 * must be handed to another member first (§11 Phase 2): pass p_reassign_to, or the call
 * fails while they still hold work.
 */
create or replace function app.remove_member(p_workspace uuid, p_user uuid, p_reassign_to uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target_role public.member_role;
  holds_work boolean;
begin
  if not app.has_role(p_workspace, array['owner', 'admin']::public.member_role[]) then
    raise exception 'FORBIDDEN: not allowed' using errcode = '42501';
  end if;
  if not app.aal_ok() then
    raise exception 'MFA_REQUIRED: confirm with your authenticator app first' using errcode = '42501';
  end if;
  select m.role into target_role from public.memberships m
  where m.workspace_id = p_workspace and m.user_id = p_user;
  if target_role is null then
    raise exception 'NOT_FOUND: member not found' using errcode = 'P0002';
  end if;
  if target_role = 'owner' then
    raise exception 'FORBIDDEN: transfer ownership before removing the owner' using errcode = '42501';
  end if;

  holds_work := exists (select 1 from public.client_assignments a where a.workspace_id = p_workspace and a.user_id = p_user)
             or exists (select 1 from public.tasks t where t.workspace_id = p_workspace and t.assignee_id = p_user
                        and t.status <> 'done');

  if p_reassign_to is not null then
    if p_reassign_to = p_user or not exists (
      select 1 from public.memberships m where m.workspace_id = p_workspace and m.user_id = p_reassign_to
    ) then
      raise exception 'VALIDATION: choose another member of this workspace' using errcode = '23514';
    end if;
    insert into public.client_assignments (workspace_id, client_id, user_id, created_by)
    select a.workspace_id, a.client_id, p_reassign_to, auth.uid()
    from public.client_assignments a where a.workspace_id = p_workspace and a.user_id = p_user
    on conflict (client_id, user_id) do nothing;
    update public.tasks set assignee_id = p_reassign_to
    where workspace_id = p_workspace and assignee_id = p_user;
  elsif holds_work then
    raise exception 'CONFLICT: reassign this member''s clients and open tasks first' using errcode = '23505';
  else
    update public.tasks set assignee_id = null where workspace_id = p_workspace and assignee_id = p_user;
  end if;

  delete from public.client_assignments where workspace_id = p_workspace and user_id = p_user;
  delete from public.memberships where workspace_id = p_workspace and user_id = p_user;
end $$;

create or replace function public.remove_member(p_workspace uuid, p_user uuid, p_reassign_to uuid default null)
returns void
language sql security invoker set search_path = ''
as $$ select app.remove_member(p_workspace, p_user, p_reassign_to) $$;

/* Owner only, AAL2 if enrolled. The old owner becomes an admin. */
create or replace function app.transfer_ownership(p_workspace uuid, p_new_owner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if not app.has_role(p_workspace, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN: only the owner can transfer ownership' using errcode = '42501';
  end if;
  if not app.aal_ok() then
    raise exception 'MFA_REQUIRED: confirm with your authenticator app first' using errcode = '42501';
  end if;
  if p_new_owner = uid or not exists (
    select 1 from public.memberships m where m.workspace_id = p_workspace and m.user_id = p_new_owner
  ) then
    raise exception 'VALIDATION: choose another member of this workspace' using errcode = '23514';
  end if;

  perform set_config('app.ownership_transfer', 'on', true);
  update public.memberships set role = 'admin' where workspace_id = p_workspace and user_id = uid;
  update public.memberships set role = 'owner' where workspace_id = p_workspace and user_id = p_new_owner;
  update public.workspaces set owner_id = p_new_owner where id = p_workspace;
  perform set_config('app.ownership_transfer', '', true);
end $$;

create or replace function public.transfer_ownership(p_workspace uuid, p_new_owner uuid)
returns void
language sql security invoker set search_path = ''
as $$ select app.transfer_ownership(p_workspace, p_new_owner) $$;

revoke all on function
  app.create_workspace(text, text, text, text), app.invitation_preview(text), app.accept_invitation(text),
  app.remove_member(uuid, uuid, uuid), app.transfer_ownership(uuid, uuid), app.token_hash(text),
  public.create_workspace(text, text, text, text), public.invitation_preview(text),
  public.accept_invitation(text), public.remove_member(uuid, uuid, uuid), public.transfer_ownership(uuid, uuid)
  from public, anon;
grant execute on function
  app.create_workspace(text, text, text, text), app.invitation_preview(text), app.accept_invitation(text),
  app.remove_member(uuid, uuid, uuid), app.transfer_ownership(uuid, uuid), app.token_hash(text),
  public.create_workspace(text, text, text, text), public.invitation_preview(text),
  public.accept_invitation(text), public.remove_member(uuid, uuid, uuid), public.transfer_ownership(uuid, uuid)
  to authenticated, service_role;

-- The invite page is shown before sign-in: the token itself is the credential.
grant execute on function public.invitation_preview(text) to anon;

-- ------------------------------------------------------------------- audit ------

/*
 * Database-side audit for team changes: cannot be skipped by application code.
 * Actor is the JWT user; service-role writes are recorded as `system`.
 */
create or replace function app.audit_team_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  act text;
  ws uuid;
  ent uuid;
  b jsonb;
  a jsonb;
begin
  if tg_table_name = 'memberships' then
    ws := coalesce(new.workspace_id, old.workspace_id);
    ent := coalesce(new.user_id, old.user_id);
    if tg_op = 'INSERT' then
      act := 'member.added'; a := jsonb_build_object('role', new.role);
    elsif tg_op = 'UPDATE' then
      if new.role is not distinct from old.role then return new; end if;
      act := 'member.role_changed'; b := jsonb_build_object('role', old.role); a := jsonb_build_object('role', new.role);
    else
      -- Rows removed by a workspace purge cascade have no workspace left to log against.
      if not exists (select 1 from public.workspaces w where w.id = old.workspace_id) then return old; end if;
      act := 'member.removed'; b := jsonb_build_object('role', old.role);
    end if;
  else -- invitations
    ws := coalesce(new.workspace_id, old.workspace_id);
    ent := coalesce(new.id, old.id);
    if tg_op = 'INSERT' then
      act := 'invitation.sent'; a := jsonb_build_object('email', new.email, 'role', new.role);
    elsif new.revoked_at is not null and old.revoked_at is null then
      act := 'invitation.revoked'; b := jsonb_build_object('email', old.email);
    elsif new.accepted_at is not null and old.accepted_at is null then
      act := 'invitation.accepted'; a := jsonb_build_object('email', new.email, 'role', new.role);
    else
      return new;
    end if;
  end if;

  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, before, after)
  values (ws, auth.uid(), case when auth.uid() is null then 'system' else 'member' end::public.actor_kind,
          act, tg_table_name, ent, b, a);
  return coalesce(new, old);
end $$;

create trigger memberships_audit after insert or update or delete on public.memberships
  for each row execute function app.audit_team_change();
create trigger invitations_audit after insert or update on public.invitations
  for each row execute function app.audit_team_change();

-- ----------------------------------------------------------------- branding -----

-- Private bucket for workspace logos: {workspace_id}/logo-{uuid}.{png|webp|svg}, ≤ 1 MB.
-- SVGs are sanitised server-side before upload (src/lib/svg.ts).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', false, 1048576, array['image/png', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy branding_select on storage.objects for select to authenticated
  using (
    bucket_id = 'branding'
    and (app.is_member(app.try_uuid(split_part(name, '/', 1)))
         or app.is_portal_user_in_workspace(app.try_uuid(split_part(name, '/', 1))))
  );
create policy branding_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'branding'
    and name ~ '^[0-9a-f-]{36}/logo-[0-9a-f-]{36}\.(png|webp|svg)$'
    and app.has_role(app.try_uuid(split_part(name, '/', 1)), array['owner', 'admin']::public.member_role[])
  );
create policy branding_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'branding'
    and app.has_role(app.try_uuid(split_part(name, '/', 1)), array['owner', 'admin']::public.member_role[])
  );

/* logo_path must point into the workspace's own branding folder. */
alter table public.workspaces add constraint workspaces_logo_path_check
  check (logo_path is null or logo_path ~ ('^' || id::text || '/logo-[0-9a-f-]{36}\.(png|webp|svg)$'));
