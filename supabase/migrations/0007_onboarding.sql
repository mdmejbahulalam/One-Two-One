-- 0007 · Onboarding: intake forms (versioned), responses, checklists, file requests.

create table public.intake_forms (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  version int not null default 1 check (version >= 1),
  archived_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.intake_forms is 'Intake form definitions. `version` is the current published version.';
create index intake_forms_workspace_id_idx on public.intake_forms (workspace_id);
create index intake_forms_created_by_idx on public.intake_forms (created_by);

create table public.intake_form_fields (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  form_id uuid not null references public.intake_forms (id) on delete cascade,
  version int not null check (version >= 1),
  position numeric not null default 0,
  type public.intake_field_type not null,
  label text not null check (char_length(label) between 1 and 300),
  help_text text check (help_text is null or char_length(help_text) <= 1000),
  required boolean not null default false,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.intake_form_fields is 'Fields per form version. There is deliberately no password/secret field type (spec §9).';
create index intake_form_fields_workspace_id_idx on public.intake_form_fields (workspace_id);
create index intake_form_fields_form_version_idx on public.intake_form_fields (form_id, version, position);

create table public.form_responses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  form_id uuid not null references public.intake_forms (id) on delete cascade,
  form_version int not null check (form_version >= 1),
  contact_id uuid references public.contacts (id) on delete set null,
  status public.form_response_status not null default 'draft',
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  submitted_at timestamptz,
  submitted_by uuid references auth.users (id),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.form_responses is 'A client''s answers to a specific form version (autosaved draft → submitted).';
create index form_responses_workspace_id_idx on public.form_responses (workspace_id);
create index form_responses_client_id_idx on public.form_responses (client_id);
create index form_responses_form_id_idx on public.form_responses (form_id);
create index form_responses_contact_id_idx on public.form_responses (contact_id);
create index form_responses_submitted_by_idx on public.form_responses (submitted_by);
create index form_responses_created_by_idx on public.form_responses (created_by);

create table public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.checklist_templates is 'Reusable onboarding checklists: [{title, required, offset_days}].';
create index checklist_templates_workspace_id_idx on public.checklist_templates (workspace_id);
create index checklist_templates_created_by_idx on public.checklist_templates (created_by);

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  template_id uuid references public.checklist_templates (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.checklists is 'A checklist applied to a client (team-only).';
create index checklists_workspace_id_idx on public.checklists (workspace_id);
create index checklists_client_id_idx on public.checklists (client_id);
create index checklists_template_id_idx on public.checklists (template_id);
create index checklists_created_by_idx on public.checklists (created_by);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  checklist_id uuid not null references public.checklists (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  required boolean not null default true,
  owner_id uuid references auth.users (id),
  due_date date,
  position numeric not null default 0,
  done_at timestamptz,
  done_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.checklist_items is 'Checklist items with owner, due date and done state.';
create index checklist_items_workspace_id_idx on public.checklist_items (workspace_id);
create index checklist_items_client_id_idx on public.checklist_items (client_id);
create index checklist_items_checklist_id_idx on public.checklist_items (checklist_id, position);
create index checklist_items_owner_id_idx on public.checklist_items (owner_id);
create index checklist_items_done_by_idx on public.checklist_items (done_by);

create table public.file_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text check (description is null or char_length(description) <= 2000),
  status public.file_request_status not null default 'open',
  due_date date,
  fulfilled_file_id uuid references public.files (id) on delete set null,
  fulfilled_at timestamptz,
  requested_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.file_requests is '"Please upload X" requests shown in the portal.';
create index file_requests_workspace_status_idx on public.file_requests (workspace_id, status);
create index file_requests_client_id_idx on public.file_requests (client_id);
create index file_requests_fulfilled_file_id_idx on public.file_requests (fulfilled_file_id);
create index file_requests_requested_by_idx on public.file_requests (requested_by);

create trigger intake_forms_updated_at before update on public.intake_forms
  for each row execute function app.set_updated_at();
create trigger intake_form_fields_updated_at before update on public.intake_form_fields
  for each row execute function app.set_updated_at();
create trigger form_responses_updated_at before update on public.form_responses
  for each row execute function app.set_updated_at();
create trigger checklist_templates_updated_at before update on public.checklist_templates
  for each row execute function app.set_updated_at();
create trigger checklists_updated_at before update on public.checklists
  for each row execute function app.set_updated_at();
create trigger checklist_items_updated_at before update on public.checklist_items
  for each row execute function app.set_updated_at();
create trigger file_requests_updated_at before update on public.file_requests
  for each row execute function app.set_updated_at();

create trigger intake_form_fields_scope before insert or update on public.intake_form_fields
  for each row execute function app.inherit_scope('intake_forms', 'form_id');
create trigger form_responses_scope before insert or update on public.form_responses
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger checklists_scope before insert or update on public.checklists
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger checklist_items_scope before insert or update on public.checklist_items
  for each row execute function app.inherit_scope('checklists', 'checklist_id', 'with_client');
create trigger file_requests_scope before insert or update on public.file_requests
  for each row execute function app.inherit_scope('clients', 'client_id');

/* Response's form must be in the same workspace; once submitted, answers are frozen for the portal. */
create or replace function app.validate_form_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.intake_forms f where f.id = new.form_id and f.workspace_id = new.workspace_id) then
    raise exception 'VALIDATION: form belongs to another workspace' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' and app.is_portal_user_for(new.client_id)
     and not app.is_member(new.workspace_id) then
    raise exception 'FORBIDDEN: response already submitted' using errcode = '42501';
  end if;
  if new.status = 'submitted' and new.submitted_at is null then
    new.submitted_at := now();
    new.submitted_by := coalesce(new.submitted_by, auth.uid());
  end if;
  return new;
end;
$$;
create trigger form_responses_validate before insert or update on public.form_responses
  for each row execute function app.validate_form_response();

/* Portal users may read a form (and fields of the answered version) only if a response for their client exists. */
create or replace function app.portal_can_see_form(form uuid, form_version int default null)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.form_responses r
    where r.form_id = form
      and (form_version is null or r.form_version = form_version)
      and app.is_portal_user_for(r.client_id)
  )
$$;
revoke all on function app.portal_can_see_form(uuid, int) from public;
grant execute on function app.portal_can_see_form(uuid, int) to authenticated, service_role;

alter table public.intake_forms enable row level security;
alter table public.intake_forms force row level security;
alter table public.intake_form_fields enable row level security;
alter table public.intake_form_fields force row level security;
alter table public.form_responses enable row level security;
alter table public.form_responses force row level security;
alter table public.checklist_templates enable row level security;
alter table public.checklist_templates force row level security;
alter table public.checklists enable row level security;
alter table public.checklists force row level security;
alter table public.checklist_items enable row level security;
alter table public.checklist_items force row level security;
alter table public.file_requests enable row level security;
alter table public.file_requests force row level security;

-- intake forms + fields: workspace templates. Members read; owner/admin build.
create policy intake_forms_select_team on public.intake_forms for select to authenticated
  using (app.is_member(workspace_id));
create policy intake_forms_select_portal on public.intake_forms for select to authenticated
  using (app.portal_can_see_form(id));
create policy intake_forms_write_admin on public.intake_forms for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

create policy intake_form_fields_select_team on public.intake_form_fields for select to authenticated
  using (app.is_member(workspace_id));
create policy intake_form_fields_select_portal on public.intake_form_fields for select to authenticated
  using (app.portal_can_see_form(form_id, version));
create policy intake_form_fields_write_admin on public.intake_form_fields for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

-- form responses: team with client access; the client's portal users fill drafts.
create policy form_responses_team on public.form_responses for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy form_responses_select_portal on public.form_responses for select to authenticated
  using (app.is_portal_user_for(client_id));
create policy form_responses_update_portal on public.form_responses for update to authenticated
  using (app.is_portal_user_for(client_id) and status = 'draft')
  with check (app.is_portal_user_for(client_id));

-- checklists: team only.
create policy checklist_templates_select on public.checklist_templates for select to authenticated
  using (app.is_member(workspace_id));
create policy checklist_templates_write_admin on public.checklist_templates for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy checklists_team on public.checklists for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy checklist_items_team on public.checklist_items for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));

-- file requests: team manages; portal sees its own and can mark them fulfilled.
create policy file_requests_team on public.file_requests for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy file_requests_select_portal on public.file_requests for select to authenticated
  using (app.is_portal_user_for(client_id) and status <> 'cancelled');
create policy file_requests_fulfil_portal on public.file_requests for update to authenticated
  using (app.is_portal_user_for(client_id) and status = 'open')
  with check (app.is_portal_user_for(client_id) and status in ('open', 'fulfilled'));
