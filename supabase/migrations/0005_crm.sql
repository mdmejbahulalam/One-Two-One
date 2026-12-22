-- 0005 · CRM: clients, assignments, contacts, portal access, tags, activities.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  website text check (website is null or char_length(website) <= 500),
  industry text check (industry is null or char_length(industry) <= 120),
  status public.client_status not null default 'lead',
  decision_maker_contact_id uuid, -- FK added below (contacts is created later)
  renewal_date date,
  monthly_value_minor bigint not null default 0 check (monthly_value_minor >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  deleted_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.clients is 'A company the agency serves. Soft-deletable (Trash, 30 days).';
create index clients_workspace_id_idx on public.clients (workspace_id);
create index clients_workspace_status_idx on public.clients (workspace_id, status);
create index clients_created_by_idx on public.clients (created_by);
create index clients_decision_maker_idx on public.clients (decision_maker_contact_id);
create index clients_renewal_idx on public.clients (workspace_id, renewal_date) where deleted_at is null;

create table public.client_assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, user_id)
);
comment on table public.client_assignments is 'Which members work on which clients (members see only assigned clients).';
create index client_assignments_workspace_id_idx on public.client_assignments (workspace_id);
create index client_assignments_user_id_idx on public.client_assignments (user_id);
create index client_assignments_created_by_idx on public.client_assignments (created_by);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 200),
  email extensions.citext check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 50),
  title text check (title is null or char_length(title) <= 120),
  deleted_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.contacts is 'A person at a client. May be given portal access.';
create index contacts_workspace_id_idx on public.contacts (workspace_id);
create index contacts_client_id_idx on public.contacts (client_id);
create index contacts_created_by_idx on public.contacts (created_by);
create index contacts_email_idx on public.contacts (workspace_id, email);

alter table public.clients
  add constraint clients_decision_maker_fk foreign key (decision_maker_contact_id)
  references public.contacts (id) on delete set null;

create table public.portal_access (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  contact_id uuid not null unique references public.contacts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, user_id)
);
comment on table public.portal_access is 'Links a contact to an auth user with the client role (portal login).';
create index portal_access_workspace_id_idx on public.portal_access (workspace_id);
create index portal_access_user_id_idx on public.portal_access (user_id);
create index portal_access_created_by_idx on public.portal_access (created_by);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name extensions.citext not null check (char_length(name) between 1 and 50),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);
comment on table public.tags is 'Workspace-wide labels for clients.';
create index tags_created_by_idx on public.tags (created_by);

create table public.client_tags (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, tag_id)
);
comment on table public.client_tags is 'Tags applied to clients.';
create index client_tags_workspace_id_idx on public.client_tags (workspace_id);
create index client_tags_tag_id_idx on public.client_tags (tag_id);
create index client_tags_created_by_idx on public.client_tags (created_by);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.activity_kind not null,
  source public.activity_source not null default 'app',
  visibility public.visibility not null default 'internal',
  subject text check (subject is null or char_length(subject) <= 300),
  body text check (body is null or char_length(body) <= 20000),
  occurred_at timestamptz not null default now(),
  actor_id uuid references auth.users (id),
  actor_kind public.actor_kind not null default 'member',
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.activities is 'Client timeline: auto-logged events and manual notes/calls/meetings.';
create index activities_workspace_id_idx on public.activities (workspace_id);
create index activities_client_occurred_idx on public.activities (client_id, occurred_at desc);
create index activities_actor_id_idx on public.activities (actor_id);
create index activities_created_by_idx on public.activities (created_by);

-- ------------------------------------------------------------ triggers ----
create trigger clients_updated_at before update on public.clients
  for each row execute function app.set_updated_at();
create trigger client_assignments_updated_at before update on public.client_assignments
  for each row execute function app.set_updated_at();
create trigger contacts_updated_at before update on public.contacts
  for each row execute function app.set_updated_at();
create trigger portal_access_updated_at before update on public.portal_access
  for each row execute function app.set_updated_at();
create trigger tags_updated_at before update on public.tags
  for each row execute function app.set_updated_at();
create trigger client_tags_updated_at before update on public.client_tags
  for each row execute function app.set_updated_at();
create trigger activities_updated_at before update on public.activities
  for each row execute function app.set_updated_at();

create trigger client_assignments_scope before insert or update on public.client_assignments
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger contacts_scope before insert or update on public.contacts
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger portal_access_scope before insert or update on public.portal_access
  for each row execute function app.inherit_scope('contacts', 'contact_id', 'with_client');
create trigger client_tags_scope before insert or update on public.client_tags
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger activities_scope before insert or update on public.activities
  for each row execute function app.inherit_scope('clients', 'client_id');

/* Assigned users must be members of the client's workspace; tags must belong to it. */
create or replace function app.validate_crm_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'client_assignments' then
    if not exists (select 1 from public.memberships m
                   where m.workspace_id = new.workspace_id and m.user_id = new.user_id) then
      raise exception 'VALIDATION: assignee is not a member of this workspace' using errcode = '23514';
    end if;
  elsif tg_table_name = 'client_tags' then
    if not exists (select 1 from public.tags t where t.id = new.tag_id and t.workspace_id = new.workspace_id) then
      raise exception 'VALIDATION: tag belongs to another workspace' using errcode = '23514';
    end if;
  elsif tg_table_name = 'clients' then
    if new.decision_maker_contact_id is not null and not exists (
      select 1 from public.contacts c where c.id = new.decision_maker_contact_id and c.client_id = new.id
    ) then
      raise exception 'VALIDATION: decision maker must be a contact of this client' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger client_assignments_validate before insert or update on public.client_assignments
  for each row execute function app.validate_crm_links();
create trigger client_tags_validate before insert or update on public.client_tags
  for each row execute function app.validate_crm_links();
create trigger clients_validate before insert or update of decision_maker_contact_id on public.clients
  for each row execute function app.validate_crm_links();

-- workspace_id is immutable on clients (children inherit it).
create or replace function app.prevent_workspace_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'FORBIDDEN: workspace_id cannot change' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger clients_workspace_immutable before update of workspace_id on public.clients
  for each row execute function app.prevent_workspace_change();

-- ---------------------------------------------------------------- RLS -----
alter table public.clients enable row level security;
alter table public.clients force row level security;
alter table public.client_assignments enable row level security;
alter table public.client_assignments force row level security;
alter table public.contacts enable row level security;
alter table public.contacts force row level security;
alter table public.portal_access enable row level security;
alter table public.portal_access force row level security;
alter table public.tags enable row level security;
alter table public.tags force row level security;
alter table public.client_tags enable row level security;
alter table public.client_tags force row level security;
alter table public.activities enable row level security;
alter table public.activities force row level security;

-- clients: owner/admin see all (incl. Trash); members see assigned, non-trashed.
create policy clients_select_team on public.clients for select to authenticated
  using (
    app.is_member(workspace_id)
    and (app.has_role(workspace_id, '{owner,admin}') or (deleted_at is null and app.can_access_client(id)))
  );
create policy clients_select_portal on public.clients for select to authenticated
  using (app.is_portal_user_for(id));
create policy clients_insert_admin on public.clients for insert to authenticated
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy clients_update_admin on public.clients for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy clients_update_member on public.clients for update to authenticated
  using (deleted_at is null and app.can_access_client(id))
  with check (deleted_at is null and app.can_access_client(id));

-- client_assignments: owner/admin see all; members see assignments of clients they can access
-- (never the ids of clients they are not assigned to). Owner/admin assign.
create policy client_assignments_select on public.client_assignments for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy client_assignments_insert on public.client_assignments for insert to authenticated
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy client_assignments_delete on public.client_assignments for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));

-- contacts
create policy contacts_select_team on public.contacts for select to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (deleted_at is null or app.has_role(workspace_id, '{owner,admin}'))
  );
create policy contacts_select_portal on public.contacts for select to authenticated
  using (app.is_portal_user_for(client_id) and deleted_at is null);
create policy contacts_insert_team on public.contacts for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy contacts_update_team on public.contacts for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));

-- portal_access: the team grants it (sending intake); owner/admin delete; users see their own.
create policy portal_access_select_team on public.portal_access for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy portal_access_select_own on public.portal_access for select to authenticated
  using (user_id = (select auth.uid()) and revoked_at is null);
create policy portal_access_insert_team on public.portal_access for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy portal_access_update_team on public.portal_access for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy portal_access_delete_admin on public.portal_access for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));

-- tags: any member reads/creates; owner/admin rename/delete.
create policy tags_select on public.tags for select to authenticated
  using (app.is_member(workspace_id));
create policy tags_insert on public.tags for insert to authenticated
  with check (app.is_member(workspace_id));
create policy tags_update_admin on public.tags for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy tags_delete_admin on public.tags for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));

-- client_tags
create policy client_tags_team on public.client_tags for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));

-- activities: team reads/creates; author or owner/admin edits; portal sees client-visible.
create policy activities_select_team on public.activities for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy activities_select_portal on public.activities for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client');
create policy activities_insert_team on public.activities for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy activities_update_author on public.activities for update to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (created_by = (select auth.uid()) or app.has_role(workspace_id, '{owner,admin}'))
  )
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy activities_delete_author on public.activities for delete to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (created_by = (select auth.uid()) or app.has_role(workspace_id, '{owner,admin}'))
  );
