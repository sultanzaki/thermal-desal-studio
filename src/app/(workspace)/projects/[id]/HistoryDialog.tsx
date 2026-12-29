'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client.ts';
import '@/components/hx-dialog.css';

interface Version { id: string; revision: number; name: string; reason: 'auto' | 'close' | 'manual' | 'restore'; label: string | null; created_at: string; author: string | null }
interface Detail extends Version { data: { config: { feed?: number; tds?: number; stages?: Array<{ vessels: number; elements: number }>; pass2?: { enabled?: string } } } }

const REASON: Record<Version['reason'], string> = { auto: 'Autosaved', close: 'Project closed', manual: 'Named version', restore: 'Backup before a restore' };
const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const summary = (d: Detail['data']) => `${d.config.feed ?? '—'} m³/h · ${d.config.tds ?? '—'} mg/L · ${(d.config.stages ?? []).map(s => `${s.vessels}×${s.elements}`).join(' → ') || '—'}${d.config.pass2?.enabled === 'on' ? ' · two pass' : ''}`;

/**
 * Version history of the open project: named versions, restore (the current state is backed up first, so a restore
 * can be undone) and automatic snapshots. Lives outside the calculator so it can never disturb its state.
 */
export default function HistoryDialog({ projectId, canEdit, hasUnsaved, onClose, onRestored, beforeSave }: {
  projectId: string; canEdit: boolean; hasUnsaved: boolean; onClose: () => void; onRestored: () => void; beforeSave: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => { try { setVersions((await api<{ versions: Version[] }>('GET', `/api/projects/${projectId}/versions`)).versions); } catch (e) { setError((e as Error).message); } };
  useEffect(() => { ref.current?.showModal(); load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(key: string, fn: () => Promise<void>) { setBusy(key); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); } }
  const saveNamed = () => run('save', async () => {
    await beforeSave(); // make sure the version contains what is on screen
    await api('POST', `/api/projects/${projectId}/versions`, { label });
    setLabel(''); await load();
  });
  const preview = (v: Version) => run('open' + v.id, async () => setOpen((await api<{ version: Detail }>('GET', `/api/projects/${projectId}/versions/${v.id}`)).version));
  const restore = (v: Version) => run('restore', async () => {
    await api('POST', `/api/projects/${projectId}/versions/${v.id}/restore`);
    onRestored();
  });
  const remove = (v: Version) => run('del' + v.id, async () => { await api('DELETE', `/api/projects/${projectId}/versions/${v.id}`); await load(); });

  return (
    <dialog ref={ref} className="hx-dialog" onClose={onClose} aria-labelledby="hist-title">
      <div className="hx-head"><h2 id="hist-title">Version history</h2><button type="button" className="hx-x" aria-label="Close" onClick={() => ref.current?.close()}>×</button></div>
      <p className="hx-sub">Earlier states of this project. Restoring never loses your current work: it is stored as a version first.</p>
      {error && <div className="hx-alert err" role="alert">{error}</div>}

      {canEdit && <form className="hx-new" onSubmit={e => { e.preventDefault(); saveNamed(); }}>
        <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Name this version, e.g. Design basis" maxLength={80} aria-label="Version name" required />
        <button className={`hx-btn primary ${busy === 'save' ? 'is-busy' : ''}`} disabled={busy === 'save' || !label.trim()}>Save version</button>
      </form>}

      {open ? (
        <div className="hx-detail">
          <button type="button" className="hx-btn sm ghost" onClick={() => setOpen(null)}>← All versions</button>
          <h3>{open.label ?? REASON[open.reason]}</h3>
          <p className="hx-muted">{fmt(open.created_at)}{open.author ? ` by ${open.author}` : ''}</p>
          <dl className="hx-facts"><dt>Project name</dt><dd>{open.name}</dd><dt>Setup</dt><dd>{summary(open.data)}</dd></dl>
          {hasUnsaved && <div className="hx-alert ok">Changes you have not saved yet will be kept as a “Backup before a restore”.</div>}
          <div className="hx-foot">
            <button type="button" className="hx-btn" onClick={() => setOpen(null)}>Back</button>
            {canEdit && <button type="button" className={`hx-btn primary ${busy === 'restore' ? 'is-busy' : ''}`} disabled={busy === 'restore'} onClick={() => restore(open)}>Restore this version</button>}
          </div>
        </div>
      ) : (
        <ul className="hx-list">
          {versions === null && <li className="hx-muted">Loading…</li>}
          {versions?.length === 0 && <li className="hx-muted">No versions yet. One is saved automatically every few minutes while you work, and when you close the project.</li>}
          {versions?.map(v => (
            <li key={v.id}>
              <div><b>{v.label ?? REASON[v.reason]}</b><span className="hx-muted">{fmt(v.created_at)}{v.author ? ` · ${v.author}` : ''}{v.label ? ` · ${REASON[v.reason]}` : ''}</span></div>
              <div className="hx-actions">
                <button type="button" className={`hx-btn sm ${busy === 'open' + v.id ? 'is-busy' : ''}`} onClick={() => preview(v)}>View</button>
                {canEdit && (v.reason === 'manual' || v.reason === 'restore') && <button type="button" className={`hx-btn sm ghost danger ${busy === 'del' + v.id ? 'is-busy' : ''}`} onClick={() => remove(v)}>Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}
