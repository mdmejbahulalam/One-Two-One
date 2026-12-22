-- 0016 · Defence in depth. Supabase grants table privileges to `anon` by default;
-- no anonymous user should touch application tables (public pages use server code).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;

-- Server-side tables that end users never write directly.
revoke insert, update, delete on public.email_outbox, public.rate_limit_hits, public.jobs_runs,
  public.audit_logs, public.workspace_counters, public.usage_counters, public.subscriptions, public.plans
  from authenticated;
