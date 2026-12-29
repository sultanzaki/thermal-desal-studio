'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client.ts';
import '@/components/hx-dialog.css';

interface Member { user_id: string; email: string; name: string; role: 'owner' | 'editor' | 'viewer' }
const LABEL = { owner: 'Owner', editor: 'Can edit', viewer: 'View only' } as const;

/** Who can open this project. Only the owner changes it; everyone else sees the list (and can leave). */
export default function ShareDialog({ projectId, projectName, meId, onClose, onLeft }: { projectId: string; projectName: string; meId: string; onClose: () => void; onLeft?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [you, setYou] = useState<'owner' | 'editor' | 'viewer'>('viewer');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => { try { const r = await api<{ members: Member[]; you: typeof you }>('GET', `/api/projects/${projectId}/members`); setMembers(r.members); setYou(r.you); } catch (e) { setError((e as Error).message); } };
  useEffect(() => { ref.current?.showModal(); load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); } };

  return (
    <dialog ref={ref} className="hx-dialog" onClose={onClose} aria-labelledby="share-title">
      <div className="hx-head"><h2 id="share-title">Share “{projectName}”</h2><button type="button" className="hx-x" aria-label="Close" onClick={() => ref.current?.close()}>×</button></div>
      <p className="hx-sub">{you === 'owner' ? 'People you add can open this project from their own list. Editors can change it; viewers can look and try changes without saving them.' : 'These people can open this project.'}</p>
      {error && <div className="hx-alert err" role="alert">{error}</div>}

      {you === 'owner' && (
        <form className="hx-add" onSubmit={e => { e.preventDefault(); run('add', async () => { await api('POST', `/api/projects/${projectId}/members`, { email, role }); setEmail(''); await load(); }); }}>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email of a registered user" aria-label="Email" required maxLength={254} autoFocus />
          <select className="hx-select" value={role} onChange={e => setRole(e.target.value as 'editor' | 'viewer')} aria-label="Access"><option value="editor">Can edit</option><option value="viewer">View only</option></select>
          <button className={`hx-btn primary ${busy === 'add' ? 'is-busy' : ''}`} disabled={busy === 'add' || !email.trim()}>Share</button>
        </form>
      )}

      <ul className="hx-list">
        {members === null && <li className="hx-muted">Loading…</li>}
        {members?.map(m => (
          <li key={m.user_id}>
            <div className="hx-person"><b>{m.name || m.email}{m.user_id === meId ? ' (you)' : ''}</b>{m.name && <span className="hx-muted">{m.email}</span>}</div>
            <div className="hx-actions">
              {m.role === 'owner' ? <span className="hx-pill">Owner</span>
                : you === 'owner' ? (
                  <>
                    <select className="hx-select" value={m.role} aria-label={`Access for ${m.email}`} onChange={e => run('role' + m.user_id, async () => { await api('PATCH', `/api/projects/${projectId}/members/${m.user_id}`, { role: e.target.value }); await load(); })}>
                      <option value="editor">Can edit</option><option value="viewer">View only</option>
                    </select>
                    <button type="button" className={`hx-btn sm ghost danger ${busy === 'rm' + m.user_id ? 'is-busy' : ''}`} onClick={() => run('rm' + m.user_id, async () => { await api('DELETE', `/api/projects/${projectId}/members/${m.user_id}`); await load(); })}>Remove</button>
                  </>
                ) : (
                  <>
                    <span className="hx-pill">{LABEL[m.role]}</span>
                    {m.user_id === meId && <button type="button" className={`hx-btn sm ghost danger ${busy === 'leave' ? 'is-busy' : ''}`} onClick={() => run('leave', async () => { await api('DELETE', `/api/projects/${projectId}/members/${m.user_id}`); onLeft?.(); })}>Leave project</button>}
                  </>
                )}
            </div>
          </li>
        ))}
      </ul>
      <div className="hx-foot"><button type="button" className="hx-btn" onClick={() => ref.current?.close()}>Done</button></div>
    </dialog>
  );
}
