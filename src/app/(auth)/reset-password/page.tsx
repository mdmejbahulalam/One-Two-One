import type { Metadata } from 'next';
import Link from 'next/link';
import { ResetRequestForm } from './reset-form';

export const metadata: Metadata = { title: 'Reset password' };

export default function ResetPasswordPage() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-fg">Reset your password</h1>
        <p className="text-base text-fg-secondary">We will email you a link to choose a new one.</p>
      </div>
      <ResetRequestForm />
      <Link href="/login" className="text-sm">
        Back to sign in
      </Link>
    </div>
  );
}
