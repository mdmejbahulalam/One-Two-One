-- 0025 · Phase 8: time tracking (timers and manual entries), project billable rate,
-- member cost rates, and a per-project time and profit summary.

-- ---------------------------------------------------------------------------------
-- Rates
-- ---------------------------------------------------------------------------------
alter table public.projects
  add column hourly_rate_minor bigint check (hourly_rate_minor is null or hourly_rate_minor >= 0);
comment on column public.projects.hourly_rate_minor is 'Billable rate per hour, in the project currency (minor units).';

create table public.member_rates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  cost_rate_minor bigint not null check (cost_rate_minor >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
comment on table public.member_rates is 'Internal hourly cost per member (owner/admin only), for project margins.';
create index member_rates_user_id_idx on public.member_rates (user_id);
create trigger member_rates_updated_at before update on public.member_rates
  for each row execute function app.set_updated_at();
alter table public.member_rates enable row level security;
alter table public.member_rates force row level security;
create policy member_rates_admin on public.member_rates for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (
    app.has_role(workspace_id, '{owner,admin}')
    and exists (select 1 from public.memberships m
                where m.workspace_id = member_rates.workspace_id and m.user_id = member_rates.user_id)
  );

-- ---------------------------------------------------------------------------------
-- Time entries
-- ---------------------------------------------------------------------------------
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null default current_date,
  started_at timestamptz,
  ended_at timestamptz,
  minutes int check (minutes is null or minutes between 1 and 1440),
  note text check (note is null or char_length(note) <= 2000),
  billable boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A running timer has a start and no minutes yet; everything else has minutes.
  constraint time_entries_shape check (
    (ended_at is null and started_at is not null and minutes is null)
    or (minutes is not null and (ended_at is null or started_at is null or ended_at >= started_at))
  )
);
comment on table public.time_entries is 'Time logged by team members against projects/tasks. Never visible in the portal.';
create unique index time_entries_one_running_idx on public.time_entries (user_id)
  where ended_at is null and started_at is not null and minutes is null;
create index time_entries_user_date_idx on public.time_entries (workspace_id, user_id, entry_date);
create index time_entries_project_idx on public.time_entries (project_id, entry_date);
create index time_entries_task_idx on public.time_entries (task_id);
create index time_entries_client_idx on public.time_entries (client_id);
create index time_entries_user_id_idx on public.time_entries (user_id);
create trigger time_entries_updated_at before update on public.time_entries
  for each row execute function app.set_updated_at();

/* Client and project always come from the task (or the project); the owner never changes. */
create or replace function app.time_entry_consistency()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p record;
begin
  if new.task_id is not null then
    select t.workspace_id, t.client_id, t.project_id into p from public.tasks t where t.id = new.task_id;
    if p.project_id is null then
      raise exception 'NOT_FOUND: task' using errcode = 'P0002';
    end if;
    new.project_id := p.project_id;
  end if;
  select pr.workspace_id, pr.client_id into p from public.projects pr
  where pr.id = new.project_id and pr.deleted_at is null;
  new.workspace_id := coalesce(new.workspace_id, p.workspace_id);
  if p.workspace_id is null or p.workspace_id <> new.workspace_id then
    raise exception 'NOT_FOUND: project' using errcode = 'P0002';
  end if;
  new.client_id := p.client_id;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'FORBIDDEN: entries keep their author' using errcode = '42501';
  end if;
  if not exists (select 1 from public.memberships m
                 where m.workspace_id = new.workspace_id and m.user_id = new.user_id) then
    raise exception 'FORBIDDEN: not a team member' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger time_entries_consistency before insert or update on public.time_entries
  for each row execute function app.time_entry_consistency();

alter table public.time_entries enable row level security;
alter table public.time_entries force row level security;
create policy time_entries_select_team on public.time_entries for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy time_entries_insert_own on public.time_entries for insert to authenticated
  with check (user_id = auth.uid() and app.is_member(workspace_id) and app.can_access_client(client_id));
create policy time_entries_update_own_or_admin on public.time_entries for update to authenticated
  using (app.can_access_client(client_id)
         and (user_id = auth.uid() or app.has_role(workspace_id, '{owner,admin}')))
  with check (app.can_access_client(client_id)
              and (user_id = auth.uid() or app.has_role(workspace_id, '{owner,admin}')));
create policy time_entries_delete_own_or_admin on public.time_entries for delete to authenticated
  using (app.can_access_client(client_id)
         and (user_id = auth.uid() or app.has_role(workspace_id, '{owner,admin}')));

-- ---------------------------------------------------------------------------------
-- Timer RPCs (invoker rights: RLS applies)
-- ---------------------------------------------------------------------------------
/* Stops the caller's running timer, if any; returns its id. Under a minute rounds up to 1. */
create or replace function public.stop_timer()
returns uuid
language plpgsql set search_path = ''
as $$
declare
  id uuid;
begin
  update public.time_entries e
  set ended_at = greatest(now(), e.started_at),
      minutes = least(1440, greatest(1, ceil(extract(epoch from (now() - e.started_at)) / 60)::int))
  where e.user_id = auth.uid() and e.ended_at is null and e.minutes is null
  returning e.id into id;
  return id;
end;
$$;

/* Starts a timer on a task the caller can see, stopping any other running timer first. */
create or replace function public.start_timer(p_task uuid)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  t record;
  id uuid;
begin
  select tk.workspace_id, tk.project_id into t from public.tasks tk where tk.id = p_task;
  if t.workspace_id is null then
    raise exception 'NOT_FOUND: task' using errcode = 'P0002';
  end if;
  perform public.stop_timer();
  insert into public.time_entries (workspace_id, client_id, project_id, task_id, user_id, started_at, entry_date)
  select t.workspace_id, p.client_id, t.project_id, p_task, auth.uid(), now(),
         (now() at time zone w.timezone)::date
  from public.projects p join public.workspaces w on w.id = p.workspace_id
  where p.id = t.project_id
  returning time_entries.id into id;
  return id;
end;
$$;
revoke all on function public.start_timer(uuid), public.stop_timer() from public, anon;
grant execute on function public.start_timer(uuid), public.stop_timer() to authenticated;

-- ---------------------------------------------------------------------------------
-- Project summary: per task logged vs estimate; billable value; cost and margin for
-- owner/admin only (cost rates never leave this function for other roles).
-- ---------------------------------------------------------------------------------
create or replace function public.project_time_summary(p_project uuid)
returns table (
  task_id uuid, task_title text, estimate_minutes int, logged_minutes bigint,
  billable_minutes bigint, cost_minor bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  pr record;
  admin boolean;
begin
  select p.workspace_id, p.client_id into pr from public.projects p
  where p.id = p_project and p.deleted_at is null;
  if pr.workspace_id is null or not app.is_member(pr.workspace_id)
     or not app.can_access_client(pr.client_id) then
    raise exception 'NOT_FOUND: project' using errcode = 'P0002';
  end if;
  admin := app.has_role(pr.workspace_id, '{owner,admin}');
  return query
    with rows as (
      select e.task_id, e.minutes, e.billable, e.user_id from public.time_entries e
      where e.project_id = p_project and e.minutes is not null
    )
    select t.id, t.title, t.estimate_minutes,
           coalesce(sum(r.minutes), 0)::bigint,
           coalesce(sum(r.minutes) filter (where r.billable), 0)::bigint,
           case when admin then coalesce(sum(r.minutes * coalesce(mr.cost_rate_minor, 0) / 60), 0)::bigint end
    from public.tasks t
    left join rows r on r.task_id = t.id
    left join public.member_rates mr on mr.workspace_id = pr.workspace_id and mr.user_id = r.user_id
    where t.project_id = p_project
    group by t.id, t.title, t.estimate_minutes, t.position
    union all
    select null, null, null,
           coalesce(sum(r.minutes), 0)::bigint,
           coalesce(sum(r.minutes) filter (where r.billable), 0)::bigint,
           case when admin then coalesce(sum(r.minutes * coalesce(mr.cost_rate_minor, 0) / 60), 0)::bigint end
    from rows r
    left join public.member_rates mr on mr.workspace_id = pr.workspace_id and mr.user_id = r.user_id
    where r.task_id is null
    having count(*) > 0;
end;
$$;
revoke all on function public.project_time_summary(uuid) from public, anon;
grant execute on function public.project_time_summary(uuid) to authenticated;
