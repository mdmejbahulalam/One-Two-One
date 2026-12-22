import type { Metadata } from 'next';
import { safeNextPath } from '@/lib/redirect';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next, error } = await searchParams;
  const nextPath = typeof next === 'string' ? safeNextPath(next) : undefined;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-lg font-semibold text-fg">Sign in</h1>
      {error === 'link' ? (
        <p role="alert" className="text-base text-danger">
          That link is invalid or has expired. Sign in, or request a new one.
        </p>
      ) : null}
      <LoginForm next={nextPath} />
    </div>
  );
}
