import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db.ts';
import { getCurrentUser } from '@/lib/session.ts';
import { homePath } from '@/lib/auth.ts';
import { listUsers } from '@/lib/users.ts';
import UserAdmin, { type UserItem } from './UserAdmin.tsx';

export const metadata: Metadata = { title: 'Users' };
export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const me = (await getCurrentUser())!;
  if (me.role !== 'admin') redirect(homePath(me));
  const rows = await listUsers(db());
  const users: UserItem[] = rows.map(u => ({ id: u.id, email: u.email, name: u.name, role: u.role, enabled: u.enabled, project_count: u.project_count, created_at: u.created_at.toISOString() }));
  return <UserAdmin initial={users} meId={me.id} />;
}
