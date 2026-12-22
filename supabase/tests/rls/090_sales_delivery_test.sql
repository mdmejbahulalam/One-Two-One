-- Phase 4: proposal totals and status rules, accept → contract snapshot, e-signatures,
-- locked contracts, project templates, portal task visibility and deliverable QC.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- ---- totals are computed by the database ----
reset role; select tests.authenticate_as('admin@northwind.test');
insert into public.proposal_items (proposal_id, workspace_id, client_id, position, description, quantity, unit_price_minor, amount_minor)
values ('99999999-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000004',
        2, 'Keyword research', 2.5, 1999, 1);
select is((select amount_minor from public.proposal_items where description = 'Keyword research'), 4998::bigint,
  'line amount = quantity × unit price, rounded (client value ignored)');
select is((select subtotal_minor from public.proposals where id = '99999999-0000-4000-8000-000000000003'), 154998::bigint,
  'proposal subtotal is the sum of its lines');

-- ---- proposal status rules ----
reset role; select tests.authenticate_as('mia@northwind.test');
insert into public.proposals (workspace_id, client_id, number, title, currency)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'x', 'Mia draft', 'EUR');
select is((select currency::text from public.proposals where title = 'Mia draft'), 'USD', 'currency comes from the workspace');
insert into public.proposals (workspace_id, client_id, title)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Numbered A'),
       ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Numbered B');
select ok((select bool_and(number ~ '^PRO-[0-9]{4,}$') and count(distinct number) = 2
             from public.proposals where title in ('Numbered A', 'Numbered B')),
  'proposals inserted without a number get distinct numbers from the trigger');
select ok(tests.blocked($$ update public.proposals set status = 'sent' where title = 'Mia draft' $$),
  'a member cannot send a proposal');
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ update public.proposals set status = 'sent' where title = 'Mia draft' $$,
  '23514', 'VALIDATION: Add at least one fee line before sending.', 'a proposal needs a fee line to be sent');
select throws_ok($$ update public.proposals set title = 'Changed' where id = '99999999-0000-4000-8000-000000000002' $$,
  '23514', null, 'a sent proposal cannot be edited');
select throws_ok($$ update public.proposals set status = 'accepted' where id = '99999999-0000-4000-8000-000000000002' $$,
  '42501', null, 'the team cannot mark a proposal accepted');

-- ---- portal: view and accept (Lumen proposal 0002 is sent, with a template on accept) ----
update public.proposals set status = 'draft' where id = '99999999-0000-4000-8000-000000000002';
update public.proposals set project_template_id = 'eeeeeeee-0000-4000-8000-000000000601', client_status_on_accept = 'active'
 where id = '99999999-0000-4000-8000-000000000002';
update public.proposals set status = 'sent' where id = '99999999-0000-4000-8000-000000000002';
update public.clients set status = 'onboarding' where id = '33333333-0000-4000-8000-000000000002';

reset role; select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.accept_proposal('99999999-0000-4000-8000-000000000002') $$,
  'P0002', null, 'another client''s portal user cannot accept');
select throws_ok($$ select public.mark_proposal_viewed('99999999-0000-4000-8000-000000000003') $$,
  'P0002', null, 'portal cannot touch draft proposals of other clients');

reset role; select tests.authenticate_as('portal@lumendental.test');
select ok(tests.blocked($$ update public.proposals set status = 'accepted' where id = '99999999-0000-4000-8000-000000000002' $$),
  'portal cannot update a proposal directly');
select public.mark_proposal_viewed('99999999-0000-4000-8000-000000000002');
select is((select status::text from public.proposals where id = '99999999-0000-4000-8000-000000000002'), 'viewed',
  'opening a sent proposal marks it viewed');
select lives_ok($$ select public.accept_proposal('99999999-0000-4000-8000-000000000002') $$, 'the client accepts');
select is((select status::text from public.proposals where id = '99999999-0000-4000-8000-000000000002'), 'accepted',
  'proposal is accepted');
select throws_ok($$ select public.accept_proposal('99999999-0000-4000-8000-000000000002') $$,
  '23514', null, 'a proposal is accepted only once');

reset role;
select is((select count(*)::int from public.contracts where proposal_id = '99999999-0000-4000-8000-000000000002'), 1,
  'accepting creates one contract');
select is((select status::text from public.contracts where proposal_id = '99999999-0000-4000-8000-000000000002'), 'sent',
  'the contract waits for a signature');
select is((select body_sha256 from public.contracts where proposal_id = '99999999-0000-4000-8000-000000000002'),
          (select encode(extensions.digest(body_snapshot::text, 'sha256'), 'hex') from public.contracts
            where proposal_id = '99999999-0000-4000-8000-000000000002'),
  'body_sha256 is the SHA-256 of the snapshot');
select is((select body_snapshot#>>'{client,name}' from public.contracts where proposal_id = '99999999-0000-4000-8000-000000000002'),
  'Lumen Dental', 'the snapshot is built from database rows');
select is((select jsonb_array_length(body_snapshot->'items') from public.contracts
            where proposal_id = '99999999-0000-4000-8000-000000000002'), 1, 'the snapshot holds the fee lines');
select is((select count(*)::int from public.projects where proposal_id = '99999999-0000-4000-8000-000000000002'), 1,
  'accepting creates the project from the chosen template');
select is((select count(*)::int from public.tasks t join public.projects p on p.id = t.project_id
            where p.proposal_id = '99999999-0000-4000-8000-000000000002'), 1, 'with the template''s tasks');
select is((select status::text from public.clients where id = '33333333-0000-4000-8000-000000000002'), 'active',
  'and moves the client to the chosen status');

-- ---- signing ----
create temp table t_contract on commit drop as
  select id from public.contracts where proposal_id = '99999999-0000-4000-8000-000000000002';
grant select on t_contract to authenticated;

select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.signing_consent_text((select id from t_contract)) $$, 'P0002', null,
  'another client cannot read the consent text');
reset role; select tests.authenticate_as('portal@lumendental.test');
select ok(public.signing_consent_text((select id from t_contract)) ~ 'authorised to sign it for Lumen Dental\.$',
  'consent text names the client');
select throws_ok($$ select public.sign_contract((select id from t_contract), 'Lena Ortiz', 'I agree', '203.0.113.7', 'UA') $$,
  '23514', 'VALIDATION: Please tick the consent box to sign.', 'signing needs the exact consent text');
select throws_ok($$ select public.sign_contract((select id from t_contract), ' ', public.signing_consent_text((select id from t_contract)), null, null) $$,
  '23514', null, 'signing needs a typed name');
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ select public.sign_contract((select id from t_contract), 'Nora Whitfield',
                     public.signing_consent_text((select id from t_contract)), null, null) $$,
  '23514', null, 'the agency cannot countersign before the client');
reset role; select tests.authenticate_as('portal@lumendental.test');
select lives_ok($$ select public.sign_contract((select id from t_contract), 'Lena Ortiz',
                   public.signing_consent_text((select id from t_contract)), '203.0.113.7, 10.0.0.1', 'Mozilla/5.0 test') $$,
  'the client signs');
reset role;
select is((select status::text from public.contracts where id = (select id from t_contract)), 'signed', 'contract is signed');
select isnt((select locked_at from public.contracts where id = (select id from t_contract)), null, 'contract is locked');
select is((select ip from public.signatures where contract_id = (select id from t_contract)), null::inet,
  'an IP that does not parse is stored as null');
select is((select signer_email::text from public.signatures where contract_id = (select id from t_contract)),
  'portal@lumendental.test', 'signer email comes from the account');
select is((select s.body_sha256 = c.body_sha256 from public.signatures s join public.contracts c on c.id = s.contract_id
            where s.contract_id = (select id from t_contract)), true, 'the signature records the body hash');
select is((select count(*)::int from public.audit_logs where action = 'contract.signed'
            and entity_id = (select id from t_contract)), 1, 'signing is audited');

select tests.authenticate_as('portal@lumendental.test');
select throws_ok($$ select public.sign_contract((select id from t_contract), 'Lena Ortiz',
                     public.signing_consent_text((select id from t_contract)), null, null) $$,
  '23514', null, 'a contract is signed by the client once');
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ update public.contracts set body_snapshot = '{"title": "x"}' where id = (select id from t_contract) $$,
  '42501', null, 'a locked contract''s body cannot be updated');
select ok(tests.blocked($$ update public.signatures set signer_name = 'Someone else' where contract_id = (select id from t_contract) $$),
  'signatures are immutable');
select ok(tests.blocked($$ delete from public.signatures where contract_id = (select id from t_contract) $$),
  'signatures cannot be deleted');
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.sign_contract((select id from t_contract), 'Mia Laurent', 'x', null, null) $$,
  'P0002', null, 'a member cannot countersign');
reset role; select tests.authenticate_as('owner@northwind.test');
select lives_ok($$ select public.sign_contract((select id from t_contract), 'Nora Whitfield',
                   public.signing_consent_text((select id from t_contract)), null, null) $$, 'an owner countersigns');
select is(tests.count($$ select 1 from public.signatures where contract_id = (select id from t_contract) $$), 2::bigint,
  'both signatures are recorded');

-- ---- signed PDF ----
reset role;
insert into public.files (id, workspace_id, client_id, storage_path, name, mime_type, size_bytes, visibility, uploaded_by, uploaded_by_kind)
values ('77777777-0000-4000-8000-0000000009a1', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002',
        '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000002/pdf-test', 'contract.pdf',
        'application/pdf', 100, 'client', tests.user_id('portal@lumendental.test'), 'client'),
       ('77777777-0000-4000-8000-0000000009a2', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002',
        '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000002/png-test', 'x.png',
        'image/png', 100, 'client', tests.user_id('portal@lumendental.test'), 'client');
select tests.authenticate_as('portal@lumendental.test');
select throws_ok($$ select public.attach_contract_pdf((select id from t_contract), '77777777-0000-4000-8000-0000000009a2') $$,
  '23514', null, 'only a PDF can be attached');
select lives_ok($$ select public.attach_contract_pdf((select id from t_contract), '77777777-0000-4000-8000-0000000009a1') $$,
  'the signer attaches the rendered PDF');
reset role;
select is((select signed_pdf_file_id from public.contracts where id = (select id from t_contract)),
  '77777777-0000-4000-8000-0000000009a1'::uuid, 'the contract points at its signed PDF');
select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.attach_contract_pdf((select id from t_contract), '77777777-0000-4000-8000-0000000009a1') $$,
  'P0002', null, 'another client cannot attach a PDF');

-- ---- project templates ----
reset role; select tests.authenticate_as('leo@northwind.test');
select throws_ok($$ select public.create_project_from_template('33333333-0000-4000-8000-000000000001',
                     'eeeeeeee-0000-4000-8000-000000000601', 'Nope', current_date) $$,
  'P0002', null, 'a member cannot create a project for an unassigned client');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.create_project_from_template('33333333-0000-4000-8000-000000000021',
                     'eeeeeeee-0000-4000-8000-000000000601', 'Nope', current_date) $$,
  'P0002', null, 'a template from another workspace cannot be used');
reset role; select tests.authenticate_as('mia@northwind.test');
create temp table t_project on commit drop as
  select public.create_project_from_template('33333333-0000-4000-8000-000000000008',
         'eeeeeeee-0000-4000-8000-000000000601', 'Clinic launch', date '2027-03-01') as id;
select is((select due_date from public.milestones where project_id = (select id from t_project)), date '2027-03-15',
  'milestone due date = start + offset');
select is((select due_date from public.tasks where project_id = (select id from t_project)), date '2027-03-04',
  'task due date = start + offset');
select is((select end_date from public.projects where id = (select id from t_project)), date '2027-03-15',
  'project ends at the latest due date');

-- ---- portal task visibility ----
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$ select 1 from public.tasks where visibility = 'internal' $$), 0::bigint,
  'a portal user cannot see internal tasks');
select is(tests.count($$ select 1 from public.tasks where id = '66666666-0000-4000-8000-000000000002' $$), 1::bigint,
  'but sees client-visible tasks of its own client');
select is(tests.count($$ select 1 from public.milestones where visibility = 'internal' $$), 0::bigint,
  'nor internal milestones');
select is(tests.count($$ select 1 from public.task_comments where visibility = 'internal' $$), 0::bigint,
  'nor internal task comments');

-- ---- task checklist and attachments ----
reset role; select tests.authenticate_as('mia@northwind.test');
select lives_ok($$ update public.tasks set checklist = '[{"id": "a", "title": "Draft", "done": true}]'
                   where id = '66666666-0000-4000-8000-000000000002' $$, 'a task keeps a checklist');
select throws_ok($$ update public.tasks set checklist = '{"x": 1}' where id = '66666666-0000-4000-8000-000000000002' $$,
  '23514', null, 'checklist must be an array');
select throws_ok($$ update public.files set task_id = '66666666-0000-4000-8000-000000000005'
                    where id = '77777777-0000-4000-8000-000000000003' $$,
  '23514', null, 'a file cannot be attached to another client''s task');

-- ---- deliverable QC ----
select throws_ok($$ update public.deliverables set status = 'shared' where id = 'dddddddd-0000-4000-8000-000000000003' $$,
  '42501', null, 'a deliverable cannot be shared before QC');
select throws_ok($$ select public.review_deliverable('dddddddd-0000-4000-8000-000000000003', 'pass', null) $$,
  '42501', null, 'the author cannot review their own deliverable');
reset role; select tests.authenticate_as('admin@northwind.test');
select throws_ok($$ select public.review_deliverable('dddddddd-0000-4000-8000-000000000003', 'fail', '') $$,
  '23514', null, 'failing QC needs a note');
select lives_ok($$ select public.review_deliverable('dddddddd-0000-4000-8000-000000000003', 'pass', 'Looks good') $$,
  'another team member passes QC');
select is((select status::text from public.deliverables where id = 'dddddddd-0000-4000-8000-000000000003'), 'qc_passed',
  'review and status move together');
select is(tests.count($$ select 1 from public.deliverable_reviews where deliverable_id = 'dddddddd-0000-4000-8000-000000000003' $$),
  1::bigint, 'the review is recorded');
reset role; select tests.authenticate_as('mia@northwind.test');
select lives_ok($$ update public.deliverables set status = 'shared' where id = 'dddddddd-0000-4000-8000-000000000003' $$,
  'after QC a member can share');

select * from finish();
rollback;
