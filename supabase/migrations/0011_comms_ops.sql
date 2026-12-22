-- 0011 · Comms (notifications, preferences, email outbox) and Ops (audit log,
-- fallback rate limiter, job runs).

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_.]+$'),
  title text not null check (char_length(title) between 1 and 300),
  body text check (body is null or char_length(body) <= 2000),
  link_path text check (link_path is null or link_path ~ '^/'),
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.notifications is 'In-app notifications per user (Realtime filtered by user_id). Created by server code only.';
create index notifications_workspace_id_idx on public.notifications (workspace_id);
create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event text not null check (event ~ '^[a-z_.]+$'),
  channel public.notification_channel not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id, event)
);
comment on table public.notification_preferences is 'Event × channel matrix per user (in_app / email / off).';
create index notification_preferences_user_id_idx on public.notification_preferences (user_id);

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  to_email extensions.citext not null,
  subject text not null check (char_length(subject) <= 500),
  html text not null,
  text text not null,
  tag text,
  idempotency_key text not null unique,
  status public.email_status not null default 'queued',
  attempts int not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.email_outbox is 'Queued emails sent by the email-outbox cron worker. Service role only (no policies).';
create index email_outbox_workspace_id_idx on public.email_outbox (workspace_id);
create index email_outbox_queue_idx on public.email_outbox (next_attempt_at) where status in ('queued', 'failed');

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade, -- null for account-level events (sign-in)
  actor_id uuid references auth.users (id) on delete set null,
  actor_kind public.actor_kind not null,
  action text not null check (action ~ '^[a-z_]+\.[a-z_.]+$'),
  entity_type text,
  entity_id uuid,
  ip inet,
  user_agent text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.audit_logs is 'Append-only security audit trail. Readable by owner/admin; written by server code.';
create index audit_logs_workspace_created_idx on public.audit_logs (workspace_id, created_at desc);
create index audit_logs_actor_id_idx on public.audit_logs (actor_id);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

create table public.rate_limit_hits (
  id uuid primary key default gen_random_uuid(),
  key text not null check (char_length(key) <= 300),
  hit_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.rate_limit_hits is 'Fallback (Postgres) rate limiter: one row per hit, pruned by the purge job. Not tenant data.';
create index rate_limit_hits_key_time_idx on public.rate_limit_hits (key, hit_at desc);

create table public.jobs_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null check (job ~ '^[a-z-]+$'),
  status public.job_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  processed int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.jobs_runs is 'One row per cron job run (idempotency, observability). Not tenant data.';
create index jobs_runs_job_started_idx on public.jobs_runs (job, started_at desc);

create trigger notifications_updated_at before update on public.notifications
  for each row execute function app.set_updated_at();
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function app.set_updated_at();
create trigger email_outbox_updated_at before update on public.email_outbox
  for each row execute function app.set_updated_at();
create trigger jobs_runs_updated_at before update on public.jobs_runs
  for each row execute function app.set_updated_at();

/* Notifications: users may only flip read_at; everything else is server-written. */
create or replace function app.guard_notification_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and (
    new.user_id, new.workspace_id, new.kind, new.title, new.body, new.link_path, new.entity_type, new.entity_id
  ) is distinct from (
    old.user_id, old.workspace_id, old.kind, old.title, old.body, old.link_path, old.entity_type, old.entity_id
  ) then
    raise exception 'FORBIDDEN: only read state can change' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger notifications_guard before update on public.notifications
  for each row execute function app.guard_notification_update();

alter table public.notifications enable row level security;
alter table public.notifications force row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_preferences force row level security;
alter table public.email_outbox enable row level security;
alter table public.email_outbox force row level security;
alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;
alter table public.rate_limit_hits enable row level security;
alter table public.rate_limit_hits force row level security;
alter table public.jobs_runs enable row level security;
alter table public.jobs_runs force row level security;

-- notifications: your own only (team or portal user).
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- preferences: your own, in a workspace you belong to (team or portal).
create policy notification_preferences_own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (app.is_member(workspace_id) or app.is_portal_user_in_workspace(workspace_id))
  );

-- audit log: owner/admin read; written only by server code (definer RPC / service role).
create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using (workspace_id is not null and app.has_role(workspace_id, '{owner,admin}'));

-- email_outbox, rate_limit_hits, jobs_runs: no policies → service role / definer functions only.
