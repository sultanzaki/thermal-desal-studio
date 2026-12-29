'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { exportMedPdf } from './report.ts';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MedSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MED } from '../blank.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, LineChart, Num, Panes, Sel, Workspace, fmt, ResetButton, DiagramExport } from '../ui.tsx';
import { DEFAULT_MED, MedError, solveMed, type FeedMode, type MedInput, type MedResult } from './model.ts';

const f = fmt;

/** Schematic, not to scale: heating steam into effect 1, vapor cascade, brine cascade, final condenser and the feed split. */
function Diagram({ r }: { r: MedResult }) {
  const n = r.effects.length, bw = 74, gap = 14, left = 70, top = 70;
  const W = left + n * (bw + gap) + 250, H = 260;
  const cx = (i: number) => left + i * (bw + gap) + bw / 2;
  const condX = left + n * (bw + gap) + 20;
  return (
    <><div className="st-diagram" tabIndex={0} aria-label="MED flow diagram">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 900) }} role="img" aria-label="MED schematic">
        <defs><marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 8 4 0 8z" fill="#33566f" /></marker></defs>
        <text x={4} y={top - 24} className="lbl b">Steam</text>
        <text x={4} y={top - 10} className="lbl">{f(r.steam, 2)} kg/s · {r.input.steamT} °C</text>
        <path d={`M30 ${top + 6} H${left - 4}`} className="pipe steam" markerEnd="url(#ah)" />
        {r.effects.map((e, i) => (
          <g key={e.i}>
            <rect x={cx(i) - bw / 2} y={top - 4} width={bw} height={96} rx="7" className="unit" />
            <text x={cx(i)} y={top + 12} textAnchor="middle" className="lbl b">Effect {e.i}</text>
            <text x={cx(i)} y={top + 28} textAnchor="middle" className="lbl">{f(e.tb)} °C</text>
            <text x={cx(i)} y={top + 43} textAnchor="middle" className="lbl">{f(e.vapor, 2)} kg/s</text>
            <text x={cx(i)} y={top + 58} textAnchor="middle" className="lbl mute">{f(e.area, 0)} m²</text>
            <text x={cx(i)} y={top + 73} textAnchor="middle" className="lbl mute">{f(e.salinity * 1000, 0)} g/kg</text>
            {e.feed > 0 && <><path d={`M${cx(i)} ${top - 38} V${top - 6}`} className="pipe feed" markerEnd="url(#ah)" /><text x={cx(i)} y={top - 42} textAnchor="middle" className="lbl mute">{f(e.feed, 1)} kg/s</text></>}
            {i < n - 1 && <path d={`M${cx(i) + bw / 2} ${top + 6} H${cx(i + 1) - bw / 2 - 1}`} className="pipe vapor" markerEnd="url(#ah)" />}
            {i < n - 1 && <path d={`M${cx(i) + bw / 2} ${top + 86} H${cx(i + 1) - bw / 2 - 1}`} className="pipe brine" markerEnd="url(#ah)" />}
          </g>
        ))}
        <path d={`M${cx(n - 1) + bw / 2} ${top + 6} H${condX - 1}`} className="pipe vapor" markerEnd="url(#ah)" />
        <rect x={condX} y={top - 4} width={86} height={96} rx="7" className="unit cond" />
        <text x={condX + 43} y={top + 12} textAnchor="middle" className="lbl b">Condenser</text>
        <text x={condX + 43} y={top + 28} textAnchor="middle" className="lbl">{f(r.condenser.tc)} °C</text>
        <text x={condX + 43} y={top + 43} textAnchor="middle" className="lbl mute">{f(r.condenser.area, 0)} m²</text>
        <path d={`M${condX + 86} ${top + 20} h44`} className="pipe sea" markerEnd="url(#ah)" /><text x={condX + 90} y={top + 12} className="lbl mute">Sea {f(r.cooling, 0)} kg/s</text>
        <path d={`M${condX + 86} ${top + 62} h40`} className="pipe prod" markerEnd="url(#ah)" />
        <text x={condX + 90} y={top + 54} className="lbl b">Distillate</text><text x={condX + 90} y={top + 82} className="lbl mute">{f(r.distillate, 2)} kg/s</text>
        <path d={`M${cx(n - 1) + bw / 2} ${top + 86} h10 V${top + 114} H${condX + 43} V${top + 134}`} className="pipe brine" markerEnd="url(#ah)" />
        <text x={condX + 43} y={top + 150} textAnchor="middle" className="lbl b">Blowdown</text><text x={condX + 43} y={top + 164} textAnchor="middle" className="lbl mute">{f(r.blowdown, 1)} kg/s · {f(r.blowdownT, 0)} °C</text>
      </svg>
      <figcaption className="st-legend"><i className="sw steam" />Steam <i className="sw vapor" />Vapor <i className="sw brine" />Brine <i className="sw feed" />Feed <i className="sw sea" />Seawater</figcaption>
    </div><p className="st-hint">Scroll the diagram sideways to see every effect.</p></>
  );
}

export interface ResultSlots { actions: ReactNode; kpis: ReactNode; warnings: string[]; extra: ReactNode; scale?: ReactNode; sens?: ReactNode }

/** `slots` lets MED-TVC replace the headline cards and add its ejector section while reusing the rest. */
export function MedResults({ r, name, slots }: { r: MedResult; name: string; slots?: ResultSlots }) {
  const [scale, setScale] = useState<ScaleReport | null>(null);
  const bal = r.balance;
  const warns = slots?.warnings ?? r.warnings;
  return (
    <>
      {slots ? slots.kpis : <div className="st-kpis">
        <Kpi label="GOR" value={f(r.gor, 2)} sub={`PR ${f(r.performanceRatio, 2)}`} />
        <Kpi label="Steam" value={f(r.steam * 3.6, 1)} unit="t/h" sub={`${f(r.steamDuty / 1000, 2)} MW`} />
        <Kpi label="Specific energy" value={f(r.specificEnergy, 1)} unit="kWh/m³" />
        <Kpi label="Heat transfer area" value={f(r.totalArea / 1000, 2)} unit="×10³ m²" sub={`${f(r.specificArea, 2)} m² per m³/day`} />
        <Kpi label="Seawater feed" value={f(r.feed * 3.6, 0)} unit="t/h" sub={`Recovery ${f(r.recovery * 100, 0)} %`} />
        <Kpi label="Cooling seawater" value={f(r.cooling * 3.6, 0)} unit="t/h" sub={`reject ${f(r.coolingReject * 3.6, 0)} t/h`} />
      </div>}
      <Banner warnings={warns.length} balancePct={bal.energyPct} />
      {warns.length > 0 && <ul className="st-warns" role="status">{warns.map(w => <li key={w}>{w}</li>)}</ul>}
      <Panes id={slots ? 'tvc' : 'med'} actions={slots ? slots.actions : <button type="button" className="st-btn" id="med-pdf" onClick={() => exportMedPdf(r, name, scale)}>Export PDF report</button>} panes={[
        { id: 'flow', label: 'Flowsheet', node: <>{slots?.extra}<section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><Diagram r={r} /></section></> },
        { id: 'profile', label: 'Profiles', node: (
          <section className="st-card"><h2>Temperature profile</h2>
            <LineChart labels={r.effects.map(e => e.i)} xLabel="Effect" series={[
              { name: 'Heating vapor condenses', cls: 'l-tc', values: r.effects.map(e => e.tc) },
              { name: 'Brine boils', cls: 'l-tb', values: r.effects.map(e => e.tb) },
              { name: 'Vapor leaves', cls: 'l-tv', values: r.effects.map(e => e.tv) },
            ]} />
          </section>) },
        { id: 'tables', label: 'Tables', node: <>
          <section className="st-card"><h2>Effects</h2>
            <div className="st-table"><table>
          <thead><tr><th>Effect</th><th>Vapor °C</th><th>Brine °C</th><th>BPE K</th><th>Heating °C</th><th>ΔT K</th><th>Feed kg/s</th><th>Brine out kg/s</th><th>Salinity g/kg</th><th>Vapor kg/s</th><th>Duty kW</th><th>U kW/m²K</th><th>Area m²</th></tr></thead>
          <tbody>{r.effects.map(e => <tr key={e.i}><td>{e.i}</td><td>{f(e.tv)}</td><td>{f(e.tb)}</td><td>{f(e.bpe, 2)}</td><td>{f(e.tc)}</td><td>{f(e.dt, 2)}</td><td>{f(e.feed, 2)}</td><td>{f(e.brineOut, 2)}</td><td>{f(e.salinity * 1000)}</td><td>{f(e.vapor, 3)}</td><td>{f(e.duty, 0)}</td><td>{f(e.u, 2)}</td><td>{f(e.area, 0)}</td></tr>)}
            <tr className="tot"><td colSpan={9}>Final condenser, {f(r.condenser.tc)} °C, LMTD {f(r.condenser.lmtd, 2)} K</td><td /><td>{f(r.condenser.duty, 0)}</td><td>{f(r.condenser.u, 2)}</td><td>{f(r.condenser.area, 0)}</td></tr>
          </tbody>
            </table></div>
          </section>
          {!slots && <section className="st-card"><h2>Plant balance</h2><BalanceChips {...bal} basis="steam and cooling water in; condensate, distillate, blowdown and rejected water out" /></section>}</> },
        { id: 'scale', label: 'Scale formation', node: slots ? slots.scale : <ScalingCard points={r.effects.map(e => ({ label: `Effect ${e.i}`, tempC: e.tb, salinity: e.salinity }))} labels={r.effects.map(e => e.i)} xLabel="Effect" feedS={r.input.feedS} onResult={setScale} /> },
        { id: 'sens', label: 'Sensitivity', node: slots ? slots.sens : <MedSweep c={r.input} /> },
      ]} />
    </>
  );
}

/** The MED input cards, shared with MED-TVC (which adds the ejector on top of the same plant). */
export function MedFields<T extends MedInput>({ med, set }: { med: T; set: <K extends keyof MedInput>(k: K, v: MedInput[K]) => void }) {
  const n = (k: keyof MedInput, label: string, unit: string, extra: { scale?: number; hint?: string; step?: string } = {}) =>
    <Num label={label} unit={unit} value={med[k] as number} onChange={v => set(k, v as never)} {...extra} />;
  return (
    <>
        <Group title="Plant">
          {n('capacity', 'Distillate capacity', 'm³/day')}
          {n('effects', 'Number of effects', '', { step: '1' })}
          <Sel label="Feed arrangement" value={med.feedMode} onChange={v => set('feedMode', v as FeedMode)} options={[['parallel', 'Parallel feed'], ['forward', 'Forward feed']]} hint="Parallel splits the feed over all effects; forward feeds the first effect only." />
        </Group>
        <Group title="Temperatures">
          {n('steamT', 'Heating steam', '°C')}
          {n('tbt', 'Top brine temperature', '°C')}
          {n('lastVaporT', 'Last effect vapor', '°C')}
          {n('seawaterT', 'Seawater inlet', '°C')}
          {n('coolingOutT', 'Cooling water outlet (= feed)', '°C')}
          {n('lineLoss', 'Loss between effects', 'K', { hint: 'Demister, duct and condensation losses.' })}
        </Group>
        <Group title="Salinity">
          {n('feedS', 'Seawater salinity', 'g/kg', { scale: 1000 })}
          {n('blowdownS', 'Blowdown salinity limit', 'g/kg', { scale: 1000, hint: 'Sets the feed flow through the salt balance.' })}
        </Group>
        <Group title="Heat transfer coefficients">
          <Num label="U, effects" unit="kW/m²K" value={med.uEffect} optional onChange={v => set('uEffect', v)} hint="Empty uses the El-Dessouky and Ettouney correlation." />
          <Num label="U, final condenser" unit="kW/m²K" value={med.uCondenser} optional onChange={v => set('uCondenser', v)} />
        </Group>
    </>
  );
}

export default function MedView({ med, name, onChange, canEdit = true }: { med: MedInput; name: string; onChange: (m: MedInput) => void; canEdit?: boolean }) {
  const set = <K extends keyof MedInput>(k: K, v: MedInput[K]) => onChange({ ...med, [k]: v });
  const empty = isBlank(med, DEFAULT_MED);
  const out = useMemo<{ r: MedResult } | { error: string }>(() => {
    try { return { r: solveMed(med) }; } catch (e) { if (e instanceof MedError || e instanceof RangeError) return { error: e.message }; throw e; }
  }, [med]);
  return (
    <Workspace canEdit={canEdit} inputs={<MedFields med={med} set={set} />} reset={<ResetButton current={med} defaults={DEFAULT_MED} blank={BLANK_MED} onChange={onChange} />}
      status={empty ? { idle: true } : 'error' in out ? { error: out.error } : { balance: out.r.balance, warnings: out.r.warnings.length }}>
      {empty ? <EmptyState what="plant, temperatures and salinity" onExample={() => onChange({ ...DEFAULT_MED })} /> : 'error' in out ? <div className="st-error-card" role="alert"><h2>This design cannot be calculated</h2><p>{out.error}</p></div> : <MedResults r={out.r} name={name} />}
    </Workspace>
  );
}
