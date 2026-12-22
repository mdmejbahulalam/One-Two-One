-- =============================================================================
-- LOCAL ONLY. A minimal subset of pgTAP (https://pgtap.org) with the same
-- function names and TAP output, used by scripts/db-local.ts when the real
-- pgTAP extension is not installed. CI runs the real pgTAP via `supabase test db`.
-- Supported: plan, no_plan, finish, ok, is, isnt, pass, fail, diag, is_empty,
-- isnt_empty, results_eq(text,text,text), set_eq(text,text,text),
-- throws_ok(sql[, errcode, errmsg, desc]), lives_ok(sql, desc).
-- State lives in transaction-local settings so any role can record results.
-- =============================================================================
set search_path = extensions, public;

create or replace function extensions._tap_next(passed boolean, descr text)
returns text language plpgsql as $$
declare n int := coalesce(nullif(current_setting('tap.n', true), ''), '0')::int + 1;
begin
  perform set_config('tap.n', n::text, true);
  if not passed then
    perform set_config('tap.failed',
      (coalesce(nullif(current_setting('tap.failed', true), ''), '0')::int + 1)::text, true);
  end if;
  return case when passed then 'ok ' else 'not ok ' end || n
    || case when coalesce(descr, '') = '' then '' else ' - ' || descr end;
end $$;

create or replace function extensions.plan(n int) returns text language plpgsql as $$
begin
  perform set_config('tap.planned', n::text, true);
  return '1..' || n;
end $$;

create or replace function extensions.no_plan() returns setof boolean language plpgsql as $$
begin
  perform set_config('tap.planned', '-1', true);
  return;
end $$;

create or replace function extensions.finish() returns setof text language plpgsql as $$
declare
  n int := coalesce(nullif(current_setting('tap.n', true), ''), '0')::int;
  planned int := coalesce(nullif(current_setting('tap.planned', true), ''), '-1')::int;
  failed int := coalesce(nullif(current_setting('tap.failed', true), ''), '0')::int;
begin
  if planned = -1 then
    return next '1..' || n;
  elsif planned <> n then
    return next '# Looks like you planned ' || planned || ' tests but ran ' || n;
  end if;
  if failed > 0 then
    return next '# Looks like you failed ' || failed || ' test' || case when failed > 1 then 's' else '' end || ' of ' || n;
  end if;
end $$;

create or replace function extensions.ok(passed boolean, descr text) returns text
language sql as $$ select extensions._tap_next(coalesce(passed, false), descr) $$;
create or replace function extensions.ok(passed boolean) returns text
language sql as $$ select extensions._tap_next(coalesce(passed, false), null) $$;
create or replace function extensions.pass(descr text) returns text
language sql as $$ select extensions._tap_next(true, descr) $$;
create or replace function extensions.fail(descr text) returns text
language sql as $$ select extensions._tap_next(false, descr) $$;
create or replace function extensions.diag(msg text) returns text
language sql as $$ select '# ' || msg $$;

create or replace function extensions.is(have anyelement, want anyelement, descr text) returns text
language plpgsql as $$
declare r text := extensions._tap_next(have is not distinct from want, descr);
begin
  if have is distinct from want then
    r := r || E'\n#   have: ' || coalesce(have::text, 'NULL') || E'\n#   want: ' || coalesce(want::text, 'NULL');
  end if;
  return r;
end $$;
create or replace function extensions.is(have anyelement, want anyelement) returns text
language sql as $$ select extensions.is(have, want, null) $$;

create or replace function extensions.isnt(have anyelement, want anyelement, descr text) returns text
language sql as $$ select extensions._tap_next(have is distinct from want, descr) $$;

create or replace function extensions.is_empty(sql text, descr text) returns text
language plpgsql as $$
declare found_row boolean;
begin
  execute 'select exists (' || sql || ')' into found_row;
  return extensions._tap_next(not found_row, descr);
end $$;

create or replace function extensions.isnt_empty(sql text, descr text) returns text
language plpgsql as $$
declare found_row boolean;
begin
  execute 'select exists (' || sql || ')' into found_row;
  return extensions._tap_next(found_row, descr);
end $$;

-- Set comparison (order-insensitive, duplicates respected).
create or replace function extensions.set_eq(have text, want text, descr text) returns text
language plpgsql as $$
declare diff boolean;
begin
  execute format('select exists ((%s except all %s) union all (%s except all %s))', have, want, want, have) into diff;
  return extensions._tap_next(not diff, descr);
end $$;

create or replace function extensions.results_eq(have text, want text, descr text) returns text
language sql as $$ select extensions.set_eq(have, want, descr) $$;

create or replace function extensions.throws_ok(sql text, errcode text, errmsg text, descr text) returns text
language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if (errcode is null or sqlstate = errcode) and (errmsg is null or sqlerrm = errmsg) then
      return extensions._tap_next(true, descr);
    end if;
    return extensions._tap_next(false, descr)
      || E'\n#   caught: ' || sqlstate || ': ' || sqlerrm
      || E'\n#   wanted: ' || coalesce(errcode, '*') || ': ' || coalesce(errmsg, '*');
  end;
  return extensions._tap_next(false, descr) || E'\n#   no exception thrown';
end $$;

create or replace function extensions.throws_ok(sql text) returns text
language sql as $$ select extensions.throws_ok(sql, null, null, null) $$;

create or replace function extensions.lives_ok(sql text, descr text) returns text
language plpgsql as $$
begin
  execute sql;
  return extensions._tap_next(true, descr);
exception when others then
  return extensions._tap_next(false, descr) || E'\n#   died: ' || sqlstate || ': ' || sqlerrm;
end $$;

grant execute on all functions in schema extensions to public;
set search_path = "$user", public, extensions;
