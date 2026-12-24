-- 0027 · Phase 10: account warnings (late payment, slow replies, scope creep).
-- Warnings are computed on read from existing rows by a SECURITY INVOKER function, so RLS
-- decides what each caller sees (members never see invoice warnings, portal users nothing).
-- Thresholds live per workspace; a member can snooze one warning for a week.

create table public.warning_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  -- Each threshold null = that warning is off.
  late_payment_days int default 7 check (late_payment_days between 0 and 365),
  client_reply_days int default 5 check (client_reply_days between 1 and 365),
  team_reply_days int default 2 check (team_reply_days between 1 and 365),
  scope_requests int default 3 check (scope_requests between 1 and 100),
  scope_budget_pct int default 90 check (scope_budget_pct between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.warning_settings is 'Per-workspace warning thresholds; a missing row means the defaults.';
create trigger warning_settings_updated_at before update on public.warning_settings
  for each row execute function app.set_updated_at();
alter table public.warning_settings enable row level security;
alter table public.warning_settings force row level security;
create policy warning_settings_select on public.warning_settings for select to authenticated
  using (app.is_member(workspace_id));
create policy warning_settings_admin on public.warning_settings for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

create table public.warning_dismissals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('late_payment', 'client_slow_deliverable', 'client_slow_change',
                                     'team_slow_reply', 'scope_requests', 'scope_budget')),
  subject_id uuid not null,
  dismissed_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  until timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, kind, subject_id),
  check (until <= created_at + interval '90 days')
);
comment on table public.warning_dismissals is 'A warning snoozed by a teammate until a time; shared by the whole team.';
create index warning_dismissals_client_id_idx on public.warning_dismissals (client_id);
create index warning_dismissals_dismissed_by_idx on public.warning_dismissals (dismissed_by);
create trigger warning_dismissals_updated_at before update on public.warning_dismissals
  for each row execute function app.set_updated_at();
alter table public.warning_dismissals enable row level security;
alter table public.warning_dismissals force row level security;
create policy warning_dismissals_select on public.warning_dismissals for select to authenticated
  using (app.can_access_client(client_id));
create policy warning_dismissals_insert on public.warning_dismissals for insert to authenticated
  with check (app.can_access_client(client_id) and workspace_id = app.client_workspace(client_id)
              and dismissed_by = auth.uid());
create policy warning_dismissals_update on public.warning_dismissals for update to authenticated
  using (app.can_access_client(client_id))
  with check (app.can_access_client(client_id) and workspace_id = app.client_workspace(client_id)
              and dismissed_by = auth.uid());
create policy warning_dismissals_delete on public.warning_dismissals for delete to authenticated
  using (app.can_access_client(client_id));

/*
 * Every open warning the caller may see in a workspace (optionally one client), newest
 * problem first. Severity is 'danger' once a warning is twice its threshold.
 * link_path is relative to /app/<slug>.
 */
create or replace function public.client_warnings(p_ws uuid, p_client uuid default null)
returns table (
  kind text, severity text, client_id uuid, client_name text, subject_id uuid,
  title text, detail text, link_path text, since timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  with s as (
    -- No row: defaults. A row with a null threshold: that warning is off.
    select case when ws.workspace_id is null then 7 else ws.late_payment_days end as late_payment_days,
           case when ws.workspace_id is null then 5 else ws.client_reply_days end as client_reply_days,
           case when ws.workspace_id is null then 2 else ws.team_reply_days end as team_reply_days,
           case when ws.workspace_id is null then 3 else ws.scope_requests end as scope_requests,
           case when ws.workspace_id is null then 90 else ws.scope_budget_pct end as scope_budget_pct
    from (select 1) one
    left join public.warning_settings ws on ws.workspace_id = p_ws
  ),
  cl as (
    select c.id, c.name from public.clients c
    where c.workspace_id = p_ws and c.deleted_at is null and (p_client is null or c.id = p_client)
      and app.is_member(p_ws) -- portal users can read some of these rows, but warnings are for the team
  ),
  w as (
    -- Late payment: unpaid invoices past due by the threshold.
    select 'late_payment'::text as kind,
           case when current_date - i.due_date >= 2 * greatest(s.late_payment_days, 1) then 'danger' else 'warning' end as severity,
           i.client_id, i.id as subject_id,
           format('%s is %s days overdue', i.number, current_date - i.due_date) as title,
           format('%s %s unpaid', to_char((i.total_minor - i.amount_paid_minor) / 100.0, 'FM999999999990.00'), i.currency) as detail,
           '/invoices/' || i.id as link_path, i.due_date::timestamptz as since
    from public.invoices i, s
    where s.late_payment_days is not null and i.workspace_id = p_ws and i.status in ('sent', 'partial', 'overdue')
      and i.due_date < current_date - s.late_payment_days
    union all
    -- Client slow to review a shared deliverable.
    select 'client_slow_deliverable',
           case when d.shared_at < now() - make_interval(days => 2 * s.client_reply_days) then 'danger' else 'warning' end,
           d.client_id, d.id,
           format('Waiting on the client to review "%s"', d.title),
           format('Shared %s days ago', extract(day from now() - d.shared_at)::int),
           '/projects/' || d.project_id || '?view=deliverables', d.shared_at
    from public.deliverables d, s
    where s.client_reply_days is not null and d.workspace_id = p_ws and d.status = 'shared'
      and d.shared_at < now() - make_interval(days => s.client_reply_days)
    union all
    -- Client slow to decide a change request the team raised.
    select 'client_slow_change',
           case when cr.created_at < now() - make_interval(days => 2 * s.client_reply_days) then 'danger' else 'warning' end,
           cr.client_id, cr.id,
           format('Waiting on the client to decide %s', cr.number),
           format('"%s", open %s days', cr.title, extract(day from now() - cr.created_at)::int),
           '/clients/' || cr.client_id || '/changes', cr.created_at
    from public.change_requests cr, s
    where s.client_reply_days is not null and cr.workspace_id = p_ws and cr.status = 'open'
      and cr.requested_by_kind = 'team' and cr.created_at < now() - make_interval(days => s.client_reply_days)
    union all
    -- Team slow to answer: the latest client-visible message is from the client.
    select 'team_slow_reply',
           case when m.created_at < now() - make_interval(days => 2 * s.team_reply_days) then 'danger' else 'warning' end,
           m.client_id, m.id,
           'The client is waiting for a reply',
           format('Last message from the client %s days ago', extract(day from now() - m.created_at)::int),
           '/clients/' || m.client_id || '/messages', m.created_at
    from (
      select distinct on (x.client_id) x.*
      from public.messages x
      where x.workspace_id = p_ws and x.visibility = 'client'
      order by x.client_id, x.created_at desc
    ) m, s
    where s.team_reply_days is not null and m.author_kind = 'client'
      and m.created_at < now() - make_interval(days => s.team_reply_days)
    union all
    -- Scope creep: many change requests on one project in 30 days.
    select 'scope_requests',
           case when count(*) >= 2 * s.scope_requests then 'danger' else 'warning' end,
           p.client_id, p.id,
           format('%s change requests on %s in 30 days', count(*), p.name),
           'Scope is moving; consider re-baselining the project',
           '/clients/' || p.client_id || '/changes', max(cr.created_at)
    from public.change_requests cr
    join public.projects p on p.id = cr.project_id and p.deleted_at is null, s
    where s.scope_requests is not null and cr.workspace_id = p_ws and cr.status <> 'withdrawn'
      and cr.created_at > now() - interval '30 days'
    group by p.id, p.client_id, p.name, s.scope_requests
    having count(*) >= s.scope_requests
    union all
    -- Scope creep: tracked billable time worth most of the budget.
    select 'scope_budget',
           case when sum(e.minutes) * p.hourly_rate_minor / 60.0 >= p.budget_minor then 'danger' else 'warning' end,
           p.client_id, p.id,
           format('%s has used %s%% of its budget in tracked time', p.name,
                  round(100 * sum(e.minutes) * p.hourly_rate_minor / 60.0 / p.budget_minor)),
           format('%s h tracked', to_char(round(sum(e.minutes) / 60.0, 1), 'FM999990.0')),
           '/projects/' || p.id || '?view=time', max(e.created_at)
    from public.projects p
    join public.time_entries e on e.project_id = p.id and e.billable and e.minutes is not null, s
    where s.scope_budget_pct is not null and p.workspace_id = p_ws and p.deleted_at is null
      and p.budget_minor > 0 and p.hourly_rate_minor is not null
    group by p.id, p.client_id, p.name, p.hourly_rate_minor, p.budget_minor, s.scope_budget_pct
    having sum(e.minutes) * p.hourly_rate_minor / 60.0 >= p.budget_minor * s.scope_budget_pct / 100.0
  )
  select w.kind, w.severity, w.client_id, cl.name, w.subject_id, w.title, w.detail, w.link_path, w.since
  from w
  join cl on cl.id = w.client_id
  where not exists (
    select 1 from public.warning_dismissals wd
    where wd.workspace_id = p_ws and wd.kind = w.kind and wd.subject_id = w.subject_id and wd.until > now()
  )
  order by (w.severity = 'danger') desc, w.since
$$;
revoke all on function public.client_warnings(uuid, uuid) from public, anon;
grant execute on function public.client_warnings(uuid, uuid) to authenticated;
