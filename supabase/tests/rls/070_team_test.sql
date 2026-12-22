-- Phase 2: workspace creation, invitations, team changes, MFA assurance, workspace
-- guards, audit triggers and branding storage.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Fresh accounts: one verified, one not, plus the invitee for Northwind's pending invite.
reset role;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
  email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'founder@newco.test', '', now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'unverified@newco.test', '', null, '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'new.hire@northwind.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
-- Give Northwind's seeded pending invitation a token in the real format (43 url-safe chars).
update public.invitations set token_hash = app.token_hash(repeat('a', 43))
where id = 'eeeeeeee-0000-4000-8000-000000000001';

-- ---- create_workspace ----
reset role; select tests.authenticate_as('unverified@newco.test');
select throws_ok($$ select public.create_workspace('Nope', 'nope-agency', 'UTC', 'USD') $$,
  '42501', null, 'an unverified account cannot create a workspace');

reset role; select tests.authenticate_as('founder@newco.test');
select lives_ok($$ select public.create_workspace('NewCo Search', 'newco-search', 'Europe/Berlin', 'eur') $$,
  'a verified account creates a workspace');
select is((select role::text from public.memberships m join public.workspaces w on w.id = m.workspace_id
           where w.slug = 'newco-search' and m.user_id = tests.user_id('founder@newco.test')),
  'owner', 'the creator is the owner');
select is((select currency::text from public.workspaces where slug = 'newco-search'), 'EUR', 'currency is normalised');
reset role;
select is((select plan_id from public.subscriptions s join public.workspaces w on w.id = s.workspace_id
           where w.slug = 'newco-search'), 'free', 'a free subscription is created');
select is((select count(*)::int from public.audit_logs a join public.workspaces w on w.id = a.workspace_id
           where w.slug = 'newco-search' and a.action = 'member.added'), 1, 'owner membership is audited');
select tests.authenticate_as('founder@newco.test');
select throws_ok($$ select public.create_workspace('Dup', 'newco-search', 'UTC', 'USD') $$,
  '23505', null, 'slugs are unique');
select throws_ok($$ select public.create_workspace('Bad tz', 'bad-tz-agency', 'Mars/Olympus', 'USD') $$,
  null, null, 'an invalid timezone is rejected');
select throws_ok($$ insert into public.workspaces (name, slug, owner_id) values ('Direct', 'direct-insert', auth.uid()) $$,
  '42501', null, 'workspaces cannot be inserted directly');

-- ---- invitations ----
select throws_ok($$ insert into public.invitations (workspace_id, email, role, token_hash)
                    values ((select id from public.workspaces where slug = 'newco-search'), 'x@newco.test', 'member',
                            app.token_hash(repeat('b', 43))) $$,
  'P0001', null, 'the free plan (1 seat) has no room for an invitation');

reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, token_hash)
                    values ('22222222-0000-4000-8000-000000000001', 'sixth@northwind.test', 'member',
                            app.token_hash(repeat('c', 43))) $$,
  'P0001', null, 'seat limit counts members plus pending invitations (pro: 5)');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, token_hash)
                    values ('22222222-0000-4000-8000-000000000001', 'mia@northwind.test', 'member',
                            app.token_hash(repeat('d', 43))) $$,
  '23505', null, 'an existing member cannot be invited');
select throws_ok($$ update public.invitations set role = 'admin' where id = 'eeeeeeee-0000-4000-8000-000000000001' $$,
  '42501', null, 'an invitation cannot be edited, only revoked');

reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, token_hash)
                    values ('22222222-0000-4000-8000-000000000001', 'friend@northwind.test', 'member',
                            app.token_hash(repeat('e', 43))) $$,
  '42501', null, 'members cannot invite');

reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, token_hash)
                    values ('22222222-0000-4000-8000-000000000001', 'spy@bluepeak.test', 'member',
                            app.token_hash(repeat('f', 43))) $$,
  '42501', null, 'another workspace gets FORBIDDEN, not seat information');

-- Preview: anon can read only name/role/email/status for a valid token.
reset role; set local role anon;
select is((select status from public.invitation_preview(repeat('a', 43))), 'pending', 'anon can preview with the token');
select is((select workspace_name from public.invitation_preview(repeat('a', 43))), 'Northwind Search Co.',
  'preview shows the workspace name');
select is((select count(*)::int from public.invitation_preview(repeat('z', 43))), 0, 'a wrong token reveals nothing');
select throws_ok($$ select public.accept_invitation(repeat('a', 43)) $$, '42501', null, 'anon cannot accept');

-- Accept: email must match; single use.
reset role; select tests.authenticate_as('founder@newco.test');
select throws_ok($$ select public.accept_invitation(repeat('a', 43)) $$,
  '42501', null, 'a different account cannot accept the invitation');
reset role; select tests.authenticate_as('new.hire@northwind.test');
select is((select public.accept_invitation(repeat('a', 43))), '22222222-0000-4000-8000-000000000001'::uuid,
  'the invited account accepts');
select is((select role::text from public.memberships where workspace_id = '22222222-0000-4000-8000-000000000001'
           and user_id = auth.uid()), 'member', 'membership has the invited role');
select throws_ok($$ select public.accept_invitation(repeat('a', 43)) $$,
  'P0002', null, 'an invitation is single-use');
reset role;
select is((select count(*)::int from public.audit_logs where workspace_id = '22222222-0000-4000-8000-000000000001'
           and action in ('invitation.accepted', 'member.added') and created_at = now()), 2,
  'acceptance and the new membership are audited');

-- ---- remove_member (reassign first) ----
select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.remove_member('22222222-0000-4000-8000-000000000001', tests.user_id('leo@northwind.test')) $$,
  '42501', null, 'members cannot remove members');
reset role; select tests.authenticate_as('admin@northwind.test');
select is(tests.affected($$ delete from public.memberships where user_id = tests.user_id('leo@northwind.test') $$),
  0, 'there is no direct delete (removal goes through remove_member())');
select throws_ok($$ select public.remove_member('22222222-0000-4000-8000-000000000001', tests.user_id('leo@northwind.test')) $$,
  '23505', null, 'a member who still holds clients cannot be removed without reassignment');
select throws_ok($$ select public.remove_member('22222222-0000-4000-8000-000000000001', tests.user_id('owner@northwind.test')) $$,
  '42501', null, 'the owner cannot be removed');
select lives_ok($$ select public.remove_member('22222222-0000-4000-8000-000000000001',
                    tests.user_id('leo@northwind.test'), tests.user_id('mia@northwind.test')) $$,
  'removal with reassignment succeeds');
select is((select count(*)::int from public.memberships where user_id = tests.user_id('leo@northwind.test')),
  0, 'the member is gone');
reset role;
select is((select count(*)::int from public.client_assignments
           where client_id in ('33333333-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000005')
             and user_id = tests.user_id('mia@northwind.test')), 2, 'their clients moved to the new assignee');
select is((select count(*)::int from public.tasks where assignee_id = tests.user_id('leo@northwind.test')),
  0, 'none of their tasks stay assigned to them');
select is((select count(*)::int from public.audit_logs where action = 'member.removed'
           and entity_id = tests.user_id('leo@northwind.test')), 1, 'removal is audited');

-- ---- role change + MFA assurance ----
select tests.authenticate_as('admin@northwind.test');
select is(tests.affected($$ update public.memberships set role = 'admin' where user_id = tests.user_id('mia@northwind.test') $$),
  1, 'an admin without MFA changes a role at AAL1');
reset role;
-- Real auth.mfa_factors has no column defaults, so every NOT NULL column is given.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), tests.user_id('admin@northwind.test'), 'Test phone', 'totp', 'verified', now(), now());
select tests.authenticate_as('admin@northwind.test');
select is(tests.affected($$ update public.memberships set role = 'member' where user_id = tests.user_id('mia@northwind.test') $$),
  0, 'with MFA enrolled, a role change at AAL1 affects nothing');
select set_config('request.jwt.claims',
  json_build_object('sub', tests.user_id('admin@northwind.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(tests.affected($$ update public.memberships set role = 'member' where user_id = tests.user_id('mia@northwind.test') $$),
  1, 'at AAL2 the role change goes through');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'member.role_changed'
           and entity_id = tests.user_id('mia@northwind.test')), 2, 'role changes are audited with before/after');

-- ---- workspace guards ----
select tests.authenticate_as('admin@northwind.test');
select set_config('request.jwt.claims',
  json_build_object('sub', tests.user_id('admin@northwind.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ update public.workspaces set require_mfa = true where id = '22222222-0000-4000-8000-000000000001' $$,
  '42501', null, 'only the owner can require 2FA');
select throws_ok($$ update public.workspaces set owner_id = auth.uid() where id = '22222222-0000-4000-8000-000000000001' $$,
  '42501', null, 'owner_id cannot be changed directly');
select is(tests.affected($$ update public.workspaces set brand_color = '#336699' where id = '22222222-0000-4000-8000-000000000001' $$),
  1, 'an admin can change branding');
select throws_ok($$ update public.workspaces set logo_path = 'somewhere-else/logo.png' where id = '22222222-0000-4000-8000-000000000001' $$,
  '23514', null, 'logo_path must point into the workspace''s own branding folder');
select throws_ok($$ select public.transfer_ownership('22222222-0000-4000-8000-000000000001', auth.uid()) $$,
  '42501', null, 'an admin cannot transfer ownership');

-- ---- transfer_ownership ----
reset role; select tests.authenticate_as('owner@northwind.test');
select is(tests.affected($$ update public.workspaces set require_mfa = true where id = '22222222-0000-4000-8000-000000000001' $$),
  1, 'the owner can require 2FA');
select throws_ok($$ select public.transfer_ownership('22222222-0000-4000-8000-000000000001', tests.user_id('owner@bluepeak.test')) $$,
  '23514', null, 'ownership can only go to a member');
select lives_ok($$ select public.transfer_ownership('22222222-0000-4000-8000-000000000001', tests.user_id('admin@northwind.test')) $$,
  'the owner transfers ownership');
reset role;
select is((select owner_id from public.workspaces where id = '22222222-0000-4000-8000-000000000001'),
  tests.user_id('admin@northwind.test'), 'owner_id moved');
select is((select role::text from public.memberships where workspace_id = '22222222-0000-4000-8000-000000000001'
           and user_id = tests.user_id('owner@northwind.test')), 'admin', 'the previous owner is now an admin');

-- ---- branding storage ----
select tests.authenticate_as('owner@northwind.test'); -- now an admin
select lives_ok($$ insert into storage.objects (bucket_id, name, owner)
                   values ('branding', '22222222-0000-4000-8000-000000000001/logo-' || gen_random_uuid() || '.png', auth.uid()) $$,
  'an admin uploads a logo into their workspace folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
                    values ('branding', '22222222-0000-4000-8000-000000000002/logo-' || gen_random_uuid() || '.png', auth.uid()) $$,
  '42501', null, 'not into another workspace''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
                    values ('branding', '22222222-0000-4000-8000-000000000001/evil.html', auth.uid()) $$,
  '42501', null, 'only logo-{uuid}.{png|webp|svg} names');
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
                    values ('branding', '22222222-0000-4000-8000-000000000001/logo-' || gen_random_uuid() || '.png', auth.uid()) $$,
  '42501', null, 'members cannot upload logos');
select is(tests.count($$ select 1 from storage.objects where bucket_id = 'branding' $$), 1::bigint,
  'members can read their workspace logo');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$ select 1 from storage.objects where bucket_id = 'branding' $$), 1::bigint,
  'portal users can read their agency''s logo');
reset role; select tests.authenticate_as('sam@bluepeak.test');
select is(tests.count($$ select 1 from storage.objects where bucket_id = 'branding' $$), 0::bigint,
  'another workspace cannot see the logo');

select * from finish();
rollback;
