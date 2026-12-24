import { Timer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { EntryList } from '@/components/time/entry-list';
import { StopTimerButton, TimerClock } from '@/components/time/running-timer';
import { EmptyState } from '@/components/ui/states';
import { getRunningTimer, listWeekEntries } from '@/features/time/queries';
import { listMembers } from '@/features/workspace/members';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { addDays, formatMinutes, todayIn, weekDays } from '@/lib/time/duration';
import { deleteEntryAction, stopTimerAction, updateEntryAction } from './actions';
import { MemberPicker } from './member-picker';
import { timesheetScope } from './week';

export const metadata: Metadata = { title: 'Timesheet' };

const DAY = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dayLabel = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

export default async function TimesheetPage({ params, searchParams }: PageProps<'/app/[ws]/time'>) {
  const { ws } = await params;
  await connection();
  const ctx = await requireWorkspace(ws);
  const { start, end, userId, isSelf } = timesheetScope(ctx, await searchParams);
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const [members, entries, running] = await Promise.all([
    listMembers(ctx.workspace.id),
    listWeekEntries(ctx.workspace.id, userId, start, end),
    isSelf ? getRunningTimer(ctx.workspace.id, ctx.user.id) : Promise.resolve(null),
  ]);
  const person = members.find((m) => m.id === userId);
  if (!person) notFound();
  const slug = ctx.workspace.slug;
  const base = `/app/${slug}/time`;
  const who = isSelf ? '' : `&member=${userId}`;
  const days = weekDays(start);
  const byDay = new Map(days.map((d) => [d, entries.filter((e) => e.entryDate === d)]));
  const total = entries.reduce((s, e) => s + (e.minutes ?? 0), 0);
  const billable = entries.reduce((s, e) => s + (e.billable ? (e.minutes ?? 0) : 0), 0);
  const thisWeek = todayIn(ctx.workspace.timezone);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold">Timesheet</h1>
          <p className="text-base text-fg-secondary">
            {isSelf ? 'Your time' : `${person.name}'s time`}, {dayLabel(start)} – {dayLabel(end)}
          </p>
        </div>
        {isAdmin ? (
          <MemberPicker
            value={userId}
            members={members.map((m) => ({ value: m.id, label: m.name }))}
            base={base}
            week={start}
          />
        ) : null}
        <nav aria-label="Weeks" className="flex gap-3 text-base">
          <Link href={`${base}?week=${addDays(start, -7)}${who}`}>← Previous week</Link>
          <Link href={`${base}?week=${thisWeek}${who}`}>This week</Link>
          <Link href={`${base}?week=${addDays(start, 7)}${who}`}>Next week →</Link>
        </nav>
      </header>

      {running?.startedAt ? (
        <section
          aria-label="Running timer"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-border-subtle bg-raised p-3"
        >
          <Timer aria-hidden className="size-5 text-accent" />
          <span className="text-base">
            {running.taskTitle ?? running.projectName}{' '}
            <span className="text-fg-muted">· {running.clientName}</span>
          </span>
          <TimerClock startedAt={running.startedAt} />
          <StopTimerButton stop={stopTimerAction.bind(null, slug)} />
        </section>
      ) : null}

      <section aria-labelledby="week-heading" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 id="week-heading" className="text-lg font-semibold">
            Week total
          </h2>
          <span className="num text-lg" data-testid="week-total">
            {formatMinutes(total)}
          </span>
          <span className="text-sm text-fg-secondary">{formatMinutes(billable)} billable</span>
          <a className="ml-auto text-base" href={`${base}/export?week=${start}${who}`} download>
            Download CSV
          </a>
        </div>
        <table className="w-full text-base">
          <caption className="sr-only">Hours per day</caption>
          <thead>
            <tr className="text-left text-sm text-fg-muted">
              {days.map((d) => (
                <th key={d} scope="col" className="px-2 py-1 font-medium">
                  {dayLabel(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {days.map((d) => (
                <td key={d} className="num px-2 py-1">
                  {formatMinutes((byDay.get(d) ?? []).reduce((s, e) => s + (e.minutes ?? 0), 0))}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>

      {entries.length === 0 ? (
        <EmptyState
          icon={Timer}
          title="No time this week"
          description="Start a timer or log time from any task."
        />
      ) : (
        days
          .filter((d) => (byDay.get(d) ?? []).length)
          .map((d) => (
            <section key={d} aria-labelledby={`day-${d}`} className="flex flex-col gap-1">
              <h2 id={`day-${d}`} className="text-base font-semibold">
                {dayLabel(d)}
              </h2>
              <EntryList
                entries={(byDay.get(d) ?? []).map((e) => ({
                  id: e.id,
                  entryDate: e.entryDate,
                  minutes: e.minutes,
                  note: e.note,
                  billable: e.billable,
                  what: {
                    label: `${e.clientName} · ${e.taskTitle ?? e.projectName}`,
                    href: e.taskId
                      ? `/app/${slug}/projects/${e.projectId}/tasks/${e.taskId}`
                      : `/app/${slug}/projects/${e.projectId}?view=time`,
                  },
                  canEdit: isAdmin || e.userId === ctx.user.id,
                  invoiced: e.invoiced,
                }))}
                update={updateEntryAction.bind(null, slug)}
                remove={deleteEntryAction.bind(null, slug)}
                empty=""
              />
            </section>
          ))
      )}
    </div>
  );
}
