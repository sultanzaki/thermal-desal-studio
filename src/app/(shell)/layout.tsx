import '../sidebar.css';
import '../ui.css';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session.ts';
import ShellFrame from '@/components/ShellFrame.tsx';
import Toaster from '@/components/Toaster.tsx';

export const dynamic = 'force-dynamic';

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <>
      <ShellFrame user={{ name: user.name, email: user.email, role: user.role}}>{children}</ShellFrame>
      <Toaster />
    </>
  );
}
