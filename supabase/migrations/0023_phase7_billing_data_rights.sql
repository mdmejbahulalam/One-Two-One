-- 0023 · Phase 7: workspace export, workspace deletion with a 7-day grace period,
-- subscription updates from billing, and the purge that honours the grace period.

-- ---------------------------------------------------------------------------------
-- Data exports
-- ---------------------------------------------------------------------------------
create type public.export_status as enum ('queued', 'running', 'ready', 'failed', 'expired');

create table public.data_exports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  requested_by uuid references auth.users (id) on delete set null,
  status public.export_status not null default 'queued',
  storage_path text,
  size_bytes bigint,
  expires_at timestamptz,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.data_exports is 'Workspace export requests (ZIP built by the exports job, link valid 24h).';
create index data_exports_workspace_idx on public.data_exports (workspace_id, created_at desc);
create index data_exports_requested_by_idx on public.data_exports (requested_by);
create index data_exports_queue_idx on public.data_exports (status, created_at) where status in ('queued', 'running');
create trigger data_exports_updated_at before update on public.data_exports
  for each row execute function app.set_updated_at();

alter table public.data_exports enable row level security;
alter table public.data_exports force row level security;
-- Owners and admins see their workspace's exports; rows are written only by the RPC
-- below and the exports job (service role).
create policy data_exports_select_admin on public.data_exports for select to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));

/* Queue an export (owner/admin, AAL2 when MFA is enrolled). One open request at a time. */
create or replace function public.request_workspace_export(p_ws uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  id uuid;
begin
  if not app.has_role(p_ws, '{owner,admin}') then
    raise exception 'NOT_FOUND: workspace' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'MFA_REQUIRED: confirm with your authenticator app' using errcode = '42501';
  end if;
  select e.id into id from public.data_exports e
  where e.workspace_id = p_ws and e.status in ('queued', 'running');
  if id is not null then return id; end if;
  insert into public.data_exports (workspace_id, requested_by) values (p_ws, auth.uid())
  returning data_exports.id into id;
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id)
  values (p_ws, auth.uid(), 'member', 'workspace.export_requested', 'data_export', id);
  return id;
end;
$$;
revoke all on function public.request_workspace_export(uuid) from public, anon;
grant execute on function public.request_workspace_export(uuid) to authenticated;

/* Claim queued exports (or ones stuck running for 30 minutes), 3 attempts max. */
create or replace function app.claim_exports(p_limit int)
returns setof public.data_exports
language sql security definer set search_path = ''
as $$
  update public.data_exports e
  set status = 'running', attempts = e.attempts + 1
  where e.id in (
    select id from public.data_exports
    where attempts < 3
      and (status = 'queued' or (status = 'running' and updated_at < now() - interval '30 minutes'))
    order by created_at
    limit greatest(p_limit, 0)
    for update skip locked
  )
  returning e.*
$$;
revoke all on function app.claim_exports(int) from public;
grant execute on function app.claim_exports(int) to service_role;

create or replace function public.job_claim_exports(p_limit int)
returns setof public.data_exports
language sql set search_path = ''
as $$ select * from app.claim_exports(p_limit) $$;
revoke all on function public.job_claim_exports(int) from public, anon, authenticated;
grant execute on function public.job_claim_exports(int) to service_role;

-- ---------------------------------------------------------------------------------
-- Workspace deletion: owner only, type the workspace name, AAL2; 7-day grace period
-- during which the owner can cancel. The purge job hard-deletes afterwards.
-- ---------------------------------------------------------------------------------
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
  if (new.deletion_requested_at is distinct from old.deletion_requested_at
      and coalesce(current_setting('app.workspace_deletion', true), '') <> 'on')
     or new.deleted_at is distinct from old.deleted_at
     or new.custom_domain is distinct from old.custom_domain then
    raise exception 'FORBIDDEN: not allowed' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.request_workspace_deletion(p_ws uuid, p_confirm text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  ws public.workspaces;
begin
  select * into ws from public.workspaces where id = p_ws and deleted_at is null;
  if ws.id is null or not app.has_role(p_ws, '{owner}') then
    raise exception 'NOT_FOUND: workspace' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'MFA_REQUIRED: confirm with your authenticator app' using errcode = '42501';
  end if;
  if p_confirm is distinct from ws.name then
    raise exception 'VALIDATION: type the workspace name exactly to confirm' using errcode = '23514';
  end if;
  if ws.deletion_requested_at is not null then
    return ws.deletion_requested_at + interval '7 days';
  end if;
  perform set_config('app.workspace_deletion', 'on', true);
  update public.workspaces set deletion_requested_at = now() where id = p_ws;
  perform set_config('app.workspace_deletion', 'off', true);
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id)
  values (p_ws, auth.uid(), 'member', 'workspace.deletion_requested', 'workspace', p_ws);
  return now() + interval '7 days';
end;
$$;

create or replace function public.cancel_workspace_deletion(p_ws uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role(p_ws, '{owner}') then
    raise exception 'NOT_FOUND: workspace' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'MFA_REQUIRED: confirm with your authenticator app' using errcode = '42501';
  end if;
  perform set_config('app.workspace_deletion', 'on', true);
  update public.workspaces set deletion_requested_at = null
  where id = p_ws and deletion_requested_at is not null and deleted_at is null;
  perform set_config('app.workspace_deletion', 'off', true);
  if found then
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id)
    values (p_ws, auth.uid(), 'member', 'workspace.deletion_cancelled', 'workspace', p_ws);
  end if;
end;
$$;
revoke all on function public.request_workspace_deletion(uuid, text), public.cancel_workspace_deletion(uuid)
  from public, anon;
grant execute on function public.request_workspace_deletion(uuid, text), public.cancel_workspace_deletion(uuid)
  to authenticated;

/*
 * Purge: clients trashed 30+ days, workspaces whose deletion was requested 7+ days ago
 * (or soft-deleted by an operator), expired export archives, old outbox and job rows.
 * Returns the storage paths (files bucket) to remove; export archives are expired here.
 */
create or replace function app.purge_deleted(p_limit int default 100)
returns table (storage_path text)
language plpgsql security definer set search_path = ''
as $$
declare
  gone_clients uuid[];
  gone_workspaces uuid[];
begin
  select coalesce(array_agg(id), '{}') into gone_clients from (
    select id from public.clients where deleted_at < now() - interval '30 days' limit p_limit) c;
  select coalesce(array_agg(id), '{}') into gone_workspaces from (
    select id from public.workspaces
    where deletion_requested_at < now() - interval '7 days' or deleted_at < now() - interval '7 days'
    limit p_limit) w;
  return query
    select f.storage_path from public.files f
    where f.client_id = any (gone_clients) or f.workspace_id = any (gone_workspaces)
    union all
    select e.storage_path from public.data_exports e
    where e.storage_path is not null
      and (e.workspace_id = any (gone_workspaces) or (e.status = 'ready' and e.expires_at < now()));
  update public.data_exports set status = 'expired', storage_path = null
  where status = 'ready' and expires_at < now();
  -- Append-only rows block cascades; the purge is their one sanctioned exception (0013).
  perform set_config('app.allow_purge', 'on', true);
  delete from public.clients where id = any (gone_clients);
  delete from public.workspaces where id = any (gone_workspaces);
  perform set_config('app.allow_purge', 'off', true);
  delete from public.email_outbox where status = 'sent' and sent_at < now() - interval '30 days';
  delete from public.jobs_runs where started_at < now() - interval '90 days';
end;
$$;
revoke all on function app.purge_deleted(int) from public;
grant execute on function app.purge_deleted(int) to service_role;

-- ---------------------------------------------------------------------------------
-- Billing: the Stripe webhook (service role) sets the workspace's plan. Downgrades never
-- delete data; the plan-limit triggers only block new creates.
-- ---------------------------------------------------------------------------------
create or replace function public.job_apply_subscription(
  p_ws uuid, p_plan text, p_status public.subscription_status, p_period_end timestamptz default null,
  p_customer text default null, p_subscription text default null)
returns void
language sql set search_path = ''
as $$
  insert into public.subscriptions (workspace_id, plan_id, status, current_period_end,
    external_customer_id, external_subscription_id)
  values (p_ws, p_plan, p_status, p_period_end, p_customer, p_subscription)
  on conflict (workspace_id) do update
  set plan_id = excluded.plan_id, status = excluded.status,
      current_period_end = excluded.current_period_end,
      external_customer_id = coalesce(excluded.external_customer_id, subscriptions.external_customer_id),
      external_subscription_id = coalesce(excluded.external_subscription_id, subscriptions.external_subscription_id)
$$;
revoke all on function public.job_apply_subscription(uuid, text, public.subscription_status, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.job_apply_subscription(uuid, text, public.subscription_status, timestamptz, text, text)
  to service_role;

/* Audit plan changes made by billing or the admin script. */
create or replace function app.audit_subscription()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.plan_id is not distinct from old.plan_id
     and new.status is not distinct from old.status then
    return null;
  end if;
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, before, after)
  values (new.workspace_id, auth.uid(), case when auth.uid() is null then 'system' else 'member' end::public.actor_kind,
    'billing.plan_changed', 'subscription', new.id,
    case when tg_op = 'UPDATE' then jsonb_build_object('plan', old.plan_id, 'status', old.status) end,
    jsonb_build_object('plan', new.plan_id, 'status', new.status));
  return null;
end;
$$;
create trigger subscriptions_audit after update on public.subscriptions
  for each row execute function app.audit_subscription();
