'use client';
import { useMemo, useState } from 'react';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MsfSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MSF } from '../blank.ts';
import { Bundle, ETag, Ln, LText, Pump, SNo, ShellTube, Sheet, INK, n, useUid, type ERow, type SRow } from '../flow-kit.tsx';
import { satVapor } from '../thermo/index.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, LineChart, Num, Panes, Workspace, fmt as f, ResetButton, DiagramExport } from '../ui.tsx';
import { exportMsfPdf } from './report.ts';
import { DEFAULT_MSF, MsfError, solveMsf, type MsfInput, type MsfResult } from './model.ts';

/** Process flow diagram, not to scale: brine heater, one flash chamber with its stages (recovery and reject sections),
 *  recycle brine through the recovery tubes, seawater through the reject tubes, makeup, blowdown and distillate. */
function MsfPfd({ r, name }: { r: MsfResult; name: string }) {
  const uid = useUid();
  const N = r.stages.length, rec = r.input.recoveryStages, cw = Math.max(26, Math.min(46, 760 / N));
  const x0c = 210, top = 130, ch = 140, endX = x0c + N * cw;
  const W = Math.max(1180, endX + 300);
  const yPool = top + ch - 22, yT = top + ch - 54, yBun = top + 40, yL = top - 40, yR = top + ch + 40, yB = top + ch + 86, drawH = yB + 56;
  const hx = 30, hw = 112, hy = yPool - 30, hh = 60;
  const xT = endX + 56, xBound = x0c + rec * cw;
  const st = r.stages, last = st[N - 1];
  const pSat = (t: number) => satVapor(t).p;
  const rows: SRow[] = []; let k = 0;
  const S = (nm: string, ph: string, t: number | undefined, p: number | undefined, m: number, sal: number | undefined) => { const no = ++k; rows.push({ no, name: nm, ph, t, p, m, s: sal }); return no; };
  const sSteam = S('Heating steam', 'V', r.input.steamT, pSat(r.input.steamT), r.steam, 0);
  const sCond = S('Steam condensate to boiler', 'L', r.input.steamT, pSat(r.input.steamT), r.steam, 0);
  const sSw = S('Cooling seawater', 'L', r.input.seawaterT, undefined, r.cooling, r.input.feedS * 1000);
  const sRej = S('Seawater reject', 'L', r.input.feedT, undefined, r.coolingReject, r.input.feedS * 1000);
  const sMk = S('Makeup to last stage', 'L', r.input.feedT, undefined, r.feed, r.input.feedS * 1000);
  const sRc = S('Recycle brine from last stage', 'L', last.tb, undefined, r.recycle, r.recycleS * 1000);
  const sRh = S('Recycle brine to brine heater', 'L', r.heater.tin, undefined, r.recycle, r.recycleS * 1000);
  const sHot = S('Hot brine to stage 1', 'L', r.heater.tout, undefined, r.recycle, r.recycleS * 1000);
  const sBd = S('Blowdown', 'L', r.blowdownT, undefined, r.blowdown, r.input.blowdownS * 1000);
  const sDist = S('Distillate product', 'L', undefined, undefined, r.distillate, 0);
  const equips: ERow[] = [
    { tag: 'H-101', name: 'Brine heater', duty: n(r.heater.duty / 1000, 2), area: n(r.heater.area, 0), temp: n(r.heater.tout, 1), note: `LMTD ${n(r.heater.lmtd, 1)} K, U ${n(r.heater.u, 2)} kW/m²K` },
    ...st.map(s => ({ tag: `S-${String(s.i).padStart(2, '0')}`, name: `Flash stage ${s.i} (${s.section})`, duty: n(s.duty / 1000, 2), area: n(s.area, 0), temp: n(s.tb, 1), note: `vapor ${n(s.vapor, 2)} kg/s, ${n(s.salinity * 1000, 0)} g/kg` })),
    { tag: 'P-101', name: 'Blowdown pump', note: 'Not sized' }, { tag: 'P-102', name: 'Recycle brine pump', note: 'Not sized' }, { tag: 'P-103', name: 'Makeup pump', note: 'Not sized' },
    { tag: 'P-104', name: 'Distillate pump', note: 'Not sized' }, { tag: 'P-105', name: 'Seawater pump', note: 'Not sized' },
  ];
  const hopV = 7;
  const label = (i: number) => N <= 14 || i === 0 || i === N - 1 || (i + 1) % 5 === 0;
  return (
    <div className="st-diagram" tabIndex={0} aria-label="MSF process flow diagram">
      <Sheet uid={uid} W={W} drawH={drawH} streams={rows} equips={equips} project={name} title={`MSF: ${N} stages, ${n(r.input.capacity, 0)} m³/day`} basis={`Capacity ${n(r.input.capacity, 0)} m³/day · ${N} stages (${rec} recovery) · TBT ${r.input.tbt} °C`} drawingNo="PFD-MSF-001"
        notes={['Schematic, not to scale. One flash chamber with all stages is shown; the stage list gives each stage.', 'Recycle brine runs through the recovery tubes from the cold end to the brine heater; seawater runs through the reject tubes.', 'Salinity in g/kg. Distillate is salt-free. "—" means not calculated.']}>
        {/* flash chamber */}
        <rect x={x0c} y={top} width={N * cw} height={ch} rx="6" fill="#fff" stroke={INK} strokeWidth="1.8" />
        <rect x={x0c + 1} y={yPool} width={N * cw - 2} height={top + ch - yPool - 1} fill="#e8eff6" />
        <path d={`M${x0c} ${yPool}H${endX}`} stroke={INK} strokeWidth="1" strokeDasharray="1 3" />
        {st.map((s, i) => <g key={s.i}>
          {i > 0 && <path d={`M${x0c + i * cw} ${top}V${top + ch - 12}`} stroke={INK} strokeWidth="1.1" />}
          {label(i) && <text x={x0c + i * cw + cw / 2} y={top + 15} textAnchor="middle" className="pf-t b" style={{ fontSize: 10 }}>{s.i}</text>}
          <path d={`M${x0c + i * cw + 3} ${yT}H${x0c + (i + 1) * cw - 3}`} stroke="#5d7184" strokeWidth="1.2" />
        </g>)}
        <path d={`M${xBound} ${top - 4}V${top + ch + 4}`} stroke={INK} strokeWidth="2.4" />
        <Bundle x={x0c + 8} y={yBun - 7} w={rec * cw - 22} rows={3} gap={7} />
        <Bundle x={xBound + 12} y={yBun - 7} w={(N - rec) * cw - 20} rows={3} gap={7} />
        <text x={x0c + (rec * cw) / 2} y={top - 12} textAnchor="middle" className="pf-t b">Heat recovery section · stages 1–{rec}</text>
        <text x={xBound + ((N - rec) * cw) / 2} y={top - 12} textAnchor="middle" className="pf-t b">Reject · {rec + 1}–{N}</text>
        <ETag x={x0c + N * cw / 2} y={top + ch + 22} id={`S-01 … S-${String(N).padStart(2, '0')}`} name="Flash chamber, stages in series" />
        {/* brine heater */}
        <ShellTube x={hx} y={hy} w={hw} h={hh} />
        <ETag x={hx + hw - 38} y={hy - 26} id="H-101" name="Brine heater" anchor="end" />
        <Ln uid={uid} kind="util" d={`M${hx + hw - 24} ${hy - 76}V${hy}`} title="Heating steam" /><SNo x={hx + hw - 24} y={hy - 20} no={sSteam} /><LText x={hx + hw - 24} y={hy - 86} anchor="middle" mute>LP steam</LText>
        <Ln uid={uid} d={`M${hx + hw - 24} ${hy + hh}V${yC(hy, hh)}H${hx - 14}`} title="Steam condensate" />
        <SNo x={hx + 38} y={yC(hy, hh)} no={sCond} /><LText x={hx - 14} y={yC(hy, hh) - 12} mute>Condensate to boiler</LText>
        <Ln uid={uid} d={`M${hx + hw} ${hy + hh / 2}H${x0c}`} title="Hot brine to stage 1" /><SNo x={hx + hw + 34} y={hy + hh / 2} no={sHot} />
        {/* recycle brine: from the last stage, below the chamber, up into the recovery tubes, out to the heater */}
        <Ln uid={uid} d={`M${endX - cw * 0.7} ${top + ch}V${yR}H${xBound - 6}V${yBun}H${xBound - 16}`} title="Recycle brine" />
        <Pump x={endX - cw * 0.7 - 60} y={yR} /><ETag x={endX - cw * 0.7 - 60} y={yR + 28} id="P-102" /><SNo x={endX - cw * 0.7 - 120} y={yR} no={sRc} />
        <Ln uid={uid} d={`M${x0c + 8} ${yBun}H${hx + hw - 24 + hopV}a${hopV} ${hopV} 0 0 0 ${-2 * hopV} 0H${hx + 24}V${hy}`} title="Recycle brine to the brine heater" /><SNo x={(hx + hw + x0c) / 2 + 10} y={yBun} no={sRh} />
        {/* seawater through the reject tubes, then reject and makeup */}
        <Ln uid={uid} d={`M${endX + 190} ${yBun}H${xT + hopV}a${hopV} ${hopV} 0 0 0 ${-2 * hopV} 0H${endX - 8}`} kind="util" title="Cooling seawater" />
        <Pump x={endX + 130} y={yBun} /><ETag x={endX + 130} y={yBun - 22} id="P-105" /><SNo x={endX + 88} y={yBun} no={sSw} /><LText x={endX + 190} y={yBun + 24} anchor="end" mute>Cooling seawater</LText>
        <Ln uid={uid} kind="util" d={`M${xBound + 12} ${yBun}V${yL}H${W - 44}`} title="Seawater reject" /><SNo x={endX + 130} y={yL} no={sRej} /><LText x={W - 44} y={yL - 12} anchor="end" mute>Seawater reject to sea</LText>
        <Ln uid={uid} kind="util" d={`M${xT} ${yL}V${yPool + 8}H${endX}`} title="Makeup" /><Pump x={xT} y={yL + 56} /><ETag x={xT + 18} y={yL + 48} id="P-103" anchor="start" /><SNo x={xT} y={yL + 112} no={sMk} />
        {/* distillate and blowdown */}
        <Ln uid={uid} d={`M${endX} ${yT}H${xT - hopV}a${hopV} ${hopV} 0 0 1 ${2 * hopV} 0H${W - 44}`} title="Distillate" />
        <Pump x={endX + 130} y={yT} /><ETag x={endX + 130} y={yT + 26} id="P-104" /><SNo x={W - 130} y={yT} no={sDist} /><LText x={W - 44} y={yT - 12} anchor="end" mute>Distillate</LText>
        <Ln uid={uid} d={`M${endX - cw * 0.25} ${top + ch}V${yB}H${W - 44}`} title="Blowdown" />
        <Pump x={endX + 130} y={yB} /><ETag x={endX + 130} y={yB + 26} id="P-101" /><SNo x={W - 130} y={yB} no={sBd} /><LText x={W - 44} y={yB - 12} anchor="end" mute>Blowdown</LText>
      </Sheet>
    </div>
  );
}
const yC = (hy: number, hh: number) => hy + hh + 34;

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
        { id: 'flow', label: 'Flowsheet', node: <section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><MsfPfd r={r} name={name} /></section> },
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
