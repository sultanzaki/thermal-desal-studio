import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db.ts';
import { HttpError } from '@/lib/auth.ts';
import { getCurrentUser } from '@/lib/session.ts';
import { getProject } from '@/lib/projects.ts';
import Workspace from './Workspace.tsx';

export const metadata: Metadata = { title: 'Workspace' };
export const dynamic = 'force-dynamic';

export default async function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const { id } = await params;
  let project;
  try { project = await getProject(db(), user.id, id); } catch (e) { if (e instanceof HttpError && e.status === 404) notFound(); throw e; }
  return <Workspace id={project.id} name={project.name} revision={project.revision} data={project.data} role={project.role} owner={project.owner} meId={user.id} />;
}
