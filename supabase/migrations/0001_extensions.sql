-- 0001 · Extensions and the private `app` schema for helpers (not exposed via the API).
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists citext with schema extensions;

create schema if not exists app;
comment on schema app is 'One Two One internal helpers: RLS functions and triggers. Not exposed through PostgREST.';

-- Policies run as the calling role, so it needs USAGE on the schema and EXECUTE on
-- the helpers (granted per function). Nothing in `app` is reachable over the API.
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;
