import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/session.ts';
import Avatar from '@/components/Avatar.tsx';
import ProfileForm from './ProfileForm.tsx';

export const metadata: Metadata = { title: 'Profile' };
export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = (await getCurrentUser())!;
  return (
    <>
      <div className="page-head"><p>Your name appears next to your work. Your password protects every project you own.</p></div>
      <div className="profile-grid">
        <aside className="panel identity">
          <Avatar name={user.name} email={user.email} size="lg" />
          <h2>{user.name || 'No name yet'}</h2>
          <p className="muted">{user.email}</p>
          <span className="pill role" style={{ marginTop: 8 }}>{user.role === 'admin' ? 'Administrator' : 'User'}</span>
        </aside>
        <ProfileForm name={user.name} email={user.email} />
      </div>
    </>
  );
}
