import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { createWorkspaceAction } from './actions';
import { WorkspaceForm } from '@/components/forms/workspace-form';

export const metadata: Metadata = { title: 'Create your workspace' };

export default async function CreateWorkspacePage() {
  await requireUser('/onboarding/workspace');
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-fg">Create your agency workspace</h1>
        <p className="text-base text-fg-secondary">You can change these later in Settings.</p>
      </div>
      <WorkspaceForm action={createWorkspaceAction} submitLabel="Create workspace" />
    </div>
  );
}
