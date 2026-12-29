'use client';
import ProcessThumb from '@/components/ProcessThumb.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, toast } from '@/lib/client.ts';
import Menu from '@/components/Menu.tsx';
import ShareDialog from '@/components/ShareDialog.tsx';
import TimeAgo from '@/components/TimeAgo.tsx';
import { IconClose, IconCopy, IconEdit, IconPlus, IconSearch, IconShare, IconTrash, IconUpload, IconLeave } from '@/components/icons.tsx';

export interface ProjectItem {
  id: string; name: string; status: 'open' | 'closed'; process: string | null; capacity: number | null; effects: number | null;
  role: 'owner' | 'editor' | 'viewer'; owner: string; updated_at: string; opened_at: string | null;
}
type DialogModal = { kind: 'new' } | { kind: 'rename' | 'delete' | 'copy'; p: ProjectItem };
type Modal = DialogModal | { kind: 'share'; p: ProjectItem } | null;

const n1 = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 1 }));
const proc = (p: ProjectItem) => (p.process ?? '—').toUpperCase();

export default function ProjectList({ initial, meId }: { initial: ProjectItem[]; meId: string }) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'recent' | 'name'>('recent');
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // "/" jumps to search, the usual shortcut in list views.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, []);

  const shown = useMemo(() => {
    const list = items.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    return sort === 'name' ? [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) : [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [items, query, sort]);
  const mine = shown.filter(p => p.role === 'owner'), sharedWithMe = shown.filter(p => p.role !== 'owner');
  const live = mine.filter(p => p.status === 'open'), rest = mine.filter(p => p.status !== 'open');

  async function refresh(highlightNew = false) {
    const r = await api<{ projects: ProjectItem[] }>('GET', '/api/projects');
    if (highlightNew) { const known = new Set(items.map(p => p.id)); const added = r.projects.find(p => !known.has(p.id)); if (added) { setFresh(added.id); setTimeout(() => setFresh(null), 2200); } }
    setItems(r.projects);
  }
  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key); setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }
  // The calculator keeps global state, so it is opened with a full page navigation (always a clean slate).
  const open = (p: ProjectItem) => act(p.id, async () => { await api('POST', `/api/projects/${p.id}/open`); window.location.assign(`/projects/${p.id}`); });
  const close = (p: ProjectItem) => act(p.id, async () => { await api('POST', `/api/projects/${p.id}/close`); await refresh(); toast(`“${p.name}” closed`); });

  async function importFile(file: File) {
    await act('import', async () => {
      if (file.size > 2_000_000) throw new Error('That file is larger than 2 MB. Export the project again from the studio and retry.');
      let data: { config?: { name?: string } };
      try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not a project file (.json).'); }
      const name = String(data.config?.name ?? file.name.replace(/\.json$/i, '')).slice(0, 80) || 'Imported project';
      await api('POST', '/api/projects', { name, data });
      await refresh(true);
      toast(`Imported “${name}”`);
    });
  }

  const row = (p: ProjectItem) => (
    <article key={p.id} className={`proj ${p.status === 'open' ? 'live' : ''} ${fresh === p.id ? 'is-new' : ''} ${leaving === p.id ? 'is-leaving' : ''}`}>
      <ProcessThumb process={p.process} label={proc(p)} />
      <div className="proj-main">
        <div className="proj-title"><h3>{p.name}</h3>{p.role === 'owner'
          ? <span className={`pill ${p.status === 'open' ? 'live' : ''}`}>{p.status === 'open' ? 'In progress' : 'Closed'}</span>
          : <span className="pill role">{p.role === 'editor' ? 'Can edit' : 'View only'}</span>}</div>
        <div className="facts">
          <span><b>{proc(p)}</b><i>Process</i></span>
          <span><b>{n1(p.capacity)} m³/day</b><i>Capacity</i></span>
          <span><b>{p.effects ?? '—'}</b><i>{p.process === 'msf' ? 'Stages' : 'Effects'}</i></span>
          <span><b><TimeAgo iso={p.updated_at} /></b><i>Last edited</i></span>
          {p.role !== 'owner' && <span><b>{p.owner}</b><i>Shared by</i></span>}
        </div>
      </div>
      <div className="proj-actions">
        <button className={`btn primary ${busy === p.id ? 'is-busy' : ''}`} onClick={() => open(p)} disabled={busy === p.id}>{p.role === 'owner' && p.status === 'open' ? 'Continue' : 'Open'}</button>
        <Menu label={`More actions for ${p.name}`}>
          {p.role === 'owner' && <button onClick={() => setModal({ kind: 'share', p })}><IconShare />Share…</button>}
          {p.role === 'owner' && <button onClick={() => setModal({ kind: 'rename', p })}><IconEdit />Rename</button>}
          <button onClick={() => setModal({ kind: 'copy', p })}><IconCopy />{p.role === 'owner' ? 'Duplicate' : 'Save a copy'}</button>
          {p.role === 'owner' && p.status === 'open' && <button onClick={() => close(p)}><IconClose />Close project</button>}
          <hr />
          {p.role === 'owner'
            ? <button className="danger" onClick={() => setModal({ kind: 'delete', p })}><IconTrash />Delete…</button>
            : <button className="danger" onClick={() => setModal({ kind: 'share', p })}><IconLeave />Leave project…</button>}
        </Menu>
      </div>
    </article>
  );

  return (
    <>
      <div className="page-head">
        <p>Each project is one plant design. Open it to work on it; your changes are saved as you work.</p>
        <div className="page-actions">
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          <button className={`btn ${busy === 'import' ? 'is-busy' : ''}`} onClick={() => fileRef.current?.click()} disabled={busy === 'import'}><IconUpload />Import</button>
          <button className="btn primary" onClick={() => setModal({ kind: 'new' })}><IconPlus />New project</button>
        </div>
      </div>
      {error && <div className="alert err" role="alert">{error}</div>}

      {items.length > 0 && (
        <div className="toolbar">
          <label className="search"><span className="sr-only">Search projects</span><IconSearch /><input ref={searchRef} type="search" placeholder="Search by name  ( / )" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <label className="sort">Sort by <select value={sort} onChange={e => setSort(e.target.value as 'recent' | 'name')}><option value="recent">Last edited</option><option value="name">Name</option></select></label>
        </div>
      )}

      <div aria-live="polite">
        {live.length > 0 && <><h2 className="group-title">Continue working<small>{live.length}</small></h2>{live.map(row)}</>}
        {rest.length > 0 && <>{live.length > 0 && <h2 className="group-title">{query ? 'Results' : 'Closed'}<small>{rest.length}</small></h2>}{rest.map(row)}</>}
        {sharedWithMe.length > 0 && <><h2 className="group-title">Shared with me<small>{sharedWithMe.length}</small></h2>{sharedWithMe.map(row)}</>}
        {!shown.length && items.length > 0 && <div className="panel empty"><h2>No project matches “{query}”</h2><p>Check the spelling or clear the search to see all {items.length} projects.</p><button className="btn" onClick={() => setQuery('')}>Clear search</button></div>}
        {!items.length && (
          <div className="panel empty">
            <svg viewBox="0 0 220 90" fill="none" stroke="#9db6cc" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="30" width="30" height="24" rx="3" /><path d="M36 42h22" /><circle cx="72" cy="42" r="13" /><path d="M67 36l11 6-11 6z" /><path d="M85 42h30" />
              <rect x="115" y="24" width="30" height="36" rx="3" strokeDasharray="4 4" /><path d="M145 42h26" strokeDasharray="4 4" /><rect x="171" y="32" width="30" height="20" rx="3" strokeDasharray="4 4" />
              <path d="M130 60v14h50" stroke="#4cc5f4" />
            </svg>
            <h2>Start your first project</h2>
            <p>Choose a process, set the seawater basis, and design your thermal desalination plant.</p>
            <button className="btn primary" onClick={() => setModal({ kind: 'new' })}><IconPlus />New project</button>
          </div>
        )}
      </div>

      {modal?.kind === 'share' && <ShareDialog projectId={modal.p.id} projectName={modal.p.name} meId={meId} onClose={() => { setModal(null); refresh().catch(() => {}); }} onLeft={() => { setModal(null); refresh().then(() => toast('You left the project')).catch(() => {}); }} />}
      {modal && modal.kind !== 'share' && <ProjectDialog modal={modal} onClose={() => setModal(null)} onDone={async () => {
        setModal(null);
        if (modal.kind === 'delete') { setLeaving(modal.p.id); await new Promise(r => setTimeout(r, 230)); await refresh(); setLeaving(null); toast(`“${modal.p.name}” deleted`); }
        else { await refresh(modal.kind === 'copy'); toast(modal.kind === 'rename' ? 'Project renamed' : 'Project duplicated'); }
      }} />}
    </>
  );
}

function ProjectDialog({ modal, onClose, onDone }: { modal: DialogModal; onClose: () => void; onDone: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const initial = modal.kind === 'rename' ? modal.p.name : modal.kind === 'copy' ? `${modal.p.name} copy`.slice(0, 80) : '';
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '');
    setBusy(true); setError('');
    try {
      if (modal.kind === 'new') {
        // Straight into the calculator: nobody creates a project to look at an empty list.
        const { id } = await api<{ id: string }>('POST', '/api/projects', { name });
        await api('POST', `/api/projects/${id}/open`);
        window.location.assign(`/projects/${id}`);
        return;
      }
      if (modal.kind === 'copy') await api('POST', '/api/projects', { name, copyFrom: modal.p.id });
      else if (modal.kind === 'rename') await api('PATCH', `/api/projects/${modal.p.id}`, { name });
      else await api('DELETE', `/api/projects/${modal.p.id}`);
      await onDone();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  const copy = {
    new: ['New project', 'Give it a name you will recognise. You can rename it later.', 'Create and open'],
    rename: ['Rename project', 'Pick a name that tells this design apart from the others.', 'Save name'],
    copy: ['Save a copy', `Creates your own independent copy of “${modal.kind === 'copy' ? modal.p.name : ''}”, including its scenarios. Changes to the copy do not affect the original.`, 'Save copy'],
    delete: ['Delete this project?', '', 'Delete project'],
  }[modal.kind];
  return (
    <dialog ref={ref} className="ui-dialog" onClose={onClose} aria-labelledby="dlg-title">
      <form onSubmit={submit}>
        <h2 id="dlg-title">{copy[0]}</h2>
        {modal.kind === 'delete'
          ? <p className="dlg-sub">“{modal.p.name}” and its saved scenarios will be removed for good. This cannot be undone.</p>
          : <p className="dlg-sub">{copy[1]}</p>}
        {error && <div className="alert err" role="alert">{error}</div>}
        {modal.kind !== 'delete' && <div className="field"><label htmlFor="pname">Project name</label><input id="pname" name="name" defaultValue={initial} required maxLength={80} autoFocus autoComplete="off" /></div>}
        <div className="dlg-actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className={`btn ${modal.kind === 'delete' ? 'danger solid' : 'primary'} ${busy ? 'is-busy' : ''}`} disabled={busy}>{copy[2]}</button>
        </div>
      </form>
    </dialog>
  );
}
