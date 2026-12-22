-- 0014 · Private `files` bucket. Object paths: {workspace_id}/{client_id}/{uuid}-{safe_name}.
-- Storage RLS mirrors table RLS: reading an object requires being able to read
-- its `public.files` row (evaluated as the caller, so files policies apply).
-- Downloads still go through /api/files/[id], which issues 5-minute signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'files', 'files', false, 26214400,
  array[
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'text/csv', 'text/plain',
    'application/zip',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function app.try_uuid(value text)
returns uuid
language plpgsql immutable
set search_path = ''
as $$
begin
  return value::uuid;
exception when others then
  return null;
end;
$$;

/* May the caller upload to this object path? Team with client access, or the client's portal user. */
create or replace function app.can_upload_object(object_name text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  parts text[] := string_to_array(object_name, '/');
  ws uuid;
  client uuid;
begin
  if array_length(parts, 1) <> 3 then
    return false;
  end if;
  ws := app.try_uuid(parts[1]);
  client := app.try_uuid(parts[2]);
  if ws is null or client is null or app.client_workspace(client) is distinct from ws then
    return false;
  end if;
  return (app.is_member(ws) and app.can_access_client(client)) or app.is_portal_user_for(client);
end;
$$;

revoke all on function app.try_uuid(text), app.can_upload_object(text) from public;
grant execute on function app.try_uuid(text), app.can_upload_object(text) to authenticated, service_role;

create policy files_bucket_select on storage.objects for select to authenticated
  using (
    bucket_id = 'files'
    and exists (select 1 from public.files f where f.storage_path = storage.objects.name)
  );
create policy files_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and app.can_upload_object(name));
create policy files_bucket_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'files'
    and exists (
      select 1 from public.files f
      where f.storage_path = storage.objects.name
        and app.is_member(f.workspace_id) and app.can_access_client(f.client_id)
    )
  );
-- No UPDATE policy: objects are immutable; replace by uploading a new object.
