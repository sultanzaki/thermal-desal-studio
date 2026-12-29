/** MSF (multi-stage flash) design model, brine recirculation (BR-MSF).
 *
 *  Design problem: for a required distillate capacity, find the recycle brine flow, makeup, cooling seawater, heating
 *  steam flow and the heat transfer area of every stage condenser and of the brine heater.
 *
 *  Model (after El-Dessouky and Ettouney, 2002, ch. 5):
 *   - Recycle brine R is heated in the brine heater to the top brine temperature (TBT), then flashes through N stages whose
 *     brine temperatures fall in equal steps to the last-stage temperature. In each stage the vapor leaves at
 *     T_brine − BPE − NEA (non-equilibrium allowance after El-Dessouky and Ettouney).
 *   - Vapor loses `lineLoss` K in the demister and condenses on tube bundles. In the recovery section the tubes carry the recycle
 *     brine, counter-current to the flashing brine, and preheat it. In the reject section the tubes carry cooling seawater.
 *   - Cooling seawater leaves the reject section at `feedT`; makeup is taken from it, the rest is rejected. Makeup mixes with the
 *     recirculated brine (last-stage brine minus blowdown) to form R.
 *   - Distillate cascades stage to stage through flash boxes. Salt-free distillate, so makeup F = D / (1 − Sf/Sb).
 *  Not modelled: once-through MSF, non-condensable gases and venting, pumping power, chemical dosing, stage geometry.
 *  Units: kg/s, °C, kW, kg/kg, m². */
import {
  area, bpe, enthalpy, gor, liquidEnthalpy, lmtd, nonEquilibriumAllowance, performanceRatio, S_MAX, specificThermalEnergy,
  temperatureFromEnthalpy, vaporEnthalpy,
} from '../thermo/index.ts';
import { uCondenserCorr } from '../med/model.ts';

export interface MsfInput {
  /** Distillate capacity, m³/day. */
  capacity: number;
  /** Total number of stages (recovery + reject). */
  stages: number;
  /** Stages of the recovery section (tubes carry recycle brine); the rest reject heat to seawater. */
  recoveryStages: number;
  /** Heating steam saturation temperature, °C. */
  steamT: number;
  /** Top brine temperature, °C. */
  tbt: number;
  /** Brine temperature in the last stage (= blowdown temperature), °C. */
  lastBrineT: number;
  seawaterT: number;
  /** Cooling seawater temperature leaving the reject section, which is also the makeup temperature, °C. */
  feedT: number;
  feedS: number;
  blowdownS: number;
  lineLoss: number;
  /** Include the non-equilibrium allowance in each stage. */
  nea: boolean;
  /** Overall coefficients, kW/(m²·K); omit for the literature correlation. */
  uStage?: number;
  uHeater?: number;
}

export const DEFAULT_MSF: MsfInput = {
  capacity: 20000, stages: 20, recoveryStages: 17, steamT: 116, tbt: 108, lastBrineT: 40, seawaterT: 28, feedT: 36,
  feedS: 0.04, blowdownS: 0.07, lineLoss: 0.3, nea: true,
};

export interface StageResult {
  i: number;
  section: 'recovery' | 'reject';
  /** Brine temperature leaving the stage, °C. */
  tb: number;
  /** Vapor temperature, °C. */
  tv: number;
  bpe: number;
  nea: number;
  /** Temperature at which the vapor condenses, °C. */
  tc: number;
  /** Brine flow leaving the stage, kg/s. */
  brineOut: number;
  salinity: number;
  vapor: number;
  boxFlash: number;
  duty: number;
  /** Tube-side temperatures, °C (recycle brine in the recovery section, seawater in the reject section). */
  tubeIn: number;
  tubeOut: number;
  lmtd: number;
  u: number;
  area: number;
}

export interface MsfResult {
  input: MsfInput;
  stages: StageResult[];
  distillate: number;
  steam: number;
  heater: { duty: number; tin: number; tout: number; lmtd: number; u: number; area: number };
  recycle: number;
  recycleS: number;
  feed: number;
  blowdown: number;
  blowdownT: number;
  cooling: number;
  coolingReject: number;
  gor: number;
  performanceRatio: number;
  specificEnergy: number;
  totalArea: number;
  specificArea: number;
  recovery: number;
  /** Recycle flow per kg of distillate. */
  recycleRatio: number;
  balance: { mass: number; salt: number; energy: number; energyPct: number };
  warnings: string[];
}

export class MsfError extends Error {}

export function validateMsf(c: MsfInput): void {
  const bad = (m: string) => { throw new MsfError(m); };
  const f = (v: number, lo: number, hi: number, label: string) => { if (!Number.isFinite(v) || v < lo || v > hi) bad(`${label} must be between ${lo} and ${hi}.`); };
  f(c.capacity, 1, 1e6, 'Capacity (m³/day)');
  if (!Number.isInteger(c.stages) || c.stages < 4 || c.stages > 40) bad('Number of stages must be a whole number from 4 to 40.');
  if (!Number.isInteger(c.recoveryStages) || c.recoveryStages < 2 || c.recoveryStages > c.stages - 1) bad('Recovery stages must be a whole number from 2 to one less than the total.');
  f(c.steamT, 60, 120, 'Steam temperature (°C)');
  f(c.tbt, 60, 115, 'Top brine temperature (°C)');
  f(c.lastBrineT, 20, 70, 'Last stage brine temperature (°C)');
  f(c.seawaterT, 0, 45, 'Seawater temperature (°C)');
  f(c.feedT, 5, 60, 'Makeup temperature (°C)');
  f(c.feedS, 0.005, 0.08, 'Seawater salinity (kg/kg)');
  f(c.blowdownS, 0.01, S_MAX, 'Blowdown salinity (kg/kg)');
  f(c.lineLoss, 0, 3, 'Line loss (K)');
  if (c.uStage !== undefined) f(c.uStage, 0.2, 8, 'U stage (kW/m²K)');
  if (c.uHeater !== undefined) f(c.uHeater, 0.2, 8, 'U brine heater (kW/m²K)');
  if (c.blowdownS <= c.feedS) bad('Blowdown salinity must exceed seawater salinity.');
  if (c.steamT <= c.tbt) bad('Steam temperature must be above the top brine temperature.');
  if (c.tbt <= c.lastBrineT + c.stages * 0.5) bad('Top brine temperature must exceed the last stage temperature by at least 0.5 K per stage.');
  if (c.feedT <= c.seawaterT) bad('Makeup temperature must be above the seawater inlet temperature.');
}

interface Chain { stages: Omit<StageResult, 'section' | 'tubeIn' | 'tubeOut' | 'lmtd' | 'u' | 'area'>[]; distillate: number; accT: number }

/** Flash the recycle brine through all stages. Throws RangeError if it dries out or leaves the property range. */
function flashChain(c: MsfInput, R: number, sR: number): Chain {
  const N = c.stages, drop = (c.tbt - c.lastBrineT) / N;
  let m = R, s = sR, hIn = R * enthalpy(c.tbt, sR);
  const out: Chain['stages'] = [];
  let dacc = 0, accT = 0, total = 0;
  for (let i = 1; i <= N; i++) {
    const tb = c.tbt - i * drop;
    let tv = tb - bpe(tb, s), d = 0, sOut = s, ne = 0;
    for (let it = 0; it < 30; it++) {
      ne = c.nea ? nonEquilibriumAllowance(drop, tv) : 0;
      // Vapor mass for vapor temperature tv: energy balance of the flash.
      const resid = (x: number) => hIn - x * vaporEnthalpy(tv) - (m - x) * enthalpy(tb, s * m / (m - x));
      let lo = 0, hi = m * (1 - s / S_MAX) * 0.9999;
      if (resid(hi) > 0) throw new RangeError('stage flashes too much');
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (resid(mid) > 0) lo = mid; else hi = mid; }
      d = lo; sOut = s * m / (m - d);
      const next = tb - bpe(tv, sOut) - ne;
      if (Math.abs(next - tv) < 1e-9) { tv = next; break; }
      tv = next;
    }
    // Re-solve the vapor with the converged vapor temperature so the stage balance closes exactly.
    {
      const resid = (x: number) => hIn - x * vaporEnthalpy(tv) - (m - x) * enthalpy(tb, s * m / (m - x));
      let lo = 0, hi = m * (1 - s / S_MAX) * 0.9999;
      for (let k = 0; k < 70; k++) { const mid = (lo + hi) / 2; if (resid(mid) > 0) lo = mid; else hi = mid; }
      d = lo; sOut = s * m / (m - d);
    }
    const tc = tv - c.lineLoss;
    const hf = liquidEnthalpy(tc), hfg = vaporEnthalpy(tc) - hf;
    const box = i === 1 || dacc <= 0 ? 0 : dacc * Math.max(0, liquidEnthalpy(accT) - hf) / hfg;
    const duty = d * (vaporEnthalpy(tv) - hf) + box * hfg;
    out.push({ i, tb, tv, bpe: tb - tv - ne, nea: ne, tc, brineOut: m - d, salinity: sOut, vapor: d, boxFlash: box, duty });
    dacc += d; accT = tc; total += d;
    m -= d; s = sOut; hIn = m * enthalpy(tb, s);
  }
  return { stages: out, distillate: total, accT };
}

export function solveMsf(c: MsfInput): MsfResult {
  validateMsf(c);
  const D = c.capacity * 1000 / 86400;
  const F = D / (1 - c.feedS / c.blowdownS);
  const B = F - D;
  const sRof = (R: number) => (F * c.feedS + (R - F) * c.blowdownS) / R;
  const tryChain = (R: number): Chain | null => { try { return flashChain(c, R, sRof(R)); } catch (e) { if (e instanceof RangeError) return null; throw e; } };
  // D(R) rises with R; bisection on the recycle flow.
  let lo = F * 1.0001, hi = D * 60;
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2, ch = tryChain(mid);
    if (ch && ch.distillate < D) lo = mid; else hi = mid;
    if (hi - lo < 1e-11 * hi) break;
  }
  const R = (lo + hi) / 2, sR = sRof(R);
  const ch = flashChain(c, R, sR);
  if (Math.abs(ch.distillate - D) / D > 1e-6) throw new MsfError('Could not reach the requested capacity: the flash range is too small for it. Raise the top brine temperature or lower the last stage temperature.');
  const N = c.stages, nr = c.recoveryStages;
  const last = ch.stages[N - 1];
  const recirc = R - F;
  // Makeup mixes with recirculated brine at the cold end of the recovery section.
  const hMix = (F * enthalpy(c.feedT, c.feedS) + recirc * enthalpy(last.tb, last.salinity)) / R;
  const tMix = temperatureFromEnthalpy(hMix, sR);

  // Reject section: seawater is warmed from seawaterT to feedT, stage N first.
  const rejectDuty = ch.stages.slice(nr).reduce((a, s) => a + s.duty, 0);
  const dhSea = enthalpy(c.feedT, c.feedS) - enthalpy(c.seawaterT, c.feedS);
  const cooling = rejectDuty / dhSea;
  if (cooling < F - 1e-9) throw new MsfError(`The reject section can warm only ${cooling.toFixed(0)} kg/s of seawater to ${c.feedT} °C but makeup needs ${F.toFixed(0)} kg/s. Add reject stages or lower the makeup temperature.`);
  const rows: StageResult[] = ch.stages.map(s => ({ ...s, section: s.i <= nr ? 'recovery' as const : 'reject' as const, tubeIn: 0, tubeOut: 0, lmtd: 0, u: 0, area: 0 }));
  let hSea = enthalpy(c.seawaterT, c.feedS), tSea = c.seawaterT;
  for (let i = N; i > nr; i--) {
    const r = rows[i - 1]; r.tubeIn = tSea; hSea += r.duty / cooling; tSea = temperatureFromEnthalpy(hSea, c.feedS); r.tubeOut = tSea;
  }
  let hT = R * enthalpy(tMix, sR), tTube = tMix;
  for (let i = nr; i >= 1; i--) {
    const r = rows[i - 1]; r.tubeIn = tTube; hT += r.duty; tTube = temperatureFromEnthalpy(hT / R, sR); r.tubeOut = tTube;
  }
  for (const r of rows) {
    const d1 = r.tc - r.tubeIn, d2 = r.tc - r.tubeOut;
    if (!(d1 > 0) || !(d2 > 0)) throw new MsfError(`Stage ${r.i} has no driving force: vapor condenses at ${r.tc.toFixed(1)} °C but the tube side reaches ${Math.max(r.tubeIn, r.tubeOut).toFixed(1)} °C. Use fewer recovery stages, more stages, or a smaller flash range.`);
    r.lmtd = lmtd(d1, d2); r.u = c.uStage ?? uCondenserCorr(r.tc); r.area = area(r.duty, r.u, r.lmtd);
  }
  const tinH = tTube;
  const heaterDuty = R * (enthalpy(c.tbt, sR) - enthalpy(tinH, sR));
  const lam = vaporEnthalpy(c.steamT) - liquidEnthalpy(c.steamT);
  const steam = heaterDuty / lam;
  const dh1 = c.steamT - tinH, dh2 = c.steamT - c.tbt;
  if (!(dh2 > 0)) throw new MsfError('Steam must be hotter than the top brine temperature.');
  const hLmtd = lmtd(dh1, dh2), uh = c.uHeater ?? uCondenserCorr(c.steamT);
  const heater = { duty: heaterDuty, tin: tinH, tout: c.tbt, lmtd: hLmtd, u: uh, area: area(heaterDuty, uh, hLmtd) };

  // Whole plant: steam and cooling seawater in; condensate, distillate, blowdown and rejected seawater out.
  const inE = steam * vaporEnthalpy(c.steamT) + cooling * enthalpy(c.seawaterT, c.feedS);
  const outE = steam * liquidEnthalpy(c.steamT) + D * liquidEnthalpy(ch.accT) + B * enthalpy(last.tb, last.salinity) + (cooling - F) * enthalpy(c.feedT, c.feedS);
  const energy = inE - outE;
  const mass = cooling - D - B - (cooling - F);
  const salt = cooling * c.feedS - B * last.salinity - (cooling - F) * c.feedS;

  const warnings: string[] = [];
  if (c.tbt > 110) warnings.push(`Top brine temperature ${c.tbt} °C is above 110 °C: ordinary polymeric antiscalants do not hold, and high-temperature additives or acid dosing are needed.`);
  if (c.blowdownS > 0.07) warnings.push(`Blowdown salinity ${(c.blowdownS * 1000).toFixed(0)} g/kg is above 70 g/kg: calcium sulphate scale is likely, especially in the hot stages.`);
  const minTtd = Math.min(...rows.map(r => Math.min(r.tc - r.tubeIn, r.tc - r.tubeOut)));
  if (minTtd < 1.5) warnings.push(`The smallest terminal temperature difference is ${minTtd.toFixed(2)} K: the stage condensers will be very large there.`);
  const flashRange = (c.tbt - c.lastBrineT) / N;
  if (flashRange > 5) warnings.push(`Flash range ${flashRange.toFixed(1)} K per stage is large: vapor velocities and brine carry-over rise above about 5 K per stage.`);
  if (heater.tin > c.tbt - 3) warnings.push('The brine enters the heater within 3 K of the top temperature; little heat is left to add.');
  if (steam <= 0) warnings.push('The brine heater needs no steam, so the design is not consistent.');
  const totalArea = rows.reduce((a, r) => a + r.area, 0) + heater.area;
  return {
    input: c, stages: rows, distillate: D, steam, heater, recycle: R, recycleS: sR, feed: F, blowdown: B, blowdownT: last.tb, cooling, coolingReject: cooling - F,
    gor: gor(D, steam), performanceRatio: performanceRatio(D, heaterDuty), specificEnergy: specificThermalEnergy(heaterDuty, D),
    totalArea, specificArea: totalArea / c.capacity, recovery: D / F, recycleRatio: R / D,
    balance: { mass, salt, energy, energyPct: Math.abs(energy) / Math.max(heaterDuty, 1e-9) * 100 }, warnings,
  };
}
