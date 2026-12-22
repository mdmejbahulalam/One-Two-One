/**
 * Cross-tenant isolation over the real Supabase API (Auth + PostgREST), signed
 * in as seed users. Requires a running local stack (`pnpm db:start && pnpm db:reset`)
 * and NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. Skips otherwise.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '@/lib/supabase/types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PASSWORD = 'Password123!';

const NORTHWIND = '22222222-0000-4000-8000-000000000001';
const BLUEPEAK = '22222222-0000-4000-8000-000000000002';
const ACME = '33333333-0000-4000-8000-000000000001';
const LUMEN = '33333333-0000-4000-8000-000000000002';

async function reachable(): Promise<boolean> {
  if (!url || !anonKey) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const enabled = await reachable();
// In CI the stack is always started first, so a skip there would hide a broken setup.
if (!enabled && process.env.CI) {
  throw new Error('Supabase API not reachable in CI: check the "Export Supabase env" step.');
}
const clients: SupabaseClient<Database>[] = [];

async function signIn(email: string): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(url ?? '', anonKey ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in failed for ${email}: ${error.message}`);
  clients.push(client);
  return client;
}

const TABLES = [
  'clients',
  'contacts',
  'projects',
  'tasks',
  'messages',
  'files',
  'internal_notes',
  'invoices',
  'invoice_items',
  'payments',
  'proposals',
  'contracts',
  'signatures',
  'deliverables',
  'change_requests',
  'approvals',
  'activities',
  'memberships',
  'invitations',
  'notifications',
  'audit_logs',
  'subscriptions',
] as const satisfies readonly (keyof Database['public']['Tables'])[];

describe.skipIf(!enabled)('cross-tenant isolation over the API', () => {
  afterAll(async () => {
    await Promise.all(clients.map((c) => c.auth.signOut()));
  });

  it('anonymous requests read nothing', async () => {
    const anon = createClient<Database>(url ?? '', anonKey ?? '');
    const { data } = await anon.from('clients').select('id');
    expect(data ?? []).toHaveLength(0);
  });

  it.each([
    ['owner@bluepeak.test', NORTHWIND],
    ['sam@bluepeak.test', NORTHWIND],
    ['portal@quarrycoffee.test', NORTHWIND],
    ['owner@northwind.test', BLUEPEAK],
    ['mia@northwind.test', BLUEPEAK],
    ['portal@acmebakery.test', BLUEPEAK],
  ])('%s reads 0 rows of the other workspace', async (email, otherWorkspace) => {
    const client = await signIn(email);
    for (const table of TABLES) {
      const { data, error } = await client
        .from(table)
        .select('workspace_id')
        .eq('workspace_id', otherWorkspace);
      expect(error, `${table}: ${error?.message ?? ''}`).toBeNull();
      expect(data, `${email} → ${table}`).toHaveLength(0);
    }
    const { data: ws } = await client.from('workspaces').select('id').eq('id', otherWorkspace);
    expect(ws).toHaveLength(0);
  });

  it('cross-tenant writes are refused or affect nothing', async () => {
    const intruder = await signIn('owner@bluepeak.test');
    const insert = await intruder
      .from('clients')
      .insert({ workspace_id: NORTHWIND, name: 'Intruder' });
    expect(insert.error?.code).toBe('42501');

    const update = await intruder
      .from('clients')
      .update({ name: 'Hacked' })
      .eq('id', ACME)
      .select('id');
    expect(update.data ?? []).toHaveLength(0);

    const del = await intruder.from('contacts').delete().eq('client_id', ACME).select('id');
    expect(del.data ?? []).toHaveLength(0);

    const owner = await signIn('owner@northwind.test');
    const { data: acme } = await owner.from('clients').select('name').eq('id', ACME).single();
    expect(acme?.name).toBe('Acme Bakery');
  });

  it('a portal user sees only their own client and no internal rows', async () => {
    const portal = await signIn('portal@acmebakery.test');
    const { data: clientsSeen } = await portal.from('clients').select('id');
    expect(clientsSeen?.map((c) => c.id)).toEqual([ACME]);

    const { data: lumenMessages } = await portal
      .from('messages')
      .select('id')
      .eq('client_id', LUMEN);
    expect(lumenMessages).toHaveLength(0);

    const { data: internal } = await portal
      .from('messages')
      .select('id')
      .eq('visibility', 'internal');
    expect(internal).toHaveLength(0);

    const { data: notes } = await portal.from('internal_notes').select('id');
    expect(notes).toHaveLength(0);
  });

  it('a member sees no financial data', async () => {
    const member = await signIn('mia@northwind.test');
    for (const table of ['invoices', 'invoice_items', 'payments', 'subscriptions'] as const) {
      const { data } = await member.from(table).select('workspace_id');
      expect(data, table).toHaveLength(0);
    }
  });
});

describe.runIf(!enabled)('cross-tenant isolation over the API (skipped)', () => {
  it.skip('requires a running Supabase stack: pnpm db:start && pnpm db:reset', () => undefined);
});
