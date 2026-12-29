'use client';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { PROCESSES, PROCESS_KINDS, normalizeConfig, validateConfig, type ProcessKind, type ProjectPayload, type StudioConfig } from './model.ts';
import MedView from './med/MedView.tsx';
import { PROCESS_ICON } from './ui.tsx';
import CompareView from './CompareView.tsx';
import MsfView from './msf/MsfView.tsx';
import MvcView from './mvc/MvcView.tsx';
import TvcView from './tvc/TvcView.tsx';
import type { MedInput } from './med/model.ts';
import type { MsfInput } from './msf/model.ts';
import type { MvcInput } from './mvc/model.ts';
import type { TvcInput } from './tvc/model.ts';
import './studio.css';

export interface StudioHandle { /** Validated copy of the current document; throws a user-facing message when invalid. */ getPayload(): ProjectPayload }
export interface StudioProps {
  project: Record<string, unknown>;
  onChange: () => void;
  onSave: (payload: ProjectPayload) => Promise<void>;
  headerExtra?: ReactNode;
  menuExtra?: ReactNode;
  unsaved?: boolean;
  readOnly?: boolean;
  onExit?: () => void;
  handleRef?: Ref<StudioHandle>;
}

export default function StudioApp({ project, onChange, onSave, headerExtra, menuExtra, unsaved, readOnly, onExit, handleRef }: StudioProps) {
  const [c, setC] = useState<StudioConfig>(() => normalizeConfig((project.config ?? {}) as Partial<StudioConfig>));
  const rest = useRef(Object.fromEntries(Object.entries(project).filter(([k]) => k !== 'config' && k !== 'schema')));
  const [error, setError] = useState('');
  const [compare, setCompare] = useState(false);
  const tabKey = `tds-tab:${String(rest.current.id ?? c.name)}`;
  // Reopen on the tab the person was last working in (a viewer keeps their own pick too).
  useEffect(() => {
    try {
      const t = localStorage.getItem(tabKey);
      if (t === 'compare') setCompare(true);
      else if (t && (PROCESS_KINDS as readonly string[]).includes(t) && (!readOnly || t === c.process)) { if (t !== c.process) setC(prev => ({ ...prev, process: t as ProcessKind })); }
    } catch { /* storage unavailable */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tabs: Array<ProcessKind | 'compare'> = [...PROCESS_KINDS, 'compare'];
  const current: ProcessKind | 'compare' = compare ? 'compare' : c.process;
  const goTab = (k: ProcessKind | 'compare', focus = false) => {
    if (k === 'compare') setCompare(true); else { setCompare(false); if (k !== c.process) patch({ process: k }); }
    try { localStorage.setItem(tabKey, k); } catch { /* storage unavailable */ }
    if (focus) requestAnimationFrame(() => document.getElementById(`tab-${k}`)?.focus());
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const enabled = tabs.filter(k => k === 'compare' || !readOnly || k === c.process);
    const i = enabled.indexOf(current);
    const to = e.key === 'ArrowRight' ? enabled[(i + 1) % enabled.length] : e.key === 'ArrowLeft' ? enabled[(i - 1 + enabled.length) % enabled.length] : e.key === 'Home' ? enabled[0] : e.key === 'End' ? enabled[enabled.length - 1] : null;
    if (to) { e.preventDefault(); goTab(to, true); }
  };
  const payload = (): ProjectPayload => { validateConfig(c); return JSON.parse(JSON.stringify({ ...rest.current, schema: 1, config: c })); };
  useImperativeHandle(handleRef, () => ({ getPayload: payload }));
  const patch = (p: Partial<StudioConfig>) => { setC(prev => ({ ...prev, ...p })); onChange(); };
  const save = async () => { try { setError(''); await onSave(payload()); } catch (e) { setError((e as Error).message); } };
  const saveRef = useRef(save); saveRef.current = save;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!readOnly && unsaved) saveRef.current(); }
      else if (e.altKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); goTab(tabs[Number(e.key) - 1]); }
    };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  });
  return (
    <div className="studio">
      <header className="st-head">
        <button type="button" className="st-crumb" onClick={onExit}>Projects</button><span className="st-sep">/</span><b>{c.name}</b>
        <span className="st-push" />{headerExtra}
        {!readOnly && <button type="button" className="st-btn primary" onClick={save} disabled={!unsaved} title="Save (Ctrl+S)">Save</button>}
        <details className="st-more"><summary aria-label="More actions"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></summary><div>{menuExtra}</div></details>
      </header>
      <nav className="st-tabs" aria-label="Process" role="tablist" onKeyDown={onTabKey}>
        {PROCESS_KINDS.map((k: ProcessKind) => {
          const on = !compare && c.process === k;
          return (
            <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={on} tabIndex={on ? 0 : -1} title={`${PROCESSES[k].long} (Alt+${PROCESS_KINDS.indexOf(k) + 1})`} className={on ? 'on' : ''} disabled={readOnly && c.process !== k} onClick={() => goTab(k)}>
              <span className="glyph">{PROCESS_ICON[k]}</span><span className="txt"><b>{PROCESSES[k].label}</b><span className="sub">{PROCESSES[k].long}</span></span>
            </button>
          );
        })}
        <button type="button" role="tab" id="tab-compare" aria-selected={compare} tabIndex={compare ? 0 : -1} title="Compare all processes (Alt+5)" className={`cmp ${compare ? 'on' : ''}`} onClick={() => goTab('compare')}>
          <span className="glyph">{PROCESS_ICON.compare}</span><span className="txt"><b>Compare</b><span className="sub">All processes</span></span>
        </button>
      </nav>
      <main className="st-main">
        {error && <p className="st-error" role="alert">{error}</p>}
        {compare ? <CompareView cfg={c} name={c.name} canEdit={!readOnly} onOpen={k => goTab(k, true)} onChange={x => patch({ compare: x })} />
        : c.process === 'med'
          ? <MedView med={c.med} name={c.name} canEdit={!readOnly} onChange={(m: MedInput) => patch({ med: m })} />
          : c.process === 'msf'
            ? <MsfView msf={c.msf} name={c.name} canEdit={!readOnly} onChange={(m: MsfInput) => patch({ msf: m })} />
            : c.process === 'mvc'
              ? <MvcView mvc={c.mvc} name={c.name} canEdit={!readOnly} onChange={(m: MvcInput) => patch({ mvc: m })} />
              : <TvcView tvc={c.tvc} name={c.name} canEdit={!readOnly} onChange={(m: TvcInput) => patch({ tvc: m })} />}
      </main>
    </div>
  );
}
