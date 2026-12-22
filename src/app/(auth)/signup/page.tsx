import type { Metadata } from 'next';
import { safeNextPath } from '@/lib/redirect';
import { SignupForm } from './signup-form';

export const metadata: Metadata = { title: 'Create an account' };

export default async function SignupPage({ searchParams }: PageProps<'/signup'>) {
  const { next } = await searchParams;
  const nextPath = typeof next === 'string' ? safeNextPath(next) : undefined;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-fg">Create your account</h1>
        <p className="text-base text-fg-secondary">
          Then set up your agency workspace or join your team.
        </p>
      </div>
      <SignupForm next={nextPath} />
    </div>
  );
}
