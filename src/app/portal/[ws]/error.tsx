'use client';

import { useParams } from 'next/navigation';
import { ErrorView } from '@/components/error-view';

/** Client portal error boundary. */
export default function PortalError({ error, retry }: { error: unknown; retry: () => void }) {
  const { ws } = useParams<{ ws: string }>();
  return <ErrorView error={error} retry={retry} home={`/portal/${ws}`} />;
}
