'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { DIGEST_EVENT, TEAM_CHANNEL_LABELS } from '@/lib/notifications/events';

const OPTIONS = Object.entries(TEAM_CHANNEL_LABELS).map(([value, label]) => ({ value, label }));

export function TeamPreferencesForm({
  events,
  initial,
  save,
}: {
  events: { event: string; label: string }[];
  initial: Record<string, string>;
  save: (prefs: Record<string, string>) => Promise<ActionResult<null>>;
}) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, start] = useTransition();
  const digest = prefs[DIGEST_EVENT] === 'email';
  return (
    <form
      className="flex flex-col gap-4"
      aria-label="Notification preferences"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save(prefs);
          if (r.ok) toast.success('Preferences saved.');
          else toast.error(r.error.message);
        });
      }}
    >
      <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
        {events.map((e) => (
          <li key={e.event} className="flex flex-wrap items-center gap-3 p-3">
            <span className="min-w-0 flex-1">{e.label}</span>
            <Select
              options={OPTIONS}
              value={prefs[e.event] ?? 'in_app'}
              onValueChange={(v) => {
                setPrefs((p) => ({ ...p, [e.event]: v }));
              }}
              aria-label={`Notify me when: ${e.label}`}
              className="w-56"
            />
          </li>
        ))}
      </ul>
      <label className="flex items-center gap-2 text-base">
        <Checkbox
          checked={digest}
          onCheckedChange={(c) => {
            setPrefs((p) => ({ ...p, [DIGEST_EVENT]: c === true ? 'email' : 'off' }));
          }}
        />
        Email me a daily digest of unread notifications (sent after 08:00)
      </label>
      <Button type="submit" variant="primary" loading={pending} className="self-start">
        Save preferences
      </Button>
    </form>
  );
}
