import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session.ts';
import { homePath } from '@/lib/auth.ts';
import AuthShell from '@/components/AuthShell.tsx';
import LoginForm from './LoginForm.tsx';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePath(user));
  return (
    <AuthShell>
      <h1>Sign in</h1>
      <p className="lead">Use the account from your administrator.</p>
      <LoginForm />
    </AuthShell>
  );
}
