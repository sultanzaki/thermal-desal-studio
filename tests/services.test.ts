import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, PASSWORD } from './helpers.ts';
import type { Sql } from '../src/lib/db.ts';
import { login, sessionUser, setupFirstAdmin, destroySession, HttpError } from '../src/lib/auth.ts';
import { createUser, deleteUser, listUsers, updateProfile, updateUser } from '../src/lib/users.ts';
import { closeProject, createProject, deleteProject, getProject, listProjects, openProject, renameProject, saveProject } from '../src/lib/projects.ts';
import { DEFAULT_MED } from '../src/studio/med/model.ts';
import { hashPassword, verifyPassword } from '../src/lib/password.ts';

let sql: Sql;
before(async () => { sql = await freshDb(); });
after(async () => { await sql.end(); });
const rejects = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: HttpError) => e.status === status);

test('password hashing verifies, rejects wrong/garbage and enforces length', async () => {
  const h = await hashPassword(PASSWORD);
  assert.match(h, /^scrypt\$32768\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  assert.equal(await verifyPassword(PASSWORD, h), true);
  assert.equal(await verifyPassword('wrong password!!', h), false);
  assert.equal(await verifyPassword(PASSWORD, 'garbage'), false);
  assert.equal(await verifyPassword(PASSWORD, null), false);
  await assert.rejects(hashPassword('short'));
});

test('first admin setup works once and then locks, even concurrently', async () => {
  const results = await Promise.allSettled([1, 2, 3].map(i => setupFirstAdmin(sql, { email: `Admin${i}@Example.com`, password: PASSWORD })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const [u] = await listUsers(sql);
  assert.equal(u.role, 'admin');
  assert.equal(u.email, u.email.toLowerCase());
  await rejects(setupFirstAdmin(sql, { email: 'x@y.com', password: PASSWORD }), 409);
});

test('login: success, wrong password, disabled user, session lookup and logout', async () => {
  const [admin] = await listUsers(sql);
  const ok = await login(sql, admin.email.toUpperCase(), PASSWORD, '1.1.1.1');
  assert.ok(ok.ok);
  if (!ok.ok) return;
  assert.equal((await sessionUser(sql, ok.token))?.role, 'admin');
  assert.equal(await sessionUser(sql, 'f'.repeat(64)), null);
  assert.equal(await sessionUser(sql, 'nope'), null);
  assert.deepEqual(await login(sql, admin.email, 'bad password here', '1.1.1.2'), { ok: false, status: 401 });
  assert.deepEqual(await login(sql, 'ghost@example.com', PASSWORD, '1.1.1.3'), { ok: false, status: 401 });
  await destroySession(sql, ok.token);
  assert.equal(await sessionUser(sql, ok.token), null);
});

test('sessions expire and sliding renewal extends them', async () => {
  const [admin] = await listUsers(sql);
  const now = Date.now();
  const r = await login(sql, admin.email, PASSWORD, '2.2.2.2', now);
  assert.ok(r.ok); if (!r.ok) return;
  assert.ok(await sessionUser(sql, r.token, now + 11 * 3600e3));   // renewed (past half life)
  assert.ok(await sessionUser(sql, r.token, now + 20 * 3600e3));   // still valid thanks to renewal
  assert.equal(await sessionUser(sql, r.token, now + 40 * 3600e3), null);
});

test('login rate limits per email and per IP, and resets after success', async () => {
  await createUser(sql, { email: 'limit@example.com', password: PASSWORD });
  for (let i = 0; i < 10; i++) assert.equal((await login(sql, 'limit@example.com', 'wrong wrong wrong', `9.9.9.${i}`) as { status: number }).status, 401);
  assert.equal((await login(sql, 'limit@example.com', PASSWORD, '9.9.9.99') as { status: number }).status, 429);
  await createUser(sql, { email: 'ok@example.com', password: PASSWORD });
  for (let i = 0; i < 30; i++) await login(sql, 'ok@example.com', 'wrong wrong wrong', '8.8.8.8');
  assert.equal((await login(sql, 'ok@example.com', PASSWORD, '8.8.8.8') as { status: number }).status, 429);
});

test('admin user management: create, duplicates, roles, disable, last-admin protection', async () => {
  const [admin] = (await listUsers(sql)).filter(u => u.role === 'admin');
  const id = await createUser(sql, { email: 'Bob@Example.com', name: ' Bob ', password: PASSWORD, role: 'user' });
  await rejects(createUser(sql, { email: 'bob@example.com', password: PASSWORD }), 409);
  await rejects(createUser(sql, { email: 'not-an-email', password: PASSWORD }), 400);
  await rejects(createUser(sql, { email: 'c@example.com', password: 'short' }), 400);
  await rejects(createUser(sql, { email: 'c@example.com', password: PASSWORD, role: 'root' }), 400);
  const bob = (await listUsers(sql)).find(u => u.id === id)!;
  assert.equal(bob.name, 'Bob'); assert.equal(bob.email, 'bob@example.com');

  const s = await login(sql, 'bob@example.com', PASSWORD, '3.3.3.3'); assert.ok(s.ok); if (!s.ok) return;
  await updateUser(sql, admin.id, id, { enabled: false });
  assert.equal(await sessionUser(sql, s.token), null, 'disabling revokes sessions');
  assert.equal((await login(sql, 'bob@example.com', PASSWORD, '3.3.3.4') as { status: number }).status, 401);
  await updateUser(sql, admin.id, id, { enabled: true, password: 'a brand new password' });
  assert.ok((await login(sql, 'bob@example.com', 'a brand new password', '3.3.3.5')).ok);

  await updateUser(sql, admin.id, id, { role: 'admin' });
  await rejects(updateUser(sql, admin.id, admin.id, { role: 'user' }), 400);       // cannot demote self
  await updateUser(sql, id, admin.id, { role: 'user' });                            // another admin may
  const admins = (await listUsers(sql)).filter(u => u.role === 'admin' && u.enabled);
  assert.equal(admins.length, 1);
  await rejects(updateUser(sql, 'someone-else', admins[0].id, { enabled: false }), 400); // last admin
  await rejects(deleteUser(sql, 'someone-else', admins[0].id), 400);
  await rejects(updateUser(sql, admin.id, '00000000-0000-0000-0000-000000000000', { name: 'x' }), 404);
});

test('profile: wrong current password rejected; change revokes other sessions only', async () => {
  const id = await createUser(sql, { email: 'carol@example.com', password: PASSWORD });
  const a = await login(sql, 'carol@example.com', PASSWORD, '4.4.4.4'), b = await login(sql, 'carol@example.com', PASSWORD, '4.4.4.5');
  assert.ok(a.ok && b.ok); if (!a.ok || !b.ok) return;
  await rejects(updateProfile(sql, id, a.token, { name: 'C', currentPassword: 'wrong wrong wrong', newPassword: 'another long password' }), 400);
  await updateProfile(sql, id, a.token, { name: 'Carol', currentPassword: PASSWORD, newPassword: 'another long password' });
  assert.ok(await sessionUser(sql, a.token)); assert.equal(await sessionUser(sql, b.token), null);
  assert.equal((await updateProfile(sql, id, a.token, { name: 'Only name' })).passwordChanged, false);
  await updateProfile(sql, id, a.token, { currentPassword: 'another long password', newPassword: 'yet another password' });
  assert.equal((await sql`select name from users where id=${id}`)[0].name, 'Only name', 'changing the password keeps the name');
});

test('projects: create/list/get isolation, save with revision, rename, delete', async () => {
  const alice = await createUser(sql, { email: 'alice@example.com', password: PASSWORD });
  const eve = await createUser(sql, { email: 'eve@example.com', password: PASSWORD });
  const pid = await createProject(sql, alice, { name: '  Plant A ' });
  const p = await getProject(sql, alice, pid);
  assert.equal(p.name, 'Plant A'); assert.equal(p.data.config.name, 'Plant A'); assert.equal(p.status, 'closed'); assert.equal(p.revision, 0);
  await rejects(getProject(sql, eve, pid), 404);                                      // other users cannot read
  await rejects(getProject(sql, alice, 'not-a-uuid'), 404);
  assert.equal((await listProjects(sql, eve)).length, 0);
  assert.equal((await listProjects(sql, alice))[0].capacity, 0);                       // a new project starts blank
  assert.equal(p.data.config.med.capacity, 0); assert.equal(p.data.config.med.effects, 0);

  const edited = structuredClone(p.data); edited.config.med.capacity = 33; edited.config.name = 'Plant A v2';
  const saved = await saveProject(sql, alice, pid, 0, edited);
  assert.equal(saved.revision, 1); assert.equal(saved.name, 'Plant A v2');
  await rejects(saveProject(sql, alice, pid, 0, edited), 409);                        // stale revision
  await rejects(saveProject(sql, eve, pid, 1, edited), 404);                          // not yours
  await rejects(saveProject(sql, alice, pid, 1, { schema: 1, config: { ...edited.config, med: { ...edited.config.med, capacity: -5 } } }), 400);   // engine validation
  await rejects(saveProject(sql, alice, pid, 1, { schema: 2, config: edited.config }), 400);
  await rejects(saveProject(sql, alice, pid, 1.5, edited), 400);
  assert.equal((await getProject(sql, alice, pid)).data.config.med.capacity, 33);

  await renameProject(sql, alice, pid, 'Renamed');
  const r = await getProject(sql, alice, pid);
  assert.equal(r.name, 'Renamed'); assert.equal(r.data.config.name, 'Renamed'); assert.equal(r.revision, 2);
  await rejects(renameProject(sql, eve, pid, 'Hacked'), 404);
  await rejects(renameProject(sql, alice, pid, '   '), 400);

  const copy = await createProject(sql, alice, { name: 'Copy', copyFrom: pid });
  assert.equal((await getProject(sql, alice, copy)).data.config.med.capacity, 33);
  await rejects(createProject(sql, eve, { name: 'Steal', copyFrom: pid }), 404);

  await rejects(deleteProject(sql, eve, pid), 404);
  await deleteProject(sql, alice, pid);
  assert.equal((await listProjects(sql, alice)).length, 1);
});

test('projects: open/close lifecycle saves final state atomically', async () => {
  const u = await createUser(sql, { email: 'dave@example.com', password: PASSWORD });
  const pid = await createProject(sql, u, { name: 'Lifecycle' });
  await openProject(sql, u, pid);
  let p = await getProject(sql, u, pid); assert.equal(p.status, 'open'); assert.ok(p.opened_at);
  const d = structuredClone(p.data); d.config.med.capacity = 44;
  await closeProject(sql, u, pid, { revision: p.revision, data: d });
  p = await getProject(sql, u, pid); assert.equal(p.status, 'closed'); assert.ok(p.closed_at); assert.equal(p.data.config.med.capacity, 44);
  // a stale close must fail and leave the project open
  await openProject(sql, u, pid);
  await rejects(closeProject(sql, u, pid, { revision: 0, data: d }), 409);
  assert.equal((await getProject(sql, u, pid)).status, 'open');
  await closeProject(sql, u, pid);
  assert.equal((await getProject(sql, u, pid)).status, 'closed');
  await rejects(openProject(sql, u, '00000000-0000-0000-0000-000000000000'), 404);
});

test('deleting a user cascades to sessions and projects', async () => {
  const [admin] = (await listUsers(sql)).filter(u => u.role === 'admin' && u.enabled);
  const id = await createUser(sql, { email: 'temp@example.com', password: PASSWORD });
  await createProject(sql, id, { name: 'x' });
  await login(sql, 'temp@example.com', PASSWORD, '5.5.5.5');
  await deleteUser(sql, admin.id, id);
  assert.equal((await sql`select count(*)::int n from projects where user_id=${id}`)[0].n, 0);
  assert.equal((await sql`select count(*)::int n from sessions where user_id=${id}`)[0].n, 0);
});

test('version history: periodic snapshots, close checkpoints, manual versions, restore and ownership', async () => {
  const { createManualVersion, deleteVersion, getVersion, listVersions, restoreVersion, MAX_AUTOMATIC_VERSIONS } = await import('../src/lib/versions.ts');
  const owner = await createUser(sql, { email: 'hist@example.com', password: PASSWORD });
  const other = await createUser(sql, { email: 'hist2@example.com', password: PASSWORD });
  const pid = await createProject(sql, owner, { name: 'History' });
  assert.equal((await listVersions(sql, pid)).length, 0);

  const p = await getProject(sql, owner, pid);
  const d1 = structuredClone(p.data); d1.config.med.capacity = 21;
  await saveProject(sql, owner, pid, 0, d1);
  assert.equal((await listVersions(sql, pid)).length, 1, 'first save is recorded');
  const d2 = structuredClone(d1); d2.config.med.capacity = 22;
  await saveProject(sql, owner, pid, 1, d2);
  assert.equal((await listVersions(sql, pid)).length, 1, 'autosaves within 10 minutes do not pile up');
  await sql`update project_versions set created_at = now() - interval '11 minutes' where project_id = ${pid}`;
  const d3 = structuredClone(d1); d3.config.med.capacity = 23;
  await saveProject(sql, owner, pid, 2, d3);
  assert.equal((await listVersions(sql, pid)).length, 2, 'a later save is recorded');
  await saveProject(sql, owner, pid, 3, d3);
  assert.equal((await listVersions(sql, pid)).length, 2, 'identical data is never recorded twice');

  await closeProject(sql, owner, pid);
  assert.equal((await listVersions(sql, pid)).length, 2, 'closing an unchanged project adds nothing');
  const d4 = structuredClone(d3); d4.config.med.capacity = 24;
  await saveProject(sql, owner, pid, 4, d4);
  await closeProject(sql, owner, pid);
  const afterClose = await listVersions(sql, pid);
  assert.equal(afterClose[0].reason, 'close'); assert.equal(afterClose.length, 3);

  await createManualVersion(sql, owner, pid, '  Design basis  ');
  await rejects(createManualVersion(sql, owner, pid, '   '), 400);
  await rejects(createManualVersion(sql, other, pid, 'x'), 404);
  const manual = (await listVersions(sql, pid)).find(v => v.reason === 'manual')!;
  assert.equal(manual.label, 'Design basis'); assert.equal(manual.author, 'hist@example.com');

  // unsaved-to-history work in progress: this is what a restore must not lose
  const wip = await getProject(sql, owner, pid); const dw = structuredClone(wip.data); dw.config.med.capacity = 25;
  await saveProject(sql, owner, pid, wip.revision, dw);
  const old = (await listVersions(sql, pid)).find(v => (v.reason === 'auto'))!;
  const oldData = (await getVersion(sql, pid, old.id)).data;
  const restored = await restoreVersion(sql, owner, pid, old.id);
  const now = await getProject(sql, owner, pid);
  assert.equal(now.data.config.med.capacity, oldData.config.med.capacity); assert.equal(now.revision, restored.revision);
  const backup = (await listVersions(sql, pid)).find(v => v.reason === 'restore')!;
  assert.match(backup.label!, /Before restoring/);
  assert.equal((await getVersion(sql, pid, backup.id)).data.config.med.capacity, 25, 'the replaced state is kept, so a restore can be undone');
  await restoreVersion(sql, owner, pid, backup.id);
  assert.equal((await getProject(sql, owner, pid)).data.config.med.capacity, 25);

  await rejects(restoreVersion(sql, other, pid, old.id), 404);
  await rejects(getVersion(sql, pid, 'not-a-uuid'), 404);
  await deleteVersion(sql, pid, manual.id);
  await rejects(deleteVersion(sql, pid, old.id), 404);   // automatic versions are not user-deletable

  // pruning keeps manual versions and caps automatic ones
  for (let i = 0; i < MAX_AUTOMATIC_VERSIONS + 5; i++) {
    const cur = await getProject(sql, owner, pid);
    const d = structuredClone(cur.data); d.config.med.capacity = 30 + i * 0.1;
    await sql`update project_versions set created_at = now() - interval '11 minutes' where project_id = ${pid} and created_at > now() - interval '11 minutes'`;
    await saveProject(sql, owner, pid, cur.revision, d);
  }
  const all = await listVersions(sql, pid);
  assert.ok(all.filter(v => v.reason === 'auto' || v.reason === 'close').length <= MAX_AUTOMATIC_VERSIONS);
  assert.ok(all.some(v => v.reason === 'restore'), 'restore backups survive pruning');

  await deleteProject(sql, owner, pid);
  assert.equal((await sql`select count(*)::int n from project_versions where project_id=${pid}`)[0].n, 0, 'versions go with the project');
});

test('sharing: owner/editor/viewer permissions across projects, versions, members', async () => {
  const { addMember, changeRole, listMembers, removeMember } = await import('../src/lib/members.ts');
  const { projectRole } = await import('../src/lib/access.ts');
  const { createManualVersion, listVersions } = await import('../src/lib/versions.ts');
  const owner = await createUser(sql, { email: 'own@example.com', password: PASSWORD, name: 'Olivia' });
  const ed = await createUser(sql, { email: 'ed@example.com', password: PASSWORD });
  const vw = await createUser(sql, { email: 'vw@example.com', password: PASSWORD });
  const out = await createUser(sql, { email: 'out@example.com', password: PASSWORD });
  const off = await createUser(sql, { email: 'off@example.com', password: PASSWORD });
  await updateUser(sql, owner, off, { enabled: false }).catch(() => {});
  const pid = await createProject(sql, owner, { name: 'Shared plant' });

  assert.equal(await projectRole(sql, owner, pid), 'owner'); assert.equal(await projectRole(sql, ed, pid), null);
  await rejects(getProject(sql, ed, pid), 404);

  await rejects(addMember(sql, ed, pid, 'vw@example.com', 'viewer'), 404);           // not yours to share
  await rejects(addMember(sql, owner, pid, 'nobody@example.com', 'viewer'), 404);     // no such account
  await rejects(addMember(sql, owner, pid, 'off@example.com', 'viewer'), 404);        // disabled account
  await rejects(addMember(sql, owner, pid, 'own@example.com', 'viewer'), 400);        // yourself
  await rejects(addMember(sql, owner, pid, 'ed@example.com', 'admin'), 400);
  await addMember(sql, owner, pid, ' ED@example.com ', 'editor');
  await addMember(sql, owner, pid, 'vw@example.com', 'viewer');
  assert.equal(await projectRole(sql, ed, pid), 'editor'); assert.equal(await projectRole(sql, vw, pid), 'viewer');
  assert.equal(await projectRole(sql, out, pid), null);

  // visibility
  const shared = (await listProjects(sql, vw)).find(p => p.id === pid)!;
  assert.equal(shared.role, 'viewer'); assert.equal(shared.owner, 'Olivia');
  assert.equal((await listProjects(sql, out)).length, 0);
  const view = await getProject(sql, vw, pid); assert.equal(view.role, 'viewer');

  // viewer: read only
  const d = structuredClone(view.data); d.config.med.capacity = 26;
  await rejects(saveProject(sql, vw, pid, view.revision, d), 403);
  await rejects(renameProject(sql, vw, pid, 'Mine now'), 403);
  await rejects(deleteProject(sql, vw, pid), 403);
  await rejects(createManualVersion(sql, vw, pid, 'nope'), 403);
  await rejects(restoreVersionOf(vw, pid), 403);
  assert.ok(Array.isArray(await listVersions(sql, pid)));
  // viewers may copy what they can read
  const copy = await createProject(sql, vw, { name: 'My copy', copyFrom: pid });
  assert.equal((await getProject(sql, vw, copy)).role, 'owner');

  // editor: can change content and versions, not ownership matters
  await saveProject(sql, ed, pid, view.revision, d);
  assert.equal((await getProject(sql, owner, pid)).data.config.med.capacity, 26);
  await createManualVersion(sql, ed, pid, 'Editor checkpoint');
  assert.equal((await listVersions(sql, pid)).find(v => v.label === 'Editor checkpoint')!.author, 'ed@example.com');
  await rejects(renameProject(sql, ed, pid, 'Hijack'), 403);
  await rejects(deleteProject(sql, ed, pid), 403);
  await rejects(addMember(sql, ed, pid, 'out@example.com', 'viewer'), 403);
  // opening/closing is the owner's bookkeeping
  await openProject(sql, ed, pid); assert.equal((await getProject(sql, owner, pid)).status, 'closed');
  await closeProject(sql, ed, pid); assert.equal((await getProject(sql, owner, pid)).status, 'closed');

  // members
  const list = await listMembers(sql, vw, pid);
  assert.equal(list.you, 'viewer'); assert.equal(list.members[0].role, 'owner'); assert.equal(list.members.length, 3);
  await changeRole(sql, owner, pid, vw, 'editor'); assert.equal(await projectRole(sql, vw, pid), 'editor');
  await rejects(changeRole(sql, ed, pid, vw, 'viewer'), 403);
  await rejects(removeMember(sql, vw, pid, ed), 403);          // an editor cannot remove others
  await removeMember(sql, vw, pid, vw);                          // but can leave
  assert.equal(await projectRole(sql, vw, pid), null);
  await removeMember(sql, owner, pid, ed);
  await rejects(getProject(sql, ed, pid), 404);
  await rejects(removeMember(sql, owner, pid, ed), 404);

  // deleting the owner's account takes the project (and its memberships) with it
  await addMember(sql, owner, pid, 'vw@example.com', 'viewer');
  await deleteProject(sql, owner, pid);
  assert.equal((await sql`select count(*)::int n from project_members where project_id=${pid}`)[0].n, 0);

  async function restoreVersionOf(user: string, project: string) {
    const { restoreVersion } = await import('../src/lib/versions.ts');
    return restoreVersion(sql, user, project, '00000000-0000-0000-0000-000000000000');
  }
});
