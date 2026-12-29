'use client';
import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { BRAND } from '@/lib/brand.ts';
import { PROCESSES, PROCESS_KINDS, normalizeConfig, validateConfig, type ProcessKind, type ProjectPayload, type StudioConfig } from './model.ts';
import './studio.css';

export interface StudioHandle { /** Validated copy of the current document; throws a user-facing message when invalid. */ getPayload(): ProjectPayload }
export interface StudioProps {
  project: Record<string, unknown>;
  onChange: () => void;
  onSave: (payload: ProjectPayload) => Promise<void>;
  headerExtra?: ReactNode;
  menuExtra?: ReactNode;
  unsaved?: boolean;
  onExit?: () => void;
  handleRef?: Ref<StudioHandle>;
}

/** Workspace shell. The process engines and their flowsheets are built on top of this document model, one process at a time. */
export default function StudioApp({ project, onChange, onSave, headerExtra, menuExtra, unsaved, onExit, handleRef }: StudioProps) {
  const [c, setC] = useState<StudioConfig>(() => normalizeConfig((project.config ?? {}) as Partial<StudioConfig>));
  const rest = useRef(Object.fromEntries(Object.entries(project).filter(([k]) => k !== 'config' && k !== 'schema')));
  const [error, setError] = useState('');
  const payload = (): ProjectPayload => { validateConfig(c); return JSON.parse(JSON.stringify({ ...rest.current, schema: 1, config: c })); };
  useImperativeHandle(handleRef, () => ({ getPayload: payload }));
  const set = <K extends keyof StudioConfig>(k: K, v: StudioConfig[K]) => { setC(p => ({ ...p, [k]: v })); onChange(); };
  const num = (k: 'feed' | 'tds' | 'temp', label: string, unit: string) => (
    <label className="st-field">{label}<span><input type="number" step="any" value={c[k]} onChange={e => set(k, e.target.value === '' ? NaN : Number(e.target.value))} /><i>{unit}</i></span></label>
  );
  const save = async () => { try { setError(''); await onSave(payload()); } catch (e) { setError((e as Error).message); } };
  return (
    <div className="studio">
      <header className="st-head">
        <button type="button" className="st-crumb" onClick={onExit}>Projects</button><span>/</span><b>{c.name}</b>
        <span className="st-push" />{headerExtra}
        <button type="button" className="st-btn primary" onClick={save} disabled={!unsaved}>Save</button>
        <details className="st-more"><summary aria-label="More actions">⋯</summary><div>{menuExtra}</div></details>
      </header>
      <main className="st-main">
        <h1>{BRAND}</h1>
        <p className="st-lead">Project document and workspace are ready. Each process engine (MED, MSF, MVC, TVC) is added with its own reference case and tests.</p>
        <section className="st-card">
          <h2>Basis</h2>
          <div className="st-process" role="radiogroup" aria-label="Process">
            {PROCESS_KINDS.map((k: ProcessKind) => (
              <button key={k} type="button" role="radio" aria-checked={c.process === k} className={c.process === k ? 'on' : ''} onClick={() => set('process', k)}><b>{PROCESSES[k].label}</b><span>{PROCESSES[k].long}</span></button>
            ))}
          </div>
          <div className="st-grid">{num('feed', 'Seawater feed', 'm³/h')}{num('tds', 'Feed salinity', 'mg/L TDS')}{num('temp', 'Seawater temperature', '°C')}</div>
          {error && <p className="st-error" role="alert">{error}</p>}
        </section>
        <section className="st-card muted">
          <h2>Engine</h2>
          <p>No calculation is available for {PROCESSES[c.process].label} yet.</p>
        </section>
      </main>
    </div>
  );
}
