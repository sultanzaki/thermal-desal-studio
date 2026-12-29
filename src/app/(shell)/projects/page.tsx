import type { Metadata } from 'next';
import { db } from '@/lib/db.ts';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session.ts';
import { listProjects } from '@/lib/projects.ts';
import ProjectList, { type ProjectItem } from './ProjectList.tsx';

export const metadata: Metadata = { title: 'Projects' };
export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const user = (await getCurrentUser())!;
  const rows = await listProjects(db(), user.id);
  const initial: ProjectItem[] = rows.map(r => ({ id: r.id, name: r.name, status: r.status, process: r.process, capacity: r.capacity, effects: r.effects, role: r.role, owner: r.owner, updated_at: r.updated_at.toISOString(), opened_at: r.opened_at?.toISOString() ?? null }));
  return <ProjectList initial={initial} meId={user.id} />;
}
