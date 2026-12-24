-- 0028 · Phase 11: client reports.
-- A report is a frozen snapshot of one client's period (work done, approvals, scope, time,
-- money, what is next) plus the team's own summary. Owners/admins generate, edit and send;
-- team members with access read; the client's portal users read sent reports only.

alter table public.clients add column monthly_reports boolean not null default false;
comment on column public.clients.monthly_reports is 'Draft last month''s report on the 1st (job_draft_monthly_reports).';

/* Members may edit clients they are assigned to, but only owners/admins switch reports on. */
create or replace function app.guard_monthly_reports()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.monthly_reports is distinct from old.monthly_reports and current_user = 'authenticated'
     and not app.has_role(new.workspace_id, '{owner,admin}') then
    raise exception 'FORBIDDEN: only owners and admins can change monthly reports' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger clients_guard_monthly_reports before update of monthly_reports on public.clients
  for each row execute function app.guard_monthly_reports();

create type public.report_status as enum ('draft', 'sent');

create table public.client_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  title text not null check (char_length(title) between 1 and 200),
  summary text not null default '' check (char_length(summary) <= 20000),
  data jsonb not null default '{}',
  status public.report_status not null default 'draft',
  sent_at timestamptz,
  sent_by uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null, -- null: drafted by the monthly job
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, period_start, period_end),
  check (period_end >= period_start and period_end - period_start <= 366),
  check ((status = 'sent') = (sent_at is not null))
);
comment on table public.client_reports is 'Periodic client report: frozen data snapshot + team summary. Sent reports are immutable.';
create index client_reports_workspace_idx on public.client_reports (workspace_id, period_end desc);
create index client_reports_sent_by_idx on public.client_reports (sent_by);
create index client_reports_created_by_idx on public.client_reports (created_by);
create trigger client_reports_updated_at before update on public.client_reports
  for each row execute function app.set_updated_at();

/*
 * Direct updates (owner/admin) may change only title and summary, and only on drafts.
 * Data, period and status change only inside generate_report/send_report, which set
 * app.report_write for the transaction.
 */
create or replace function app.guard_client_report()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if coalesce(current_setting('app.report_write', true), 'off') = 'on' then
    return new;
  end if;
  if old.status = 'sent' then
    raise exception 'VALIDATION: a sent report cannot be changed' using errcode = '23514';
  end if;
  if new.workspace_id is distinct from old.workspace_id or new.client_id is distinct from old.client_id
     or new.period_start is distinct from old.period_start or new.period_end is distinct from old.period_end
     or new.data is distinct from old.data or new.status is distinct from old.status
     or new.sent_at is distinct from old.sent_at or new.sent_by is distinct from old.sent_by
     or new.created_by is distinct from old.created_by or new.generated_at is distinct from old.generated_at then
    raise exception 'VALIDATION: only the title and summary can be edited' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger client_reports_guard before update on public.client_reports
  for each row execute function app.guard_client_report();

alter table public.client_reports enable row level security;
alter table public.client_reports force row level security;
create policy client_reports_select on public.client_reports for select to authenticated
  using (app.can_access_client(client_id)
         or (status = 'sent' and app.is_portal_user_for(client_id)));
-- No insert policy: reports are created only by generate_report / the monthly job.
create policy client_reports_update on public.client_reports for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and status = 'draft')
  with check (app.has_role(workspace_id, '{owner,admin}') and status = 'draft');
create policy client_reports_delete on public.client_reports for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and status = 'draft');

/*
 * The period's snapshot for one client. Dates are in the workspace time zone. Lists are
 * capped; counts are not. Only client-visible tasks are listed (internal titles never reach
 * the client), but every completed task is counted.
 */
create or replace function app.report_data(p_client uuid, p_start date, p_end date)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with c as (
    select cl.id, cl.workspace_id, coalesce(w.timezone, 'UTC') as tz
    from public.clients cl join public.workspaces w on w.id = cl.workspace_id
    where cl.id = p_client
  )
  select jsonb_build_object(
    'tasks_done', (
      select jsonb_build_object(
        'count', count(*),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('title', x.title, 'project', x.project, 'date', x.d) order by x.d, x.title)
          from (
            select t.title, p.name as project, (t.completed_at at time zone c.tz)::date as d
            from public.tasks t join public.projects p on p.id = t.project_id
            where t.client_id = c.id and t.status = 'done' and t.visibility = 'client'
              and (t.completed_at at time zone c.tz)::date between p_start and p_end
            order by t.completed_at limit 50
          ) x), '[]'))
      from public.tasks t
      where t.client_id = c.id and t.status = 'done'
        and (t.completed_at at time zone c.tz)::date between p_start and p_end),
    'deliverables', jsonb_build_object(
      'shared', (select count(*) from public.deliverables d
                 where d.client_id = c.id and (d.shared_at at time zone c.tz)::date between p_start and p_end),
      'approved', coalesce((
        select jsonb_agg(jsonb_build_object('title', x.title, 'date', x.d) order by x.d, x.title)
        from (
          select d.title, (a.created_at at time zone c.tz)::date as d
          from public.approvals a join public.deliverables d on d.id = a.deliverable_id
          where a.client_id = c.id and a.subject_type = 'deliverable' and a.decision = 'approved'
            and (a.created_at at time zone c.tz)::date between p_start and p_end
          order by a.created_at limit 50
        ) x), '[]')),
    'change_requests', jsonb_build_object(
      'opened', (select count(*) from public.change_requests cr
                 where cr.client_id = c.id and (cr.created_at at time zone c.tz)::date between p_start and p_end),
      'approved', (select count(*) from public.change_requests cr
                   where cr.client_id = c.id and cr.status = 'approved'
                     and (cr.decided_at at time zone c.tz)::date between p_start and p_end),
      'rejected', (select count(*) from public.change_requests cr
                   where cr.client_id = c.id and cr.status = 'rejected'
                     and (cr.decided_at at time zone c.tz)::date between p_start and p_end)),
    'time', jsonb_build_object(
      'minutes', (select coalesce(sum(e.minutes), 0) from public.time_entries e
                  where e.client_id = c.id and e.minutes is not null and e.entry_date between p_start and p_end),
      'projects', coalesce((
        select jsonb_agg(jsonb_build_object('project', x.name, 'minutes', x.m) order by x.m desc, x.name)
        from (
          select p.name, sum(e.minutes) as m
          from public.time_entries e join public.projects p on p.id = e.project_id
          where e.client_id = c.id and e.minutes is not null and e.entry_date between p_start and p_end
          group by p.id, p.name
        ) x), '[]')),
    'invoices', jsonb_build_object(
      'issued', coalesce((
        select jsonb_agg(jsonb_build_object('number', i.number, 'date', i.issue_date, 'total_minor', i.total_minor,
                                            'currency', i.currency, 'status', i.status) order by i.issue_date, i.number)
        from public.invoices i
        where i.client_id = c.id and i.status <> 'draft' and i.status <> 'void'
          and i.issue_date between p_start and p_end), '[]'),
      'paid', coalesce((
        select jsonb_agg(jsonb_build_object('currency', x.currency, 'amount_minor', x.amount) order by x.currency)
        from (
          select py.currency, sum(py.amount_minor) as amount
          from public.payments py
          where py.client_id = c.id and (py.paid_at at time zone c.tz)::date between p_start and p_end
          group by py.currency
        ) x), '[]')),
    'upcoming', coalesce((
      select jsonb_agg(jsonb_build_object('title', x.title, 'project', x.name, 'due', x.due_date) order by x.due_date, x.title)
      from (
        select t.title, p.name, t.due_date
        from public.tasks t join public.projects p on p.id = t.project_id and p.deleted_at is null
        where t.client_id = c.id and t.visibility = 'client' and t.status <> 'done'
          and t.due_date > p_end and t.due_date <= p_end + 30
        order by t.due_date limit 20
      ) x), '[]')
  )
  from c
$$;
revoke all on function app.report_data(uuid, date, date) from public;

/* "March 2026" for a whole calendar month, else "1 Mar 2026 – 15 Mar 2026". */
create or replace function app.report_title(p_start date, p_end date)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_start = date_trunc('month', p_start)::date
     and p_end = (date_trunc('month', p_start) + interval '1 month - 1 day')::date
      then 'Report for ' || to_char(p_start, 'FMMonth YYYY')
    else 'Report for ' || to_char(p_start, 'FMDD Mon YYYY') || ' – ' || to_char(p_end, 'FMDD Mon YYYY')
  end
$$;

/*
 * Create the client's report for a period, or refresh the data of the existing draft.
 * Owner/admin only (reports include invoices and payments); AAL2 when MFA is enrolled.
 */
create or replace function public.generate_report(p_client uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  cl public.clients;
  r public.client_reports;
begin
  select * into cl from public.clients where id = p_client and deleted_at is null;
  if cl.id is null or not app.has_role(cl.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: client' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'FORBIDDEN: verify your second factor first' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 366 then
    raise exception 'VALIDATION: pick a period of one day to one year' using errcode = '23514';
  end if;
  if p_start > app.ws_today(cl.workspace_id) then
    raise exception 'VALIDATION: the period cannot start in the future' using errcode = '23514';
  end if;
  select * into r from public.client_reports
    where client_id = cl.id and period_start = p_start and period_end = p_end;
  if r.id is not null and r.status = 'sent' then
    raise exception 'VALIDATION: this period''s report has already been sent' using errcode = '23514';
  end if;
  perform set_config('app.report_write', 'on', true);
  if r.id is null then
    insert into public.client_reports (workspace_id, client_id, period_start, period_end, title, data, created_by)
    values (cl.workspace_id, cl.id, p_start, p_end, app.report_title(p_start, p_end),
            app.report_data(cl.id, p_start, p_end), auth.uid())
    returning * into r;
  else
    update public.client_reports set data = app.report_data(cl.id, p_start, p_end), generated_at = now()
    where id = r.id returning * into r;
  end if;
  perform set_config('app.report_write', 'off', true);
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (cl.workspace_id, auth.uid(), 'member', 'report.generated', 'client_report', r.id,
          jsonb_build_object('client_id', cl.id, 'period_start', p_start, 'period_end', p_end));
  return r.id;
end;
$$;

/* Freeze a draft and tell the client's portal users. */
create or replace function public.send_report(p_report uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.client_reports;
  slug text;
begin
  select * into r from public.client_reports where id = p_report;
  if r.id is null or not app.has_role(r.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: report' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'FORBIDDEN: verify your second factor first' using errcode = '42501';
  end if;
  if r.status = 'sent' then
    raise exception 'VALIDATION: this report has already been sent' using errcode = '23514';
  end if;
  if exists (select 1 from public.clients where id = r.client_id and deleted_at is not null) then
    raise exception 'NOT_FOUND: client' using errcode = 'P0002';
  end if;
  perform set_config('app.report_write', 'on', true);
  update public.client_reports set status = 'sent', sent_at = now(), sent_by = auth.uid() where id = r.id;
  perform set_config('app.report_write', 'off', true);
  select w.slug into slug from public.workspaces w where w.id = r.workspace_id;
  perform app.notify(r.workspace_id, app.client_portal_users(r.client_id), 'report.sent',
    'New report: ' || r.title, null, '/portal/' || slug || '/reports/' || r.id, 'client_report', r.id);
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (r.workspace_id, auth.uid(), 'member', 'report.sent', 'client_report', r.id,
          jsonb_build_object('client_id', r.client_id));
end;
$$;

revoke all on function public.generate_report(uuid, date, date), public.send_report(uuid) from public, anon;
grant execute on function public.generate_report(uuid, date, date), public.send_report(uuid) to authenticated;

/*
 * Daily job: for every opted-in client, draft last month's report (in the workspace time
 * zone) if it does not exist yet, and tell owners/admins. Idempotent; safe to run daily.
 */
create or replace function app.draft_monthly_reports()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  cl record;
  s date;
  e date;
  rid uuid;
  slug text;
  n int := 0;
begin
  perform set_config('app.report_write', 'on', true);
  for cl in
    select c.id, c.workspace_id, c.name from public.clients c
    where c.monthly_reports and c.deleted_at is null
  loop
    e := date_trunc('month', app.ws_today(cl.workspace_id))::date - 1;
    s := date_trunc('month', e)::date;
    insert into public.client_reports (workspace_id, client_id, period_start, period_end, title, data)
    values (cl.workspace_id, cl.id, s, e, app.report_title(s, e), app.report_data(cl.id, s, e))
    on conflict (client_id, period_start, period_end) do nothing
    returning id into rid;
    continue when rid is null;
    n := n + 1;
    select w.slug into slug from public.workspaces w where w.id = cl.workspace_id;
    perform app.notify(cl.workspace_id, app.workspace_admins(cl.workspace_id), 'report.drafted',
      cl.name || ': ' || app.report_title(s, e) || ' is ready to review', null,
      '/app/' || slug || '/clients/' || cl.id || '/reports/' || rid, 'client_report', rid,
      'report.drafted:' || rid);
  end loop;
  perform set_config('app.report_write', 'off', true);
  return n;
end;
$$;
revoke all on function app.draft_monthly_reports() from public;

create or replace function public.job_draft_monthly_reports()
returns int
language sql set search_path = ''
as $$ select app.draft_monthly_reports() $$;
revoke all on function public.job_draft_monthly_reports() from public, anon, authenticated;
grant execute on function public.job_draft_monthly_reports() to service_role;
grant execute on function app.draft_monthly_reports() to service_role;
