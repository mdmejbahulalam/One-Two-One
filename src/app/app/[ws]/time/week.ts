import 'server-only';
import { z } from 'zod';
import { hasRole } from '@/lib/auth/roles';
import type { WorkspaceContext } from '@/lib/auth/session';
import { addDays, isIsoDate, todayIn, weekStart } from '@/lib/time/duration';

/**
 * Which week and whose time a timesheet request shows. Members always see their own;
 * owners/admins may pick any member (RLS still limits rows to clients they can access).
 */
export function timesheetScope(
  ctx: WorkspaceContext,
  sp: Record<string, string | string[] | undefined>,
): { start: string; end: string; userId: string; isSelf: boolean } {
  const week =
    typeof sp.week === 'string' && isIsoDate(sp.week) ? sp.week : todayIn(ctx.workspace.timezone);
  const start = weekStart(week);
  const asked = typeof sp.member === 'string' ? z.uuid().safeParse(sp.member) : null;
  const userId = asked?.success && hasRole(ctx.role, ['owner', 'admin']) ? asked.data : ctx.user.id;
  return { start, end: addDays(start, 6), userId, isSelf: userId === ctx.user.id };
}
