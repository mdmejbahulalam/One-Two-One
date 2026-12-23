'use client';

import { useParams } from 'next/navigation';
import { ErrorView } from '@/components/error-view';

/** Workspace error boundary: keeps the shell (nav) on screen. */
export default function WorkspaceError({ error, retry }: { error: unknown; retry: () => void }) {
  const { ws } = useParams<{ ws: string }>();
  return <ErrorView error={error} retry={retry} home={`/app/${ws}/dashboard`} />;
}
