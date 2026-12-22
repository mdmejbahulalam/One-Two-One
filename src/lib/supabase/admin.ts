import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '@/lib/env';
import type { Database } from './types';

/**
 * SERVICE-ROLE client. Bypasses RLS entirely.
 *
 * Allowed ONLY in (spec §5.2, enforced by ESLint `no-restricted-imports`):
 *   - cron jobs            src/app/api/cron/**
 *   - webhooks             src/app/api/webhooks/**
 *   - invitations          src/features/workspace/invitations/**
 *   - export / deletion    src/features/workspace/data-rights/**
 * Every call site must carry a comment explaining why and must re-check tenancy
 * (workspace_id / client_id) in code before reading or writing.
 */
export function createAdminClient() {
  const env = serverEnv();
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
}
