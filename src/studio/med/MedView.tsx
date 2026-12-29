'use client';
import { useMemo } from 'react';
import { exportMedPdf } from './report.ts';
import { DEFAULT_MED, MedError, solveMed, type FeedMode, type MedInput, type MedResult } from './model.ts';

const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

function Num({ label, unit, value, onChange, step = 'any', scale = 1, hint, optional }: { label: string; unit: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: string; scale?: number; hint?: string; optional?: boolean }) {
  const shown = value === undefined ? '' : Number((value * scale).toPrecision(8));
  return (
    <label className="st-field">{label}
      <span>
        <input type="number" inputMode="decimal" step={step} value={shown} placeholder={optional ? 'auto' : undefined}
          onChange={e => onChange(e.target.value === '' ? (optional ? undefined : NaN) : Number(e.target.value) / scale)} />
        <i>{unit}</i>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Kpi({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return <div className="st-kpi"><span>{label}</span><b>{value}{unit && <small> {unit}</small>}</b>{sub && <em>{sub}</em>}</div>;
}

function Profile({ r }: { r: MedResult }) {
  const W = 560, H = 230, L = 44, R = 12, T = 12, B = 34;
  const n = r.effects.length;
  const tc = [...r.effects.map(e => e.tc)], tb = r.effects.map(e => e.tb), tv = r.effects.map(e => e.tv);
  const all = [...tc, ...tb, ...tv, r.condenser.tc, r.input.seawaterT];
  const lo = Math.floor(Math.min(...all) / 5) * 5 - 5, hi = Math.ceil(Math.max(...all) / 5) * 5;
  const x = (i: number) => L + (n === 1 ? 0 : (i / (n)) * (W - L - R));
  const y = (t: number) => T + (1 - (t - lo) / (hi - lo)) * (H - T - B);
  const path = (v: number[]) => v.map((t, i) => `${i ? 'L' : 'M'}${x(i + 0.5).toFixed(1)},${y(t).toFixed(1)}`).join(' ');
  const ticks: number[] = []; for (let t = lo; t <= hi; t += 5) ticks.push(t);
  return (
    <figure className="st-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Temperature profile by effect">
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {r.effects.map((e, i) => <text key={e.i} x={x(i + 0.5)} y={H - 14} textAnchor="middle">{e.i}</text>)}
        <text x={(L + W - R) / 2} y={H - 1} textAnchor="middle" className="axis">Effect</text>
        <text x={12} y={(T + H - B) / 2} transform={`rotate(-90 12 ${(T + H - B) / 2})`} textAnchor="middle" className="axis">°C</text>
        <path d={path(tc)} className="l-tc" /><path d={path(tb)} className="l-tb" /><path d={path(tv)} className="l-tv" />
        {r.effects.map((e, i) => <g key={e.i}><circle cx={x(i + 0.5)} cy={y(e.tc)} r="3" className="l-tc" /><circle cx={x(i + 0.5)} cy={y(e.tb)} r="3" className="l-tb" /><circle cx={x(i + 0.5)} cy={y(e.tv)} r="3" className="l-tv" /></g>)}
      </svg>
      <figcaption><i className="sw tc" />Heating vapor condenses <i className="sw tb" />Brine boils <i className="sw tv" />Vapor leaves</figcaption>
    </figure>
  );
}

/** Schematic, not to scale: heating steam into effect 1, vapor cascade, brine cascade, final condenser and the feed split. */
function Diagram({ r }: { r: MedResult }) {
  const n = r.effects.length, bw = 74, gap = 14, left = 70, top = 70;
  const W = left + n * (bw + gap) + 250, H = 260;
  const cx = (i: number) => left + i * (bw + gap) + bw / 2;
  const condX = left + n * (bw + gap) + 20;
  return (
    <div className="st-diagram" tabIndex={0} aria-label="MED flow diagram">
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
        <path d={`M${condX + 30} ${top + 134} V${top + 94}`} className="pipe prod" markerEnd="url(#ah)" />
        <text x={condX + 30} y={top + 150} textAnchor="middle" className="lbl b">Distillate</text><text x={condX + 30} y={top + 164} textAnchor="middle" className="lbl mute">{f(r.distillate, 2)} kg/s</text>
        <path d={`M${cx(n - 1) + bw / 2} ${top + 86} H${condX + 130} V${top + 134}`} className="pipe brine" markerEnd="url(#ah)" />
        <text x={condX + 130} y={top + 150} textAnchor="middle" className="lbl b">Blowdown</text><text x={condX + 130} y={top + 164} textAnchor="middle" className="lbl mute">{f(r.blowdown, 1)} kg/s · {f(r.blowdownT, 0)} °C</text>
      </svg>
      <figcaption className="st-legend"><i className="sw steam" />Steam <i className="sw vapor" />Vapor <i className="sw brine" />Brine <i className="sw feed" />Feed <i className="sw sea" />Seawater</figcaption>
    </div>
  );
}

export function MedResults({ r, name }: { r: MedResult; name: string }) {
  const bal = r.balance;
  return (
    <>
      <div className="st-actions"><button type="button" className="st-btn" id="med-pdf" onClick={() => exportMedPdf(r, name)}>Export PDF report</button></div>
      <div className="st-kpis">
        <Kpi label="GOR" value={f(r.gor, 2)} sub={`PR ${f(r.performanceRatio, 2)}`} />
        <Kpi label="Steam" value={f(r.steam * 3.6, 1)} unit="t/h" sub={`${f(r.steamDuty / 1000, 2)} MW`} />
        <Kpi label="Specific energy" value={f(r.specificEnergy, 1)} unit="kWh/m³" />
        <Kpi label="Heat transfer area" value={f(r.totalArea / 1000, 2)} unit="×10³ m²" sub={`${f(r.specificArea, 2)} m² per m³/day`} />
        <Kpi label="Seawater feed" value={f(r.feed * 3.6, 0)} unit="t/h" sub={`Recovery ${f(r.recovery * 100, 0)} %`} />
        <Kpi label="Cooling seawater" value={f(r.cooling * 3.6, 0)} unit="t/h" sub={`reject ${f(r.coolingReject * 3.6, 0)} t/h`} />
      </div>
      {r.warnings.length > 0 && <ul className="st-warns" role="status">{r.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <section className="st-card"><h2>Flow diagram</h2><Diagram r={r} /></section>
      <section className="st-card"><h2>Temperature profile</h2><Profile r={r} /></section>
      <section className="st-card"><h2>Effects</h2>
        <div className="st-table"><table>
          <thead><tr><th>Effect</th><th>Vapor °C</th><th>Brine °C</th><th>BPE K</th><th>Heating °C</th><th>ΔT K</th><th>Feed kg/s</th><th>Brine out kg/s</th><th>Salinity g/kg</th><th>Vapor kg/s</th><th>Duty kW</th><th>U kW/m²K</th><th>Area m²</th></tr></thead>
          <tbody>{r.effects.map(e => <tr key={e.i}><td>{e.i}</td><td>{f(e.tv)}</td><td>{f(e.tb)}</td><td>{f(e.bpe, 2)}</td><td>{f(e.tc)}</td><td>{f(e.dt, 2)}</td><td>{f(e.feed, 2)}</td><td>{f(e.brineOut, 2)}</td><td>{f(e.salinity * 1000)}</td><td>{f(e.vapor, 3)}</td><td>{f(e.duty, 0)}</td><td>{f(e.u, 2)}</td><td>{f(e.area, 0)}</td></tr>)}
            <tr className="tot"><td colSpan={9}>Final condenser, {f(r.condenser.tc)} °C, LMTD {f(r.condenser.lmtd, 2)} K</td><td /><td>{f(r.condenser.duty, 0)}</td><td>{f(r.condenser.u, 2)}</td><td>{f(r.condenser.area, 0)}</td></tr>
          </tbody></table></div>
      </section>
      <section className="st-card"><h2>Plant balance</h2>
        <p className="st-note">Whole plant, including steam, cooling water, distillate and blowdown. A correct model closes to rounding error.</p>
        <div className="st-table"><table><tbody>
          <tr><td>Mass</td><td>{bal.mass.toExponential(1)} kg/s</td></tr>
          <tr><td>Salt</td><td>{bal.salt.toExponential(1)} kg/s</td></tr>
          <tr><td>Energy</td><td>{bal.energy.toExponential(1)} kW ({bal.energyPct.toExponential(1)} % of heat input)</td></tr>
        </tbody></table></div>
      </section>
    </>
  );
}

export default function MedView({ med, name, onChange, canEdit = true }: { med: MedInput; name: string; onChange: (m: MedInput) => void; canEdit?: boolean }) {
  const set = <K extends keyof MedInput>(k: K, v: MedInput[K]) => onChange({ ...med, [k]: v });
  const out = useMemo<{ r: MedResult } | { error: string }>(() => {
    try { return { r: solveMed(med) }; } catch (e) { if (e instanceof MedError || e instanceof RangeError) return { error: e.message }; throw e; }
  }, [med]);
  const n = (k: keyof MedInput, label: string, unit: string, extra: { scale?: number; hint?: string; step?: string } = {}) =>
    <Num label={label} unit={unit} value={med[k] as number} onChange={v => set(k, v as never)} {...extra} />;
  return (
    <div className="st-split">
      <fieldset className="st-inputs" disabled={!canEdit}>
        <section className="st-card">
          <h2>Plant</h2>
          {n('capacity', 'Distillate capacity', 'm³/day')}
          {n('effects', 'Number of effects', '', { step: '1' })}
          <label className="st-field">Feed arrangement
            <select value={med.feedMode} onChange={e => set('feedMode', e.target.value as FeedMode)}>
              <option value="parallel">Parallel feed</option><option value="forward">Forward feed</option>
            </select>
            <small>Parallel splits the feed over all effects; forward feeds the first effect only.</small>
          </label>
        </section>
        <section className="st-card">
          <h2>Temperatures</h2>
          {n('steamT', 'Heating steam', '°C')}
          {n('tbt', 'Top brine temperature', '°C')}
          {n('lastVaporT', 'Last effect vapor', '°C')}
          {n('seawaterT', 'Seawater inlet', '°C')}
          {n('coolingOutT', 'Cooling water outlet (= feed)', '°C')}
          {n('lineLoss', 'Loss between effects', 'K', { hint: 'Demister, duct and condensation losses.' })}
        </section>
        <section className="st-card">
          <h2>Salinity</h2>
          {n('feedS', 'Seawater salinity', 'g/kg', { scale: 1000 })}
          {n('blowdownS', 'Blowdown salinity limit', 'g/kg', { scale: 1000, hint: 'Sets the feed flow through the salt balance.' })}
        </section>
        <section className="st-card">
          <h2>Heat transfer coefficients</h2>
          <Num label="U, effects" unit="kW/m²K" value={med.uEffect} optional onChange={v => set('uEffect', v)} hint="Empty uses the El-Dessouky and Ettouney correlation." />
          <Num label="U, final condenser" unit="kW/m²K" value={med.uCondenser} optional onChange={v => set('uCondenser', v)} />
        </section>
        <button type="button" className="st-btn" onClick={() => onChange({ ...DEFAULT_MED })}>Reset to defaults</button>
      </fieldset>
      <div className="st-results">
        {'error' in out ? <div className="st-error-card" role="alert"><h2>This design cannot be calculated</h2><p>{out.error}</p></div> : <MedResults r={out.r} name={name} />}
      </div>
    </div>
  );
}
