/** Scale-forming minerals along the brine path, from PHREEQC (WebAssembly build) with the Pitzer database.
 *
 *  Method: for every point (brine temperature, brine salinity) the feed water analysis is concentrated to that salinity
 *  (all ions scale together, nothing precipitates on the way), set up as a carbonate system at 25 °C (feed pH and alkalinity)
 *  and heated to the point's temperature. PHREEQC returns the saturation index SI = log10(IAP / Ksp) of each mineral.
 *  SI < 0 is undersaturated, SI > 0 supersaturated. It is a thermodynamic screen: it says whether a mineral CAN form,
 *  not how fast, and antiscalant is only represented by the allowed-SI limit the user sets. */

/** Typical standard seawater, mg per kg of solution at 35.17 g/kg (IAPSO-type composition; ±0.5 %). */
export const SEAWATER_REF = { Na: 10783.7, Mg: 1283.7, Ca: 411.9, K: 399.1, Cl: 19352.4, SO4: 2712.3, salinity: 0.03517 } as const;

export interface FeedIons { Na: number; Mg: number; Ca: number; K: number; Cl: number; SO4: number }
export const ION_KEYS = ['Na', 'K', 'Mg', 'Ca', 'Cl', 'SO4'] as const;
export const ION_MASS = { Na: 22.99, K: 39.098, Mg: 12.1525, Ca: 20.039, Cl: 35.45, SO4: 48.03 } as const; // g per equivalent

export type Carbonate = 'closed' | 'degassed';
export interface ScalePoint { label: string; tempC: number; /** kg salt per kg solution */ salinity: number }
export interface ScaleFeed {
  /** kg/kg of the design's feed */ salinity: number; /** meq/kg at the feed salinity */ alkalinity: number; /** pH measured at 25 °C */ pH: number;
  /** mg/kg of the feed; standard seawater scaled to the feed salinity when absent */ ions?: FeedIons;
  /** closed: no CO2 leaves. degassed: CO2 follows air (log10 atm = logPCO2) at every point. Plants lie in between. */ carbonate?: Carbonate; logPCO2?: number;
}
export const DEFAULT_SCALE_FEED = { alkalinity: 2.3, pH: 8.1, carbonate: 'closed' as Carbonate, logPCO2: -3.4 };
export const DATABASE = 'pitzer.dat';

export const MINERALS = ['Gypsum', 'Anhydrite', 'Calcite', 'Aragonite', 'Brucite'] as const;
export type Mineral = typeof MINERALS[number];
/** Chemical formula of each phase, for labels. */
export const FORMULA: Record<Mineral, string> = { Gypsum: 'CaSO\u2084\u00b72H\u2082O', Anhydrite: 'CaSO\u2084', Calcite: 'CaCO\u2083', Aragonite: 'CaCO\u2083', Brucite: 'Mg(OH)\u2082' };
/** Name with formula, e.g. "anhydrite (CaSO₄)". */
export const mineralLabel = (m: Mineral) => `${m.toLowerCase()} (${FORMULA[m]})`;
export interface ScaleRow extends ScalePoint { ionicStrength: number; pH: number; si: Record<Mineral, number> }

export const standardIons = (salinity: number): FeedIons => {
  const k = salinity / SEAWATER_REF.salinity;
  return { Na: SEAWATER_REF.Na * k, Mg: SEAWATER_REF.Mg * k, Ca: SEAWATER_REF.Ca * k, K: SEAWATER_REF.K * k, Cl: SEAWATER_REF.Cl * k, SO4: SEAWATER_REF.SO4 * k };
};

/** Electroneutrality of an analysis: percent difference between cations and anions (alkalinity counted as an anion), and the sum of the ions. */
export function checkAnalysis(ions: FeedIons, alkalinity: number): { balancePct: number; sumGkg: number } {
  const cat = ions.Na / ION_MASS.Na + ions.K / ION_MASS.K + ions.Mg / ION_MASS.Mg + ions.Ca / ION_MASS.Ca;
  const an = ions.Cl / ION_MASS.Cl + ions.SO4 / ION_MASS.SO4 + alkalinity;
  return { balancePct: (cat + an) > 0 ? (cat - an) / (cat + an) * 100 : NaN, sumGkg: ION_KEYS.reduce((s, k) => s + ions[k], 0) / 1000 };
}

const finite = (v: number, name: string) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${name} must be a number.`); return v; };

export function validateScale(points: ScalePoint[], feed: ScaleFeed, maxPoints = 40): void {
  if (!points.length || points.length > maxPoints) throw new Error(`Between 1 and ${maxPoints} points can be checked at once.`);
  finite(feed.salinity, 'Feed salinity'); finite(feed.alkalinity, 'Alkalinity'); finite(feed.pH, 'pH');
  if (feed.salinity < 0.005 || feed.salinity > 0.08) throw new Error('Feed salinity must be between 5 and 80 g/kg.');
  if (feed.alkalinity <= 0 || feed.alkalinity > 10) throw new Error('Alkalinity must be above 0 and at most 10 meq/kg.');
  if (feed.pH < 6 || feed.pH > 9.5) throw new Error('pH must be between 6 and 9.5.');
  if (feed.carbonate && feed.carbonate !== 'closed' && feed.carbonate !== 'degassed') throw new Error('Unknown carbonate scenario.');
  if (feed.logPCO2 !== undefined && (finite(feed.logPCO2, 'CO₂ pressure') < -6 || feed.logPCO2 > -1)) throw new Error('log10 of the CO₂ pressure must be between -6 and -1 (atm).');
  if (feed.ions) {
    for (const k of ION_KEYS) if (finite(feed.ions[k], k) <= 0 || feed.ions[k] > 60000) throw new Error(`${k} must be above 0 and at most 60 000 mg/kg.`);
    const c = checkAnalysis(feed.ions, feed.alkalinity);
    if (!(Math.abs(c.balancePct) <= 10)) throw new Error(`The analysis is out of charge balance by ${c.balancePct.toFixed(1)} %. Check the ion values and the alkalinity.`);
  }
  for (const p of points) {
    if (finite(p.tempC, 'Temperature') < 5 || p.tempC > 130) throw new Error('Temperature must be between 5 and 130 °C.');
    if (finite(p.salinity, 'Salinity') < 0.005 || p.salinity > 0.14) throw new Error('Salinity must be between 5 and 140 g/kg.');
  }
}

/** PHREEQC input. Every interpolated value is a validated finite number, never user text. */
export function buildScaleInput(points: ScalePoint[], feed: ScaleFeed, maxPoints = 40): string {
  validateScale(points, feed, maxPoints);
  const ions = feed.ions ?? standardIons(feed.salinity), n = (v: number) => Number(v.toPrecision(7));
  const degassed = feed.carbonate === 'degassed', logP = feed.logPCO2 ?? DEFAULT_SCALE_FEED.logPCO2;
  return points.map((p, i) => {
    const k = p.salinity / feed.salinity;          // all ions scale together, only the total changes
    return `SOLUTION ${i + 1}
 temp 25
 pH ${feed.pH}
 units mg/kgs
 Na ${n(ions.Na * k)}
 Mg ${n(ions.Mg * k)}
 Ca ${n(ions.Ca * k)}
 K ${n(ions.K * k)}
 Cl ${n(ions.Cl * k)}
 S(6) ${n(ions.SO4 * k)} as SO4
 Alkalinity ${n(feed.alkalinity * k)} meq/kgs
REACTION_TEMPERATURE ${i + 1}
 ${n(p.tempC)}
${degassed ? `EQUILIBRIUM_PHASES ${i + 1}\n CO2(g) ${n(logP)} 10\n` : ''}USE solution ${i + 1}
USE reaction_temperature ${i + 1}
${degassed ? `USE equilibrium_phases ${i + 1}\n` : ''}SELECTED_OUTPUT ${i + 1}
 -reset false
 -temperature true
 -pH true
 -ionic_strength true
 -saturation_indices ${MINERALS.join(' ')}
END
`;
  }).join('');
}

type Row = Record<string, number | string>;
export interface Phreeqc { run(input: string): Row[] }
export type Loader = () => Promise<Phreeqc>;

/** Each simulation returns the unheated solution and then the heated one; only the last of each pair is kept. */
export function parseScaleRows(rows: Row[], points: ScalePoint[]): ScaleRow[] {
  if (rows.length !== points.length * 2) throw new Error('PHREEQC returned an unexpected number of results.');
  return points.map((p, i) => {
    const r = rows[2 * i + 1];
    const t = Number(r.temp);
    if (!Number.isFinite(t) || Math.abs(t - p.tempC) > 0.01) throw new Error('PHREEQC did not reach the requested temperature.');
    const si = {} as Record<Mineral, number>;
    for (const m of MINERALS) { const v = Number(r[`si_${m}`]); if (!Number.isFinite(v) || v < -900) throw new Error(`PHREEQC gave no saturation index for ${m}.`); si[m] = v; }
    const mu = Number(r.mu), pH = Number(r.pH);
    if (!Number.isFinite(mu) || !Number.isFinite(pH)) throw new Error('PHREEQC gave an incomplete result.');
    return { ...p, ionicStrength: mu, pH, si };
  });
}

export async function runScaling(points: ScalePoint[], feed: ScaleFeed, load: Loader, maxPoints = 40): Promise<ScaleRow[]> {
  const input = buildScaleInput(points, feed, maxPoints);
  const phreeqc = await load();
  return parseScaleRows(phreeqc.run(input), points);
}

/** Loads PHREEQC only when asked, so the 1.5 MB WebAssembly never weighs on the page load. */
export const BASE = '/vendor/phreeqc';
let cached: Promise<Phreeqc> | null = null;
export const browserLoader: Loader = () => (cached ??= (async () => {
  const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${BASE}/src/index.js`);
  const db = await mod.loadDefaultDatabase(`${BASE}/dist/database/${DATABASE}`);
  return (await mod.default.create(db)) as Phreeqc;
})().catch(e => { cached = null; throw e; }));

export type ScaleStatus = 'ok' | 'watch' | 'risk';
export const WATCH_BAND = 0.3;
const status = (si: number, limit: number): ScaleStatus => (si >= limit ? 'risk' : si >= limit - WATCH_BAND ? 'watch' : 'ok');
/** Calcium sulfate is what limits the temperature and concentration of a seawater evaporator, so it sets the main verdict.
 *  `limit` is the SI the user accepts (0 = saturation; higher only where an antiscalant is guaranteed to hold it).
 *  Hemihydrate, which forms first in practice, is not in the database; the watch band below the limit leaves room for it. */
export function caSO4Verdict(rows: ScaleRow[], limit = 0): { status: ScaleStatus; si: number; row: ScaleRow; phase: 'Gypsum' | 'Anhydrite' } {
  let best = { si: -Infinity, row: rows[0], phase: 'Anhydrite' as 'Gypsum' | 'Anhydrite' };
  for (const row of rows) for (const phase of ['Gypsum', 'Anhydrite'] as const) if (row.si[phase] > best.si) best = { si: row.si[phase], row, phase };
  return { ...best, status: status(best.si, limit) };
}
/** Magnesium hydroxide: the alkaline scale that appears when CO2 leaves and the pH rises. Meaningful mainly for the degassed scenario. */
export function brucitVerdict(rows: ScaleRow[]): { status: ScaleStatus; si: number; row: ScaleRow } {
  const row = rows.reduce((a, r) => (r.si.Brucite > a.si.Brucite ? r : a), rows[0]);
  return { status: status(row.si.Brucite, 0), si: row.si.Brucite, row };
}

/** Calcium sulfate solubility on the temperature-salinity plane. The grid keeps the worst of gypsum and anhydrite at each node,
 *  so the boundary can be drawn for any SI level. */
export const MAP_TEMPS = [30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130];
export const MAP_SALINITIES = [0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12];
export interface BoundaryGrid { salinities: number[]; temps: number[]; /** [salinity][temperature] */ si: number[][] }

function firstCrossing(temps: number[], v: number[], level: number): number | null {
  if (v[0] >= level) return temps[0];
  for (let i = 1; i < temps.length; i++) if (v[i] >= level) return temps[i - 1] + (temps[i] - temps[i - 1]) * (level - v[i - 1]) / (v[i] - v[i - 1]);
  return null;
}

export async function solubilityGrid(feed: ScaleFeed, load: Loader, salinities = MAP_SALINITIES, temps = MAP_TEMPS): Promise<BoundaryGrid> {
  const pts = salinities.flatMap(salinity => temps.map(tempC => ({ label: '', tempC, salinity })));
  const rows = await runScaling(pts, { ...feed, carbonate: 'closed' }, load, pts.length);
  return { salinities, temps, si: salinities.map((_, i) => rows.slice(i * temps.length, (i + 1) * temps.length).map(r => Math.max(r.si.Gypsum, r.si.Anhydrite))) };
}

/** Temperature at which calcium sulfate reaches SI = `level`, at an arbitrary salinity (linear between grid salinities).
 *  `open` means the boundary leaves the grid at the top there, so the value is only a lower bound. null = salinity outside the grid. */
export function boundaryAt(g: BoundaryGrid, salinity: number, level: number): { t: number; open: boolean } | null {
  const top = g.temps[g.temps.length - 1];
  for (let i = 1; i < g.salinities.length; i++) {
    if (salinity > g.salinities[i]) continue;
    const a = firstCrossing(g.temps, g.si[i - 1], level), c = firstCrossing(g.temps, g.si[i], level);
    return { t: (a ?? top) + ((c ?? top) - (a ?? top)) * (salinity - g.salinities[i - 1]) / (g.salinities[i] - g.salinities[i - 1]), open: a === null || c === null };
  }
  return null;
}
