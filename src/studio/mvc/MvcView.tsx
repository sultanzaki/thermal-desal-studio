'use client';
import { useMemo, useState } from 'react';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MvcSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MVC } from '../blank.ts';
import { Compressor, ETag, Evaporator, Ln, LText, Pump, SNo, ShellTube, Sheet, n, useUid, type ERow, type SRow } from '../flow-kit.tsx';
import { satVapor } from '../thermo/index.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, Num, Panes, Workspace, fmt, ResetButton, DiagramExport } from '../ui.tsx';
import { DEFAULT_MVC, MvcError, solveMvc, type MvcInput, type MvcResult } from './model.ts';
import { exportMvcPdf } from './report.ts';

const f = fmt;

/** Process flow diagram, not to scale: evaporator-condenser with the vapor compressor loop, feed pre-heater and product pumps. */
function MvcPfd({ r, name }: { r: MvcResult; name: string }) {
  const uid = useUid();
  const W = 1180, ex = 470, ey = 130, ew = 130, eh = 170, yD = 342, yB = 376, drawH = yB + 58;
  const pSat = (t: number) => satVapor(t).p;
  const rows: SRow[] = []; let k = 0;
  const S = (nm: string, ph: string, t: number | undefined, p: number | undefined, m: number, sal: number | undefined) => { const no = ++k; rows.push({ no, name: nm, ph, t, p, m, s: sal }); return no; };
  const prod = r.distillate + r.blowdown, prodS = r.blowdown * r.input.blowdownS * 1000 / prod;
  const sSw = S('Seawater feed', 'L', r.input.seawaterT, undefined, r.feed, r.input.feedS * 1000);
  const sFd = S('Pre-heated feed to evaporator', 'L', r.feedPreheatedT, undefined, r.feed, r.input.feedS * 1000);
  const sV = S('Vapor from evaporator', 'V', r.vaporT, pSat(r.vaporT), r.distillate, 0);
  const sSu = S('Compressor suction', 'V', r.suction.t, r.suction.p, r.distillate, 0);
  const sDs = S('Compressed vapor to condenser side', 'V', r.discharge.t, r.discharge.p, r.distillate, 0);
  const sCd = S('Condensate (distillate), hot', 'L', r.evaporator.tc, pSat(r.evaporator.tc), r.distillate, 0);
  const sBd = S('Blowdown brine, hot', 'L', r.evaporator.tb, undefined, r.blowdown, r.input.blowdownS * 1000);
  const sPh = S('Combined products to pre-heater', 'L', r.preheater.hotIn, undefined, prod, prodS);
  const sPo = S('Products out (distillate and blowdown)', 'L', r.preheater.hotOut, undefined, prod, prodS);
  const equips: ERow[] = [
    { tag: 'E-101', name: 'Evaporator-condenser', duty: n(r.evaporator.duty / 1000, 2), area: n(r.evaporator.area, 0), temp: n(r.evaporator.tb, 1), note: `ΔT ${n(r.evaporator.dt, 2)} K, U ${n(r.evaporator.u, 2)} kW/m²K` },
    { tag: 'K-101', name: 'Vapor compressor', duty: n(r.shaftPower / 1000, 2), temp: n(r.discharge.t, 1), note: `PR ${n(r.compressionRatio, 2)}, ${n(r.electricPower, 0)} kW electric` },
    { tag: 'E-102', name: 'Feed pre-heater', duty: n(r.preheater.duty / 1000, 2), area: n(r.preheater.area, 0), temp: n(r.preheater.coldOut, 1), note: `LMTD ${n(r.preheater.lmtd, 1)} K` },
    { tag: 'P-101', name: 'Blowdown pump', note: 'Not sized' }, { tag: 'P-102', name: 'Distillate pump', note: 'Not sized' }, { tag: 'P-103', name: 'Seawater feed pump', note: 'Not sized' },
  ];
  return (
    <div className="st-diagram" tabIndex={0} aria-label="MVC process flow diagram">
      <Sheet uid={uid} W={W} drawH={drawH} streams={rows} equips={equips} project={name} title={`MVC: ${n(r.input.capacity, 0)} m³/day`} basis={`Capacity ${n(r.input.capacity, 0)} m³/day · brine ${r.input.brineT} °C · lift ${r.input.lift} K`} drawingNo="PFD-MVC-001"
        notes={['Schematic, not to scale. Compressed vapor condenses on the tube side of E-101 and gives its heat to the boiling brine.', 'Pressures are saturation or compressor pressures. "—" means not calculated.', 'Salinity in g/kg. Distillate is salt-free. Hot products give heat to the feed in E-102.']}>
        <Evaporator x={ex} y={ey} w={ew} h={eh} />
        <ETag x={ex + ew / 2 - 14} y={ey - 24} id="E-101" name="Evaporator-condenser" anchor="end" />
        {/* vapor to compressor */}
        <Compressor x={690} y={60} w={80} h={56} /><ETag x={730} y={44} id="K-101" name="Vapor compressor" />
        <Ln uid={uid} kind="vapor" d={`M${ex + ew / 2} ${ey}V88H690`} title="Vapor from evaporator" />
        <SNo x={ex + ew / 2} y={104} no={sV} /><SNo x={640} y={88} no={sSu} />
        <Ln uid={uid} kind="vapor" d={`M770 88H830V189H${ex + ew}`} title="Compressed vapor" />
        <SNo x={830} y={140} no={sDs} />
        {/* products */}
        <Ln uid={uid} d={`M${ex + 16} 209V${yD}H370`} arrow={false} title="Condensate" />
        <Pump x={430} y={yD} /><ETag x={430} y={yD - 22} id="P-102" /><SNo x={ex + 16} y={yD - 30} no={sCd} />
        <Ln uid={uid} d={`M${ex + ew - 16} ${ey + eh}V${yB}H370V280H342`} title="Blowdown, then combined with condensate" />
        <Pump x={520} y={yB} /><ETag x={520} y={yB + 28} id="P-101" /><SNo x={ex + ew - 16} y={yB - 30} no={sBd} /><SNo x={370} y={310} no={sPh} />
        {/* pre-heater */}
        <ShellTube x={170} y={230} w={170} h={70} />
        <ETag x={255} y={204} id="E-102" name="Feed pre-heater" />
        <Ln uid={uid} kind="util" d="M30 250H170" title="Seawater feed" /><Pump x={90} y={250} /><ETag x={90} y={228} id="P-103" /><SNo x={140} y={250} no={sSw} /><LText x={30} y={272} mute>Seawater</LText>
        <Ln uid={uid} d={`M340 250H400V152H${ex}`} title="Pre-heated feed" /><SNo x={400} y={200} no={sFd} />
        <Ln uid={uid} d="M170 280H30" title="Products out" /><SNo x={110} y={280} no={sPo} /><LText x={30} y={300} mute>Products out</LText>
      </Sheet>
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
        { id: 'flow', label: 'Flowsheet', node: <section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><MvcPfd r={r} name={name} /></section> },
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
