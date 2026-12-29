'use client';
import { useEffect, useRef, useState } from 'react';
import { api, toast } from '@/lib/client.ts';
import Avatar from '@/components/Avatar.tsx';
import Menu from '@/components/Menu.tsx';
import { IconKey, IconPlus, IconTrash } from '@/components/icons.tsx';

export interface UserItem { id: string; email: string; name: string; role: 'admin' | 'user'; enabled: boolean; project_count: number; created_at: string }
type Modal = { kind: 'new' } | { kind: 'password' | 'delete'; u: UserItem } | null;

/** 16 random characters from an unambiguous alphabet (no 0/O, 1/l/I) so it can be read out or typed from a note. */
function generatePassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(16));
  return [...bytes].map(b => alphabet[b % alphabet.length]).join('');
}

export default function UserAdmin({ initial, meId }: { initial: UserItem[]; meId: string }) {
  const [users, setUsers] = useState(initial);
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState('');
  const refresh = async () => setUsers((await api<{ users: UserItem[] }>('GET', '/api/admin/users')).users);
  const patch = async (u: UserItem, body: object, message: string) => {
    setError('');
    try { await api('PATCH', `/api/admin/users/${u.id}`, body); await refresh(); toast(message); } catch (e) { setError((e as Error).message); await refresh().catch(() => {}); }
  };
  const admins = users.filter(u => u.role === 'admin' && u.enabled).length;

  return (
    <>
      <div className="page-head">
        <p>Add the people who use the studio. Administrators manage users; everyone else works with their own projects and the projects shared with them.</p>
        <div className="page-actions"><button className="btn primary" onClick={() => setModal({ kind: 'new' })}><IconPlus />Add user</button></div>
      </div>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="panel table-scroll">
        <table className="table">
          <thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Projects</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {users.map(u => {
              const me = u.id === meId, lastAdmin = u.role === 'admin' && u.enabled && admins <= 1;
              return (
                <tr key={u.id}>
                  <td><div className="person"><Avatar name={u.name} email={u.email} /><div><b>{u.name || u.email}{me && <> <span className="pill you">You</span></>}</b>{u.name && <span>{u.email}</span>}</div></div></td>
                  <td>
                    <select className="role-select" aria-label={`Role of ${u.email}`} value={u.role} disabled={me || lastAdmin} title={me ? 'You cannot change your own role' : lastAdmin ? 'At least one administrator is required' : undefined}
                      onChange={e => patch(u, { role: e.target.value }, `${u.name || u.email} is now ${e.target.value === 'admin' ? 'an administrator' : 'a user'}`)}>
                      <option value="user">User</option><option value="admin">Administrator</option>
                    </select>
                  </td>
                  <td>
                    <label className="switch" title={me ? 'You cannot disable yourself' : undefined}>
                      <input type="checkbox" role="switch" checked={u.enabled} disabled={me || lastAdmin} aria-label={`${u.enabled ? 'Disable' : 'Enable'} ${u.email}`}
                        onChange={e => patch(u, { enabled: e.target.checked }, e.target.checked ? 'Access restored' : 'Access removed. They are signed out.')} />
                      <span /><em style={{ fontStyle: 'normal', fontSize: 14, color: u.enabled ? 'var(--ink)' : 'var(--muted)' }}>{u.enabled ? 'Can sign in' : 'Blocked'}</em>
                    </label>
                  </td>
                  <td>{u.project_count}</td>
                  <td className="td-actions">
                    <Menu label={`More actions for ${u.email}`}>
                      <button onClick={() => setModal({ kind: 'password', u })}><IconKey />Set new password…</button>
                      <hr />
                      <button className="danger" disabled={me || lastAdmin} onClick={() => setModal({ kind: 'delete', u })}><IconTrash />Delete user…</button>
                    </Menu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {modal && <UserDialog modal={modal} onClose={() => setModal(null)} onDone={async () => { setModal(null); await refresh(); }} />}
    </>
  );
}

function UserDialog({ modal, onClose, onDone }: { modal: NonNullable<Modal>; onClose: () => void; onDone: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const needsPassword = modal.kind !== 'delete';
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      if (modal.kind === 'new') await api('POST', '/api/admin/users', { email: f.get('email'), name: f.get('name'), password, role: f.get('role') });
      else if (modal.kind === 'password') await api('PATCH', `/api/admin/users/${modal.u.id}`, { password });
      else await api('DELETE', `/api/admin/users/${modal.u.id}`);
      toast(modal.kind === 'new' ? 'User added' : modal.kind === 'password' ? 'New password set. They were signed out everywhere.' : 'User deleted');
      await onDone();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  const title = modal.kind === 'new' ? 'Add a user' : modal.kind === 'password' ? 'Set a new password' : 'Delete this user?';
  return (
    <dialog ref={ref} className="ui-dialog" onClose={onClose} aria-labelledby="udlg-title">
      <form onSubmit={submit}>
        <h2 id="udlg-title">{title}</h2>
        <p className="dlg-sub">
          {modal.kind === 'new' && 'They sign in with this email and password, and can change the password in Profile.'}
          {modal.kind === 'password' && `${modal.u.name || modal.u.email} will be signed out on every device and must use the new password.`}
          {modal.kind === 'delete' && `${modal.u.email} and their ${modal.u.project_count} project${modal.u.project_count === 1 ? '' : 's'} will be removed for good. This cannot be undone.`}
        </p>
        {error && <div className="alert err" role="alert">{error}</div>}
        {modal.kind === 'new' && <>
          <div className="field"><label htmlFor="u-email">Email</label><input id="u-email" name="email" type="email" required maxLength={254} autoFocus autoComplete="off" /></div>
          <div className="field"><label htmlFor="u-name">Name <span style={{ fontWeight: 400, color: 'var(--muted)' }}>(optional)</span></label><input id="u-name" name="name" maxLength={80} autoComplete="off" /></div>
          <div className="field"><label htmlFor="u-role">Role</label><select id="u-role" name="role" defaultValue="user"><option value="user">User — works with their own data</option><option value="admin">Administrator — everything, and manages users</option></select></div>
        </>}
        {needsPassword && (
          <div className="field">
            <label htmlFor="u-pw">{modal.kind === 'new' ? 'Starting password' : 'New password'}</label>
            <div className="secret">
              <input id="u-pw" value={password} onChange={e => setPassword(e.target.value)} required minLength={12} maxLength={256} autoComplete="off" spellCheck={false} autoFocus={modal.kind === 'password'} />
              <button type="button" className="btn" onClick={() => setPassword(generatePassword())}>Generate</button>
              <button type="button" className="btn" disabled={!password} onClick={() => { navigator.clipboard?.writeText(password).then(() => toast('Password copied')).catch(() => toast('Could not copy. Select it and copy manually.', 'error')); }}>Copy</button>
            </div>
            <span className="hint">At least 12 characters. Share it privately; it is not shown again.</span>
          </div>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className={`btn ${modal.kind === 'delete' ? 'danger solid' : 'primary'} ${busy ? 'is-busy' : ''}`} disabled={busy}>{modal.kind === 'new' ? 'Add user' : modal.kind === 'password' ? 'Set password' : 'Delete user'}</button>
        </div>
      </form>
    </dialog>
  );
}
