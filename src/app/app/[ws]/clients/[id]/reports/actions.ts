'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { parseInput, runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import type { ActionResult } from '@/lib/errors';
import { reportPeriodSchema, reportTextSchema } from '@/lib/reports';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();

async function adminContext(slug: string) {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, ADMIN_ROLES);
  return ctx;
}

function done<T>(slug: string, result: ActionResult<T>): ActionResult<T> {
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

/** Create the client's report for a month or custom dates (or refresh that period's draft). */
export async function generateReportAction(
  slug: string,
  clientId: string,
  input: unknown,
): Promise<ActionResult<string>> {
  return done(
    slug,
    await runAction(async () => {
      await adminContext(slug);
      const period = parseInput(reportPeriodSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { data, error } = await supabase.rpc('generate_report', {
        p_client: id.parse(clientId),
        p_start: period.start,
        p_end: period.end,
      });
      if (error) throw error;
      return data;
    }),
  );
}

/** Recompute a draft's data from what is recorded now. */
export async function refreshReportAction(
  slug: string,
  reportId: string,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await adminContext(slug);
      const supabase = await createClient();
      const { data: r, error } = await supabase
        .from('client_reports')
        .select('client_id, period_start, period_end')
        .eq('id', id.parse(reportId))
        .eq('workspace_id', ctx.workspace.id)
        .maybeSingle();
      if (error) throw error;
      if (!r) throw new AppError('NOT_FOUND');
      const { error: e2 } = await supabase.rpc('generate_report', {
        p_client: r.client_id,
        p_start: r.period_start,
        p_end: r.period_end,
      });
      if (e2) throw e2;
      return null;
    }),
  );
}

export async function saveReportTextAction(
  slug: string,
  reportId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await adminContext(slug);
      const v = parseInput(reportTextSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('client_reports')
        .update({ title: v.title, summary: v.summary })
        .eq('id', id.parse(reportId))
        .eq('workspace_id', ctx.workspace.id)
        .select('id');
      if (error) throw error;
      if (!data.length) throw new AppError('NOT_FOUND');
      return null;
    }),
  );
}

export async function sendReportAction(
  slug: string,
  reportId: string,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      await adminContext(slug);
      const supabase = await createClient();
      const { error } = await supabase.rpc('send_report', { p_report: id.parse(reportId) });
      if (error) throw error;
      return null;
    }),
  );
}

export async function deleteReportAction(
  slug: string,
  reportId: string,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await adminContext(slug);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('client_reports')
        .delete()
        .eq('id', id.parse(reportId))
        .eq('workspace_id', ctx.workspace.id)
        .select('id');
      if (error) throw error;
      if (!data.length) throw new AppError('NOT_FOUND');
      return null;
    }),
  );
}

export async function setMonthlyReportsAction(
  slug: string,
  clientId: string,
  enabled: boolean,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await adminContext(slug);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('clients')
        .update({ monthly_reports: z.boolean().parse(enabled) })
        .eq('id', id.parse(clientId))
        .eq('workspace_id', ctx.workspace.id)
        .select('id');
      if (error) throw error;
      if (!data.length) throw new AppError('NOT_FOUND');
      return null;
    }),
  );
}
