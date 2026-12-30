'use client';
import { useMemo, useState } from 'react';
import { MedFields, MedResults } from '../med/MedView.tsx';
import type { MedInput } from '../med/model.ts';
import type { ScaleReport } from '../scaling-report.ts';
import { ScalingCard } from '../ScalingCard.tsx';
import { TvcSweep } from '../SweepViews.tsx';
import { isBlank, BLANK_TVC } from '../blank.ts';
import { EmptyState, Group, Kpi, Num, Workspace, fmt, ResetButton } from '../ui.tsx';
import { DEFAULT_TVC, TvcError, solveTvc, type TvcInput, type TvcResult } from './model.ts';
import { satTemperature } from '../thermo/index.ts';
import { adjustedMed, exportTvcPdf } from './report.ts';

const f = fmt;

function Ejector({ r }: { r: TvcResult }) {
  const e = r.ejector;
  return (
    <section className="st-card"><h2>Thermocompressor</h2>
      <p className="st-note">Motive steam entrains vapor from the last effect; the mixture is the heating steam of effect 1.</p>
      <div className="st-table"><table><tbody>
        <tr><td>Motive steam</td><td>{f(r.pMotive, 0)} kPa, {f(r.motive, 2)} kg/s</td></tr>
        <tr><td>Entrained vapor</td><td>{f(r.pSuction, 2)} kPa, {f(r.entrained, 2)} kg/s</td></tr>
        <tr><td>Heating steam</td><td>{f(r.pDischarge, 2)} kPa, {f(r.heatingSteam, 2)} kg/s, {f(e.dischargeT)} °C ({f(e.superheat, 0)} K superheat)</td></tr>
        <tr><td>Expansion / compression ratio</td><td>{f(e.expansionRatio, 1)} / {f(e.compressionRatio, 2)}</td></tr>
        <tr><td>Entrainment ratio</td><td>{f(e.entrainmentRatio, 3)} kg vapor per kg motive</td></tr>
        <tr><td>Nozzle exit velocity</td><td>{f(e.nozzleVelocity, 0)} m/s</td></tr>
        <tr><td>Final condenser after the ejector</td><td>{f(r.condenser.vapor, 2)} kg/s vapor, {f(r.condenser.duty, 0)} kW, {f(r.condenser.area, 0)} m²</td></tr>
        <tr><td>Ejector energy balance</td><td>{r.balance.ejectorEnergy.toExponential(1)} kW</td></tr>
      </tbody></table></div>
    </section>
  );
}

export default function TvcView({ tvc, name, onChange, canEdit = true }: { tvc: TvcInput; name: string; onChange: (m: TvcInput) => void; canEdit?: boolean }) {
  const [scale, setScale] = useState<ScaleReport | null>(null);
  const set = <K extends keyof TvcInput>(k: K, v: TvcInput[K]) => onChange({ ...tvc, [k]: v });
  const out = useMemo<{ r: TvcResult } | { error: string }>(() => {
    try { return { r: solveTvc(tvc) }; } catch (e) { if (e instanceof TvcError || e instanceof RangeError) return { error: e.message }; throw e; }
  }, [tvc]);
  const r = 'r' in out ? out.r : null;
  const empty = isBlank(tvc, DEFAULT_TVC);
  return (
    <Workspace canEdit={canEdit} inputs={<>

        <Group title="Thermocompressor">
          <Num label="Motive steam pressure" unit="kPa" value={tvc.motiveP} onChange={v => set('motiveP', v as number)} hint="Saturated steam. The heating steam temperature below sets the discharge pressure." />
          <Num label="Nozzle efficiency" unit="" value={tvc.etaNozzle} step="0.01" onChange={v => set('etaNozzle', v as number)} />
          <Num label="Mixing efficiency" unit="" value={tvc.etaMixing} step="0.01" onChange={v => set('etaMixing', v as number)} />
          <Num label="Diffuser efficiency" unit="" value={tvc.etaDiffuser} step="0.01" onChange={v => set('etaDiffuser', v as number)} />
        </Group>
        <MedFields med={tvc} set={(k: keyof MedInput, v: MedInput[keyof MedInput]) => set(k, v as never)} />
      </>} reset={<ResetButton current={tvc} defaults={DEFAULT_TVC} blank={BLANK_TVC} onChange={onChange} />}
      status={empty ? { idle: true } : r ? { balance: adjustedMed(r).balance, warnings: r.warnings.length } : { error: (out as { error: string }).error }}>
        {empty ? <EmptyState what="thermocompressor, plant and salinity" onExample={() => onChange({ ...DEFAULT_TVC })} /> : !r ? <div className="st-error-card" role="alert"><h2>This design cannot be calculated</h2><p>{(out as { error: string }).error}</p></div> : (
          <MedResults r={adjustedMed(r)} name={name} slots={{
            ejector: { motive: r.motive, entrained: r.entrained, pMotive: r.pMotive, pSuction: r.pSuction, pDischarge: r.pDischarge, dischargeT: r.ejector.dischargeT, motiveT: satTemperature(r.pMotive) },
            actions: <div className="st-actions"><button type="button" className="st-btn" id="tvc-pdf" onClick={() => exportTvcPdf(r, name, scale)}>Export PDF report</button></div>,
            kpis: (
              <div className="st-kpis">
                <Kpi label="GOR" value={f(r.gor, 2)} sub={`${f(r.gorMed, 2)} without ejector`} />
                <Kpi label="Motive steam" value={f(r.motive * 3.6, 1)} unit="t/h" sub={`${f(r.motiveDuty / 1000, 2)} MW`} />
                <Kpi label="Entrainment ratio" value={f(r.ejector.entrainmentRatio, 2)} sub={`${f(r.entrained * 3.6, 1)} t/h entrained`} />
                <Kpi label="Specific energy" value={f(r.specificEnergy, 1)} unit="kWh/m³" />
                <Kpi label="Heat transfer area" value={f(r.totalArea / 1000, 2)} unit="×10³ m²" sub={`${f(r.specificArea, 2)} m² per m³/day`} />
                <Kpi label="Cooling seawater" value={f(r.condenser.cooling * 3.6, 0)} unit="t/h" sub={`feed ${f(r.med.feed * 3.6, 0)} t/h`} />
              </div>),
            warnings: r.warnings, extra: <Ejector r={r} />, scale: <ScalingCard points={r.med.effects.map(e => ({ label: `Effect ${e.i}`, tempC: e.tb, salinity: e.salinity }))} labels={r.med.effects.map(e => e.i)} xLabel="Effect" feedS={r.input.feedS} onResult={setScale} />, sens: <TvcSweep c={r.input} />,
          }} />
        )}
    </Workspace>
  );
}
