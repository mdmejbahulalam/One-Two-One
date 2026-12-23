/**
 * Manual plan changes (PAYMENTS_PROVIDER=manual, or support overrides):
 *
 *   pnpm plan:set <workspace-slug> <free|pro|agency> [--status active|trialing|past_due|canceled]
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (an
 * operator machine, never the browser). Goes through public.job_apply_subscription, which
 * the audit trigger records as "billing.plan_changed". Downgrades never delete data.
 */
import { createClient } from '@supabase/supabase-js';
import { PLAN_IDS } from '../src/config/plans';
import type { Database } from '../src/lib/supabase/types';

const STATUSES = ['active', 'trialing', 'past_due', 'canceled'] as const;

async function main() {
  const [slug, plan, flag, statusArg] = process.argv.slice(2);
  const status = (flag === '--status' ? statusArg : 'active') as (typeof STATUSES)[number];
  if (
    !slug ||
    !plan ||
    !(PLAN_IDS as readonly string[]).includes(plan) ||
    !STATUSES.includes(status)
  ) {
    console.error(
      'Usage: pnpm plan:set <workspace-slug> <free|pro|agency> [--status active|trialing|past_due|canceled]',
    );
    process.exit(2);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(2);
  }
  // Service role: an operator script, outside the app (spec §5.2 admin script for manual plans).
  const admin = createClient<Database>(url, key, { auth: { persistSession: false } });
  const { data: ws, error: wsErr } = await admin
    .from('workspaces')
    .select('id, name')
    .eq('slug', slug)
    .is('deleted_at', null)
    .maybeSingle();
  if (wsErr || !ws) {
    console.error(`No workspace with slug "${slug}".`);
    process.exit(1);
  }
  const { error } = await admin.rpc('job_apply_subscription', {
    p_ws: ws.id,
    p_plan: plan,
    p_status: status,
  });
  if (error) {
    console.error(`Could not change the plan: ${error.message}`);
    process.exit(1);
  }
  console.log(`${ws.name} is now on ${plan} (${status}).`);
}

void main();
