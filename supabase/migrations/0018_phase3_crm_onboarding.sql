-- 0018 · Phase 3: CRM history (status, trash, audit), CSV import, intake form versions,
-- narrow portal writes (form answers, file requests), checklist templates.

-- ------------------------------------------------------------ client history ------

/*
 * Every client status change, trash and restore is written to the timeline (activities)
 * and trash/restore to the audit log, by the database, so no code path can skip it.
 */
create or replace function app.log_client_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  kind public.actor_kind := case when auth.uid() is null then 'system' else 'member' end;
begin
  if tg_op = 'INSERT' then
    insert into public.activities (workspace_id, client_id, kind, source, subject, actor_id, actor_kind, created_by)
    values (new.workspace_id, new.id, 'system', 'system', 'Client created', uid, kind, uid);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.activities (workspace_id, client_id, kind, source, subject, actor_id, actor_kind, metadata, created_by)
    values (new.workspace_id, new.id, 'status_change', 'system',
            'Status changed from ' || old.status || ' to ' || new.status, uid, kind,
            jsonb_build_object('from', old.status, 'to', new.status), uid);
  end if;

  if new.deleted_at is not null and old.deleted_at is null then
    insert into public.activities (workspace_id, client_id, kind, source, subject, actor_id, actor_kind, created_by)
    values (new.workspace_id, new.id, 'system', 'system', 'Moved to Trash', uid, kind, uid);
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, before, after)
    values (new.workspace_id, uid, kind, 'client.deleted', 'clients', new.id,
            jsonb_build_object('name', old.name), null);
  elsif new.deleted_at is null and old.deleted_at is not null then
    insert into public.activities (workspace_id, client_id, kind, source, subject, actor_id, actor_kind, created_by)
    values (new.workspace_id, new.id, 'system', 'system', 'Restored from Trash', uid, kind, uid);
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, before, after)
    values (new.workspace_id, uid, kind, 'client.restored', 'clients', new.id,
            null, jsonb_build_object('name', new.name));
  end if;
  return new;
end;
$$;

create trigger clients_zz_history after insert or update on public.clients
  for each row execute function app.log_client_change();

-- Trash and restore are owner/admin actions; members already cannot touch trashed rows
-- (clients_update_member requires deleted_at is null in both USING and WITH CHECK).

-- ----------------------------------------------------------------- CSV import ------

/* Normalised website for de-duplication: no scheme, no www., no trailing slash, lower case. */
create or replace function app.normalize_website(value text)
returns text
language sql immutable set search_path = ''
as $$
  select nullif(rtrim(regexp_replace(regexp_replace(lower(trim(coalesce(value, ''))), '^https?://', ''), '^www\.', ''), '/'), '')
$$;

create index clients_website_norm_idx on public.clients (workspace_id, app.normalize_website(website))
  where deleted_at is null;

/*
 * Imports rows that the server already validated (Zod) in ONE transaction: a database error
 * (plan limit, constraint) rolls the whole import back. Rows whose website or contact email
 * already exists in the workspace, or repeats an earlier row of the same file, are skipped
 * and reported. Owner/admin only. Returns {created, skipped: [{row, reason}]}.
 */
create or replace function app.import_clients(p_workspace uuid, p_rows jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  r jsonb;
  i int := 0;
  created int := 0;
  skipped jsonb := '[]'::jsonb;
  site text;
  mail text;
  seen_sites text[] := '{}';
  seen_mails text[] := '{}';
  new_client uuid;
  new_contact uuid;
begin
  if not app.has_role(p_workspace, '{owner,admin}') then
    raise exception 'FORBIDDEN: only owners and admins import clients' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'VALIDATION: up to 2000 rows per import' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    site := app.normalize_website(r->>'website');
    mail := nullif(lower(trim(coalesce(r->>'contact_email', ''))), '');

    if site is not null and (site = any(seen_sites) or exists (
         select 1 from public.clients c where c.workspace_id = p_workspace and c.deleted_at is null
           and app.normalize_website(c.website) = site)) then
      skipped := skipped || jsonb_build_object('row', i, 'reason', 'A client with this website already exists');
      continue;
    end if;
    if mail is not null and (mail = any(seen_mails) or exists (
         select 1 from public.contacts ct where ct.workspace_id = p_workspace and ct.deleted_at is null
           and ct.email = mail::extensions.citext)) then
      skipped := skipped || jsonb_build_object('row', i, 'reason', 'A contact with this email already exists');
      continue;
    end if;

    insert into public.clients (workspace_id, name, website, industry, status, renewal_date,
                                monthly_value_minor, currency, created_by)
    values (p_workspace, r->>'name', nullif(r->>'website', ''), nullif(r->>'industry', ''),
            coalesce(nullif(r->>'status', ''), 'lead')::public.client_status,
            nullif(r->>'renewal_date', '')::date,
            coalesce(nullif(r->>'monthly_value_minor', '')::bigint, 0),
            (select w.currency from public.workspaces w where w.id = p_workspace),
            auth.uid())
    returning id into new_client;

    if nullif(r->>'contact_name', '') is not null then
      insert into public.contacts (workspace_id, client_id, full_name, email, phone, created_by)
      values (p_workspace, new_client, r->>'contact_name', mail, nullif(r->>'contact_phone', ''), auth.uid())
      returning id into new_contact;
      update public.clients set decision_maker_contact_id = new_contact where id = new_client;
    end if;

    if site is not null then seen_sites := seen_sites || site; end if;
    if mail is not null then seen_mails := seen_mails || mail; end if;
    created := created + 1;
  end loop;

  return jsonb_build_object('created', created, 'skipped', skipped);
end;
$$;

create or replace function public.import_clients(p_workspace uuid, p_rows jsonb)
returns jsonb
language sql security invoker set search_path = ''
as $$ select app.import_clients(p_workspace, p_rows) $$;

-- ------------------------------------------------------------- intake forms ------

/*
 * Publishes the builder's field list. If any response already answers the current version,
 * a new version is created (responses keep theirs); otherwise the current version's fields
 * are replaced. Owner/admin only. Returns the published version number.
 */
create or replace function app.publish_form_version(p_form uuid, p_fields jsonb)
returns int
language plpgsql security invoker set search_path = ''
as $$
declare
  f public.intake_forms;
  target int;
  fld jsonb;
  pos int := 0;
begin
  select * into f from public.intake_forms where id = p_form for update;
  if f.id is null or not app.has_role(f.workspace_id, '{owner,admin}') then
    raise exception 'FORBIDDEN: form not found' using errcode = '42501';
  end if;
  if jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) = 0
     or jsonb_array_length(p_fields) > 100 then
    raise exception 'VALIDATION: a form has 1 to 100 fields' using errcode = '23514';
  end if;

  if exists (select 1 from public.form_responses r where r.form_id = f.id and r.form_version = f.version) then
    target := f.version + 1;
    update public.intake_forms set version = target where id = f.id;
  else
    target := f.version;
    delete from public.intake_form_fields where form_id = f.id and version = target;
  end if;

  for fld in select * from jsonb_array_elements(p_fields) loop
    pos := pos + 1;
    insert into public.intake_form_fields (workspace_id, form_id, version, position, type, label, help_text, required, options)
    values (f.workspace_id, f.id, target, pos, (fld->>'type')::public.intake_field_type, fld->>'label',
            nullif(fld->>'help_text', ''),
            coalesce((fld->>'required')::boolean, false) and fld->>'type' <> 'section_header',
            coalesce(fld->'options', '[]'::jsonb));
  end loop;
  return target;
end;
$$;

create or replace function public.publish_form_version(p_form uuid, p_fields jsonb)
returns int
language sql security invoker set search_path = ''
as $$ select app.publish_form_version(p_form, p_fields) $$;

/*
 * Saves answers (autosave) and optionally submits. The only way a portal user writes a
 * response: keys must be fields of the answered version, file answers must be files of
 * the same client, required fields must be filled to submit, and a submitted response is
 * frozen for the portal. The team (with client access) may also save on the client's behalf.
 */
create or replace function app.save_form_response(p_response uuid, p_answers jsonb, p_submit boolean)
returns public.form_response_status
language plpgsql security definer set search_path = ''
as $$
declare
  resp public.form_responses;
  is_team boolean;
  bad text;
  missing text;
begin
  select * into resp from public.form_responses where id = p_response for update;
  if resp.id is null then
    raise exception 'FORBIDDEN: response not found' using errcode = '42501';
  end if;
  is_team := app.is_member(resp.workspace_id) and app.can_access_client(resp.client_id);
  if not (is_team or app.is_portal_user_for(resp.client_id)) then
    raise exception 'FORBIDDEN: response not found' using errcode = '42501';
  end if;
  if resp.status = 'submitted' and not is_team then
    raise exception 'FORBIDDEN: this form was already submitted' using errcode = '42501';
  end if;
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 200000 then
    raise exception 'VALIDATION: answers are too large' using errcode = '23514';
  end if;

  select k into bad from jsonb_object_keys(p_answers) k
  where not exists (
    select 1 from public.intake_form_fields fl
    where fl.form_id = resp.form_id and fl.version = resp.form_version
      and fl.id::text = k and fl.type <> 'section_header')
  limit 1;
  if bad is not null then
    raise exception 'VALIDATION: unknown field' using errcode = '23514';
  end if;

  select fl.label into bad from public.intake_form_fields fl
  where fl.form_id = resp.form_id and fl.version = resp.form_version and fl.type = 'file_upload'
    and coalesce(p_answers->>(fl.id::text), '') <> ''
    and not exists (select 1 from public.files fi
                    where fi.id = app.try_uuid(p_answers->>(fl.id::text))
                      and fi.client_id = resp.client_id and fi.deleted_at is null)
  limit 1;
  if bad is not null then
    raise exception 'VALIDATION: file for "%" was not found', bad using errcode = '23514';
  end if;

  if p_submit then
    select fl.label into missing from public.intake_form_fields fl
    where fl.form_id = resp.form_id and fl.version = resp.form_version and fl.required
      and (p_answers->(fl.id::text) is null
           or p_answers->(fl.id::text) in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, 'false'::jsonb))
    order by fl.position limit 1;
    if missing is not null then
      raise exception 'VALIDATION: "%" is required', missing using errcode = '23514';
    end if;
  end if;

  update public.form_responses
  set answers = p_answers,
      status = case when p_submit then 'submitted'::public.form_response_status else status end,
      submitted_at = case when p_submit and submitted_at is null then now() else submitted_at end,
      submitted_by = case when p_submit and submitted_by is null then auth.uid() else submitted_by end
  where id = resp.id;

  if p_submit and resp.status = 'draft' then
    insert into public.activities (workspace_id, client_id, kind, source, visibility, subject, actor_id, actor_kind, created_by)
    values (resp.workspace_id, resp.client_id, 'system', 'system', 'client',
            'Intake form submitted: ' || (select name from public.intake_forms where id = resp.form_id),
            auth.uid(), case when is_team then 'member' else 'client' end::public.actor_kind, auth.uid());
  end if;
  return case when p_submit then 'submitted'::public.form_response_status else resp.status end;
end;
$$;

create or replace function public.save_form_response(p_response uuid, p_answers jsonb, p_submit boolean)
returns public.form_response_status
language sql security invoker set search_path = ''
as $$ select app.save_form_response(p_response, p_answers, p_submit) $$;

-- Portal writes go through save_form_response only (replaces the broad Phase 1 policy).
drop policy form_responses_update_portal on public.form_responses;

-- ------------------------------------------------------------- file requests ------

-- Portal users still read open/fulfilled requests (0007); they fulfil them only through the RPC.
drop policy file_requests_fulfil_portal on public.file_requests;

/*
 * Marks a request fulfilled by an uploaded file of the same client. Portal users may only
 * use client-visible files they uploaded themselves; the team may use any file of the client.
 */
create or replace function app.fulfil_file_request(p_request uuid, p_file uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  req public.file_requests;
  fi public.files;
  is_team boolean;
begin
  select * into req from public.file_requests where id = p_request for update;
  if req.id is null then
    raise exception 'FORBIDDEN: request not found' using errcode = '42501';
  end if;
  is_team := app.is_member(req.workspace_id) and app.can_access_client(req.client_id);
  if not (is_team or app.is_portal_user_for(req.client_id)) then
    raise exception 'FORBIDDEN: request not found' using errcode = '42501';
  end if;
  if req.status <> 'open' then
    raise exception 'CONFLICT: this request is no longer open' using errcode = '23514';
  end if;
  select * into fi from public.files where id = p_file and client_id = req.client_id and deleted_at is null;
  if fi.id is null or (not is_team and (fi.uploaded_by is distinct from auth.uid() or fi.visibility <> 'client')) then
    raise exception 'VALIDATION: file not found' using errcode = '23514';
  end if;

  update public.file_requests
  set status = 'fulfilled', fulfilled_file_id = fi.id, fulfilled_at = now()
  where id = req.id;

  insert into public.activities (workspace_id, client_id, kind, source, visibility, subject, actor_id, actor_kind, created_by)
  values (req.workspace_id, req.client_id, 'system', 'system', 'client', 'File received: ' || req.title,
          auth.uid(), case when is_team then 'member' else 'client' end::public.actor_kind, auth.uid());
end;
$$;

create or replace function public.fulfil_file_request(p_request uuid, p_file uuid)
returns void
language sql security invoker set search_path = ''
as $$ select app.fulfil_file_request(p_request, p_file) $$;

-- -------------------------------------------------------- checklist templates ------

/* Applies a template to a client: items get due dates from offset_days. Team with access. */
create or replace function app.apply_checklist_template(p_client uuid, p_template uuid)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  t public.checklist_templates;
  cl uuid;
  it jsonb;
  pos int := 0;
begin
  select * into t from public.checklist_templates where id = p_template;
  if t.id is null or app.client_workspace(p_client) is distinct from t.workspace_id
     or not app.can_access_client(p_client) then
    raise exception 'FORBIDDEN: template or client not found' using errcode = '42501';
  end if;
  insert into public.checklists (workspace_id, client_id, template_id, name, created_by)
  values (t.workspace_id, p_client, t.id, t.name, auth.uid())
  returning id into cl;
  for it in select * from jsonb_array_elements(t.items) loop
    pos := pos + 1;
    insert into public.checklist_items (workspace_id, client_id, checklist_id, title, required, due_date, position)
    values (t.workspace_id, p_client, cl, it->>'title', coalesce((it->>'required')::boolean, true),
            case when it ? 'offset_days' then current_date + (it->>'offset_days')::int end, pos);
  end loop;
  return cl;
end;
$$;

create or replace function public.apply_checklist_template(p_client uuid, p_template uuid)
returns uuid
language sql security invoker set search_path = ''
as $$ select app.apply_checklist_template(p_client, p_template) $$;

-- Checklist item done state records who and when.
create or replace function app.checklist_item_done()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.done_at is not null and old.done_at is null then
    new.done_by := coalesce(new.done_by, auth.uid());
  elsif new.done_at is null then
    new.done_by := null;
  end if;
  return new;
end;
$$;
create trigger checklist_items_done before update of done_at on public.checklist_items
  for each row execute function app.checklist_item_done();

-- ---------------------------------------------------------------- privileges ------

revoke all on function
  app.log_client_change(), app.normalize_website(text), app.import_clients(uuid, jsonb),
  app.publish_form_version(uuid, jsonb), app.save_form_response(uuid, jsonb, boolean),
  app.fulfil_file_request(uuid, uuid), app.apply_checklist_template(uuid, uuid),
  app.checklist_item_done(),
  public.import_clients(uuid, jsonb), public.publish_form_version(uuid, jsonb),
  public.save_form_response(uuid, jsonb, boolean), public.fulfil_file_request(uuid, uuid),
  public.apply_checklist_template(uuid, uuid)
  from public, anon;
grant execute on function
  app.normalize_website(text), app.import_clients(uuid, jsonb), app.publish_form_version(uuid, jsonb),
  app.save_form_response(uuid, jsonb, boolean), app.fulfil_file_request(uuid, uuid),
  app.apply_checklist_template(uuid, uuid),
  public.import_clients(uuid, jsonb), public.publish_form_version(uuid, jsonb),
  public.save_form_response(uuid, jsonb, boolean), public.fulfil_file_request(uuid, uuid),
  public.apply_checklist_template(uuid, uuid)
  to authenticated, service_role;
