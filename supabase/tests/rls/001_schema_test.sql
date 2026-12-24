-- Structural guarantees: RLS everywhere, no anonymous access, append-only triggers,
-- no password field type, plans mirror config.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity) $$,
  'every public table has RLS enabled and forced');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and not ('authenticated' = any (roles)) $$,
  'every policy targets authenticated only (anon matches nothing)');

select is_empty(
  $$ select table_name, privilege_type from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public' $$,
  'anon has no table privileges in public');

-- Every INSERT/ALL policy's WITH CHECK is tied to the caller's membership or identity.
select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and cmd in ('INSERT', 'ALL')
       and with_check !~ '(is_member|has_role|can_access_client|is_portal_user_for|is_portal_user_in_workspace|auth\.uid)' $$,
  'every insert policy checks membership, client access or identity');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and (qual = 'true' or with_check = 'true') and tablename <> 'plans' $$,
  'no policy is unconditionally true (except reading plans)');

-- Financial tables have no member-role path: every policy is owner/admin or portal.
select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public'
       and tablename in ('invoices', 'invoice_items', 'invoice_schedules', 'payments', 'subscriptions')
       and coalesce(qual, '') || coalesce(with_check, '') !~ '(has_role\(workspace_id, ''\{owner(,admin)?\}''|is_portal_user_for)' $$,
  'financial tables only have owner/admin or portal policies');

select is_empty(
  $$ select tablename from pg_policies where schemaname = 'public' and tablename = 'internal_notes'
     and coalesce(qual, '') ~ 'is_portal_user' $$,
  'internal_notes has no portal policy');

select set_eq(
  $$ select event_object_table::text from information_schema.triggers
     where trigger_schema = 'public' and action_statement like '%prevent_mutation%' and event_manipulation = 'UPDATE' $$,
  $$ values ('audit_logs'), ('approvals'), ('signatures'), ('change_request_events'), ('payments'),
            ('platform_audit_logs') $$,
  'append-only triggers exist on exactly the six append-only tables');

select is_empty(
  $$ select e.enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid
     where t.typname = 'intake_field_type' and e.enumlabel ~* '(secret|password|credential)' $$,
  'no secret/password intake field type exists');

select set_eq(
  $$ select id, max_clients, max_seats, max_storage_mb, recurring_invoices from public.plans $$,
  $$ values ('free', 3, 1, 500, false), ('pro', 25, 5, 10000, true), ('agency', null::int, 25, 100000, true) $$,
  'plans table mirrors src/config/plans.ts');

select ok(
  (select not public from storage.buckets where id = 'files'),
  'files bucket is private');

select * from finish();
rollback;
