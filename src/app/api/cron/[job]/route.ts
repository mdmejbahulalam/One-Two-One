import { captureError } from '@/lib/adapters/errors';
import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
import { JOB_NAMES, runJob, type JobName } from '../_lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Vercel Cron entry point (vercel.json). GET because that is what Vercel Cron sends; it
 * changes state only with the `Authorization: Bearer CRON_SECRET` header, which browsers
 * never attach, so it is not reachable by cross-site requests.
 */
export async function GET(request: Request, { params }: RouteContext<'/api/cron/[job]'>) {
  const { job } = await params;
  if (!authorized(request.headers.get('authorization'), serverEnv().CRON_SECRET)) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  if (!(JOB_NAMES as readonly string[]).includes(job)) {
    return new NextResponse('Not found', { status: 404 });
  }
  try {
    const result = await runJob(job as JobName);
    return NextResponse.json({ job, ...result });
  } catch (e) {
    await captureError(e, { where: `cron:${job}` });
    return NextResponse.json({ job, error: 'Job failed' }, { status: 500 });
  }
}
