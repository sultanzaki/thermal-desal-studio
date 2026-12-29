'use client';
import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { PROCESSES, PROCESS_KINDS, normalizeConfig, validateConfig, type ProcessKind, type ProjectPayload, type StudioConfig } from './model.ts';
import MedView from './med/MedView.tsx';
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
  const payload = (): ProjectPayload => { validateConfig(c); return JSON.parse(JSON.stringify({ ...rest.current, schema: 1, config: c })); };
  useImperativeHandle(handleRef, () => ({ getPayload: payload }));
  const patch = (p: Partial<StudioConfig>) => { setC(prev => ({ ...prev, ...p })); onChange(); };
  const save = async () => { try { setError(''); await onSave(payload()); } catch (e) { setError((e as Error).message); } };
  return (
    <div className="studio">
      <header className="st-head">
        <button type="button" className="st-crumb" onClick={onExit}>Projects</button><span>/</span><b>{c.name}</b>
        <span className="st-push" />{headerExtra}
        {!readOnly && <button type="button" className="st-btn primary" onClick={save} disabled={!unsaved}>Save</button>}
        <details className="st-more"><summary aria-label="More actions">⋯</summary><div>{menuExtra}</div></details>
      </header>
      <nav className="st-tabs" aria-label="Process">
        {PROCESS_KINDS.map((k: ProcessKind) => (
          <button key={k} type="button" aria-current={c.process === k} className={c.process === k ? 'on' : ''} disabled={readOnly && c.process !== k} onClick={() => patch({ process: k })}>
            <b>{PROCESSES[k].label}</b><span>{PROCESSES[k].long}</span>{!PROCESSES[k].ready && <i>soon</i>}
          </button>
        ))}
      </nav>
      <main className="st-main">
        {error && <p className="st-error" role="alert">{error}</p>}
        {c.process === 'med'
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
