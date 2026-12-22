-- Fails (raises) if any table in `public` lacks RLS enabled + forced, or if any
-- tenant table (has workspace_id) has no index on workspace_id.
do $$
declare
  missing text;
  unforced text;
  unindexed text;
  fk_unindexed text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

  select string_agg(c.relname, ', ' order by c.relname) into unforced
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relforcerowsecurity;

  select string_agg(t.relname, ', ' order by t.relname) into unindexed
  from pg_class t
  join pg_namespace n on n.oid = t.relnamespace
  join pg_attribute a on a.attrelid = t.oid and a.attname = 'workspace_id' and not a.attisdropped
  where n.nspname = 'public' and t.relkind = 'r'
    and not exists (
      select 1 from pg_index i
      where i.indrelid = t.oid and i.indkey[0] = a.attnum
    );

  select string_agg(c.conrelid::regclass::text || '.' || a.attname, ', ' order by 1) into fk_unindexed
  from pg_constraint c
  join pg_namespace n on n.oid = c.connamespace
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where n.nspname = 'public' and c.contype = 'f'
    and not exists (
      select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
    );

  if missing is not null then raise exception 'RLS not enabled on: %', missing; end if;
  if unforced is not null then raise exception 'RLS not forced on: %', unforced; end if;
  if unindexed is not null then raise exception 'workspace_id not indexed (leading column) on: %', unindexed; end if;
  if fk_unindexed is not null then raise exception 'foreign keys without a leading index: %', fk_unindexed; end if;
  raise notice 'RLS coverage OK';
end $$;
select 'RLS coverage OK: every public table has RLS enabled + forced, workspace_id is indexed, and every foreign key is indexed' as result;
