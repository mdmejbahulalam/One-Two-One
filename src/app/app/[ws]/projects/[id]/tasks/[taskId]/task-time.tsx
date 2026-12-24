'use client';

import { Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { EntryForm } from '@/components/time/entry-form';
import { EntryList, type EntryItem } from '@/components/time/entry-list';
import { StopTimerButton, TimerClock } from '@/components/time/running-timer';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { formatMinutes } from '@/lib/time/duration';

export function TaskTime({
  today,
  estimateMinutes,
  runningHere,
  entries,
  startTimer,
  stopTimer,
  logTime,
  update,
  remove,
}: {
  today: string;
  estimateMinutes: number | null;
  /** Start time of the caller's timer when it runs on this task. */
  runningHere: string | null;
  entries: EntryItem[];
  startTimer: () => Promise<ActionResult<null>>;
  stopTimer: () => Promise<ActionResult<null>>;
  logTime: (input: unknown) => Promise<ActionResult<null>>;
  update: (id: string, input: unknown) => Promise<ActionResult<null>>;
  remove: (id: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const total = entries.reduce((s, e) => s + (e.minutes ?? 0), 0);
  return (
    <section aria-labelledby="time-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="time-heading" className="text-lg font-semibold">
          Time
        </h2>
        <span className="text-sm text-fg-secondary" data-testid="task-time-total">
          {formatMinutes(total)} logged
          {estimateMinutes ? ` of ${formatMinutes(estimateMinutes)} estimated` : ''}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {runningHere ? (
            <>
              <TimerClock startedAt={runningHere} />
              <StopTimerButton stop={stopTimer} />
            </>
          ) : (
            <Button
              size="sm"
              loading={pending}
              onClick={() => {
                start(async () => {
                  const r = await startTimer();
                  if (r.ok) router.refresh();
                  else toast.error(r.error.message);
                });
              }}
            >
              <Play aria-hidden className="size-3.5" />
              Start timer
            </Button>
          )}
        </span>
      </div>
      <details className="rounded-lg border border-border-subtle p-3">
        <summary className="cursor-pointer text-base font-medium">Log time</summary>
        <div className="mt-3">
          <EntryForm
            idPrefix="log"
            initial={{ entry_date: today, duration: '', note: '', billable: true }}
            submitLabel="Save time"
            save={logTime}
          />
        </div>
      </details>
      <EntryList entries={entries} update={update} remove={remove} empty="No time logged yet." />
    </section>
  );
}
