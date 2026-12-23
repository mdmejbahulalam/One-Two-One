'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { NOTIFICATION_CHANNEL_LABELS, PORTAL_NOTIFICATION_EVENTS } from '@/lib/validation/scope';

const CHANNEL_OPTIONS = Object.entries(NOTIFICATION_CHANNEL_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function PreferencesForm({
  initial,
  save,
}: {
  initial: Record<string, string>;
  save: (prefs: Record<string, string>) => Promise<ActionResult<null>>;
}) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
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
        {PORTAL_NOTIFICATION_EVENTS.map((e) => (
          <li key={e.event} className="flex flex-wrap items-center gap-3 p-3">
            <span className="min-w-0 flex-1">{e.label}</span>
            <Select
              options={CHANNEL_OPTIONS}
              value={prefs[e.event] ?? 'email'}
              onValueChange={(v) => {
                setPrefs((p) => ({ ...p, [e.event]: v }));
              }}
              aria-label={`Notify me when: ${e.label}`}
              className="w-56"
            />
          </li>
        ))}
      </ul>
      <Button type="submit" variant="primary" loading={pending} className="self-start">
        Save preferences
      </Button>
    </form>
  );
}
