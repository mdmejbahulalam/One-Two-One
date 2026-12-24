-- 0030 · Phase 13: platform super admin console.
-- Platform admins (the people running One Two One) see every workspace's metadata, change
-- plans by hand and suspend workspaces. No service role: every read and write is a security-
-- definer function that checks the caller is a platform admin signed in with two-factor
-- (AAL2), and every write (and every workspace detail view) is logged. Client content
-- (messages, files, notes, task text, invoice lines) is never returned.

-- ============================================================ admins & log ====
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.platform_admins is 'People who run the SaaS. Added by SQL only (docs/DEPLOYMENT.md). No API access.';
create index platform_admins_created_by_idx on public.platform_admins (created_by);
alter table public.platform_admins enable row level security;
alter table public.platform_admins force row level security;
-- No policies: read only through the functions below.

create table public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  -- Plain ids, no foreign keys: the log is append-only and must outlive deleted users and
  -- workspaces (a set-null cascade would be an update, which the log refuses).
  actor_id uuid,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  workspace_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.platform_audit_logs is 'What platform admins did. Append-only; read through platform_audit().';
create index platform_audit_logs_created_idx on public.platform_audit_logs (created_at desc);
create index platform_audit_logs_workspace_idx on public.platform_audit_logs (workspace_id);
create index platform_audit_logs_actor_idx on public.platform_audit_logs (actor_id);
create trigger platform_audit_logs_immutable before update or delete on public.platform_audit_logs
  for each row execute function app.prevent_mutation();
alter table public.platform_audit_logs enable row level security;
alter table public.platform_audit_logs force row level security;
-- No policies: written and read only through the functions below.

-- =============================================================== suspension ====
alter table public.workspaces
  add column suspended_at timestamptz,
  add column suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 500);

/*
 * A suspended workspace is closed to its team and its clients. The access helpers every
 * policy relies on now also require the workspace not to be suspended, so the lockout holds
 * for direct API calls too. Scheduled jobs (service role) are not affected.
 */
create or replace function app.is_member(ws uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    join public.workspaces w on w.id = m.workspace_id and w.suspended_at is null
    where m.workspace_id = ws and m.user_id = auth.uid()
  )
$$;

create or replace function app.has_role(ws uuid, roles public.member_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    join public.workspaces w on w.id = m.workspace_id and w.suspended_at is null
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role = any (roles)
  )
$$;

create or replace function app.can_access_client(client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.clients c
    join public.workspaces w on w.id = c.workspace_id and w.suspended_at is null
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

create or replace function app.is_portal_user_for(client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.portal_access pa
    join public.clients c on c.id = pa.client_id
    join public.workspaces w on w.id = c.workspace_id and w.suspended_at is null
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
    join public.workspaces w on w.id = pa.workspace_id and w.suspended_at is null
    where pa.workspace_id = ws
      and pa.user_id = auth.uid()
      and pa.revoked_at is null
      and c.deleted_at is null
  )
$$;

/*
 * For the signed-in user only: suspended workspaces they belong to (team or portal), all of
 * them or the one behind a slug. Outsiders learn nothing.
 */
create or replace function public.my_suspension(p_slug text default null)
returns table (slug text, name text, reason text)
language sql stable security definer set search_path = ''
as $$
  select w.slug::text, w.name, w.suspended_reason
  from public.workspaces w
  where (p_slug is null or w.slug = p_slug) and w.suspended_at is not null and w.deleted_at is null
    and (exists (select 1 from public.memberships m where m.workspace_id = w.id and m.user_id = auth.uid())
         or exists (select 1 from public.portal_access pa where pa.workspace_id = w.id
                    and pa.user_id = auth.uid() and pa.revoked_at is null))
  order by w.name
$$;
revoke all on function public.my_suspension(text) from public, anon;
grant execute on function public.my_suspension(text) to authenticated;

-- ==================================================================== guard ====
create or replace function app.is_platform_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.platform_admins where user_id = auth.uid()) $$;
revoke all on function app.is_platform_admin() from public;

/* The caller's own console access: 'none', 'mfa' (admin, needs two-factor) or 'ok'. */
create or replace function public.platform_access()
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not app.is_platform_admin() then 'none'
    when coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then 'mfa'
    else 'ok'
  end
$$;

/* Every console function starts here. Non-admins learn nothing; admins need AAL2 (always). */
create or replace function app.platform_guard()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.is_platform_admin() then
    raise exception 'NOT_FOUND: page' using errcode = 'P0002';
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'FORBIDDEN: verify your second factor first' using errcode = '42501';
  end if;
end;
$$;
revoke all on function app.platform_guard() from public;

create or replace function app.platform_log(p_action text, p_ws uuid, p_details jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.platform_audit_logs (actor_id, action, workspace_id, details)
  values (auth.uid(), p_action, p_ws, coalesce(p_details, '{}'))
$$;
revoke all on function app.platform_log(text, uuid, jsonb) from public;

-- ==================================================================== reads ====
create or replace function public.platform_overview()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  perform app.platform_guard();
  select jsonb_build_object(
    'workspaces', (select count(*) from public.workspaces where deleted_at is null),
    'suspended', (select count(*) from public.workspaces where deleted_at is null and suspended_at is not null),
    'new_workspaces_30d', (select count(*) from public.workspaces where deleted_at is null and created_at > now() - interval '30 days'),
    'active_workspaces_30d', (select count(distinct workspace_id) from public.audit_logs where created_at > now() - interval '30 days'),
    'users', (select count(*) from auth.users),
    'new_users_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'clients', (select count(*) from public.clients where deleted_at is null),
    'plans', coalesce((
      select jsonb_object_agg(plan, n) from (
        select coalesce(s.plan_id, 'free') as plan, count(*) as n
        from public.workspaces w left join public.subscriptions s on s.workspace_id = w.id
        where w.deleted_at is null group by 1
      ) p), '{}'),
    'failed_jobs_7d', (select count(*) from public.jobs_runs where status = 'failed' and started_at > now() - interval '7 days'),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object('job', j.job, 'status', j.status, 'started_at', j.started_at,
                                          'processed', j.processed, 'error', left(j.error, 300)) order by j.job)
      from (select distinct on (job) * from public.jobs_runs order by job, started_at desc) j), '[]'),
    'emails', coalesce((
      select jsonb_object_agg(status, n) from (
        select status::text, count(*) as n from public.email_outbox
        where created_at > now() - interval '7 days' group by 1
      ) e), '{}')
  ) into result;
  return result;
end;
$$;

create or replace function public.platform_workspaces(p_search text default '', p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, name text, slug text, plan text, subscription_status text, created_at timestamptz,
  owner_email text, members bigint, clients int, storage_bytes bigint, last_activity timestamptz,
  suspended_at timestamptz, deletion_requested_at timestamptz
)
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.platform_guard();
  return query
  select w.id, w.name, w.slug::text, coalesce(s.plan_id, 'free'), s.status::text, w.created_at,
         u.email::text, (select count(*) from public.memberships m where m.workspace_id = w.id),
         coalesce(uc.clients, 0), coalesce(uc.storage_bytes, 0),
         (select max(a.created_at) from public.audit_logs a where a.workspace_id = w.id),
         w.suspended_at, w.deletion_requested_at
  from public.workspaces w
  left join public.subscriptions s on s.workspace_id = w.id
  left join public.usage_counters uc on uc.workspace_id = w.id
  left join auth.users u on u.id = w.owner_id
  where w.deleted_at is null
    and (coalesce(p_search, '') = '' or w.name ilike '%' || p_search || '%' or w.slug::text ilike '%' || p_search || '%'
         or u.email ilike '%' || p_search || '%')
  order by w.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

/* One workspace's metadata. Viewing it is logged. */
create or replace function public.platform_workspace(p_ws uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  perform app.platform_guard();
  select jsonb_build_object(
    'id', w.id, 'name', w.name, 'slug', w.slug, 'created_at', w.created_at, 'timezone', w.timezone,
    'currency', w.currency, 'require_mfa', w.require_mfa, 'suspended_at', w.suspended_at,
    'suspended_reason', w.suspended_reason, 'deletion_requested_at', w.deletion_requested_at,
    'plan', coalesce(s.plan_id, 'free'), 'subscription_status', s.status,
    'current_period_end', s.current_period_end, 'billing_linked', s.external_subscription_id is not null,
    'usage', jsonb_build_object('clients', coalesce(uc.clients, 0), 'seats', coalesce(uc.seats, 0),
                                'storage_bytes', coalesce(uc.storage_bytes, 0)),
    'counts', jsonb_build_object(
      'projects', (select count(*) from public.projects where workspace_id = w.id),
      'invoices', (select count(*) from public.invoices where workspace_id = w.id),
      'portal_users', (select count(*) from public.portal_access where workspace_id = w.id and revoked_at is null)),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('email', u.email, 'role', m.role, 'joined_at', m.created_at,
                                          'last_sign_in_at', u.last_sign_in_at,
                                          'mfa', app.has_verified_mfa(u.id)) order by m.created_at)
      from public.memberships m join auth.users u on u.id = m.user_id where m.workspace_id = w.id), '[]'),
    'recent_actions', coalesce((
      select jsonb_agg(jsonb_build_object('action', a.action, 'at', a.created_at, 'actor', u.email) order by a.created_at desc)
      from (select * from public.audit_logs where workspace_id = w.id order by created_at desc limit 20) a
      left join auth.users u on u.id = a.actor_id), '[]')
  ) into result
  from public.workspaces w
  left join public.subscriptions s on s.workspace_id = w.id
  left join public.usage_counters uc on uc.workspace_id = w.id
  where w.id = p_ws and w.deleted_at is null;
  if result is null then
    raise exception 'NOT_FOUND: workspace' using errcode = 'P0002';
  end if;
  perform app.platform_log('workspace.viewed', p_ws, '{}');
  return result;
end;
$$;

create or replace function public.platform_users(p_search text default '', p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, email text, full_name text, created_at timestamptz, last_sign_in_at timestamptz,
  mfa boolean, workspaces bigint, portal_clients bigint, platform_admin boolean
)
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.platform_guard();
  return query
  select u.id, u.email::text, p.full_name, u.created_at, u.last_sign_in_at, app.has_verified_mfa(u.id),
         (select count(*) from public.memberships m where m.user_id = u.id),
         (select count(*) from public.portal_access pa where pa.user_id = u.id and pa.revoked_at is null),
         exists (select 1 from public.platform_admins pa2 where pa2.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  where coalesce(p_search, '') = '' or u.email ilike '%' || p_search || '%' or p.full_name ilike '%' || p_search || '%'
  order by u.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.platform_audit(p_limit int default 100)
returns table (id uuid, at timestamptz, actor text, action text, workspace_id uuid, workspace text, details jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.platform_guard();
  return query
  select l.id, l.created_at, u.email::text, l.action, l.workspace_id, w.name, l.details
  from public.platform_audit_logs l
  left join auth.users u on u.id = l.actor_id
  left join public.workspaces w on w.id = l.workspace_id
  order by l.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

-- =================================================================== writes ====
/* Put a workspace on a plan by hand (support, comps, trials). Billing may later override it. */
create or replace function public.platform_set_plan(p_ws uuid, p_plan text, p_note text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  previous text;
begin
  perform app.platform_guard();
  if not exists (select 1 from public.workspaces where id = p_ws and deleted_at is null) then
    raise exception 'NOT_FOUND: workspace' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.plans where id = p_plan) then
    raise exception 'VALIDATION: unknown plan' using errcode = '23514';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'VALIDATION: the note is too long' using errcode = '23514';
  end if;
  select plan_id into previous from public.subscriptions where workspace_id = p_ws;
  insert into public.subscriptions (workspace_id, plan_id, status)
  values (p_ws, p_plan, 'active')
  on conflict (workspace_id) do update set plan_id = excluded.plan_id, status = 'active';
  perform app.refresh_usage(p_ws);
  perform app.platform_log('workspace.plan_changed', p_ws,
    jsonb_build_object('from', coalesce(previous, 'free'), 'to', p_plan, 'note', nullif(p_note, '')));
end;
$$;

create or replace function public.platform_suspend(p_ws uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.platform_guard();
  if char_length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'VALIDATION: give a reason (up to 500 characters)' using errcode = '23514';
  end if;
  update public.workspaces set suspended_at = now(), suspended_reason = btrim(p_reason)
    where id = p_ws and deleted_at is null and suspended_at is null;
  if not found then
    raise exception 'VALIDATION: the workspace is already suspended or does not exist' using errcode = '23514';
  end if;
  perform app.platform_log('workspace.suspended', p_ws, jsonb_build_object('reason', btrim(p_reason)));
end;
$$;

create or replace function public.platform_unsuspend(p_ws uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.platform_guard();
  update public.workspaces set suspended_at = null, suspended_reason = null
    where id = p_ws and deleted_at is null and suspended_at is not null;
  if not found then
    raise exception 'VALIDATION: the workspace is not suspended' using errcode = '23514';
  end if;
  perform app.platform_log('workspace.unsuspended', p_ws, '{}');
end;
$$;

revoke all on function
  public.platform_access(), public.platform_overview(), public.platform_workspaces(text, int, int),
  public.platform_workspace(uuid), public.platform_users(text, int, int), public.platform_audit(int),
  public.platform_set_plan(uuid, text, text), public.platform_suspend(uuid, text), public.platform_unsuspend(uuid)
  from public, anon;
grant execute on function
  public.platform_access(), public.platform_overview(), public.platform_workspaces(text, int, int),
  public.platform_workspace(uuid), public.platform_users(text, int, int), public.platform_audit(int),
  public.platform_set_plan(uuid, text, text), public.platform_suspend(uuid, text), public.platform_unsuspend(uuid)
  to authenticated;
