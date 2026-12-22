/**
 * Phase 2 exit gate: Lighthouse accessibility >= 95 on the agency shell.
 * Signs in as the seeded owner in a persistent Chromium profile (so Lighthouse's tab
 * shares the session), then audits /app/northwind/dashboard and Settings → Team.
 * Usage (server running on BASE_URL): pnpm exec tsx scripts/lighthouse-shell.ts
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const PORT = 9333;
const MIN = 0.95;
const PAGES = ['/app/northwind/dashboard', '/app/northwind/settings/team'];

async function main() {
  const profile = await mkdtemp(join(tmpdir(), 'lh-'));
  const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    args: [`--remote-debugging-port=${String(PORT)}`],
  });
  let failed = false;
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${BASE}/login`);
    await page.getByLabel('Email').fill('owner@northwind.test');
    await page.getByLabel('Password').fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/app\/northwind\//);

    for (const path of PAGES) {
      const result = await lighthouse(`${BASE}${path}`, {
        port: PORT,
        output: 'json',
        onlyCategories: ['accessibility'],
        formFactor: 'desktop',
        screenEmulation: { disabled: true },
        disableStorageReset: true,
        logLevel: 'error',
      });
      const lhr = result?.lhr;
      if (!lhr) throw new Error(`No Lighthouse result for ${path}`);
      if (lhr.finalDisplayedUrl.includes('/login'))
        throw new Error(`Not signed in when auditing ${path}`);
      const score = lhr.categories.accessibility?.score ?? 0;
      console.log(`${path}: accessibility ${String(Math.round(score * 100))}`);
      for (const audit of Object.values(lhr.audits)) {
        if (audit.score !== null && audit.score < 1 && audit.scoreDisplayMode === 'binary') {
          console.log(`  - ${audit.id}: ${audit.title}`);
        }
      }
      if (score < MIN) failed = true;
    }
  } finally {
    await context.close();
  }
  if (failed) {
    console.error(`Accessibility score below ${String(MIN * 100)}`);
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
