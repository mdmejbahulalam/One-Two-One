'use client';

import { AlertTriangle, BellOff, OctagonAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { WARNING_LABELS, type WarningKind } from '@/lib/warnings';

export interface WarningItem {
  kind: WarningKind;
  severity: 'warning' | 'danger';
  clientId: string;
  clientName: string;
  subjectId: string;
  title: string;
  detail: string;
  linkPath: string;
}

function Row({
  w,
  base,
  showClient,
  snooze,
}: {
  w: WarningItem;
  base: string;
  showClient: boolean;
  snooze: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const Icon = w.severity === 'danger' ? OctagonAlert : AlertTriangle;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2" data-testid="warning">
      <Icon
        aria-hidden
        className={w.severity === 'danger' ? 'size-4 text-danger' : 'size-4 text-warning'}
      />
      <Badge tone={w.severity === 'danger' ? 'danger' : 'warning'}>
        {WARNING_LABELS[w.kind]}
        <span className="sr-only">{w.severity === 'danger' ? ' (serious)' : ''}</span>
      </Badge>
      <span className="flex min-w-0 flex-1 flex-col">
        <Link href={`${base}${w.linkPath}`} className="font-medium">
          {w.title}
        </Link>
        <span className="text-sm text-fg-secondary">
          {showClient ? (
            <>
              <Link href={`${base}/clients/${w.clientId}`} className="text-fg-secondary">
                {w.clientName}
              </Link>
              {' · '}
            </>
          ) : null}
          {w.detail}
        </span>
      </span>
      <Button
        size="sm"
        variant="ghost"
        loading={pending}
        aria-label={`Snooze for a week: ${w.title}`}
        onClick={() => {
          start(async () => {
            const r = await snooze({
              kind: w.kind,
              subject_id: w.subjectId,
              client_id: w.clientId,
            });
            if (r.ok) {
              toast.success('Snoozed for a week.');
              router.refresh();
            } else toast.error(r.error.message);
          });
        }}
      >
        <BellOff aria-hidden />
        Snooze
      </Button>
    </li>
  );
}

export function WarningList({
  warnings,
  base,
  showClient = true,
  snooze,
}: {
  warnings: WarningItem[];
  base: string;
  showClient?: boolean;
  snooze: (input: unknown) => Promise<ActionResult<null>>;
}) {
  return (
    <ul className="flex flex-col divide-y divide-border-subtle">
      {warnings.map((w) => (
        <Row
          key={`${w.kind}-${w.subjectId}`}
          w={w}
          base={base}
          showClient={showClient}
          snooze={snooze}
        />
      ))}
    </ul>
  );
}
