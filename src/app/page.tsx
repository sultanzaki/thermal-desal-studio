import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session.ts';
import { homePath } from '@/lib/auth.ts';

export const dynamic = 'force-dynamic';
export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? homePath(user) : '/login');
}
