'use client';
import { useMemo } from 'react';
import { DEFAULT_COMPARE, compareProcesses, validateCompare, type CompareInput, type CompareRow } from './compare.ts';
import { exportComparePdf } from './compare-report.ts';
import { PROCESSES, type ProcessKind, type StudioConfig } from './model.ts';
import { CapacitySweep } from './SweepViews.tsx';
import { BLANK_COMPARE } from './blank.ts';
import { EmptyState, Group, Num, Panes, Workspace, fmt, ResetButton } from './ui.tsx';

const f = fmt;

/** Horizontal bars, one per process, scaled to the largest value. */
function Bars({ rows, pick, unit, d = 1, onOpen }: { rows: CompareRow[]; pick: (r: CompareRow) => number | null; unit: string; d?: number; onOpen?: (k: ProcessKind) => void }) {
  const vals = rows.map(r => (r.ok ? pick(r) : null));
  const max = Math.max(...vals.map(v => v ?? 0), 1e-9);
  const best = Math.min(...vals.filter((v): v is number => v !== null));
  return (
    <div className="st-bars">
      {rows.map((r, i) => (
        <div key={r.process} className={`st-bar ${vals[i] !== null && vals[i] === best ? 'best' : ''}`}>{onOpen ? <button type="button" className="st-bar-link" title={`Open ${PROCESSES[r.process].long}`} onClick={() => onOpen(r.process)}>{PROCESSES[r.process].label}</button> : <span>{PROCESSES[r.process].label}</span>}
          <div>{vals[i] === null ? <em>{r.ok ? 'n/a' : 'not calculated'}</em> : <i style={{ width: `${Math.max(2, (vals[i]! / max) * 100)}%` }} />}</div>
          <b>{vals[i] === null ? '' : `${f(vals[i]!, d)} ${unit}`}{vals[i] !== null && vals[i] === best && <em className="st-best">lowest</em>}</b></div>
      ))}
    </div>
  );
}

export default function CompareView({ cfg, name, onChange, canEdit = true, onOpen }: { cfg: StudioConfig; name: string; onChange: (c: CompareInput) => void; canEdit?: boolean; onOpen?: (k: ProcessKind) => void }) {
  const c = cfg.compare;
  const out = useMemo<{ rows: CompareRow[] } | { error: string }>(() => {
    try { validateCompare(c); return { rows: compareProcesses(cfg, c) }; } catch (e) { return { error: (e as Error).message }; }
  }, [cfg, c]);
  const empty = !(c.capacity > 0);
  const set = <K extends keyof CompareInput>(k: K, v: number | undefined) => onChange({ ...c, [k]: v as number });
  return (
    <Workspace canEdit={canEdit} inputs={<>

        <Group title="Basis">
          <Num label="Capacity" unit="m³/day" value={c.capacity} onChange={v => set('capacity', v)} hint="Common to all four processes. Everything else comes from each process's own tab." />
        </Group>
        <Group title="Energy prices">
          <Num label="Heat (steam)" unit="USD/MWh th" value={c.heatPrice} onChange={v => set('heatPrice', v)} hint="Assumption, set to your site's value." />
          <Num label="Electricity" unit="USD/MWh" value={c.elecPrice} onChange={v => set('elecPrice', v)} hint="Assumption, set to your site's value." />
          <Num label="Auxiliary electricity, thermal processes" unit="kWh/m³" value={c.auxElec} onChange={v => set('auxElec', v)} hint="Pumps and auxiliaries are not calculated by the models. Enter an allowance to compare fairly with MVC." />
        </Group>
      </>} reset={<ResetButton current={c} defaults={DEFAULT_COMPARE} blank={BLANK_COMPARE} onChange={onChange} />}
      status={empty ? { idle: true } : 'error' in out ? { error: out.error } : {}}>
      {empty ? <EmptyState what="capacity and energy prices" onExample={() => onChange({ ...DEFAULT_COMPARE })} /> : 'error' in out ? <div className="st-error-card" role="alert"><h2>The comparison cannot be calculated</h2><p>{out.error}</p></div> : (
        <Panes id="compare" actions={<button type="button" className="st-btn" id="cmp-pdf" onClick={() => exportComparePdf(out.rows, c, name)}>Export PDF report</button>} panes={[
          { id: 'table', label: 'Comparison', node: <>
            <section className="st-card"><h2>Comparison at {f(c.capacity, 0)} m³/day</h2>
              <div className="st-table"><table>
                <thead><tr><th>Process</th><th>GOR</th><th>Heat kWh(th)/m³</th><th>Electricity kWh/m³</th><th>Energy cost USD/m³</th><th>Area m²/(m³/day)</th><th>Warnings</th></tr></thead>
                <tbody>{out.rows.map(r => r.ok
                  ? <tr key={r.process}><td><b>{PROCESSES[r.process].label}</b></td><td>{r.gor === null ? '—' : f(r.gor, 2)}</td><td>{f(r.thermal, 1)}</td><td>{f(r.electric, 1)}</td><td>{f(r.energyCost, 2)}</td><td>{f(r.specificArea, 2)}</td><td>{r.warnings}</td></tr>
                  : <tr key={r.process}><td><b>{PROCESSES[r.process].label}</b></td><td colSpan={6} className="st-cell-err">{r.error}</td></tr>)}</tbody></table></div>
              <p className="st-note">Each process uses its own saved inputs; only the capacity is common. Energy cost covers heat and compressor electricity at the prices entered. It excludes capital, chemicals, labour and pumping (unless entered), so this ranks energy, not the full cost of water.</p>
            </section>
            <section className="st-card"><h2>Energy cost</h2><Bars rows={out.rows} pick={r => r.energyCost} unit="USD/m³" d={2} onOpen={onOpen} /></section>
            <section className="st-card"><h2>Heat transfer area</h2><Bars rows={out.rows} pick={r => r.specificArea} unit="m²/(m³/day)" d={2} onOpen={onOpen} /></section>
          </> },
          { id: 'capacity', label: 'Capacity sweep', node: <CapacitySweep cfg={cfg} c={c} /> },
        ]} />
      )}
    </Workspace>
  );
}
