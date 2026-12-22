-- Storage policies mirror table RLS for the private `files` bucket.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

reset role; select tests.authenticate_as('portal@acmebakery.test');
select ok(tests.count($$ select 1 from storage.objects where name like '%brand-guide.pdf' $$) = 1,
  'portal user can read a client-visible file of their client');
select ok(tests.count($$ select 1 from storage.objects where name like '%internal-audit.xlsx' $$) = 0,
  'portal user cannot read an internal file');
select ok(tests.count($$ select 1 from storage.objects where name like '%gbp-audit.pdf' $$) = 0,
  'portal user cannot read another client''s file');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('files',
  '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/aa-upload.png') $$,
  'portal user can upload into their client''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('files',
  '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000002/aa-upload.png') $$,
  '42501', null, 'portal user cannot upload into another client''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('files',
  '22222222-0000-4000-8000-000000000002/33333333-0000-4000-8000-000000000001/aa-upload.png') $$,
  '42501', null, 'a path whose workspace does not own the client is refused');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('files', '../../etc/passwd') $$,
  '42501', null, 'malformed paths are refused');
select ok(tests.blocked($$ delete from storage.objects where name like '%brand-guide.pdf' $$),
  'portal user cannot delete objects');

reset role; select tests.authenticate_as('leo@northwind.test');
select ok(tests.count($$ select 1 from storage.objects where name like '%33333333-0000-4000-8000-000000000001%' $$) = 0,
  'member cannot read files of an unassigned client');
select ok(tests.count($$ select 1 from storage.objects where name like '%redirect-map.csv' $$) = 1,
  'member can read internal files of an assigned client');

reset role; select tests.authenticate_as('owner@bluepeak.test');
select ok(tests.count($$ select 1 from storage.objects where name like '22222222-0000-4000-8000-000000000001/%' $$) = 0,
  'another workspace''s owner cannot read any Northwind object');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('files',
  '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/aa-x.pdf') $$,
  '42501', null, 'another workspace''s owner cannot upload into Northwind');

select * from finish();
rollback;
