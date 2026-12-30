'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { exportMedPdf } from './report.ts';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { MedSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_MED } from '../blank.ts';
import { ETag, Compressor, EjectorSym, Evaporator, Ln, LText, Pump, SNo, ShellTube, Sheet, INK, n, useUid, type ERow, type SRow } from '../flow-kit.tsx';
import { satVapor } from '../thermo/index.ts';
import { Banner, BalanceChips, EmptyState, Group, Kpi, LineChart, Num, Panes, Sel, Workspace, fmt, ResetButton, DiagramExport } from '../ui.tsx';
import { DEFAULT_MED, MedError, solveMed, type FeedMode, type MedInput, type MedResult } from './model.ts';

const f = fmt;

/** Optional thermocompressor ahead of effect 1 (MED-TVC): the heating steam of effect 1 is the ejector discharge. */
export interface EjectorFeed { motive: number; entrained: number; pMotive: number; pSuction: number; pDischarge: number; dischargeT: number; motiveT: number }

/** Process flow diagram, not to scale: effects in series with a vapor and brine cascade, final condenser, feed, distillate and blowdown.
 *  Streams are numbered; the stream table and the equipment list below it carry the numbers from the model. */
export function MedPfd({ r, name, tvc }: { r: MedResult; name: string; tvc?: EjectorFeed }) {
  const uid = useUid();
  const N = r.effects.length, bw = 92, gap = 48, left = tvc ? 250 : 130, top = 122, bh = 150;
  const x0 = (i: number) => left + i * (bw + gap), cx = (i: number) => x0(i) + bw / 2;
  const condX = x0(N - 1) + bw + gap + 6, cw = 150, cy = top + 36, ch = 64;
  const W = Math.max(1180, condX + cw + 260);
  const ty = top + 44 + 15, yHdr = top - 56, yD = top + bh + 34, yC = top + bh + 68, yB = top + bh + 104, drawH = yB + 54;
  const lastE = r.effects[N - 1], pSat = (t: number) => satVapor(t).p;
  const rows: SRow[] = []; let k = 0;
  const S = (nm: string, ph: string, t: number | undefined, p: number | undefined, m: number, sal: number | undefined) => { const no = ++k; rows.push({ no, name: nm, ph, t, p, m, s: sal }); return no; };
  const sSteam = tvc ? S('Heating steam to effect 1 (ejector discharge)', 'V', tvc.dischargeT, tvc.pDischarge, r.steam, 0) : S('Heating steam', 'V', r.input.steamT, pSat(r.input.steamT), r.steam, 0);
  const sMotive = tvc ? S('Motive steam', 'V', tvc.motiveT, tvc.pMotive, tvc.motive, 0) : 0;
  const sSuct = tvc ? S('Entrained vapor from last effect', 'V', lastE.tv, tvc.pSuction, tvc.entrained, 0) : 0;
  const sCwIn = S('Cooling seawater', 'L', r.input.seawaterT, undefined, r.cooling, r.input.feedS * 1000);
  const sCwOut = S('Warm seawater from condenser', 'L', r.input.coolingOutT, undefined, r.cooling, r.input.feedS * 1000);
  const sFeed = S('Seawater feed to effects', 'L', r.input.coolingOutT, undefined, r.feed, r.input.feedS * 1000);
  const sRej = S('Seawater reject', 'L', r.input.coolingOutT, undefined, r.coolingReject, r.input.feedS * 1000);
  const sV = r.effects.map(e => S(`Vapor from effect ${e.i}`, 'V', e.tv, pSat(e.tv), e.vapor, 0));
  const sB = r.effects.map((e, i) => S(i === N - 1 ? 'Blowdown (brine from effect ' + e.i + ')' : `Brine from effect ${e.i}`, 'L', e.tb, pSat(e.tv), e.brineOut, e.salinity * 1000));
  const sCond = S(tvc ? 'Condensate from effect 1 (heating steam)' : 'Steam condensate to boiler', 'L', tvc ? tvc.dischargeT : r.input.steamT, tvc ? tvc.pDischarge : pSat(r.input.steamT), r.steam, 0);
  const sCv = tvc ? S('Vapor from last effect to condenser', 'V', lastE.tv, pSat(lastE.tv), lastE.vapor - tvc.entrained, 0) : 0;
  const sFe = r.effects.map(e => e.feed > 0 ? S(`Feed to effect ${e.i}`, 'L', r.input.coolingOutT, undefined, e.feed, r.input.feedS * 1000) : 0);
  const sDist = S('Distillate product', 'L', undefined, undefined, r.distillate, 0);
  const equips: ERow[] = [
    ...r.effects.map(e => ({ tag: `E-${100 + e.i}`, name: `Effect ${e.i}, evaporator`, duty: n(e.duty / 1000, 2), area: n(e.area, 0), temp: n(e.tb, 1), note: `ΔT ${n(e.dt, 1)} K, U ${n(e.u, 2)} kW/m²K` })),
    { tag: 'E-110', name: 'Final condenser', duty: n(r.condenser.duty / 1000, 2), area: n(r.condenser.area, 0), temp: n(r.condenser.tc, 1), note: `LMTD ${n(r.condenser.lmtd, 1)} K` },
    ...(tvc ? [{ tag: 'J-101', name: 'Steam jet thermocompressor', temp: n(tvc.dischargeT, 1), note: `${n(tvc.entrained / tvc.motive, 2)} kg entrained per kg motive` }] : []),
    { tag: 'P-101', name: 'Blowdown pump', note: 'Not sized' }, { tag: 'P-102', name: 'Distillate pump', note: 'Not sized' },
    { tag: 'P-103', name: 'Seawater feed pump', note: 'Not sized' }, { tag: 'P-104', name: 'Cooling seawater pump', note: 'Not sized' },
  ];
  // line hop where the blowdown drop crosses the distillate header
  const xBd = x0(N - 1) + bw + 26, hop = 7;
  const dHdr = `M${x0(1) + bw - 16} ${yD}H${xBd - hop}a${hop} ${hop} 0 0 1 ${2 * hop} 0H${condX + 70}`;
  const hops = r.effects.map((e, i) => e.feed > 0 ? cx(i) : -1).filter(v => v > 0).sort((a, b) => b - a).filter(v => v < x0(N - 1) + bw + 18 && v > left - 82);
  const entr = tvc ? `M${x0(N - 1) + bw} ${top + 16}H${x0(N - 1) + bw + 18}V${top - 44}` + hops.map(v => `H${v + hop}a${hop} ${hop} 0 0 1 ${-2 * hop} 0`).join('') + `H${left - 82}V${ty - 17}` : '';
  const feedModeNote = r.input.feedMode === 'parallel' ? 'Feed is split equally over all effects (parallel feed).' : 'Feed enters effect 1 only (forward feed).';
  return (
    <><div className="st-diagram" tabIndex={0} aria-label="MED process flow diagram">
      <Sheet uid={uid} W={W} drawH={drawH} streams={rows} equips={equips} project={name} title={`${tvc ? 'MED-TVC' : 'MED'}: ${N} effects, ${n(r.input.capacity, 0)} m³/day`} basis={`Capacity ${n(r.input.capacity, 0)} m³/day · ${N} effects · ${tvc ? 'motive' : 'heating'} steam ${tvc ? n(tvc.motiveT, 0) : r.input.steamT} °C`} drawingNo={tvc ? 'PFD-TVC-001' : 'PFD-MED-001'}
        notes={['Schematic, not to scale. Equipment sizes are not drawn from the calculated areas.', 'Pressures are saturation pressures at the stream temperature. "—" means not calculated.', `Salinity in g/kg. Distillate is salt-free. ${feedModeNote}`, 'Steam condensate of effect 1 returns to the boiler and is not part of the distillate.']}>
        {/* feed header */}
        {r.effects.map((e, i) => e.feed > 0 && <g key={`f${i}`}>
          <Ln uid={uid} d={`M${cx(i)} ${yHdr}V${top + 21}`} title={`Feed to effect ${e.i}: ${n(e.feed, 1)} kg/s`} />
          <SNo x={cx(i)} y={yHdr + 20} no={sFe[i]} />
        </g>)}
        <Pump x={condX - 14} y={yHdr} /><ETag x={condX - 14} y={yHdr - 18} id="P-103" />
        <SNo x={condX - 70} y={yHdr} no={sFeed} /><LText x={condX - 78} y={yHdr - 18} anchor="middle" mute>Seawater feed</LText>
        {/* effects */}
        {r.effects.map((e, i) => <g key={e.i}>
          <Evaporator x={x0(i)} y={top} w={bw} h={bh} />
          <ETag x={x0(i) + bw * 0.68} y={top - 22} id={`E-${100 + e.i}`} name={`Effect ${e.i}`} anchor="start" />
          {/* condensate drain */}
          <Ln uid={uid} d={`M${x0(i) + bw - 16} ${top + 80}V${i === 0 ? yC : yD}`} arrow={false} />
          {/* vapor to next effect: leaves the top of the shell, enters the tube side of the next */}
          {i < N - 1 && <g>
            <Ln uid={uid} kind="vapor" d={`M${x0(i) + bw} ${top + 16}H${x0(i) + bw + gap / 2}V${ty}H${x0(i + 1) + 12}`} title={`Vapor from effect ${e.i}`} />
            <SNo x={x0(i) + bw + gap / 2} y={top + 16} no={sV[i]} />
            <Ln uid={uid} d={`M${x0(i) + bw} ${top + bh - 16}H${x0(i + 1)}`} title={`Brine from effect ${e.i}`} />
            <SNo x={x0(i) + bw + gap / 2} y={top + bh - 16} no={sB[i]} />
          </g>}
        </g>)}
        {/* heating steam */}
        {tvc ? (
          <g>
            <EjectorSym x={left - 118} y={ty - 17} w={72} h={34} />
            <ETag x={left - 82} y={ty + 34} id="J-101" name="Thermocompressor" />
            <Ln uid={uid} kind="util" d={`M26 ${ty - 22}H${left - 118 + 6}V${ty - 8}`} /><SNo x={64} y={ty - 22} no={sMotive} /><LText x={26} y={ty - 36} mute>Motive steam</LText>
            <Ln uid={uid} kind="vapor" d={entr} title="Entrained vapor from the last effect" />
            <SNo x={x0(N - 1) + bw + 18} y={top - 14} no={sSuct} />
            <Ln uid={uid} kind="util" d={`M${left - 46} ${ty}H${x0(0) + 12}`} /><SNo x={left - 22} y={ty} no={sSteam} />
          </g>
        ) : (
          <g><Ln uid={uid} kind="util" d={`M26 ${ty}H${x0(0) + 12}`} /><SNo x={66} y={ty} no={sSteam} /><LText x={26} y={ty - 18} mute>LP steam</LText></g>
        )}
        <Ln uid={uid} d={`M${x0(0) + bw - 16} ${yC}H${26}`} arrow />
        <SNo x={x0(0) + bw - 62} y={yC} no={sCond} />
        <LText x={26} y={yC - 10} mute>{tvc ? 'Condensate from effect 1' : 'Condensate to boiler'}</LText>
        {/* last effect to condenser */}
        <Ln uid={uid} kind="vapor" d={`M${x0(N - 1) + bw} ${top + 16}H${x0(N - 1) + bw + gap / 2}V${cy + 22}H${condX}`} title={`Vapor from effect ${N}`} />
        <SNo x={x0(N - 1) + bw + gap / 2} y={top + 16} no={sV[N - 1]} />
        {tvc && <SNo x={x0(N - 1) + bw + gap / 2} y={ty + 6} no={sCv} />}
        {/* final condenser */}
        <ShellTube x={condX} y={cy} w={cw} h={ch} />
        <ETag x={condX + cw / 2 + 14} y={cy - 24} id="E-110" name="Final condenser" />
        <Ln uid={uid} kind="util" d={`M${condX + cw + 150} ${cy + 48}H${condX + cw - 14}`} title="Cooling seawater in" />
        <Pump x={condX + cw + 82} y={cy + 48} /><ETag x={condX + cw + 82} y={cy + 76} id="P-104" />
        <SNo x={condX + cw + 36} y={cy + 48} no={sCwIn} /><LText x={condX + cw + 150} y={cy + 36} anchor="end" mute>Cooling seawater</LText>
        <Ln uid={uid} kind="util" d={`M${condX + 24} ${cy}V${yHdr}`} arrow={false} title="Warm seawater out" />
        <SNo x={condX + 24} y={cy - 14} no={sCwOut} />
        <Ln uid={uid} kind="util" d={`M${condX + 24} ${yHdr}H${condX + cw + 150}`} title="Seawater reject" />
        <SNo x={condX + cw + 60} y={yHdr} no={sRej} /><LText x={condX + cw + 150} y={yHdr - 12} anchor="end" mute>Seawater reject to sea</LText>
        <Ln uid={uid} kind="util" d={`M${condX + 24} ${yHdr}H${condX - 2}`} arrow={false} />
        <Ln uid={uid} d={`M${condX - 26} ${yHdr}H${cx(0)}`} arrow={false} />
        {/* distillate */}
        <path d={dHdr} fill="none" stroke={INK} strokeWidth="1.9" strokeLinejoin="round" />
        <Ln uid={uid} d={`M${condX + 70} ${cy + ch}V${yD}`} arrow={false} />
        <Ln uid={uid} d={`M${condX + 70} ${yD}H${W - 44}`} title={`Distillate ${n(r.distillate, 2)} kg/s`} />
        <Pump x={condX + 130} y={yD} /><ETag x={condX + 130} y={yD + 26} id="P-102" />
        <SNo x={W - 120} y={yD} no={sDist} /><LText x={W - 44} y={yD - 12} anchor="end" mute>Distillate</LText>
        {/* blowdown */}
        <Ln uid={uid} d={`M${x0(N - 1) + bw} ${top + bh - 16}H${xBd}V${yB}H${W - 44}`} title={`Blowdown ${n(r.blowdown, 1)} kg/s`} />
        <Pump x={xBd + 80} y={yB} /><ETag x={xBd + 80} y={yB + 26} id="P-101" />
        <SNo x={xBd + 160} y={yB} no={sB[N - 1]} /><LText x={W - 44} y={yB - 12} anchor="end" mute>Blowdown</LText>
      </Sheet>
    </div><p className="st-hint">Scroll the sheet sideways to see every effect. Zoom in for the stream table.</p></>
  );
}

export interface ResultSlots { ejector?: EjectorFeed; actions: ReactNode; kpis: ReactNode; warnings: string[]; extra: ReactNode; scale?: ReactNode; sens?: ReactNode }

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
        { id: 'flow', label: 'Flowsheet', node: <>{slots?.extra}<section className="st-card"><div className="st-card-head"><h2>Flow diagram</h2><DiagramExport name={name} /></div><MedPfd r={r} name={name} tvc={slots?.ejector} /></section></> },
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
