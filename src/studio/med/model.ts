/** MED (multi-effect distillation) design model.
 *
 *  Design problem: for a required distillate capacity, find the heating steam flow, the feed and cooling flows and the
 *  heat transfer area of every effect and of the final condenser.
 *
 *  Model (after El-Dessouky and Ettouney, 2002, ch. 6, with a fixed temperature profile):
 *   - Vapor temperatures fall in equal steps from the first effect to the last. Brine in effect i boils at Tv_i + BPE(Tv_i, S_i).
 *   - Each effect has mass, salt and energy balances. Vapor from effect i condenses in effect i+1 (the last one in the final
 *     condenser) after losing `lineLoss` K in the demister and duct. Distillate cascades through flash boxes.
 *   - Feed is either split equally over all effects (parallel feed) or fed to the first effect only (forward feed). Brine
 *     always cascades to the next effect and flashes there.
 *   - Feed is the cooling seawater leaving the final condenser; there are no feed pre-heaters, and non-condensable gases,
 *     entrainment and pumping power are not modelled.
 *  Units: kg/s, °C, kW, kg/kg, m². */
import {
  area, bpe, closure, enthalpy, gor, liquidEnthalpy, lmtd, performanceRatio, S_MAX, specificThermalEnergy, vaporEnthalpy, type Brine,
} from '../thermo/index.ts';

export type FeedMode = 'parallel' | 'forward';

export interface MedInput {
  /** Distillate capacity, m³/day. */
  capacity: number;
  effects: number;
  feedMode: FeedMode;
  /** Heating steam saturation temperature, °C. */
  steamT: number;
  /** Top brine temperature (brine in effect 1), °C. */
  tbt: number;
  /** Vapor temperature leaving the last effect, °C. */
  lastVaporT: number;
  seawaterT: number;
  /** Cooling seawater temperature leaving the final condenser; this is also the feed temperature, °C. */
  coolingOutT: number;
  /** Seawater salinity, kg/kg. */
  feedS: number;
  /** Blowdown (last effect brine) salinity, kg/kg. */
  blowdownS: number;
  /** Temperature lost between a vapor leaving an effect and condensing in the next, K. */
  lineLoss: number;
  /** Overall coefficients, kW/(m²·K). Omit to use the El-Dessouky and Ettouney correlations. */
  uEffect?: number;
  uCondenser?: number;
}

export const DEFAULT_MED: MedInput = {
  capacity: 5000, effects: 6, feedMode: 'parallel', steamT: 66, tbt: 63, lastVaporT: 40, seawaterT: 28, coolingOutT: 35,
  feedS: 0.04, blowdownS: 0.065, lineLoss: 0.4,
};

export interface EffectResult {
  i: number;
  /** Vapor temperature leaving the effect, °C. */
  tv: number;
  /** Brine temperature, °C. */
  tb: number;
  /** Temperature at which the heating vapor condenses, °C. */
  tc: number;
  bpe: number;
  /** Driving force tc − tb, K. */
  dt: number;
  feed: number;
  brineIn: number;
  brineOut: number;
  salinity: number;
  /** Vapor boiled off, kg/s. */
  vapor: number;
  /** Vapor from flashing the distillate in the box of this effect, kg/s. */
  boxFlash: number;
  duty: number;
  u: number;
  area: number;
}

export interface MedResult {
  input: MedInput;
  effects: EffectResult[];
  distillate: number;       // kg/s
  steam: number;            // kg/s
  steamDuty: number;        // kW
  feed: number;
  blowdown: number;
  blowdownT: number;
  cooling: number;          // kg/s taken from the sea
  coolingReject: number;
  condenser: { duty: number; tc: number; lmtd: number; u: number; area: number };
  gor: number;
  performanceRatio: number;
  specificEnergy: number;   // kWh/m³
  totalArea: number;        // m², effects + condenser
  specificArea: number;     // m² per (m³/day)
  recovery: number;
  balance: { mass: number; salt: number; energy: number; energyPct: number };
  warnings: string[];
}

export class MedError extends Error {}

/** U for boiling/condensing in the effects, kW/(m²·K), T in °C (El-Dessouky and Ettouney, 2002). */
export const uEvaporator = (t: number) => 1.9695 + 1.2057e-2 * t - 8.5989e-5 * t * t + 2.5651e-7 * t ** 3;
/** U for the final condenser, kW/(m²·K). */
export const uCondenserCorr = (t: number) => 1.7194 + 3.2063e-3 * t + 1.5971e-5 * t * t - 1.9918e-7 * t ** 3;

export function validateMed(c: MedInput): void {
  const bad = (m: string) => { throw new MedError(m); };
  const f = (v: number, lo: number, hi: number, label: string) => { if (!Number.isFinite(v) || v < lo || v > hi) bad(`${label} must be between ${lo} and ${hi}.`); };
  f(c.capacity, 1, 1e6, 'Capacity (m³/day)');
  if (!Number.isInteger(c.effects) || c.effects < 2 || c.effects > 24) bad('Number of effects must be a whole number from 2 to 24.');
  if (c.feedMode !== 'parallel' && c.feedMode !== 'forward') bad('Feed mode must be parallel or forward.');
  f(c.steamT, 40, 120, 'Steam temperature (°C)');
  f(c.tbt, 30, 120, 'Top brine temperature (°C)');
  f(c.lastVaporT, 10, 100, 'Last effect vapor temperature (°C)');
  f(c.seawaterT, 0, 45, 'Seawater temperature (°C)');
  f(c.coolingOutT, 1, 60, 'Cooling water outlet temperature (°C)');
  f(c.feedS, 0.005, 0.08, 'Seawater salinity (kg/kg)');
  f(c.blowdownS, 0.01, S_MAX, 'Blowdown salinity (kg/kg)');
  f(c.lineLoss, 0, 3, 'Line loss (K)');
  if (c.uEffect !== undefined) f(c.uEffect, 0.2, 8, 'U effect (kW/m²K)');
  if (c.uCondenser !== undefined) f(c.uCondenser, 0.2, 8, 'U condenser (kW/m²K)');
  if (c.blowdownS <= c.feedS) bad('Blowdown salinity must exceed seawater salinity.');
  if (c.steamT <= c.tbt) bad('Steam temperature must be above the top brine temperature.');
  if (c.tbt <= c.lastVaporT) bad('Top brine temperature must be above the last effect vapor temperature.');
  if (c.coolingOutT <= c.seawaterT) bad('Cooling water outlet must be warmer than the seawater inlet.');
}

interface Run { effects: EffectResult[]; distillate: number; steam: number; blowdown: number; blowdownT: number; lastLiquidT: number; lastDacc: number; dLast: number }

/** March through the effects for a given steam flow. Throws MedError when the profile cannot work. */
function march(c: MedInput, steam: number, feed: number): Run {
  const N = c.effects, tf = c.coolingOutT;
  const lam1 = vaporEnthalpy(c.steamT) - liquidEnthalpy(c.steamT);
  let tv1 = c.tbt - 0.5;
  let run!: Run;
  for (let it = 0; it < 40; it++) {
    const dTv = (tv1 - c.lastVaporT) / (N - 1);
    if (!(dTv > 0)) throw new MedError('The vapor temperature range is too small for the top brine temperature.');
    const rows: EffectResult[] = [];
    let brineIn = 0, sIn = 0, tbIn = c.tbt, dPrev = 0, tvPrev = c.steamT, dacc = 0, accT = 0;
    for (let i = 1; i <= N; i++) {
      const tv = tv1 - (i - 1) * dTv;
      const fi = c.feedMode === 'parallel' ? feed / N : i === 1 ? feed : 0;
      let tc: number, duty: number, boxFlash = 0;
      if (i === 1) { tc = c.steamT; duty = steam * lam1; }
      else {
        tc = tvPrev - c.lineLoss;
        const hf = liquidEnthalpy(tc), hfgc = vaporEnthalpy(tc) - hf;
        boxFlash = dacc > 0 ? dacc * Math.max(0, liquidEnthalpy(accT) - hf) / hfgc : 0;
        duty = dPrev * (vaporEnthalpy(tvPrev) - hf) + boxFlash * hfgc;
      }
      // Unknown: vapor boiled off, d. Salt balance gives the brine salinity, hence BPE and brine temperature.
      const out = (d: number) => {
        const bOut = brineIn + fi - d;
        if (!(bOut > 1e-9)) return null;
        const s = (brineIn * sIn + fi * c.feedS) / bOut;
        if (s > S_MAX) return null;
        const tb = tv + bpe(tv, s);
        return { bOut, s, tb };
      };
      const resid = (d: number) => {
        const o = out(d);
        if (!o) return -Infinity;     // too much vapor: the brine would be gone or too salty
        const hin = (brineIn > 0 ? brineIn * enthalpy(tbIn, sIn) : 0) + fi * enthalpy(tf, c.feedS);
        return duty + hin - d * vaporEnthalpy(tv) - o.bOut * enthalpy(o.tb, o.s);
      };
      let lo = 0, hi = brineIn + fi;
      if (resid(lo) <= 0) throw new MedError(`Effect ${i} has no net heat to boil: the feed is already hotter than its boiling point or the heating vapor is too small.`);
      for (let k = 0; k < 90; k++) { const mid = (lo + hi) / 2; if (resid(mid) > 0) lo = mid; else hi = mid; }
      const d = lo, o = out(d)!;
      const u = c.uEffect ?? uEvaporator(o.tb);
      const dt = tc - o.tb;
      if (!(dt > 0)) throw new MedError(`Effect ${i} has no driving force (heating vapor ${tc.toFixed(1)} °C is not hotter than the brine at ${o.tb.toFixed(1)} °C). Use fewer effects or a larger temperature range.`);
      rows.push({ i, tv, tb: o.tb, tc, bpe: o.tb - tv, dt, feed: fi, brineIn, brineOut: o.bOut, salinity: o.s, vapor: d, boxFlash, duty, u, area: area(duty, u, dt) });
      // Carry to the next effect. Steam condensate of effect 1 returns to the boiler; from effect 2 on, the distillate
      // leaving this box is what came in plus the vapor condensed here (flashed vapor condenses back into it).
      if (i > 1) dacc += dPrev;
      accT = tc;
      brineIn = o.bOut; sIn = o.s; tbIn = o.tb; dPrev = d; tvPrev = tv;
    }
    const first = rows[0];
    const next = c.tbt - bpe(first.tv, first.salinity);
    if (Math.abs(next - tv1) < 1e-7) {
      const dLast = rows[N - 1].vapor;
      const distillate = rows.reduce((a, r) => a + r.vapor, 0);
      run = { effects: rows, distillate, steam, blowdown: rows[N - 1].brineOut, blowdownT: rows[N - 1].tb, lastLiquidT: accT, lastDacc: dacc, dLast };
      return run;
    }
    tv1 = next;
  }
  throw new MedError('The top brine temperature did not converge.');
}

export function solveMed(c: MedInput): MedResult {
  validateMed(c);
  const D = c.capacity * 1000 / 86400;                       // kg/s, product density ≈ 1000 kg/m³
  const feed = D / (1 - c.feedS / c.blowdownS);                // salt balance with salt-free distillate
  const lam1 = vaporEnthalpy(c.steamT) - liquidEnthalpy(c.steamT);
  // Bisection on steam flow so the distillate sum equals the target. 'low' = not enough heat to bring the feed to its boiling point;
  // 'high' = the brine would run dry or exceed the salinity range.
  const tryRun = (ms: number): Run | 'low' | 'high' => {
    try { return march(c, ms, feed); } catch (e) {
      if (e instanceof MedError && /no net heat/.test(e.message)) return 'low';
      if (e instanceof RangeError) return 'high';
      throw e;
    }
  };
  let lo = 0, hi = D * 1.5;
  for (let k = 0; k < 100; k++) {
    const mid = (lo + hi) / 2, r = tryRun(mid);
    if (r === 'low' || (r !== 'high' && r.distillate < D)) lo = mid; else hi = mid;
    if (hi - lo < 1e-10 * D) break;
  }
  const steam = (lo + hi) / 2;
  const run = march(c, steam, feed);
  if (Math.abs(run.distillate - D) / D > 1e-6) throw new MedError('Could not reach the requested capacity with this temperature profile and feed flow. Increase the salinity limit or the feed temperature margin.');

  // Final condenser: last effect vapor plus box flash from the distillate accumulated up to the last effect.
  const last = run.effects[c.effects - 1];
  const tcond = last.tv - c.lineLoss;
  const hfc = liquidEnthalpy(tcond);
  const flashC = run.lastDacc > 0 ? run.lastDacc * Math.max(0, liquidEnthalpy(run.lastLiquidT) - hfc) / (vaporEnthalpy(tcond) - hfc) : 0;
  const duty = last.vapor * (vaporEnthalpy(last.tv) - hfc) + flashC * (vaporEnthalpy(tcond) - hfc);
  const cooling = duty / (enthalpy(c.coolingOutT, c.feedS) - enthalpy(c.seawaterT, c.feedS));
  const cooled = (() => {
    const dtIn = tcond - c.seawaterT, dtOut = tcond - c.coolingOutT;
    if (!(dtOut > 0)) throw new MedError(`Final condenser at ${tcond.toFixed(1)} °C cannot heat cooling water to ${c.coolingOutT} °C. Lower the cooling outlet or raise the last effect temperature.`);
    return lmtd(dtIn, dtOut);
  })();
  const uc = c.uCondenser ?? uCondenserCorr(tcond);
  if (cooling < feed - 1e-9) throw new MedError(`The condenser can warm only ${cooling.toFixed(1)} kg/s of seawater to ${c.coolingOutT} °C but the plant needs ${feed.toFixed(1)} kg/s of feed.`);

  // Whole-plant balance: in = steam + cooling water; out = steam condensate + distillate + blowdown + rejected cooling water.
  const sea = (m: number, t: number): Brine => ({ m, t, s: c.feedS });
  const steamIn = steam * vaporEnthalpy(c.steamT), steamOut = steam * liquidEnthalpy(c.steamT);
  const bd: Brine = { m: run.blowdown, t: run.blowdownT, s: last.salinity };
  const reject = sea(cooling - feed, c.coolingOutT);
  const distOut = D * hfc;
  const balance = closure([sea(cooling, c.seawaterT)], [bd, reject], [], [], 0);
  const energy = balance.energy + steamIn - steamOut - distOut;
  balance.mass += steam - steam - D;           // steam in = condensate out; distillate leaves
  const heatIn = steam * lam1;

  const warnings: string[] = [];
  if (c.tbt > 70) warnings.push(`Top brine temperature ${c.tbt} °C is above 70 °C: calcium carbonate and magnesium hydroxide scale is likely without an antiscalant or acid dosing.`);
  const maxS = Math.max(...run.effects.map(e => e.salinity));
  if (maxS > Math.max(c.blowdownS, 0.07) * 1.02) warnings.push(`Brine in an effect reaches ${(maxS * 1000).toFixed(0)} g/kg, above the ${(Math.max(c.blowdownS, 0.07) * 1000).toFixed(0)} g/kg limit. With parallel feed the hot first effect concentrates most; lower the blowdown salinity, or use forward feed.`);
  if (c.blowdownS > 0.07) warnings.push(`Blowdown salinity ${(c.blowdownS * 1000).toFixed(0)} g/kg is above 70 g/kg: calcium sulphate scale is likely.`);
  const minDt = Math.min(...run.effects.map(e => e.dt));
  if (minDt < 1.5) warnings.push(`The smallest driving force is ${minDt.toFixed(2)} K. Effects need very large area below about 1.5 K.`);
  const areas = run.effects.map(e => e.area);
  if (Math.max(...areas) / Math.min(...areas) > 1.6) warnings.push('Effect areas differ by more than 60 %. Equal-area effects would need an uneven temperature profile, which this version does not do.');
  if (c.steamT - c.tbt < 3) warnings.push('Steam is less than 3 K hotter than the top brine: the first effect will be large.');

  const totalArea = run.effects.reduce((a, e) => a + e.area, 0) + area(duty, uc, cooled);
  return {
    input: c, effects: run.effects, distillate: D, steam, steamDuty: heatIn, feed, blowdown: run.blowdown, blowdownT: run.blowdownT,
    cooling, coolingReject: cooling - feed, condenser: { duty, tc: tcond, lmtd: cooled, u: uc, area: area(duty, uc, cooled) },
    gor: gor(D, steam), performanceRatio: performanceRatio(D, heatIn), specificEnergy: specificThermalEnergy(heatIn, D),
    totalArea, specificArea: totalArea / c.capacity, recovery: D / feed,
    balance: { mass: balance.mass, salt: balance.salt, energy, energyPct: Math.abs(energy) / Math.max(heatIn, 1e-9) * 100 }, warnings,
  };
}
