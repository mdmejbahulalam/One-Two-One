import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** Auth E2E needs the local Supabase stack (CI). Locally without it these tests skip. */
export const hasSupabase = Boolean(
  process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL,
);
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

/** Test-only admin client (fixtures: plan upgrade, clearing rate-limit counters). */
export function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    {
      auth: { persistSession: false },
    },
  );
}

export async function resetRateLimits(): Promise<void> {
  const { error } = await admin().from('rate_limit_hits').delete().neq('key', '');
  if (error) throw new Error(`rate limit reset failed: ${error.message}`);
}

interface MailpitSummary {
  ID: string;
  To: { Address: string }[];
  Subject: string;
}

/** Waits for a Supabase Auth email to `to` in Mailpit (Inbucket) and returns its confirmation link. */
export async function authEmailLink(to: string): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await fetch(`${MAILPIT}/api/v1/messages?limit=50`);
    if (res.ok) {
      const body = (await res.json()) as { messages: MailpitSummary[] };
      const msg = body.messages.find((m) =>
        m.To.some((t) => t.Address.toLowerCase() === to.toLowerCase()),
      );
      if (msg) {
        const full = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as {
          HTML: string;
          Text: string;
        };
        const href =
          /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(full.HTML)?.[1] ??
          /(https?:\/\/\S*\/auth\/v1\/verify\S*)/.exec(full.Text)?.[1];
        if (href) return href.replace(/&amp;/g, '&');
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No auth email for ${to}`);
}

/** Reads the invitation link the console email adapter captured (EMAIL_CAPTURE_FILE). */
export async function capturedInviteLink(to: string): Promise<string> {
  const file = process.env.EMAIL_CAPTURE_FILE;
  if (!file) throw new Error('EMAIL_CAPTURE_FILE is not set');
  for (let attempt = 0; attempt < 20; attempt++) {
    const text = await readFile(file, 'utf8').catch(() => '');
    const lines = text.trim().split('\n').filter(Boolean).reverse();
    for (const line of lines) {
      const msg = JSON.parse(line) as { to: string; text: string };
      if (msg.to === to) {
        const url = /(https?:\/\/\S+\/invite\/[A-Za-z0-9_-]{43})/.exec(msg.text)?.[1];
        if (url) return url;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No invitation captured for ${to}`);
}

export async function expectNoSeriousA11yIssues(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      id: v.id,
      help: v.help,
      nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 3),
    }));
  expect(serious, `axe on ${page.url()}`).toEqual([]);
}

export async function signUp(
  page: Page,
  input: { name: string; email: string; password: string },
): Promise<void> {
  await page.getByLabel('Your name').fill(input.name);
  await page.getByLabel('Work email').fill(input.email);
  await page.getByLabel('Password').fill(input.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/verify$/);
}

/** Reads the newest link matching `pattern` from emails the console adapter captured for `to`. */
export async function capturedLink(to: string, pattern: RegExp): Promise<string> {
  const file = process.env.EMAIL_CAPTURE_FILE;
  if (!file) throw new Error('EMAIL_CAPTURE_FILE is not set');
  for (let attempt = 0; attempt < 40; attempt++) {
    const text = await readFile(file, 'utf8').catch(() => '');
    const lines = text.trim().split('\n').filter(Boolean).reverse();
    for (const line of lines) {
      const msg = JSON.parse(line) as { to: string; text: string };
      if (msg.to.toLowerCase() === to.toLowerCase()) {
        const url = pattern.exec(msg.text)?.[0];
        if (url) return url;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No matching email captured for ${to}`);
}

/** Signs in a seeded user (supabase/seed.sql, password Password123!). */
export async function signIn(page: Page, email: string, next?: string): Promise<void> {
  // Parallel specs all sign in from 127.0.0.1 and would trip the 5/min sign-in limit.
  await resetRateLimits();
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
