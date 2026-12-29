'use client';
import { useEffect, useMemo, useState } from 'react';
import { FORMULA, mineralLabel, DEFAULT_SCALE_FEED, ION_KEYS, MINERALS, WATCH_BAND, boundaryAt, brucitVerdict, browserLoader, caSO4Verdict, checkAnalysis, runScaling, solubilityGrid, standardIons, type BoundaryGrid, type Carbonate, type FeedIons, type ScaleFeed, type ScalePoint, type ScaleRow } from './scaling.ts';
import type { ScaleReport } from './scaling-report.ts';
import { ScaleMap } from './ScaleMap.tsx';
import { AlertIcon, CheckIcon, Kpi, LineChart, Num, Sel, fmt } from './ui.tsx';

const ION_LABEL: Record<keyof FeedIons, string> = { Na: 'Sodium', K: 'Potassium', Mg: 'Magnesium', Ca: 'Calcium', Cl: 'Chloride', SO4: 'Sulfate' };

/** Scale-forming minerals along the brine path, computed with PHREEQC (Pitzer database) on request. */
export function ScalingCard({ points, feedS, xLabel = 'Point', labels, onResult }: { points: ScalePoint[]; feedS: number; xLabel?: string; labels?: (string | number)[]; onResult?: (r: ScaleReport | null) => void }) {
  const [custom, setCustom] = useState(false);
  const [ions, setIons] = useState<FeedIons>(() => standardIons(feedS));
  const [alk, setAlk] = useState<number>(DEFAULT_SCALE_FEED.alkalinity);
  const [pH, setPH] = useState<number>(DEFAULT_SCALE_FEED.pH);
  const [carbonate, setCarbonate] = useState<Carbonate>('closed');
  const [logP, setLogP] = useState<number>(DEFAULT_SCALE_FEED.logPCO2);
  const [limit, setLimit] = useState(0);
  const [state, setState] = useState<{ key: string; rows?: ScaleRow[]; grid?: BoundaryGrid; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const feed: ScaleFeed = useMemo(() => ({ salinity: feedS, alkalinity: alk, pH, carbonate, logPCO2: logP, ...(custom ? { ions } : {}) }), [feedS, alk, pH, carbonate, logP, custom, ions]);
  const key = useMemo(() => JSON.stringify([points.map(p => [p.tempC.toFixed(2), p.salinity.toFixed(5)]), feed, limit]), [points, feed, limit]);
  const stale = state !== null && state.key !== key;
  const analysis = custom && ION_KEYS.every(k => Number.isFinite(ions[k])) && Number.isFinite(alk) ? checkAnalysis(ions, alk) : null;

  const names = labels ?? points.map(p => p.label);
  const named = (i: number) => (typeof names[i] === 'number' ? `${xLabel.toLowerCase()} ${names[i]}` : String(names[i]).toLowerCase());
  const fresh = state?.rows && !stale ? state.rows : null;
  // The report gets the numbers only while they belong to the design on screen.
  useEffect(() => { onResult?.(fresh ? { rows: fresh, boundary: state?.grid, feed, xLabel, limit } : null); }, [fresh, state?.grid, feed, xLabel, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run() {
    setBusy(true);
    try { const [rows, grid] = await Promise.all([runScaling(points, feed, browserLoader), solubilityGrid(feed, browserLoader)]); setState({ key, rows, grid }); }
    catch (e) { setState({ key, error: (e as Error).message }); }
    finally { setBusy(false); }
  }
  const rows = state?.rows, grid = state?.grid;
  const v = rows && caSO4Verdict(rows, limit), bv = rows && brucitVerdict(rows);
  const where = v && rows ? named(rows.indexOf(v.row)) : '';
  const gap = (level: number) => { const t = v && grid ? boundaryAt(grid, v.row.salinity, level) : null; return t && v ? { deg: t.t - v.row.tempC, open: t.open } : null; };
  const toWatch = gap(limit - WATCH_BAND), toLimit = gap(limit);
  const margin = (g: { deg: number; open: boolean } | null) => (g ? `${g.open ? '> ' : ''}${fmt(Math.max(0, g.deg), 0)}` : 'n/a');
  const setIon = (k: keyof FeedIons, x: number | undefined) => setIons(o => ({ ...o, [k]: x ?? NaN }));
  return (
    <section className="st-card" id="scaling-card">
      <div className="st-card-head"><h2>Scale formation (PHREEQC)</h2>
        <button type="button" className="st-btn primary st-card-act" id="scaling-run" onClick={run} disabled={busy}>{busy ? 'Calculating…' : rows ? 'Recalculate' : 'Check scaling'}</button></div>
      <p className="st-note" style={{ marginTop: 0 }}>Saturation index SI = log₁₀(IAP/Ksp) of the minerals that foul seawater evaporators, at the brine temperature and salinity of each {xLabel.toLowerCase()}. The feed water is concentrated to that salinity and heated; activities follow the Pitzer model, which is built for concentrated brine.</p>
      <div className="st-sweep" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,260px))' }}>
        <Sel label="Feed water" value={custom ? 'custom' : 'standard'} onChange={v => { const c = v === 'custom'; if (c) setIons(standardIons(feedS)); setCustom(c); }} options={[['standard', 'Standard seawater'], ['custom', 'My water analysis']]}
          hint={custom ? 'Enter the lab analysis of the feed, mg per kg.' : 'Typical open-ocean ion ratios, scaled to the feed salinity.'} />
        <Num label="Feed alkalinity" unit="meq/kg" value={alk} onChange={x => setAlk(x ?? NaN)} hint="As HCO₃⁻. Seawater is typically 2.1 to 2.5." />
        <Num label="Feed pH at 25 °C" unit="pH" value={pH} step="0.1" onChange={x => setPH(x ?? NaN)} />
        <Sel label="Carbonate system" value={carbonate} onChange={v => setCarbonate(v as Carbonate)} options={[['closed', 'No CO₂ loss (closed)'], ['degassed', 'CO₂ lost to air level (degassed)']]}
          hint="Two end members. A real plant lies in between; degassed raises pH and tests magnesium hydroxide." />
        {carbonate === 'degassed' && <Num label="CO₂ pressure, log₁₀" unit="atm" value={logP} step="0.1" onChange={x => setLogP(x ?? NaN)} hint="Air is about −3.4." />}
        <Num label="Accepted calcium sulfate SI" unit="SI" value={limit} step="0.1" onChange={x => setLimit(x ?? NaN)} hint="0 = saturation. Raise only where an antiscalant supplier guarantees it." />
      </div>
      {custom && (
        <>
          <div className="st-sweep" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
            {ION_KEYS.map(k => <Num key={k} label={ION_LABEL[k]} unit="mg/kg" value={Number.isFinite(ions[k]) ? Number(ions[k].toPrecision(6)) : undefined} onChange={x => setIon(k, x)} />)}
          </div>
          {analysis && <p className={`st-note${Math.abs(analysis.balancePct) > 5 || Math.abs(analysis.sumGkg - feedS * 1000) > feedS * 100 ? ' st-warn-text' : ''}`} role="status">
            Charge balance {analysis.balancePct >= 0 ? '+' : ''}{fmt(analysis.balancePct, 1)} % (keep within ±5 %). Ions sum to {fmt(analysis.sumGkg, 1)} g/kg; the design's feed is {fmt(feedS * 1000, 1)} g/kg
            {Math.abs(analysis.sumGkg - feedS * 1000) > feedS * 100 ? ', more than 10 % apart. The analysis is scaled with the design salinity, so check that both describe the same water.' : '.'}</p>}
        </>
      )}
      {state?.error && <p className="st-error" role="alert">{state.error}</p>}
      {rows && v && bv && (
        <>
          {stale && <p className="st-banner warn" role="status"><AlertIcon /><span>The design or the inputs above changed. These results are out of date; press Recalculate.</span></p>}
          <p className={`st-banner ${v.status === 'ok' ? '' : 'warn'}`} role="status" id="scaling-verdict">
            {v.status === 'ok' ? <CheckIcon /> : <AlertIcon />}
            <span><b>{v.status === 'ok' ? 'Calcium sulfate stays below your limit' : v.status === 'watch' ? 'Calcium sulfate comes close to your limit' : 'Calcium sulfate is above your limit'}</b>{' '}
              Highest SI {fmt(v.si, 2)} in {mineralLabel(v.phase)} at {where}, {fmt(v.row.tempC, 0)} °C and {fmt(v.row.salinity * 1000, 1)} g/kg; the limit is SI {fmt(limit, 1)}.
              {v.status === 'ok' ? '' : v.status === 'watch' ? ' Within 0.3 of it, where hemihydrate (not in the database) can already form.' : ' Scale can form here without antiscalant, or the temperature or concentration must come down.'}</span>
          </p>
          {carbonate === 'degassed' && (
            <p className={`st-banner ${bv.status === 'ok' ? '' : 'warn'}`} role="status" id="scaling-alkaline">
              {bv.status === 'ok' ? <CheckIcon /> : <AlertIcon />}
              <span><b>{bv.status === 'risk' ? 'Magnesium hydroxide is supersaturated' : bv.status === 'watch' ? 'Magnesium hydroxide comes close to saturation' : 'Magnesium hydroxide stays undersaturated'}</b>{' '}
                Highest SI {fmt(bv.si, 2)} at {named(rows.indexOf(bv.row))} ({fmt(bv.row.tempC, 0)} °C, pH {fmt(bv.row.pH, 1)}) when the brine is degassed to the air level. This is the upper end; the real value depends on how much CO₂ your deaerator and vent system remove.</span>
            </p>
          )}
          {grid && (
            <div className="st-kpis st-margins">
              <Kpi label="Closest approach" value={fmt(v.si, 2)} unit="SI" sub={`${mineralLabel(v.phase)}, ${where}`} />
              <Kpi label="Margin to watch line" value={margin(toWatch)} unit="°C" sub={toWatch && toWatch.deg < 0 ? 'already inside the watch band' : `SI ${fmt(limit - WATCH_BAND, 1)}, at ${fmt(v.row.salinity * 1000, 0)} g/kg`} />
              <Kpi label="Margin to your limit" value={margin(toLimit)} unit="°C" sub={`SI ${fmt(limit, 1)}, same salinity`} />
              <Kpi label={carbonate === 'degassed' ? 'Mg(OH)₂, degassed' : 'Mg(OH)₂, closed'} value={fmt(bv.si, 2)} unit="SI" sub={bv.status === 'ok' ? 'undersaturated' : bv.status === 'watch' ? 'close to saturation' : 'supersaturated'} />
            </div>
          )}
          {grid && <ScaleMap grid={grid} rows={rows} names={names} xLabel={xLabel} limit={limit} />}
          {rows.length > 1 && <LineChart labels={names} xLabel={xLabel} unit="SI" digits={2} ref0 series={[
            { name: `Anhydrite ${FORMULA.Anhydrite}`, cls: 'l-p1', values: rows.map(r => r.si.Anhydrite), unit: 'SI', digits: 2 },
            { name: `Gypsum ${FORMULA.Gypsum}`, cls: 'l-p0', values: rows.map(r => r.si.Gypsum), unit: 'SI', digits: 2 },
            { name: `Calcite ${FORMULA.Calcite}`, cls: 'l-p3', values: rows.map(r => r.si.Calcite), unit: 'SI', digits: 2 },
            { name: 'Mg(OH)₂', cls: 'l-p2', values: rows.map(r => r.si.Brucite), unit: 'SI', digits: 2 },
          ]} every={Math.ceil(names.length / 12)} />}
          <div className="st-table"><table>
            <thead><tr><th>{xLabel}</th><th>Brine °C</th><th>g/kg</th><th>I mol/kg</th><th>pH</th>{MINERALS.map(m => <th key={m}>SI {m.toLowerCase()}<br /><small className="st-formula">{FORMULA[m]}</small></th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{names[i]}</td><td>{fmt(r.tempC, 1)}</td><td>{fmt(r.salinity * 1000, 1)}</td><td>{fmt(r.ionicStrength, 2)}</td><td>{fmt(r.pH, 2)}</td>{MINERALS.map(m => <td key={m}>{fmt(r.si[m], 2)}</td>)}</tr>)}</tbody>
          </table></div>
          <p className="st-note"><b>Phases.</b> Gypsum CaSO₄·2H₂O and anhydrite CaSO₄ form calcium sulfate scale; calcite and aragonite, both CaCO₃, form carbonate scale; brucite Mg(OH)₂ is the alkaline magnesium scale.</p>
          <p className="st-note"><b>What this does not tell you.</b> Whether scale actually forms and how fast: kinetics and tube-wall temperature (hotter than the brine) are not modelled, and antiscalant only enters through the accepted SI you set. Calcite and aragonite are supersaturated in seawater even at 25 °C and are controlled by CO₂ release, pH and acid or antiscalant dosing, so they do not set a verdict. The calcium sulfate hemihydrate that forms first in practice, silica and other minor scales are not covered. The Pitzer parameters are fitted to 200 °C, but for hot, concentrated brine they rest mainly on single-salt data, and no comparison with plant data has been made.</p>
        </>
      )}
    </section>
  );
}
