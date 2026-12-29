'use client';
import { useMemo, useState } from 'react';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MsfSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MSF } from '../blank.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, LineChart, Num, Panes, Workspace, fmt as f, ResetButton, DiagramExport } from '../ui.tsx';
import { exportMsfPdf } from './report.ts';
import { DEFAULT_MSF, MsfError, solveMsf, type MsfInput, type MsfResult } from './model.ts';

/** Schematic, not to scale: brine heater, flashing stages with their tube bundles, recycle loop and the plant streams. */
function Diagram({ r }: { r: MsfResult }) {
  const n = r.stages.length, cell = Math.max(24, Math.min(40, 640 / n)), left = 150, top = 70, bh = 64;
  const rec = r.input.recoveryStages, endX = left + n * cell;
  const W = endX + 70, H = 205;
  const x0 = (i: number) => left + i * cell;
  const label = (i: number) => n <= 12 || i === 0 || i === n - 1 || (i + 1) % 5 === 0;
  return (
    <div className="st-diagram" tabIndex={0} aria-label="MSF flow diagram">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 760) }} role="img" aria-label="MSF schematic">
        <defs><marker id="ah2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 8 4 0 8z" fill="#33566f" /></marker></defs>
        <rect x={6} y={top} width={112} height={bh} rx="7" className="unit" />
        <text x={62} y={top + 16} textAnchor="middle" className="lbl b">Brine heater</text>
        <text x={62} y={top + 32} textAnchor="middle" className="lbl">{f(r.heater.tin)} → {f(r.heater.tout)} °C</text>
        <text x={62} y={top + 47} textAnchor="middle" className="lbl mute">{f(r.heater.area, 0)} m² · {f(r.heater.duty / 1000, 1)} MW</text>
        <path d={`M62 ${top - 34} V${top - 2}`} className="pipe steam" markerEnd="url(#ah2)" />
        <text x={70} y={top - 20} className="lbl b">Steam {f(r.steam, 1)} kg/s · {r.input.steamT} °C</text>
        <path d={`M118 ${top + 14} H${left - 2}`} className="pipe brine" markerEnd="url(#ah2)" />
        <rect x={left} y={top} width={n * cell} height={bh} rx="6" className="unit" />
        <line x1={x0(rec)} x2={x0(rec)} y1={top} y2={top + bh} className="split" />
        <text x={left + (rec * cell) / 2} y={top - 8} textAnchor="middle" className="lbl b">Heat recovery · {rec} stages</text>
        <text x={x0(rec) + ((n - rec) * cell) / 2} y={top - 8} textAnchor="middle" className="lbl b">Reject · {n - rec}</text>
        {r.stages.map((s, i) => (
          <g key={s.i}>
            {i > 0 && <line x1={x0(i)} x2={x0(i)} y1={top} y2={top + bh} className="wall" />}
            <rect x={x0(i) + 3} y={top + bh - 16} width={cell - 6} height={5} className={s.section === 'recovery' ? 'tube rec' : 'tube rej'} />
            {label(i) && <><text x={x0(i) + cell / 2} y={top + 16} textAnchor="middle" className="lbl b">{s.i}</text>
              <text x={x0(i) + cell / 2} y={top + 31} textAnchor="middle" className="lbl mute">{f(s.tb, 0)}°</text></>}
          </g>
        ))}
        <path d={`M${x0(rec)} ${top + bh + 18} H62 V${top + bh + 2}`} className="pipe feed" markerEnd="url(#ah2)" />
        <text x={left} y={top + bh + 34} className="lbl mute">Recycle brine through the recovery tubes, cold end to hot end</text>
        <path d={`M${endX + 2} ${top + 34} H${endX + 26}`} className="pipe brine" markerEnd="url(#ah2)" />
        <path d={`M${x0(n - 2) + cell / 2} ${top + bh + 2} V${top + bh + 44}`} className="pipe prod" markerEnd="url(#ah2)" />
      </svg>
      <div className="st-streams">{[
          ['Seawater in', `${f(r.cooling, 0)} kg/s at ${r.input.seawaterT} °C`], ['Makeup', `${f(r.feed, 0)} kg/s at ${r.input.feedT} °C`], ['Reject seawater', `${f(r.coolingReject, 0)} kg/s`],
          ['Recycle brine', `${f(r.recycle, 0)} kg/s, ${f(r.recycleS * 1000, 0)} g/kg`], ['Distillate', `${f(r.distillate, 1)} kg/s`], ['Blowdown', `${f(r.blowdown, 1)} kg/s at ${f(r.blowdownT, 0)} °C`],
        ].map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <figcaption className="st-legend"><i className="sw steam" />Steam <i className="sw brine" />Brine <i className="sw feed" />Recycle <i className="sw tube-rec" />Recovery tubes <i className="sw tube-rej" />Reject tubes <i className="sw prod" />Distillate</figcaption>
    </div>
  );
}

export function MsfResults({ r, name }: { r: MsfResult; name: string }) {
  const [scale, setScale] = useState<ScaleReport | null>(null);
  const bal = r.balance;
  const labels = r.stages.map(s => s.i);
  return (
    <>
      <div className="st-kpis">
        <Kpi label="GOR" value={f(r.gor, 2)} sub={`PR ${f(r.performanceRatio, 2)}`} />
        <Kpi label="Steam" value={f(r.steam * 3.6, 1)} unit="t/h" sub={`${f(r.heater.duty / 1000, 1)} MW`} />
        <Kpi label="Specific energy" value={f(r.specificEnergy, 1)} unit="kWh/m³" />
        <Kpi label="Heat transfer area" value={f(r.totalArea / 1000, 1)} unit="×10³ m²" sub={`${f(r.specificArea, 2)} m² per m³/day`} />
        <Kpi label="Recycle brine" value={f(r.recycle * 3.6, 0)} unit="t/h" sub={`${f(r.recycleRatio, 1)} × distillate`} />
        <Kpi label="Seawater" value={f(r.cooling * 3.6, 0)} unit="t/h" sub={`makeup ${f(r.feed * 3.6, 0)}, reject ${f(r.coolingReject * 3.6, 0)} t/h`} />
      </div>
      <Banner warnings={r.warnings.length} balancePct={bal.energyPct} />
      {r.warnings.length > 0 && <ul className="st-warns" role="status">{r.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <Panes id="msf" actions={<button type="button" className="st-btn" id="msf-pdf" onClick={() => exportMsfPdf(r, name, scale)}>Export PDF report</button>} panes={[
        { id: 'flow', label: 'Flowsheet', node: <section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><Diagram r={r} /></section> },
        { id: 'profile', label: 'Profiles', node: <section className="st-card"><h2>Temperature profile</h2>
          <LineChart labels={labels} xLabel="Stage" every={Math.ceil(labels.length / 12)} series={[
          { name: 'Brine leaving stage', cls: 'l-tb', values: r.stages.map(s => s.tb) },
          { name: 'Vapor condenses', cls: 'l-tc', values: r.stages.map(s => s.tc) },
          { name: 'Tube side out', cls: 'l-tv', values: r.stages.map(s => s.tubeOut) },
        ]} />
        </section> },
        { id: 'tables', label: 'Tables', node: <>
          <section className="st-card"><h2>Stages</h2>
            <div className="st-table"><table>
          <thead><tr><th>Stage</th><th>Section</th><th>Brine °C</th><th>Vapor °C</th><th>BPE K</th><th>NEA K</th><th>Condenses °C</th><th>Brine out kg/s</th><th>Salinity g/kg</th><th>Vapor kg/s</th><th>Duty kW</th><th>Tube in °C</th><th>Tube out °C</th><th>LMTD K</th><th>U kW/m²K</th><th>Area m²</th></tr></thead>
          <tbody>{r.stages.map(s => <tr key={s.i}><td>{s.i}</td><td>{s.section === 'recovery' ? 'Recovery' : 'Reject'}</td><td>{f(s.tb)}</td><td>{f(s.tv)}</td><td>{f(s.bpe, 2)}</td><td>{f(s.nea, 2)}</td><td>{f(s.tc)}</td><td>{f(s.brineOut, 1)}</td><td>{f(s.salinity * 1000)}</td><td>{f(s.vapor, 2)}</td><td>{f(s.duty, 0)}</td><td>{f(s.tubeIn)}</td><td>{f(s.tubeOut)}</td><td>{f(s.lmtd, 2)}</td><td>{f(s.u, 2)}</td><td>{f(s.area, 0)}</td></tr>)}
            <tr className="tot"><td colSpan={10}>Brine heater, steam {r.input.steamT} °C</td><td>{f(r.heater.duty, 0)}</td><td>{f(r.heater.tin)}</td><td>{f(r.heater.tout)}</td><td>{f(r.heater.lmtd, 2)}</td><td>{f(r.heater.u, 2)}</td><td>{f(r.heater.area, 0)}</td></tr>
          </tbody>
            </table></div>
          </section>
          <section className="st-card"><h2>Plant balance</h2><BalanceChips {...bal} basis="steam and cooling seawater in; condensate, distillate, blowdown and rejected seawater out" /></section></> },
        { id: 'scale', label: 'Scale formation', node: <ScalingCard points={[{ label: 'Top', tempC: r.input.tbt, salinity: r.recycleS }, ...r.stages.map(s => ({ label: `Stage ${s.i}`, tempC: s.tb, salinity: s.salinity }))]} labels={['Top', ...r.stages.map(s => s.i)]} xLabel="Stage" feedS={r.input.feedS} onResult={setScale} /> },
        { id: 'sens', label: 'Sensitivity', node: <MsfSweep c={r.input} /> },
      ]} />
    </>
  );
}

export default function MsfView({ msf, name, onChange, canEdit = true }: { msf: MsfInput; name: string; onChange: (m: MsfInput) => void; canEdit?: boolean }) {
  const set = <K extends keyof MsfInput>(k: K, v: MsfInput[K]) => onChange({ ...msf, [k]: v });
  const empty = isBlank(msf, DEFAULT_MSF);
  const out = useMemo<{ r: MsfResult } | { error: string }>(() => {
    try { return { r: solveMsf(msf) }; } catch (e) { if (e instanceof MsfError || e instanceof RangeError) return { error: e.message }; throw e; }
  }, [msf]);
  const n = (k: keyof MsfInput, label: string, unit: string, extra: { scale?: number; hint?: string; step?: string } = {}) =>
    <Num label={label} unit={unit} value={msf[k] as number} onChange={v => set(k, v as never)} {...extra} />;
  return (
    <Workspace canEdit={canEdit} inputs={<>

        <Group title="Plant">
          {n('capacity', 'Distillate capacity', 'm³/day')}
          {n('stages', 'Number of stages', '', { step: '1' })}
          {n('recoveryStages', 'Heat recovery stages', '', { step: '1', hint: 'The remaining stages reject heat to seawater.' })}
        </Group>
        <Group title="Temperatures">
          {n('steamT', 'Heating steam', '°C')}
          {n('tbt', 'Top brine temperature', '°C')}
          {n('lastBrineT', 'Last stage brine', '°C', { hint: 'Also the blowdown temperature.' })}
          {n('seawaterT', 'Seawater inlet', '°C')}
          {n('feedT', 'Makeup / seawater outlet', '°C', { hint: 'Seawater leaves the reject section at this temperature.' })}
          {n('lineLoss', 'Loss between flash and tubes', 'K')}
          <label className="st-check"><input type="checkbox" checked={msf.nea} onChange={e => set('nea', e.target.checked)} />Include non-equilibrium allowance</label>
        </Group>
        <Group title="Salinity">
          {n('feedS', 'Seawater salinity', 'g/kg', { scale: 1000 })}
          {n('blowdownS', 'Blowdown salinity limit', 'g/kg', { scale: 1000, hint: 'Sets the makeup flow through the salt balance.' })}
        </Group>
        <Group title="Heat transfer coefficients">
          <Num label="U, stage condensers" unit="kW/m²K" value={msf.uStage} optional onChange={v => set('uStage', v)} hint="Empty uses the literature correlation." />
          <Num label="U, brine heater" unit="kW/m²K" value={msf.uHeater} optional onChange={v => set('uHeater', v)} />
        </Group>
      </>} reset={<ResetButton current={msf} defaults={DEFAULT_MSF} blank={BLANK_MSF} onChange={onChange} />}
      status={empty ? { idle: true } : 'error' in out ? { error: out.error } : { balance: out.r.balance, warnings: out.r.warnings.length }}>
      {empty ? <EmptyState what="stages, temperatures and salinity" onExample={() => onChange({ ...DEFAULT_MSF })} /> : 'error' in out ? <div className="st-error-card" role="alert"><h2>This design cannot be calculated</h2><p>{out.error}</p></div> : <MsfResults r={out.r} name={name} />}
    </Workspace>
  );
}
