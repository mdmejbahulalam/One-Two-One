/**
 * Docker-free database harness (local development only).
 *
 * Starts a throw-away Postgres 17 (embedded-postgres), installs a minimal Supabase
 * compatibility layer, applies every migration in supabase/migrations and
 * supabase/seed.sql, then runs a command:
 *
 *   tsx scripts/db-local.ts test [file...]   run pgTAP files (default: supabase/tests/**\/*.sql)
 *   tsx scripts/db-local.ts check-rls        run supabase/checks/rls_coverage.sql
 *   tsx scripts/db-local.ts sql "<query>"    run one query and print the rows
 *   tsx scripts/db-local.ts types            generate src/lib/supabase/types.ts via `supabase gen types --db-url`
 *
 * CI uses the real Supabase stack (`supabase db reset`, `supabase test db`) instead.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import type { Client, QueryResult } from 'pg';

const ROOT = resolve(import.meta.dirname, '..');
const SUPABASE = join(ROOT, 'supabase');
const DATA_DIR = join(ROOT, '.db-local', 'data');
const PORT = Number(process.env.DB_LOCAL_PORT ?? 54399);
const PASSWORD = 'postgres';

function listSql(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? listSql(full) : name.endsWith('.sql') ? [full] : [];
    })
    .sort();
}

/** Inline `\ir file` includes and drop other psql meta-commands. */
function preprocess(file: string, pgtapInstalled: boolean): string {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  return lines
    .map((line) => {
      const include = /^\s*\\ir\s+(\S+)/.exec(line);
      if (include?.[1]) return preprocess(resolve(dirname(file), include[1]), pgtapInstalled);
      if (/^\s*\\/.test(line)) return '';
      if (!pgtapInstalled && /create\s+extension\s+(if\s+not\s+exists\s+)?"?pgtap"?/i.test(line))
        return '';
      return line;
    })
    .join('\n');
}

function rowsOf(result: QueryResult | QueryResult[]): string[] {
  const results = Array.isArray(result) ? result : [result];
  const out: string[] = [];
  for (const r of results) {
    for (const row of r.rows as Record<string, unknown>[]) {
      for (const value of Object.values(row)) {
        if (value !== null && value !== undefined) out.push(String(value));
      }
    }
  }
  return out;
}

async function bootstrap(): Promise<{ pg: EmbeddedPostgres; client: Client; pgtap: boolean }> {
  rmSync(DATA_DIR, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: PASSWORD,
    port: PORT,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
    onError: (e) => console.error(String(e)),
  });
  await pg.initialise();
  await pg.start();
  const client = pg.getPgClient('postgres', '127.0.0.1');
  await client.connect();

  const run = async (label: string, sql: string) => {
    try {
      await client.query(sql);
    } catch (e) {
      const err = e as { message?: string; position?: string; where?: string };
      throw new Error(
        `${label}: ${err.message ?? String(e)}${err.where ? `\n  where: ${err.where}` : ''}`,
      );
    }
  };

  await run(
    'supabase_compat.sql',
    readFileSync(join(SUPABASE, 'local', 'supabase_compat.sql'), 'utf8'),
  );
  const available = await client.query(
    "select 1 from pg_available_extensions where name = 'pgtap'",
  );
  const pgtap = available.rowCount === 1;
  if (pgtap) await run('pgtap', 'create extension if not exists pgtap with schema extensions');
  else await run('pgtap_shim.sql', readFileSync(join(SUPABASE, 'local', 'pgtap_shim.sql'), 'utf8'));

  for (const file of listSql(join(SUPABASE, 'migrations'))) {
    await run(relative(ROOT, file), `begin;\n${readFileSync(file, 'utf8')}\ncommit;`);
  }
  const seed = join(SUPABASE, 'seed.sql');
  if (existsSync(seed)) await run('seed.sql', `begin;\n${readFileSync(seed, 'utf8')}\ncommit;`);
  return { pg, client, pgtap };
}

async function runTests(client: Client, pgtap: boolean, files: string[]): Promise<boolean> {
  let allOk = true;
  let total = 0;
  let failedTotal = 0;
  for (const file of files) {
    const name = relative(ROOT, file);
    let lines: string[] = [];
    let died: string | undefined;
    try {
      lines = rowsOf(await client.query(preprocess(file, pgtap)));
    } catch (e) {
      died = (e as Error).message;
      await client.query('rollback').catch(() => undefined);
    }
    const output = lines.flatMap((l) => l.split('\n'));
    const results = output.filter((l) => /^(not )?ok \d+/.test(l));
    const failed = results.filter((l) => l.startsWith('not ok'));
    const planLine = output.find((l) => /^1\.\.\d+$/.test(l));
    const planned = planLine ? Number(planLine.slice(3)) : results.length;
    const planOk = planned === results.length;
    const fileOk = !died && failed.length === 0 && planOk && results.length > 0;
    total += results.length;
    failedTotal += failed.length;
    console.log(
      `${fileOk ? 'PASS' : 'FAIL'} ${name} (${results.length - failed.length}/${results.length})`,
    );
    for (const l of output) {
      if (l.startsWith('not ok') || (l.startsWith('#') && !fileOk)) console.log(`    ${l}`);
    }
    if (!planOk) console.log(`    # planned ${planned} but ran ${results.length}`);
    if (died) console.log(`    # died: ${died}`);
    allOk &&= fileOk;
  }
  console.log(
    `\n${allOk ? 'All tests passed' : 'Some tests failed'}: ${total - failedTotal}/${total} assertions ok, ${files.length} files${pgtap ? '' : ' (pgTAP shim)'}`,
  );
  return allOk;
}

/** A query given inline, or a path to a .sql file (Windows .cmd shims mangle long quoted arguments). */
function sqlArg(args: string[]): string {
  const joined = args.join(' ');
  return joined.endsWith('.sql') ? readFileSync(resolve(joined), 'utf8') : joined;
}

async function main(): Promise<void> {
  const [command = 'test', ...args] = process.argv.slice(2);
  const started = Date.now();
  const { pg, client, pgtap } = await bootstrap();
  console.log(
    `Database ready in ${((Date.now() - started) / 1000).toFixed(1)}s (migrations + seed applied)\n`,
  );
  let ok = true;
  try {
    if (command === 'test') {
      const files = args.length ? args.map((a) => resolve(a)) : listSql(join(SUPABASE, 'tests'));
      ok = await runTests(client, pgtap, files);
    } else if (command === 'check-rls') {
      const res = await client.query(
        readFileSync(join(SUPABASE, 'checks', 'rls_coverage.sql'), 'utf8'),
      );
      console.log(rowsOf(res).join('\n') || 'RLS coverage OK');
    } else if (command === 'sql') {
      const res = await client.query(sqlArg(args));
      for (const r of Array.isArray(res) ? res : [res]) console.table(r.rows);
    } else if (command === 'json') {
      const res = await client.query(sqlArg(args));
      console.log(rowsOf(res).join('\n'));
    } else if (command === 'types') {
      const url = `postgresql://postgres:${PASSWORD}@127.0.0.1:${PORT}/postgres`;
      const out = execSync(
        `pnpm exec supabase gen types typescript --db-url ${url} --schema public`,
        {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        },
      );
      const target = join(ROOT, 'src', 'lib', 'supabase', 'types.ts');
      writeFileSync(target, out);
      execSync(`pnpm exec prettier --write "${target}"`, { cwd: ROOT, stdio: 'ignore' });
      console.log('Wrote src/lib/supabase/types.ts');
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
  } catch (e) {
    console.error((e as Error).message);
    ok = false;
  } finally {
    await client.end();
    await pg.stop();
  }
  process.exitCode = ok ? 0 : 1;
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
