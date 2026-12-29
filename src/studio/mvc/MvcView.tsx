'use client';
import { useMemo, useState } from 'react';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MvcSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MVC } from '../blank.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, Num, Panes, Workspace, fmt, ResetButton, DiagramExport } from '../ui.tsx';
import { DEFAULT_MVC, MvcError, solveMvc, type MvcInput, type MvcResult } from './model.ts';
import { exportMvcPdf } from './report.ts';

const f = fmt;

/** Schematic, not to scale: evaporator with compressor loop, pre-heater, feed and products. */
function Diagram({ r }: { r: MvcResult }) {
  return (
    <div className="st-diagram" tabIndex={0} aria-label="MVC flow diagram">
      <svg viewBox="0 0 760 270" style={{ minWidth: 700 }} role="img" aria-label="MVC schematic">
        <defs><marker id="ah3" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 8 4 0 8z" fill="#33566f" /></marker></defs>
        <rect x="300" y="60" width="170" height="130" rx="9" className="unit" />
        <text x="385" y="80" textAnchor="middle" className="lbl b">Evaporator</text>
        <text x="385" y="98" textAnchor="middle" className="lbl">brine {f(r.evaporator.tb)} °C · vapor {f(r.vaporT)} °C</text>
        <text x="385" y="116" textAnchor="middle" className="lbl">condensing {f(r.evaporator.tc)} °C · ΔT {f(r.evaporator.dt, 2)} K</text>
        <text x="385" y="134" textAnchor="middle" className="lbl mute">{f(r.evaporator.area, 0)} m² · {f(r.evaporator.duty / 1000, 2)} MW</text>
        <rect x="320" y="150" width="130" height="8" className="tube rec" />
        <path d="M385 60 V30 H560 V50" className="pipe vapor" markerEnd="url(#ah3)" />
        <rect x="520" y="50" width="90" height="62" rx="9" className="unit cond" />
        <text x="565" y="70" textAnchor="middle" className="lbl b">Compressor</text>
        <text x="565" y="86" textAnchor="middle" className="lbl">{f(r.electricPower, 0)} kW</text>
        <text x="565" y="102" textAnchor="middle" className="lbl mute">PR {f(r.compressionRatio, 2)}</text>
        <path d="M565 112 V160 H472" className="pipe steam" markerEnd="url(#ah3)" />
        <text x="480" y="22" className="lbl mute">Vapor {f(r.distillate, 2)} kg/s, {f(r.suction.p, 1)} kPa</text>
        <text x="575" y="140" className="lbl mute">{f(r.discharge.p, 1)} kPa · {f(r.discharge.t)} °C</text>
        <rect x="100" y="150" width="120" height="60" rx="8" className="unit" />
        <text x="160" y="170" textAnchor="middle" className="lbl b">Pre-heater</text>
        <text x="160" y="186" textAnchor="middle" className="lbl">{f(r.preheater.area, 0)} m²</text>
        <text x="160" y="201" textAnchor="middle" className="lbl mute">{f(r.preheater.duty / 1000, 2)} MW</text>
        <path d="M20 90 H160 V148" className="pipe sea" markerEnd="url(#ah3)" />
        <text x="20" y="80" className="lbl">Seawater {f(r.feed, 2)} kg/s, {r.input.seawaterT} °C</text>
        <path d="M222 100 H298" className="pipe feed" markerEnd="url(#ah3)" />
        <text x="228" y="94" className="lbl mute">feed {f(r.feedPreheatedT)} °C</text>
        <path d="M300 165 H224" className="pipe brine" markerEnd="url(#ah3)" />
        <path d="M385 190 V230 H160 V212" className="pipe prod" markerEnd="url(#ah3)" />
        <text x="392" y="228" className="lbl mute">distillate {f(r.distillate, 2)} kg/s + blowdown {f(r.blowdown, 2)} kg/s</text>
        <path d="M100 195 H20" className="pipe prod" markerEnd="url(#ah3)" />
        <text x="20" y="215" className="lbl b">Products out</text>
        <text x="20" y="230" className="lbl mute">at {f(r.productsOutT)} °C</text>
      </svg>
      <figcaption className="st-legend"><i className="sw vapor" />Vapor <i className="sw steam" />Compressed vapor <i className="sw feed" />Feed <i className="sw sea" />Seawater <i className="sw brine" />Brine <i className="sw prod" />Products</figcaption>
    </div>
  );
}

export function MvcResults({ r, name }: { r: MvcResult; name: string }) {
  const [scale, setScale] = useState<ScaleReport | null>(null);
  const b = r.balance;
  return (
    <>
      <div className="st-kpis">
        <Kpi label="Specific energy" value={f(r.specificEnergy, 2)} unit="kWh/m³" sub="electric" />
        <Kpi label="Electric power" value={f(r.electricPower, 0)} unit="kW" sub={`shaft ${f(r.shaftPower, 0)} kW`} />
        <Kpi label="Compression ratio" value={f(r.compressionRatio, 2)} sub={`lift ${f(r.input.lift)} K`} />
        <Kpi label="Suction flow" value={f(r.suctionVolumeFlow, 1)} unit="m³/s" sub={`${f(r.volumeFlowPerMachine, 1)} per machine`} />
        <Kpi label="Heat transfer area" value={f(r.totalArea, 0)} unit="m²" sub={`${f(r.specificArea, 2)} m² per m³/day`} />
        <Kpi label="Feed" value={f(r.feed * 3.6, 1)} unit="t/h" sub={`recovery ${f(r.recovery * 100, 0)} %`} />
      </div>
      <Banner warnings={r.warnings.length} balancePct={b.energyPct} />
      {r.warnings.length > 0 && <ul className="st-warns" role="status">{r.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <Panes id="mvc" actions={<button type="button" className="st-btn" id="mvc-pdf" onClick={() => exportMvcPdf(r, name, scale)}>Export PDF report</button>} panes={[
        { id: 'flow', label: 'Flowsheet', node: <section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><Diagram r={r} /></section> },
        { id: 'equipment', label: 'Equipment', node: <>
          <section className="st-card"><h2>Heat exchangers</h2>
        <div className="st-table"><table>
          <thead><tr><th>Unit</th><th>Duty kW</th><th>Hot side °C</th><th>Cold side °C</th><th>ΔT / LMTD K</th><th>U kW/m²K</th><th>Area m²</th></tr></thead>
          <tbody>
            <tr><td>Evaporator</td><td>{f(r.evaporator.duty, 0)}</td><td>{f(r.evaporator.tc)} condensing</td><td>{f(r.evaporator.tb)} boiling</td><td>{f(r.evaporator.dt, 2)}</td><td>{f(r.evaporator.u, 2)}</td><td>{f(r.evaporator.area, 0)}</td></tr>
            <tr><td>Pre-heater</td><td>{f(r.preheater.duty, 0)}</td><td>{f(r.preheater.hotIn)} → {f(r.preheater.hotOut)}</td><td>{f(r.preheater.coldIn)} → {f(r.preheater.coldOut)}</td><td>{f(r.preheater.lmtd, 2)}</td><td>{f(r.preheater.u, 2)}</td><td>{f(r.preheater.area, 0)}</td></tr>
          </tbody></table></div>
      </section>
          <section className="st-card"><h2>Compressor</h2>
        <div className="st-table"><table><tbody>
          <tr><td>Suction</td><td>{f(r.suction.p, 2)} kPa, {f(r.suction.t)} °C saturated, {f(r.suction.v, 2)} m³/kg</td></tr>
          <tr><td>Discharge (real)</td><td>{f(r.discharge.p, 2)} kPa, {f(r.discharge.t)} °C, saturation {f(r.dischargeSat)} °C</td></tr>
          <tr><td>Specific work</td><td>{f(r.specificWork, 1)} kJ/kg vapor</td></tr>
        </tbody></table></div>
      </section>
          <section className="st-card"><h2>Plant balance</h2><BalanceChips {...b} basis="feed and shaft work in; distillate and blowdown out" /></section></> },
        { id: 'scale', label: 'Scale formation', node: <ScalingCard points={[{ label: 'Evaporator', tempC: r.input.brineT, salinity: r.input.blowdownS }]} xLabel="Evaporator" feedS={r.input.feedS} onResult={setScale} /> },
        { id: 'sens', label: 'Sensitivity', node: <MvcSweep c={r.input} /> },
      ]} />
    </>
  );
}

export default function MvcView({ mvc, name, onChange, canEdit = true }: { mvc: MvcInput; name: string; onChange: (m: MvcInput) => void; canEdit?: boolean }) {
  const set = <K extends keyof MvcInput>(k: K, v: MvcInput[K]) => onChange({ ...mvc, [k]: v });
  const empty = isBlank(mvc, DEFAULT_MVC);
  const out = useMemo<{ r: MvcResult } | { error: string }>(() => {
    try { return { r: solveMvc(mvc) }; } catch (e) { if (e instanceof MvcError || e instanceof RangeError) return { error: e.message }; throw e; }
  }, [mvc]);
  const n = (k: keyof MvcInput, label: string, unit: string, extra: { scale?: number; hint?: string; step?: string } = {}) =>
    <Num label={label} unit={unit} value={mvc[k] as number} onChange={v => set(k, v as never)} {...extra} />;
  return (
    <Workspace canEdit={canEdit} inputs={<>

        <Group title="Plant">{n('capacity', 'Distillate capacity', 'm³/day')}{n('compressors', 'Compressors in parallel', '', { step: '1' })}</Group>
        <Group title="Evaporator and compressor">
          {n('brineT', 'Brine boiling temperature', '°C')}
          {n('lift', 'Compressor temperature lift', 'K', { hint: 'Rise of saturation temperature across the compressor. Sets the evaporator driving force and the power.' })}
          {n('suctionLoss', 'Suction loss', 'K', { hint: 'Temperature drop of the vapor between evaporator and compressor.' })}
          {n('etaIsentropic', 'Isentropic efficiency', '', { step: '0.01' })}
          {n('etaElectric', 'Electric efficiency (motor and drive)', '', { step: '0.01' })}
        </Group>
        <Group title="Feed and salinity">
          {n('seawaterT', 'Seawater inlet', '°C')}
          {n('feedS', 'Seawater salinity', 'g/kg', { scale: 1000 })}
          {n('blowdownS', 'Blowdown salinity', 'g/kg', { scale: 1000 })}
          {n('minApproach', 'Minimum approach, pre-heater', 'K')}
        </Group>
        <Group title="Heat transfer coefficients">
          <Num label="U, evaporator" unit="kW/m²K" value={mvc.uEvaporator} optional onChange={v => set('uEvaporator', v)} hint="Empty uses the El-Dessouky and Ettouney correlation." />
          <Num label="U, pre-heater" unit="kW/m²K" value={mvc.uPreheater} optional onChange={v => set('uPreheater', v)} hint="Empty uses 3.0." />
        </Group>
      </>} reset={<ResetButton current={mvc} defaults={DEFAULT_MVC} blank={BLANK_MVC} onChange={onChange} />}
      status={empty ? { idle: true } : 'error' in out ? { error: out.error } : { balance: out.r.balance, warnings: out.r.warnings.length }}>
      {empty ? <EmptyState what="evaporator, compressor and feed" onExample={() => onChange({ ...DEFAULT_MVC })} /> : 'error' in out ? <div className="st-error-card" role="alert"><h2>This design cannot be calculated</h2><p>{out.error}</p></div> : <MvcResults r={out.r} name={name} />}
    </Workspace>
  );
}
