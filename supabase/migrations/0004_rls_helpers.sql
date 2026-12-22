-- 0004 · RLS helper functions (spec §6.1) and the tenancy policies.
-- All helpers: SECURITY DEFINER (read membership tables without recursive RLS),
-- STABLE, `set search_path = ''`, fully-qualified names. Some reference tables
-- created in 0005; bodies are validated at first call.
set check_function_bodies = off;

create or replace function app.current_user_id()
returns uuid
language sql stable security definer set search_path = ''
as $$ select auth.uid() $$;

create or replace function app.is_member(ws uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.workspace_id = ws and m.user_id = auth.uid()
  )
$$;

create or replace function app.has_role(ws uuid, roles public.member_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role = any (roles)
  )
$$;

/* Owner/admin of the workspace, or a member assigned to the client. Trashed clients excluded. */
create or replace function app.can_access_client(client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.clients c
    join public.memberships m on m.workspace_id = c.workspace_id and m.user_id = auth.uid()
    where c.id = client
      and c.deleted_at is null
      and (
        m.role in ('owner', 'admin')
        or exists (
          select 1 from public.client_assignments ca
          where ca.client_id = c.id and ca.user_id = auth.uid()
        )
      )
  )
$$;

/* The current user has active (non-revoked) portal access to this (non-trashed) client. */
create or replace function app.is_portal_user_for(client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.portal_access pa
    join public.clients c on c.id = pa.client_id
    where pa.client_id = client
      and pa.user_id = auth.uid()
      and pa.revoked_at is null
      and c.deleted_at is null
  )
$$;

create or replace function app.is_portal_user_in_workspace(ws uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.portal_access pa
    join public.clients c on c.id = pa.client_id
    where pa.workspace_id = ws
      and pa.user_id = auth.uid()
      and pa.revoked_at is null
      and c.deleted_at is null
  )
$$;

create or replace function app.client_workspace(client uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select c.workspace_id from public.clients c where c.id = client $$;

/* Profiles are visible to yourself, teammates, and across the agency↔portal boundary of a workspace. */
create or replace function app.can_see_profile(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select target = auth.uid()
    or exists (
      -- teammates, and portal users of clients the viewer can access
      select 1 from public.memberships me
      where me.user_id = auth.uid()
        and (
          exists (select 1 from public.memberships m
                  where m.workspace_id = me.workspace_id and m.user_id = target)
          or exists (select 1 from public.portal_access pa
                     where pa.workspace_id = me.workspace_id and pa.user_id = target
                       and app.can_access_client(pa.client_id))
        )
    )
    or exists (
      -- portal users see the agency team of their workspace
      select 1 from public.portal_access pa
      join public.memberships m on m.workspace_id = pa.workspace_id
      where pa.user_id = auth.uid() and pa.revoked_at is null and m.user_id = target
    )
$$;

reset check_function_bodies;

revoke all on all functions in schema app from public;
grant execute on function
  app.current_user_id(),
  app.is_member(uuid),
  app.has_role(uuid, public.member_role[]),
  app.can_access_client(uuid),
  app.is_portal_user_for(uuid),
  app.is_portal_user_in_workspace(uuid),
  app.client_workspace(uuid),
  app.can_see_profile(uuid)
to authenticated, service_role;

-- =========================================================== policies =====
-- Convention: every policy targets `authenticated`; `anon` matches nothing.

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (app.can_see_profile(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- workspaces: members and portal users (branding) can read; owner/admin edit.
-- Creation is via the create_workspace RPC (Phase 2); deletion via the purge job.
create policy workspaces_select_team on public.workspaces for select to authenticated
  using (app.is_member(id));
create policy workspaces_select_portal on public.workspaces for select to authenticated
  using (app.is_portal_user_in_workspace(id));
create policy workspaces_update_admin on public.workspaces for update to authenticated
  using (app.has_role(id, '{owner,admin}')) with check (app.has_role(id, '{owner,admin}'));

-- memberships: teammates are visible to each other. Owner manages anyone; admin
-- manages non-owners. Nobody creates/edits an owner row directly (ownership
-- transfer is an RPC) and the owner row cannot be deleted.
create policy memberships_select on public.memberships for select to authenticated
  using (app.is_member(workspace_id));
create policy memberships_insert on public.memberships for insert to authenticated
  with check (app.has_role(workspace_id, '{owner,admin}') and role <> 'owner');
create policy memberships_update on public.memberships for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and role <> 'owner')
  with check (app.has_role(workspace_id, '{owner,admin}') and role <> 'owner');
create policy memberships_delete on public.memberships for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and role <> 'owner');

-- invitations: owner/admin only. Acceptance happens in a SECURITY DEFINER RPC.
create policy invitations_admin on public.invitations for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

-- workspace_counters: no policies; only app.next_number (definer) touches them.
