-- 0009 · Delivery: project templates, projects, milestones, tasks, comments,
-- deliverables (with DB-enforced QC) and QC reviews.

create table public.project_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text,
  body jsonb not null default '{"milestones": []}'::jsonb check (jsonb_typeof(body) = 'object'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.project_templates is 'Milestones + tasks with relative due offsets (days).';
create index project_templates_workspace_id_idx on public.project_templates (workspace_id);
create index project_templates_created_by_idx on public.project_templates (created_by);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  status public.project_status not null default 'planned',
  start_date date,
  end_date date,
  budget_minor bigint check (budget_minor is null or budget_minor >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  template_id uuid references public.project_templates (id) on delete set null,
  proposal_id uuid references public.proposals (id) on delete set null,
  deleted_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
comment on table public.projects is 'A body of work for a client. Soft-deletable.';
create index projects_workspace_status_idx on public.projects (workspace_id, status);
create index projects_client_id_idx on public.projects (client_id);
create index projects_template_id_idx on public.projects (template_id);
create index projects_proposal_id_idx on public.projects (proposal_id);
create index projects_created_by_idx on public.projects (created_by);

alter table public.files
  add constraint files_project_fk foreign key (project_id) references public.projects (id) on delete set null;
alter table public.messages
  add constraint messages_project_fk foreign key (project_id) references public.projects (id) on delete set null;

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  due_date date,
  position numeric not null default 0,
  visibility public.visibility not null default 'client',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.milestones is 'Project phases; client-visible ones show progress in the portal.';
create index milestones_workspace_id_idx on public.milestones (workspace_id);
create index milestones_client_id_idx on public.milestones (client_id);
create index milestones_project_id_idx on public.milestones (project_id, position);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  milestone_id uuid references public.milestones (id) on delete set null,
  title text not null check (char_length(title) between 1 and 300),
  description text check (description is null or char_length(description) <= 20000),
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references auth.users (id),
  due_date date,
  position numeric not null default 0,
  visibility public.visibility not null default 'internal',
  estimate_minutes int check (estimate_minutes is null or estimate_minutes >= 0), -- time tracking seam (LATER.md)
  completed_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.tasks is 'Work items. visibility=internal never reaches the portal.';
create index tasks_workspace_status_idx on public.tasks (workspace_id, status);
create index tasks_client_id_idx on public.tasks (client_id);
create index tasks_project_position_idx on public.tasks (project_id, status, position);
create index tasks_milestone_id_idx on public.tasks (milestone_id);
create index tasks_assignee_due_idx on public.tasks (assignee_id, due_date) where status <> 'done';
create index tasks_created_by_idx on public.tasks (created_by);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid references auth.users (id),
  body text not null check (char_length(body) between 1 and 20000),
  visibility public.visibility not null default 'internal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.task_comments is 'Discussion on a task.';
create index task_comments_workspace_id_idx on public.task_comments (workspace_id);
create index task_comments_client_id_idx on public.task_comments (client_id);
create index task_comments_task_id_idx on public.task_comments (task_id, created_at);
create index task_comments_author_id_idx on public.task_comments (author_id);

create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  title text not null check (char_length(title) between 1 and 300),
  description text check (description is null or char_length(description) <= 5000),
  file_id uuid references public.files (id) on delete set null,
  url text check (url is null or url ~ '^https?://'),
  status public.deliverable_status not null default 'draft',
  revisions_used int not null default 0 check (revisions_used >= 0),
  qc_by uuid references auth.users (id),
  qc_at timestamptz,
  shared_at timestamptz,
  shared_by uuid references auth.users (id),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status in ('draft', 'qc_pending') or file_id is not null or url is not null)
);
comment on table public.deliverables is 'Files/links for client review. Only qc_passed may be shared (enforced by trigger).';
create index deliverables_workspace_status_idx on public.deliverables (workspace_id, status);
create index deliverables_client_id_idx on public.deliverables (client_id);
create index deliverables_project_id_idx on public.deliverables (project_id);
create index deliverables_task_id_idx on public.deliverables (task_id);
create index deliverables_file_id_idx on public.deliverables (file_id);
create index deliverables_qc_by_idx on public.deliverables (qc_by);
create index deliverables_shared_by_idx on public.deliverables (shared_by);
create index deliverables_created_by_idx on public.deliverables (created_by);

create table public.deliverable_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  deliverable_id uuid not null references public.deliverables (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id),
  decision public.qc_decision not null,
  notes text check (notes is null or char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.deliverable_reviews is 'Internal QC reviews (team-only). Reviewer must not be the author.';
create index deliverable_reviews_workspace_id_idx on public.deliverable_reviews (workspace_id);
create index deliverable_reviews_client_id_idx on public.deliverable_reviews (client_id);
create index deliverable_reviews_deliverable_id_idx on public.deliverable_reviews (deliverable_id);
create index deliverable_reviews_reviewer_id_idx on public.deliverable_reviews (reviewer_id);

-- ------------------------------------------------------------ triggers ----
create trigger project_templates_updated_at before update on public.project_templates
  for each row execute function app.set_updated_at();
create trigger projects_updated_at before update on public.projects
  for each row execute function app.set_updated_at();
create trigger milestones_updated_at before update on public.milestones
  for each row execute function app.set_updated_at();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function app.set_updated_at();
create trigger task_comments_updated_at before update on public.task_comments
  for each row execute function app.set_updated_at();
create trigger deliverables_updated_at before update on public.deliverables
  for each row execute function app.set_updated_at();
create trigger deliverable_reviews_updated_at before update on public.deliverable_reviews
  for each row execute function app.set_updated_at();

create trigger projects_scope before insert or update on public.projects
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger milestones_scope before insert or update on public.milestones
  for each row execute function app.inherit_scope('projects', 'project_id', 'with_client');
create trigger tasks_scope before insert or update on public.tasks
  for each row execute function app.inherit_scope('projects', 'project_id', 'with_client');
create trigger task_comments_scope before insert or update on public.task_comments
  for each row execute function app.inherit_scope('tasks', 'task_id', 'with_client');
create trigger deliverables_scope before insert or update on public.deliverables
  for each row execute function app.inherit_scope('projects', 'project_id', 'with_client');
create trigger deliverable_reviews_scope before insert or update on public.deliverable_reviews
  for each row execute function app.inherit_scope('deliverables', 'deliverable_id', 'with_client');
create trigger projects_workspace_immutable before update of workspace_id on public.projects
  for each row execute function app.prevent_workspace_change();

/* A task's milestone must belong to the same project; task assignee must be a member. */
create or replace function app.validate_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.milestone_id is not null and not exists (
    select 1 from public.milestones m where m.id = new.milestone_id and m.project_id = new.project_id
  ) then
    raise exception 'VALIDATION: milestone belongs to another project' using errcode = '23514';
  end if;
  if new.assignee_id is not null and not exists (
    select 1 from public.memberships m where m.workspace_id = new.workspace_id and m.user_id = new.assignee_id
  ) then
    raise exception 'VALIDATION: assignee is not a member of this workspace' using errcode = '23514';
  end if;
  if new.status = 'done' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger tasks_validate before insert or update on public.tasks
  for each row execute function app.validate_task();

/*
 * Deliverable state machine (spec §11 Phase 4, enforced in the DB):
 *   draft → qc_pending → qc_passed → shared → approved
 *                ↘ draft (QC fail)      ↘ changes_requested → qc_pending | draft
 * End users may only create draft/qc_pending rows. Passing QC records the
 * reviewer, who must not be the author. Sharing requires a file or URL.
 */
create or replace function app.deliverable_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  allowed boolean;
begin
  if tg_op = 'INSERT' then
    if uid is not null and new.status not in ('draft', 'qc_pending') then
      raise exception 'FORBIDDEN: new deliverables start as draft or qc_pending' using errcode = '42501';
    end if;
    new.created_by := coalesce(new.created_by, uid);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  allowed := case old.status
    when 'draft' then new.status = 'qc_pending'
    when 'qc_pending' then new.status in ('qc_passed', 'draft')
    when 'qc_passed' then new.status in ('shared', 'qc_pending', 'draft')
    when 'shared' then new.status in ('approved', 'changes_requested')
    when 'changes_requested' then new.status in ('qc_pending', 'draft')
    else false
  end;
  if not allowed then
    raise exception 'FORBIDDEN: deliverable cannot move from % to %', old.status, new.status using errcode = '42501';
  end if;

  if new.status = 'qc_passed' then
    new.qc_by := coalesce(uid, new.qc_by);
    new.qc_at := now();
    if new.qc_by is null then
      raise exception 'VALIDATION: QC reviewer required' using errcode = '23514';
    end if;
    if new.qc_by = old.created_by then
      raise exception 'FORBIDDEN: the author cannot pass their own QC' using errcode = '42501';
    end if;
  elsif new.status = 'shared' then
    new.shared_at := now();
    new.shared_by := coalesce(uid, new.shared_by);
  elsif new.status = 'changes_requested' then
    new.revisions_used := old.revisions_used + 1;
  elsif new.status in ('draft', 'qc_pending') then
    new.qc_by := null;
    new.qc_at := null;
  end if;
  return new;
end;
$$;
create trigger deliverables_transition before insert or update on public.deliverables
  for each row execute function app.deliverable_transition();

create or replace function app.validate_deliverable_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.deliverables d where d.id = new.deliverable_id and d.created_by = new.reviewer_id) then
    raise exception 'FORBIDDEN: the author cannot review their own deliverable' using errcode = '42501';
  end if;
  if auth.uid() is not null and new.reviewer_id <> auth.uid() then
    raise exception 'FORBIDDEN: reviews are recorded as yourself' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger deliverable_reviews_validate before insert or update on public.deliverable_reviews
  for each row execute function app.validate_deliverable_review();

/* Portal visibility of project children requires the project to be live. */
create or replace function app.project_is_live(p uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.projects where id = p and deleted_at is null) $$;
revoke all on function app.project_is_live(uuid) from public;
grant execute on function app.project_is_live(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- RLS -----
alter table public.project_templates enable row level security;
alter table public.project_templates force row level security;
alter table public.projects enable row level security;
alter table public.projects force row level security;
alter table public.milestones enable row level security;
alter table public.milestones force row level security;
alter table public.tasks enable row level security;
alter table public.tasks force row level security;
alter table public.task_comments enable row level security;
alter table public.task_comments force row level security;
alter table public.deliverables enable row level security;
alter table public.deliverables force row level security;
alter table public.deliverable_reviews enable row level security;
alter table public.deliverable_reviews force row level security;

create policy project_templates_select on public.project_templates for select to authenticated
  using (app.is_member(workspace_id));
create policy project_templates_write_admin on public.project_templates for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

-- projects (spec §6.1 pattern)
create policy projects_select_team on public.projects for select to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (deleted_at is null or app.has_role(workspace_id, '{owner,admin}'))
  );
create policy projects_select_portal on public.projects for select to authenticated
  using (app.is_portal_user_for(client_id) and deleted_at is null);
create policy projects_insert_team on public.projects for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy projects_update_team on public.projects for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));

-- milestones / tasks / comments: team full; portal sees client-visible rows of live projects.
create policy milestones_team on public.milestones for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy milestones_select_portal on public.milestones for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client' and app.project_is_live(project_id));

create policy tasks_team on public.tasks for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy tasks_select_portal on public.tasks for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client' and app.project_is_live(project_id));

create policy task_comments_select_team on public.task_comments for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy task_comments_insert_team on public.task_comments for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and author_id = (select auth.uid()));
create policy task_comments_modify_author on public.task_comments for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and author_id = (select auth.uid()))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and author_id = (select auth.uid()));
create policy task_comments_delete_author on public.task_comments for delete to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (author_id = (select auth.uid()) or app.has_role(workspace_id, '{owner,admin}'))
  );
create policy task_comments_select_portal on public.task_comments for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client');

-- deliverables: team writes (state machine enforced by trigger); portal sees shared and later.
create policy deliverables_team on public.deliverables for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy deliverables_select_portal on public.deliverables for select to authenticated
  using (
    app.is_portal_user_for(client_id) and status in ('shared', 'approved', 'changes_requested')
    and app.project_is_live(project_id)
  );

-- deliverable_reviews: team only, written as yourself.
create policy deliverable_reviews_select on public.deliverable_reviews for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy deliverable_reviews_insert on public.deliverable_reviews for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and reviewer_id = (select auth.uid()));
