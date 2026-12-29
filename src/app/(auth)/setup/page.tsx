import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/db.ts';
import AuthShell from '@/components/AuthShell.tsx';
import { BRAND } from '@/lib/brand.ts';
import SetupForm from './SetupForm.tsx';

export const metadata: Metadata = { title: `Set up ${BRAND}` };
export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from users`;
  return (
    <AuthShell>
      {n > 0 ? (
        <>
          <h1>Setup is finished</h1>
          <p className="lead">An administrator already exists, so this page is closed.</p>
          <Link className="btn primary" href="/login">Go to sign in</Link>
        </>
      ) : (
        <>
          <h1>Create the first administrator</h1>
          <p className="lead">This account can add everyone else. You need the setup code from the server&apos;s <code>SETUP_TOKEN</code>.</p>
          <SetupForm />
        </>
      )}
    </AuthShell>
  );
}
