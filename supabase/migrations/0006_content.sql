-- 0006 · Content: files, messages, internal notes.

create table public.files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid, -- FK added in 0009 (projects)
  storage_path text not null unique check (char_length(storage_path) <= 1024),
  name text not null check (char_length(name) between 1 and 255),
  mime_type text not null check (char_length(mime_type) <= 255),
  size_bytes bigint not null check (size_bytes >= 0),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  visibility public.visibility not null default 'internal',
  uploaded_by uuid references auth.users (id),
  uploaded_by_kind public.actor_kind not null default 'member',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.files is 'Metadata for objects in the private `files` storage bucket. Soft-deletable.';
create index files_workspace_id_idx on public.files (workspace_id);
create index files_client_id_idx on public.files (client_id);
create index files_project_id_idx on public.files (project_id);
create index files_uploaded_by_idx on public.files (uploaded_by);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid, -- FK added in 0009 (projects)
  parent_id uuid references public.messages (id) on delete cascade,
  author_id uuid references auth.users (id),
  author_kind public.actor_kind not null default 'member',
  body text not null check (char_length(body) between 1 and 20000),
  visibility public.visibility not null default 'client',
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.messages is 'Threaded messages per client/project. visibility=internal never reaches the portal.';
create index messages_workspace_id_idx on public.messages (workspace_id);
create index messages_client_created_idx on public.messages (client_id, created_at desc);
create index messages_project_id_idx on public.messages (project_id);
create index messages_parent_id_idx on public.messages (parent_id);
create index messages_author_id_idx on public.messages (author_id);

create table public.internal_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  author_id uuid references auth.users (id),
  body text not null check (char_length(body) between 1 and 20000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.internal_notes is 'Team-only notes on a client. No portal policy exists.';
create index internal_notes_workspace_id_idx on public.internal_notes (workspace_id);
create index internal_notes_client_id_idx on public.internal_notes (client_id);
create index internal_notes_author_id_idx on public.internal_notes (author_id);

create trigger files_updated_at before update on public.files
  for each row execute function app.set_updated_at();
create trigger messages_updated_at before update on public.messages
  for each row execute function app.set_updated_at();
create trigger internal_notes_updated_at before update on public.internal_notes
  for each row execute function app.set_updated_at();

create trigger files_scope before insert or update on public.files
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger messages_scope before insert or update on public.messages
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger internal_notes_scope before insert or update on public.internal_notes
  for each row execute function app.inherit_scope('clients', 'client_id');

/* A reply stays in its parent's client, and a client-visible reply needs a client-visible parent. */
create or replace function app.validate_message_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if new.parent_id is null then
    return new;
  end if;
  select client_id, visibility into p from public.messages where id = new.parent_id;
  if p.client_id is distinct from new.client_id then
    raise exception 'VALIDATION: reply must belong to the same client' using errcode = '23514';
  end if;
  if new.visibility = 'client' and p.visibility = 'internal' then
    raise exception 'VALIDATION: cannot post a client-visible reply in an internal thread' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger messages_validate_thread before insert or update of parent_id, visibility on public.messages
  for each row execute function app.validate_message_thread();

alter table public.files enable row level security;
alter table public.files force row level security;
alter table public.messages enable row level security;
alter table public.messages force row level security;
alter table public.internal_notes enable row level security;
alter table public.internal_notes force row level security;

-- files
create policy files_select_team on public.files for select to authenticated
  using (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and (deleted_at is null or app.has_role(workspace_id, '{owner,admin}'))
  );
create policy files_select_portal on public.files for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client' and deleted_at is null);
create policy files_insert_team on public.files for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy files_insert_portal on public.files for insert to authenticated
  with check (
    app.is_portal_user_for(client_id) and visibility = 'client'
    and uploaded_by = (select auth.uid()) and uploaded_by_kind = 'client' and deleted_at is null
  );
create policy files_update_team on public.files for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));

-- messages
create policy messages_select_team on public.messages for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy messages_select_portal on public.messages for select to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client');
create policy messages_insert_team on public.messages for insert to authenticated
  with check (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and author_id = (select auth.uid()) and author_kind = 'member'
  );
create policy messages_insert_portal on public.messages for insert to authenticated
  with check (
    app.is_portal_user_for(client_id) and visibility = 'client'
    and author_id = (select auth.uid()) and author_kind = 'client'
  );
create policy messages_update_team_author on public.messages for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and author_id = (select auth.uid()))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and author_id = (select auth.uid()));
create policy messages_update_portal_author on public.messages for update to authenticated
  using (app.is_portal_user_for(client_id) and visibility = 'client' and author_id = (select auth.uid()))
  with check (app.is_portal_user_for(client_id) and visibility = 'client' and author_id = (select auth.uid()));

-- internal_notes: team only, never portal.
create policy internal_notes_team on public.internal_notes for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id));
