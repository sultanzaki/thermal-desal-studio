'use client';
import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_SCALE_FEED, MINERALS, WATCH_SI, boundaryAt, browserLoader, caSO4Verdict, runScaling, solubilityBoundary, type BoundaryPoint, type ScaleFeed, type ScalePoint, type ScaleRow } from './scaling.ts';
import type { ScaleReport } from './scaling-report.ts';
import { ScaleMap } from './ScaleMap.tsx';
import { AlertIcon, CheckIcon, Kpi, LineChart, Num, fmt } from './ui.tsx';

/** Scale-forming minerals along the brine path, computed with PHREEQC on request. */
export function ScalingCard({ points, feedS, xLabel = 'Point', labels, onResult }: { points: ScalePoint[]; feedS: number; xLabel?: string; labels?: (string | number)[]; onResult?: (r: ScaleReport | null) => void }) {
  const [alk, setAlk] = useState<number>(DEFAULT_SCALE_FEED.alkalinity);
  const [pH, setPH] = useState<number>(DEFAULT_SCALE_FEED.pH);
  const [state, setState] = useState<{ key: string; rows?: ScaleRow[]; boundary?: BoundaryPoint[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const feed: ScaleFeed = useMemo(() => ({ salinity: feedS, alkalinity: alk, pH }), [feedS, alk, pH]);
  const key = useMemo(() => JSON.stringify([points.map(p => [p.tempC.toFixed(2), p.salinity.toFixed(5)]), feed]), [points, feed]);
  const stale = state !== null && state.key !== key;

  const names = labels ?? points.map(p => p.label);
  const named = (i: number) => (typeof names[i] === 'number' ? `${xLabel.toLowerCase()} ${names[i]}` : String(names[i]).toLowerCase());
  const fresh = state?.rows && !stale ? state.rows : null;
  // The report gets the numbers only while they belong to the design on screen.
  useEffect(() => { onResult?.(fresh ? { rows: fresh, boundary: state?.boundary, feed, xLabel } : null); }, [fresh, state?.boundary, feed, xLabel]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run() {
    setBusy(true);
    try { const [rows, boundary] = await Promise.all([runScaling(points, feed, browserLoader), solubilityBoundary(feed, browserLoader)]); setState({ key, rows, boundary }); }
    catch (e) { setState({ key, error: (e as Error).message }); }
    finally { setBusy(false); }
  }
  const rows = state?.rows;
  const v = rows && caSO4Verdict(rows);
  const where = v && rows ? named(rows.indexOf(v.row)) : '';
  const boundary = state?.boundary;
  // Headroom at the point closest to scaling: degrees of temperature (at that salinity) before the watch line and the saturation line.
  const gap = (key: 't0' | 'tWatch') => { const t = v && boundary ? boundaryAt(boundary, v.row.salinity, key) : null; return t && v ? { deg: t.t - v.row.tempC, open: t.open } : null; };
  const head = v && boundary ? { toWatch: gap('tWatch'), toSat: gap('t0') } : null;
  const margin = (g: { deg: number; open: boolean } | null) => (g ? `${g.open ? '> ' : ''}${fmt(Math.max(0, g.deg), 0)}` : 'n/a');
  return (
    <section className="st-card" id="scaling-card">
      <div className="st-card-head"><h2>Scale formation (PHREEQC)</h2>
        <button type="button" className="st-btn primary st-card-act" id="scaling-run" onClick={run} disabled={busy}>{busy ? 'Calculating…' : rows ? 'Recalculate' : 'Check scaling'}</button></div>
      <p className="st-note" style={{ marginTop: 0 }}>Saturation index SI = log₁₀(IAP/Ksp) of the minerals that foul seawater evaporators, at the brine temperature and salinity of each {xLabel.toLowerCase()}. Standard seawater composition is concentrated to that salinity, with the carbonate system kept closed (no CO₂ loss).</p>
      <div className="st-sweep" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(220px,280px))' }}>
        <Num label="Feed alkalinity" unit="meq/kg" value={alk} onChange={x => setAlk(x ?? NaN)} hint="Seawater is typically 2.1 to 2.5." />
        <Num label="Feed pH at 25 °C" unit="pH" value={pH} step="0.1" onChange={x => setPH(x ?? NaN)} />
      </div>
      {state?.error && <p className="st-error" role="alert">{state.error}</p>}
      {rows && v && (
        <>
          {stale && <p className="st-banner warn" role="status"><AlertIcon /><span>The design or the inputs above changed. These results are out of date; press Recalculate.</span></p>}
          <p className={`st-banner ${v.status === 'ok' ? '' : 'warn'}`} role="status" id="scaling-verdict">
            {v.status === 'ok' ? <CheckIcon /> : <AlertIcon />}
            <span><b>{v.status === 'ok' ? 'Calcium sulfate stays undersaturated' : v.status === 'watch' ? 'Calcium sulfate comes close to saturation' : 'Calcium sulfate is supersaturated'}</b>{' '}
              Highest SI {fmt(v.si, 2)} ({v.phase.toLowerCase()}) at {where}, {fmt(v.row.tempC, 0)} °C and {fmt(v.row.salinity * 1000, 1)} g/kg.
              {v.status === 'ok' ? '' : v.status === 'watch' ? ' Within 0.3 of saturation, where hemihydrate (not in the database) can already form.' : ' Scale can form here without antiscalant, or the temperature or concentration must come down.'}</span>
          </p>
          {head && (
            <div className="st-kpis st-margins">
              <Kpi label="Closest approach" value={fmt(v!.si, 2)} unit="SI" sub={`${v!.phase.toLowerCase()}, ${where}`} />
              <Kpi label="Margin to watch line" value={margin(head.toWatch)} unit="°C" sub={head.toWatch && head.toWatch.deg < 0 ? 'already inside the watch band' : `SI ${WATCH_SI}, at ${fmt(v!.row.salinity * 1000, 0)} g/kg`} />
              <Kpi label="Margin to saturation" value={margin(head.toSat)} unit="°C" sub="SI = 0, at the same salinity" />
            </div>
          )}
          {boundary && <ScaleMap boundary={boundary} rows={rows} names={names} xLabel={xLabel} />}
          {rows.length > 1 && <LineChart labels={names} xLabel={xLabel} unit="SI" digits={2} ref0 series={[
            { name: 'Anhydrite', cls: 'l-p1', values: rows.map(r => r.si.Anhydrite), unit: 'SI', digits: 2 },
            { name: 'Gypsum', cls: 'l-p0', values: rows.map(r => r.si.Gypsum), unit: 'SI', digits: 2 },
            { name: 'Calcite', cls: 'l-p3', values: rows.map(r => r.si.Calcite), unit: 'SI', digits: 2 },
          ]} every={Math.ceil(names.length / 12)} />}
          <div className="st-table"><table>
            <thead><tr><th>{xLabel}</th><th>Brine °C</th><th>g/kg</th><th>I mol/kg</th><th>pH</th>{MINERALS.map(m => <th key={m}>SI {m.toLowerCase()}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{names[i]}</td><td>{fmt(r.tempC, 1)}</td><td>{fmt(r.salinity * 1000, 1)}</td><td>{fmt(r.ionicStrength, 2)}</td><td>{fmt(r.pH, 2)}</td>{MINERALS.map(m => <td key={m}>{fmt(r.si[m], 2)}</td>)}</tr>)}</tbody>
          </table></div>
          {Math.max(...rows.map(r => r.ionicStrength)) > 1 && <p className="st-note">Ionic strength above 1 mol/kg: the activity model of phreeqc.dat (extended Debye-Hückel) is at the edge of its range. Read the numbers as indicative.</p>}
          <p className="st-note"><b>What this does not tell you.</b> Whether scale actually forms and how fast: kinetics, antiscalant dosing and tube-wall temperature (hotter than the brine) are not modelled. Calcite and aragonite are supersaturated in seawater even at 25 °C and are controlled by CO₂ release and pH, so their SI is shown for information and does not set the verdict. Magnesium hydroxide, silica and the calcium sulfate hemihydrate are not covered. Composition is standard seawater scaled by salinity, not your analysis.</p>
        </>
      )}
    </section>
  );
}
