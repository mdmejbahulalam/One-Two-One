-- Phase 3: client history and trash, CSV import, intake responses (visibility + narrow portal
-- writes), form versions, file requests and checklist templates.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- ---- status changes and trash are logged by the database ----
reset role; select tests.authenticate_as('owner@northwind.test');
update public.clients set status = 'onboarding' where id = '33333333-0000-4000-8000-000000000004';
select is(tests.count($$ select 1 from public.activities where client_id = '33333333-0000-4000-8000-000000000004'
                         and kind = 'status_change' and metadata->>'to' = 'onboarding' $$), 1::bigint,
  'a status change is written to the timeline');

reset role; select tests.authenticate_as('mia@northwind.test');
select ok(tests.blocked($$ update public.clients set deleted_at = now() where id = '33333333-0000-4000-8000-000000000001' $$),
  'a member cannot move a client to Trash');

reset role; select tests.authenticate_as('owner@northwind.test');
update public.clients set deleted_at = now() where id = '33333333-0000-4000-8000-000000000002';
reset role;
select is((select count(*)::int from public.audit_logs where action = 'client.deleted'
           and entity_id = '33333333-0000-4000-8000-000000000002'), 1, 'trash is audited');
select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$ select 1 from public.clients where id = '33333333-0000-4000-8000-000000000002' $$), 0::bigint,
  'an assigned member no longer sees a trashed client');
reset role; select tests.authenticate_as('portal@lumendental.test');
select is(tests.count($$ select 1 from public.clients $$), 0::bigint, 'nor does its portal user');
reset role; select tests.authenticate_as('owner@northwind.test');
update public.clients set deleted_at = null where id = '33333333-0000-4000-8000-000000000002';
reset role;
select is((select count(*)::int from public.audit_logs where action = 'client.restored'
           and entity_id = '33333333-0000-4000-8000-000000000002'), 1, 'restore is audited');

-- ---- CSV import ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.import_clients('22222222-0000-4000-8000-000000000001', '[{"name": "X"}]') $$,
  '42501', null, 'members cannot import');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.import_clients('22222222-0000-4000-8000-000000000001', '[{"name": "X"}]') $$,
  '42501', null, 'nobody imports into another workspace');

reset role; select tests.authenticate_as('owner@northwind.test');
select is(public.import_clients('22222222-0000-4000-8000-000000000001', $j$[
  {"name": "Fresh Florist", "website": "https://freshflorist.example", "status": "lead",
   "contact_name": "Fern Gale", "contact_email": "fern@freshflorist.test"},
  {"name": "Acme again", "website": "https://www.ACMEBAKERY.example/"},
  {"name": "Ben's other shop", "contact_name": "Ben Carter", "contact_email": "BEN@acmebakery.test"},
  {"name": "Florist twin", "website": "freshflorist.example"}
]$j$), $j${"created": 1, "skipped": [
  {"row": 2, "reason": "A client with this website already exists"},
  {"row": 3, "reason": "A contact with this email already exists"},
  {"row": 4, "reason": "A client with this website already exists"}]}$j$::jsonb,
  'import creates new clients and reports duplicates (existing and within the file)');
select is((select ct.full_name from public.clients c join public.contacts ct on ct.id = c.decision_maker_contact_id
           where c.name = 'Fresh Florist'), 'Fern Gale', 'the imported contact is the decision maker');
select throws_ok($$ select public.import_clients('22222222-0000-4000-8000-000000000001',
                     (select jsonb_agg(jsonb_build_object('name', 'Row ' || g)) from generate_series(1, 2001) g)) $$,
  '23514', null, 'at most 2000 rows');
select throws_ok($$ select public.import_clients('22222222-0000-4000-8000-000000000001',
                     '[{"name": "Good row"}, {"name": "Bad status", "status": "vip"}]') $$,
  '22P02', null, 'a bad row fails the whole import');
select is(tests.count($$ select 1 from public.clients where name = 'Good row' $$), 0::bigint,
  'and nothing from it is kept');

-- ---- intake responses: visibility ----
reset role; select tests.authenticate_as('owner@northwind.test');
insert into public.form_responses (id, client_id, form_id, form_version, contact_id)
values ('eeeeeeee-0000-4000-8000-000000000219', '33333333-0000-4000-8000-000000000002',
        'eeeeeeee-0000-4000-8000-000000000201', 1, '44444444-0000-4000-8000-000000000003');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select set_eq($$ select id from public.form_responses $$,
  $$ values ('eeeeeeee-0000-4000-8000-000000000211'::uuid) $$, 'a portal user sees only their client''s responses');
reset role; select tests.authenticate_as('portal@lumendental.test');
select set_eq($$ select id from public.form_responses $$,
  $$ values ('eeeeeeee-0000-4000-8000-000000000219'::uuid) $$, 'another portal user sees only theirs');
select is(tests.count($$ select 1 from public.intake_form_fields where form_id = 'eeeeeeee-0000-4000-8000-000000000201' $$),
  5::bigint, 'and can read the fields of the version they answer');
reset role; select tests.authenticate_as('leo@northwind.test');
select is(tests.count($$ select 1 from public.form_responses $$), 0::bigint,
  'a member without access to those clients sees no responses');
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$ select 1 from public.form_responses $$), 3::bigint,
  'an assigned member sees responses of assigned clients');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$ select 1 from public.form_responses where workspace_id = '22222222-0000-4000-8000-000000000001' $$),
  0::bigint, 'another workspace sees none');

-- ---- intake responses: portal writes only through save_form_response ----
reset role; select tests.authenticate_as('portal@lumendental.test');
select ok(tests.blocked($$ update public.form_responses set answers = '{}' where id = 'eeeeeeee-0000-4000-8000-000000000219' $$),
  'a portal user cannot update a response directly');
select is(public.save_form_response('eeeeeeee-0000-4000-8000-000000000219',
  '{"eeeeeeee-0000-4000-8000-0000000002a2": "Implants"}', false)::text, 'draft', 'autosave keeps a draft');
select throws_ok($$ select public.save_form_response('eeeeeeee-0000-4000-8000-000000000219', '{"password": "x"}', false) $$,
  '23514', null, 'unknown keys are refused');
select throws_ok($$ select public.save_form_response('eeeeeeee-0000-4000-8000-000000000219',
                     '{"eeeeeeee-0000-4000-8000-0000000002a1": "x"}', false) $$,
  '23514', null, 'section headers take no answer');
select throws_ok($$ select public.save_form_response('eeeeeeee-0000-4000-8000-000000000219',
                     '{"eeeeeeee-0000-4000-8000-0000000002a2": "Implants"}', true) $$,
  '23514', 'VALIDATION: "Goals" is required', 'submit needs every required field');
select is(public.save_form_response('eeeeeeee-0000-4000-8000-000000000219',
  '{"eeeeeeee-0000-4000-8000-0000000002a2": "Implants", "eeeeeeee-0000-4000-8000-0000000002a4": ["More calls"],
    "eeeeeeee-0000-4000-8000-0000000002a5": true}', true)::text, 'submitted', 'a complete form submits');
select throws_ok($$ select public.save_form_response('eeeeeeee-0000-4000-8000-000000000219', '{}', false) $$,
  '42501', null, 'a submitted form is frozen for the portal');
select is(tests.count($$ select 1 from public.activities where client_id = '33333333-0000-4000-8000-000000000002'
                         and subject like 'Intake form submitted%' $$), 1::bigint,
  'submission shows on the client-visible timeline');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.save_form_response('eeeeeeee-0000-4000-8000-000000000219', '{}', false) $$,
  '42501', null, 'another client''s portal user cannot write it');
reset role; select tests.authenticate_as('mia@northwind.test');
select is(public.save_form_response('eeeeeeee-0000-4000-8000-000000000219',
  '{"eeeeeeee-0000-4000-8000-0000000002a2": "Implants and whitening", "eeeeeeee-0000-4000-8000-0000000002a4": ["More calls"],
    "eeeeeeee-0000-4000-8000-0000000002a5": true}', false)::text, 'submitted', 'the assigned team can correct a submission');

-- ---- form versions ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.publish_form_version('eeeeeeee-0000-4000-8000-000000000201',
                     '[{"type": "text", "label": "Q"}]') $$, '42501', null, 'members cannot publish forms');
reset role; select tests.authenticate_as('owner@northwind.test');
select is(public.publish_form_version('eeeeeeee-0000-4000-8000-000000000201',
  '[{"type": "text", "label": "Main services", "required": true}, {"type": "file_upload", "label": "Logo"}]'), 2,
  'publishing a form with answers creates a new version');
select is(tests.count($$ select 1 from public.intake_form_fields where form_id = 'eeeeeeee-0000-4000-8000-000000000201' and version = 1 $$),
  5::bigint, 'existing responses keep their version''s fields');
select is(public.publish_form_version('eeeeeeee-0000-4000-8000-000000000201',
  '[{"type": "section_header", "label": "About you", "required": true}, {"type": "text", "label": "Main services"}]'), 2,
  'an unanswered version is edited in place');
select is(tests.count($$ select 1 from public.intake_form_fields where form_id = 'eeeeeeee-0000-4000-8000-000000000201'
                         and version = 2 and required $$), 0::bigint, 'section headers are never required');
select throws_ok($$ select public.publish_form_version('eeeeeeee-0000-4000-8000-000000000201', '[{"type": "secret", "label": "Password"}]') $$,
  '22P02', null, 'there is no secret field type');

-- ---- file requests ----
reset role; select tests.authenticate_as('portal@quarrycoffee.test');
select is(tests.count($$ select 1 from public.file_requests $$), 1::bigint, 'portal users see their open requests');
insert into public.files (id, client_id, storage_path, name, mime_type, size_bytes, visibility, uploaded_by, uploaded_by_kind)
values ('77777777-0000-4000-8000-0000000000f1', '33333333-0000-4000-8000-000000000021',
        '22222222-0000-4000-8000-000000000002/33333333-0000-4000-8000-000000000021/menu.pdf', 'menu.pdf',
        'application/pdf', 1024, 'client', tests.user_id('portal@quarrycoffee.test'), 'client');
select ok(tests.blocked($$ update public.file_requests set status = 'fulfilled' $$),
  'a portal user cannot update a request directly');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.fulfil_file_request((select id from public.file_requests where title = 'Latest menu'),
                     '77777777-0000-4000-8000-0000000000f1') $$, '42501', null, 'nor fulfil another client''s request');
reset role; select tests.authenticate_as('portal@quarrycoffee.test');
select lives_ok($$ select public.fulfil_file_request(
                    (select id from public.file_requests where title = 'Latest menu'), '77777777-0000-4000-8000-0000000000f1') $$,
  'uploading their file fulfils the request');
select throws_ok($$ select public.fulfil_file_request(
                     (select id from public.file_requests where title = 'Latest menu'), '77777777-0000-4000-8000-0000000000f1') $$,
  '23514', null, 'a request is fulfilled once');
reset role;
select is((select status::text from public.file_requests where title = 'Latest menu'), 'fulfilled', 'request is fulfilled');

-- ---- checklist templates ----
select tests.authenticate_as('mia@northwind.test');
select lives_ok($$ select public.apply_checklist_template('33333333-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000301') $$,
  'an assigned member applies a template');
select is(tests.count($$ select 1 from public.checklist_items where client_id = '33333333-0000-4000-8000-000000000002'
                         and due_date = current_date + 3 $$), 2::bigint, 'items get due dates from the template offsets');
update public.checklist_items set done_at = now() where client_id = '33333333-0000-4000-8000-000000000002' and title = 'GSC access granted';
select is((select done_by from public.checklist_items where client_id = '33333333-0000-4000-8000-000000000002'
           and title = 'GSC access granted'), tests.user_id('mia@northwind.test'), 'done items record who did them');
reset role; select tests.authenticate_as('leo@northwind.test');
select throws_ok($$ select public.apply_checklist_template('33333333-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000301') $$,
  '42501', null, 'not on clients they cannot access');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.apply_checklist_template('33333333-0000-4000-8000-000000000021', 'eeeeeeee-0000-4000-8000-000000000301') $$,
  '42501', null, 'nor with another workspace''s template');

select * from finish();
rollback;
