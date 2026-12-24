-- Phase 13: platform admin console — access, two-factor, logging, plans and suspension.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

create or replace function tests.as_staff(p_aal text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.user_id('staff@onetwoone.test'), 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- ================================================================ access ====
select tests.authenticate_as('owner@northwind.test');
select is(public.platform_access(), 'none', 'a workspace owner is not a platform admin');
select throws_ok($$ select public.platform_overview() $$, 'P0002', null, 'non-admins cannot read the console');
select throws_ok($$ select * from public.platform_workspaces() $$, 'P0002', null, 'non-admins cannot list workspaces');
select throws_ok($$ select public.platform_suspend('22222222-0000-4000-8000-000000000002', 'x') $$, 'P0002', null,
  'non-admins cannot suspend');
select is(tests.count($$select * from public.platform_admins$$)::int, 0, 'the admin list is not readable');
select is(tests.count($$select * from public.platform_audit_logs$$)::int, 0, 'the platform log is not readable');
select ok(tests.blocked($$ insert into public.platform_admins (user_id) values (tests.user_id('owner@northwind.test')) $$),
  'nobody can make themselves a platform admin');

reset role; select tests.as_staff('aal1');
select is(public.platform_access(), 'mfa', 'an admin without two-factor is asked for it');
select throws_ok($$ select public.platform_overview() $$, '42501', null, 'the console needs two-factor');

reset role; select tests.as_staff('aal2');
select is(public.platform_access(), 'ok', 'an admin with two-factor has access');

-- ================================================================= reads ====
select ok((public.platform_overview() ->> 'workspaces')::int >= 2, 'overview counts workspaces');
select is(tests.count($$select * from public.platform_workspaces()$$)::int >= 2, true, 'every workspace is listed');
select is((select slug from public.platform_workspaces('bluepeak')), 'bluepeak', 'search by name or slug');
select is(jsonb_array_length(public.platform_workspace('22222222-0000-4000-8000-000000000001') -> 'members'), 4,
  'workspace detail lists the members');
select ok(not (public.platform_workspace('22222222-0000-4000-8000-000000000001')::text like '%Fix crawl errors%'),
  'workspace detail carries no client content');
select is(tests.count($$select * from public.platform_users('northwind.test')$$)::int, 4, 'users are searchable');
select is(tests.count($$select * from public.platform_audit() where action = 'workspace.viewed'$$)::int, 2,
  'viewing a workspace is logged');
select throws_ok($$ select public.platform_workspace('22222222-0000-4000-8000-0000000000ff') $$, 'P0002', null,
  'unknown workspaces are not found');

-- ================================================================ writes ====
select lives_ok($$ select public.platform_set_plan('22222222-0000-4000-8000-000000000002', 'agency', 'Partner deal') $$,
  'an admin changes a plan');
reset role;
select is((select plan_id from public.subscriptions where workspace_id = '22222222-0000-4000-8000-000000000002'), 'agency',
  'the plan is changed');
select tests.as_staff('aal2');
select throws_ok($$ select public.platform_set_plan('22222222-0000-4000-8000-000000000002', 'gold', '') $$, '23514', null,
  'unknown plans are refused');
select throws_ok($$ select public.platform_suspend('22222222-0000-4000-8000-000000000002', ' ') $$, '23514', null,
  'suspending needs a reason');
select lives_ok($$ select public.platform_suspend('22222222-0000-4000-8000-000000000002', 'Unpaid invoices') $$,
  'an admin suspends a workspace');
select is(tests.count($$select * from public.platform_audit() where action in ('workspace.plan_changed', 'workspace.suspended')$$)::int, 2,
  'changes are logged');
select ok(tests.blocked($$ update public.platform_audit_logs set action = 'x.y' $$), 'admins cannot edit the log directly');
reset role;
select throws_ok($$ update public.platform_audit_logs set action = 'x.y' $$, null, null, 'the log is append-only even for the database owner');
select tests.as_staff('aal2');

-- ===================================================== suspension lockout ====
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.workspaces where id = '22222222-0000-4000-8000-000000000002'$$)::int, 0,
  'the owner of a suspended workspace cannot open it');
select is(tests.count($$select * from public.clients$$)::int, 0, 'nor read its clients');
select ok(tests.blocked($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000002', 'x') $$),
  'nor write to it');
select is((select reason from public.my_suspension('bluepeak')), 'Unpaid invoices', 'members are told why');

reset role; select tests.authenticate_as('portal@quarrycoffee.test');
select is(tests.count($$select * from public.clients$$)::int, 0, 'its portal users are locked out too');
select is((select count(*) from public.my_suspension('bluepeak'))::int, 1, 'and told it is suspended');

reset role; select tests.authenticate_as('owner@northwind.test');
select is((select count(*) from public.my_suspension('bluepeak'))::int, 0, 'outsiders learn nothing about the suspension');
select ok(tests.count($$select * from public.clients$$) > 0, 'other workspaces are unaffected');

reset role; select tests.as_staff('aal2');
select lives_ok($$ select public.platform_unsuspend('22222222-0000-4000-8000-000000000002') $$, 'an admin lifts the suspension');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select ok(tests.count($$select * from public.clients$$) > 0, 'the team is back in');

select * from finish();
rollback;
