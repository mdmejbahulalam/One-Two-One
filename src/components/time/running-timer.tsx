'use client';

import { Square, Timer } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

/** h:mm:ss since `startedAt`. */
export function elapsed(startedAt: string, now: number): string {
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h)}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

const subscribe = (tick: () => void) => {
  const id = setInterval(tick, 1000);
  return () => {
    clearInterval(id);
  };
};

/** Current time in whole seconds (ms), ticking once a second; null during server render. */
function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => null,
  );
}

export function TimerClock({ startedAt }: { startedAt: string }) {
  const now = useNow();
  // Rendered after mount only, so server and client HTML match.
  return <span className="num tabular-nums">{now === null ? '…' : elapsed(startedAt, now)}</span>;
}

export function StopTimerButton({
  stop,
  label = 'Stop timer',
  size = 'sm',
}: {
  stop: () => Promise<ActionResult<null>>;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size={size}
      variant="secondary"
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await stop();
          if (r.ok) {
            toast.success('Time logged.');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      <Square aria-hidden className="size-3.5" />
      {label}
    </Button>
  );
}

/** Top-bar indicator for the signed-in member's running timer. */
export function RunningTimer({
  href,
  label,
  startedAt,
  stop,
}: {
  href: string;
  label: string;
  startedAt: string;
  stop: () => Promise<ActionResult<null>>;
}) {
  return (
    <div
      role="status"
      aria-label="Running timer"
      data-testid="running-timer"
      className="flex items-center gap-2 rounded-md border border-border-subtle px-2 py-1 text-sm"
    >
      <Timer aria-hidden className="size-4 text-accent" />
      <Link href={href} className="hidden max-w-40 truncate sm:inline" title={label}>
        {label}
      </Link>
      <TimerClock startedAt={startedAt} />
      <StopTimerButton stop={stop} label="Stop" />
    </div>
  );
}
