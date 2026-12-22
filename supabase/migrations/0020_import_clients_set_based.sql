-- Phase 4 follow-up: client CSV import performance.
--
-- The Phase 3 import checked duplicates with one query per row. Under RLS those queries
-- cannot use the normalised-website index ahead of the policy check, so each row scanned
-- the workspace's clients and contacts again (quadratic), and four statements ran per
-- row. A 444-row import took ~4 s on an idle machine and hit the 8 s statement timeout
-- on a loaded one; 2,000 rows (the documented limit) could never finish.
--
-- Same rules, same result shape, still one transaction with the caller's RLS:
-- existing websites/emails are read once, decisions are made in memory in file order,
-- then clients, contacts and decision makers are written in three set-based statements.

create or replace function app.import_clients(p_workspace uuid, p_rows jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  r jsonb;
  i int := 0;
  skipped jsonb := '[]'::jsonb;
  site text;
  mail text;
  known_sites text[];
  known_mails text[];
  ords int[] := '{}';
  client_ids uuid[] := '{}';
  contact_ids uuid[] := '{}';
begin
  if not app.has_role(p_workspace, '{owner,admin}') then
    raise exception 'FORBIDDEN: only owners and admins import clients' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'VALIDATION: up to 2000 rows per import' using errcode = '23514';
  end if;

  -- Existing websites and emails: one scan each, then extended in memory as rows are accepted.
  select coalesce(array_agg(s), '{}') into known_sites
    from (select app.normalize_website(c.website) as s from public.clients c
           where c.workspace_id = p_workspace and c.deleted_at is null) x
   where s is not null;
  select coalesce(array_agg(lower(ct.email::text)), '{}') into known_mails
    from public.contacts ct
   where ct.workspace_id = p_workspace and ct.deleted_at is null and ct.email is not null;

  -- Decide which rows to create (same rules and order as before), without writing yet.
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    site := app.normalize_website(r->>'website');
    mail := nullif(lower(trim(coalesce(r->>'contact_email', ''))), '');
    if site is not null and site = any(known_sites) then
      skipped := skipped || jsonb_build_object('row', i, 'reason', 'A client with this website already exists');
      continue;
    end if;
    if mail is not null and mail = any(known_mails) then
      skipped := skipped || jsonb_build_object('row', i, 'reason', 'A contact with this email already exists');
      continue;
    end if;
    ords := ords || i;
    client_ids := client_ids || pg_catalog.gen_random_uuid();
    contact_ids := contact_ids || case when nullif(r->>'contact_name', '') is not null
                                       then pg_catalog.gen_random_uuid() end;
    if site is not null then known_sites := known_sites || site; end if;
    if mail is not null then known_mails := known_mails || mail; end if;
  end loop;

  -- Then write in three set-based statements (one transaction with the caller's RLS).
  insert into public.clients (id, workspace_id, name, website, industry, status, renewal_date,
                              monthly_value_minor, currency, created_by)
  select u.cid, p_workspace, t.r->>'name', nullif(t.r->>'website', ''), nullif(t.r->>'industry', ''),
         coalesce(nullif(t.r->>'status', ''), 'lead')::public.client_status,
         nullif(t.r->>'renewal_date', '')::date,
         coalesce(nullif(t.r->>'monthly_value_minor', '')::bigint, 0),
         (select w.currency from public.workspaces w where w.id = p_workspace), auth.uid()
    from unnest(ords, client_ids) as u(ord, cid)
    join jsonb_array_elements(p_rows) with ordinality as t(r, ord) on t.ord = u.ord
   order by u.ord;

  insert into public.contacts (id, workspace_id, client_id, full_name, email, phone, created_by)
  select u.kid, p_workspace, u.cid, t.r->>'contact_name',
         nullif(lower(trim(coalesce(t.r->>'contact_email', ''))), ''), nullif(t.r->>'contact_phone', ''), auth.uid()
    from unnest(ords, client_ids, contact_ids) as u(ord, cid, kid)
    join jsonb_array_elements(p_rows) with ordinality as t(r, ord) on t.ord = u.ord
   where u.kid is not null;

  update public.clients c set decision_maker_contact_id = u.kid
    from unnest(client_ids, contact_ids) as u(cid, kid)
   where c.id = u.cid and u.kid is not null;

  return jsonb_build_object('created', coalesce(array_length(ords, 1), 0), 'skipped', skipped);
end;
$$;
