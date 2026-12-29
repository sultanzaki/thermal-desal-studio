/** Scale-forming minerals along the brine path, from PHREEQC (WebAssembly build, phreeqc.dat).
 *
 *  Method: for every point (brine temperature, brine salinity) a standard-seawater composition is scaled to that salinity,
 *  taken as a closed carbonate system at 25 °C (feed pH and alkalinity), then heated to the point's temperature. PHREEQC
 *  returns the saturation index SI = log10(IAP / Ksp) of each mineral. SI < 0 is undersaturated, SI > 0 supersaturated.
 *  It is a thermodynamic screen: it says whether a mineral CAN form, not how fast, and it does not model antiscalant. */

/** Typical standard seawater, mg per kg of solution at 35.17 g/kg (IAPSO-type composition; ±0.5 %). */
export const SEAWATER_REF = { Na: 10783.7, Mg: 1283.7, Ca: 411.9, K: 399.1, Sr: 7.9, Cl: 19352.4, SO4: 2712.3, salinity: 0.03517 } as const;

export interface ScalePoint { label: string; tempC: number; /** kg salt per kg solution */ salinity: number }
export interface ScaleFeed { /** kg/kg */ salinity: number; /** meq/kg at the feed salinity */ alkalinity: number; /** pH measured at 25 °C */ pH: number }
export const DEFAULT_SCALE_FEED: Omit<ScaleFeed, 'salinity'> = { alkalinity: 2.3, pH: 8.1 };

export const MINERALS = ['Gypsum', 'Anhydrite', 'Calcite', 'Aragonite'] as const;
export type Mineral = typeof MINERALS[number];
export interface ScaleRow extends ScalePoint { ionicStrength: number; pH: number; si: Record<Mineral, number> }

const finite = (v: number, name: string) => { if (!Number.isFinite(v)) throw new Error(`${name} must be a number.`); return v; };

export function validateScale(points: ScalePoint[], feed: ScaleFeed, maxPoints = 40): void {
  if (!points.length || points.length > maxPoints) throw new Error(`Between 1 and ${maxPoints} points can be checked at once.`);
  finite(feed.salinity, 'Feed salinity'); finite(feed.alkalinity, 'Alkalinity'); finite(feed.pH, 'pH');
  if (feed.salinity < 0.005 || feed.salinity > 0.08) throw new Error('Feed salinity must be between 5 and 80 g/kg.');
  if (feed.alkalinity <= 0 || feed.alkalinity > 10) throw new Error('Alkalinity must be above 0 and at most 10 meq/kg.');
  if (feed.pH < 6 || feed.pH > 9.5) throw new Error('pH must be between 6 and 9.5.');
  for (const p of points) {
    if (finite(p.tempC, 'Temperature') < 5 || p.tempC > 130) throw new Error('Temperature must be between 5 and 130 °C.');
    if (finite(p.salinity, 'Salinity') < 0.005 || p.salinity > 0.14) throw new Error('Salinity must be between 5 and 140 g/kg.');
  }
}

/** PHREEQC input. Every interpolated value is a validated finite number, never user text. */
export function buildScaleInput(points: ScalePoint[], feed: ScaleFeed, maxPoints = 40): string {
  validateScale(points, feed, maxPoints);
  const r = SEAWATER_REF, n = (v: number) => Number(v.toPrecision(7));
  return points.map((p, i) => {
    const k = p.salinity / r.salinity;           // ion proportions of seawater are kept, only the total changes
    const alk = feed.alkalinity * (p.salinity / feed.salinity);
    return `SOLUTION ${i + 1}
 temp 25
 pH ${feed.pH}
 units mg/kgs
 Na ${n(r.Na * k)}
 Mg ${n(r.Mg * k)}
 Ca ${n(r.Ca * k)}
 K ${n(r.K * k)}
 Sr ${n(r.Sr * k)}
 Cl ${n(r.Cl * k)}
 S(6) ${n(r.SO4 * k)} as SO4
 Alkalinity ${n(alk)} meq/kgs
REACTION_TEMPERATURE ${i + 1}
 ${n(p.tempC)}
USE solution ${i + 1}
USE reaction_temperature ${i + 1}
SELECTED_OUTPUT ${i + 1}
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

/** Each simulation returns the unheated solution and then the heated one; only the heated one is kept. */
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
  const db = await mod.loadDefaultDatabase(`${BASE}/dist/database/phreeqc.dat`);
  return (await mod.default.create(db)) as Phreeqc;
})().catch(e => { cached = null; throw e; }));

export type ScaleStatus = 'ok' | 'watch' | 'risk';
/** Calcium sulfate is what limits the temperature and concentration of a seawater evaporator, so it sets the verdict.
 *  Hemihydrate, which forms first in practice, is not in the database; "watch" (SI > -0.3) leaves room for it. */
export function caSO4Verdict(rows: ScaleRow[]): { status: ScaleStatus; si: number; row: ScaleRow; phase: 'Gypsum' | 'Anhydrite' } {
  let best = { si: -Infinity, row: rows[0], phase: 'Anhydrite' as 'Gypsum' | 'Anhydrite' };
  for (const row of rows) for (const phase of ['Gypsum', 'Anhydrite'] as const) if (row.si[phase] > best.si) best = { si: row.si[phase], row, phase };
  return { ...best, status: best.si >= 0 ? 'risk' : best.si >= -0.3 ? 'watch' : 'ok' };
}

/** Calcium sulfate solubility boundary on the temperature-salinity plane: for each salinity, the lowest temperature at which
 *  the worst of gypsum and anhydrite reaches SI = 0 (saturation) and SI = WATCH_SI (close to it). `null` = not reached up to the top of the grid. */
export const WATCH_SI = -0.3;
export const MAP_TEMPS = [30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130];
export const MAP_SALINITIES = [0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12];
export interface BoundaryPoint { salinity: number; t0: number | null; tWatch: number | null }

function firstCrossing(temps: number[], v: number[], level: number): number | null {
  if (v[0] >= level) return temps[0];
  for (let i = 1; i < temps.length; i++) if (v[i] >= level) return temps[i - 1] + (temps[i] - temps[i - 1]) * (level - v[i - 1]) / (v[i] - v[i - 1]);
  return null;
}

export async function solubilityBoundary(feed: ScaleFeed, load: Loader, salinities = MAP_SALINITIES, temps = MAP_TEMPS): Promise<BoundaryPoint[]> {
  const pts = salinities.flatMap(salinity => temps.map(tempC => ({ label: '', tempC, salinity })));
  const rows = await runScaling(pts, feed, load, pts.length);
  return salinities.map((salinity, i) => {
    const v = rows.slice(i * temps.length, (i + 1) * temps.length).map(r => Math.max(r.si.Gypsum, r.si.Anhydrite));
    return { salinity, t0: firstCrossing(temps, v, 0), tWatch: firstCrossing(temps, v, WATCH_SI) };
  });
}

/** Boundary temperature at an arbitrary salinity, interpolated along the grid. `open` means the curve leaves the grid at the top
 *  there, so the value is only a lower bound. null = salinity outside the grid. */
export function boundaryAt(b: BoundaryPoint[], salinity: number, key: 't0' | 'tWatch'): { t: number; open: boolean } | null {
  const top = MAP_TEMPS[MAP_TEMPS.length - 1];
  for (let i = 1; i < b.length; i++) {
    if (salinity > b[i].salinity) continue;
    const a = b[i - 1][key], c = b[i][key];
    return { t: (a ?? top) + ((c ?? top) - (a ?? top)) * (salinity - b[i - 1].salinity) / (b[i].salinity - b[i - 1].salinity), open: a === null || c === null };
  }
  return null;
}
