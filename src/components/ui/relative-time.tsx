'use client';

import { formatDistanceToNowStrict } from 'date-fns';
import { useEffect, useState } from 'react';
import { formatDateTime } from '@/lib/dates';

/** "3 hours ago", with the exact time (in the workspace time zone) on hover and for screen readers. */
export function RelativeTime({ value, timeZone }: { value: string; timeZone: string }) {
  const exact = formatDateTime(value, timeZone);
  const [relative, setRelative] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      setRelative(formatDistanceToNowStrict(new Date(value), { addSuffix: true }));
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => {
      clearInterval(timer);
    };
  }, [value]);
  return (
    <time dateTime={value} title={exact}>
      {relative ?? exact}
    </time>
  );
}
