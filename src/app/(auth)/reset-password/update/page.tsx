import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { NewPasswordForm } from '../reset-form';

export const metadata: Metadata = { title: 'Choose a new password' };

export default async function UpdatePasswordPage() {
  await requireUser('/reset-password/update');
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-lg font-semibold text-fg">Choose a new password</h1>
      <NewPasswordForm />
    </div>
  );
}
