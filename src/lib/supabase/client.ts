import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './types';

/**
 * Browser Supabase client (Realtime subscriptions, direct uploads with RLS).
 * Mutations go through Server Actions, not this client.
 */
export function createClient() {
  // NEXT_PUBLIC_* are referenced literally so Next.js inlines them.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase public environment is not configured');
  return createBrowserClient<Database>(url, key);
}
