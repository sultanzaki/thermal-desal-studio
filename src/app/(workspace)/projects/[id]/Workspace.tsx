'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client.ts';
import type { StudioHandle } from '@/studio/StudioApp.tsx';
import type { ProjectPayload } from '@/studio/model.ts';
import HistoryDialog from './HistoryDialog.tsx';
import ShareDialog from '@/components/ShareDialog.tsx';

// The studio (engines + UI + stylesheets) is a separate chunk that only this page downloads.
const Studio = dynamic(() => import('@/studio/StudioApp.tsx'), {
  ssr: false,
  loading: () => (
    <div role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', background: '#f2f6f9', font: '14px Inter, "Segoe UI", sans-serif', color: '#5d7387' }}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 14 }}>
        <div style={{ width: 34, height: 34, borderRadius: '50%', border: '3px solid #d9e4ec', borderTopColor: '#1f7aa8', animation: 'ro-spin .8s linear infinite' }} />
        <style>{'@keyframes ro-spin{to{transform:rotate(360deg)}}'}</style>
        Loading workspace…
      </div>
    </div>
  ),
});

type Role = 'owner' | 'editor' | 'viewer';
interface Props { id: string; name: string; revision: number; data: Record<string, unknown>; role: Role; owner: string; meId: string }
type Status = { kind: 'saved' | 'dirty' | 'saving' | 'error'; text: string };
const AUTOSAVE_MS = 20_000;
const svg = (d: string) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d.split('|').map((x, i) => <path key={i} d={x} />)}</svg>;
const ico = { share: svg('M16 11a3 3 0 100-6 3 3 0 000 6z|M8 13a3 3 0 100-6 3 3 0 000 6z|M2.5 19c.6-2.6 2.8-4 5.5-4s4.9 1.4 5.5 4|M14 15.2c.7-.2 1.5-.3 2-.3 2.7 0 4.9 1.4 5.5 4'), history: svg('M4 12a8 8 0 108-8 8 8 0 00-5.7 2.4L4 8.5|M4 4v4.5h4.5|M12 8v4.3l2.8 1.7') };
const COLORS = { saved: '#5d7387', saving: '#5d7387', dirty: '#a65f00', error: '#b3261e' };

export default function Workspace({ id, name, revision, data, role, owner, meId }: Props) {
  const canEdit = role !== 'viewer';
  const [status, setStatus] = useState<Status>(role === 'viewer' ? { kind: 'saved', text: `View only · shared by ${owner}` } : { kind: 'saved', text: 'All changes saved' });
  const [closing, setClosing] = useState(false);
  const [history, setHistory] = useState(false);
  const [share, setShare] = useState(false);
  const [copying, setCopying] = useState(false);
  const handle = useRef<StudioHandle>(null);
  const rev = useRef(revision);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);

  /** Serialised save; later calls wait for the one in flight so revisions never race. */
  const persist = useCallback(async (payload: ProjectPayload) => {
    if (!canEdit) throw new Error('You can view this project but not save changes. Use “Save a copy” to keep your own version.');
    while (inFlight.current) await inFlight.current.catch(() => {});
    const run = (async () => {
      setStatus({ kind: 'saving', text: 'Saving…' });
      try {
        const r = await api<{ revision: number }>('PUT', `/api/projects/${id}`, { revision: rev.current, data: payload }, { keepOnExpiry: true });
        rev.current = r.revision;
        dirty.current = false;
        setStatus({ kind: 'saved', text: 'All changes saved' });
      } catch (e) { setStatus({ kind: 'error', text: (e as Error).message }); throw e; }
    })();
    inFlight.current = run;
    try { await run; } finally { inFlight.current = null; }
  }, [id, canEdit]);

  const onChange = useCallback(() => {
    if (!canEdit) { setStatus(s => (s.text.startsWith('View only') && s.kind === 'dirty' ? s : { kind: 'dirty', text: 'View only · changes are not saved' })); return; }
    dirty.current = true; setStatus(s => (s.kind === 'dirty' ? s : { kind: 'dirty', text: 'Unsaved changes' }));
  }, [canEdit]);

  useEffect(() => { api('POST', `/api/projects/${id}/open`).catch(() => {}); }, [id]);

  // Silent autosave. Mid-edit states the engine rejects are simply skipped.
  useEffect(() => {
    const t = setInterval(() => {
      if (!dirty.current || inFlight.current || !handle.current) return;
      let payload: ProjectPayload; try { payload = handle.current.getPayload(); } catch { return; }
      persist(payload).catch(() => {});
    }, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [persist]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  async function closeProject() {
    setClosing(true);
    try {
      let body: { revision: number; data: unknown } | undefined;
      if (canEdit && dirty.current) {
        try { body = { revision: rev.current, data: handle.current?.getPayload() }; }
        catch (e) { if (!window.confirm(`${(e as Error).message}\n\nClose without saving your latest changes?`)) { setClosing(false); return; } }
      }
      while (inFlight.current) await inFlight.current.catch(() => {});
      if (body) body.revision = rev.current;
      await api('POST', `/api/projects/${id}/close`, body ?? {}, { keepOnExpiry: true });
      dirty.current = false;
      window.location.assign('/projects');
    } catch (e) {
      setStatus({ kind: 'error', text: (e as Error).message });
      setClosing(false);
    }
  }

  /** A viewer keeps their own experiments by saving them as a project of their own. */
  async function saveCopy() {
    setCopying(true);
    try {
      const payload = handle.current?.getPayload();
      const r = await api<{ id: string }>('POST', '/api/projects', { name: `${name} copy`.slice(0, 80), data: payload });
      await api('POST', `/api/projects/${r.id}/open`);
      window.location.assign(`/projects/${r.id}`);
    } catch (e) { setStatus({ kind: 'error', text: (e as Error).message }); setCopying(false); }
  }

  const headerExtra = useMemo(() => (
    <>
      <span role="status" aria-live="polite" data-testid="save-status" data-kind={status.kind} style={{ color: COLORS[status.kind] }}>{status.text}</span>
      {role === 'owner' && <button className="button small" id="share-open" onClick={() => setShare(true)}>{ico.share}Share</button>}
      {!canEdit && <button className={`button small ${copying ? 'is-busy' : ''}`} id="save-copy" onClick={saveCopy} disabled={copying}>{copying ? 'Copying…' : 'Save a copy'}</button>}
      <button className="button small" id="history-open" onClick={() => setHistory(true)}>{ico.history}History</button>
      <button className="button small ghost" id="close-project" onClick={closeProject} disabled={closing}>{closing ? 'Closing…' : 'Close project'}</button>
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [status, closing, role, copying]);

  const menuExtra = useMemo(() => (
    <>
      <span role="status" className="m-only">{status.text}</span>
      {role === 'owner' && <button role="menuitem" className="m-only" onClick={() => setShare(true)}>Share…</button>}
      {!canEdit && <button role="menuitem" className="m-only" onClick={saveCopy} disabled={copying}>Save a copy</button>}
      <button role="menuitem" className="m-only" onClick={() => setHistory(true)}>Version history</button>
      <button role="menuitem" className="m-only" onClick={closeProject} disabled={closing}>{closing ? 'Closing…' : 'Close project'}</button>
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [status, closing, role, copying]);

  // Used by the history dialog: store what is on screen so a named version contains it.
  const flush = useCallback(async () => {
    while (inFlight.current) await inFlight.current.catch(() => {});
    if (dirty.current && handle.current) await persist(handle.current.getPayload());
  }, [persist]);

  return (
    <>
      <Studio project={data} readOnly={!canEdit} onChange={onChange} onSave={persist} headerExtra={headerExtra} menuExtra={menuExtra} unsaved={status.kind === 'dirty'} onExit={closeProject} handleRef={handle} />
      {share && <ShareDialog projectId={id} projectName={name} meId={meId} onClose={() => setShare(false)} />}
      {history && <HistoryDialog projectId={id} canEdit={canEdit} hasUnsaved={dirty.current} beforeSave={flush} onClose={() => setHistory(false)}
        onRestored={() => { dirty.current = false; window.location.reload(); }} />}
    </>
  );
}
