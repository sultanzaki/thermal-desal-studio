/** Streams, mixing and flashing, with the mass, salt and energy balances every process model needs.
 *  Flow in kg/s, T in °C, S as mass fraction, enthalpy in kJ/kg, power in kW. */
import { bpe, enthalpy, S_MAX, temperatureFromEnthalpy } from './seawater.ts';
import { latentHeat, liquidEnthalpy, vaporEnthalpy } from './water.ts';

export interface Brine { m: number; t: number; s: number }
export interface Vapor { m: number; t: number }

export const brine = (m: number, t: number, s: number): Brine => ({ m, t, s });
export const brineHeat = (b: Brine) => b.m * enthalpy(b.t, b.s);          // kW
export const saltFlow = (b: Brine) => b.m * b.s;                           // kg/s
export const vaporHeat = (v: Vapor) => v.m * vaporEnthalpy(v.t);            // kW
export const condensateHeat = (v: Vapor) => v.m * liquidEnthalpy(v.t);      // kW

/** Adiabatic mixing of brine streams: conserves mass, salt and enthalpy. */
export function mix(streams: Brine[]): Brine {
  const live = streams.filter(x => x.m > 0);
  if (!live.length) throw new RangeError('Nothing to mix.');
  const m = live.reduce((a, x) => a + x.m, 0);
  const salt = live.reduce((a, x) => a + saltFlow(x), 0);
  const heat = live.reduce((a, x) => a + brineHeat(x), 0);
  const s = salt / m;
  return { m, s, t: temperatureFromEnthalpy(heat / m, s) };
}

/** Vapor produced when brine flashes adiabatically down to the pure-water saturation temperature `tVapor`.
 *  The brine ends at tVapor + BPE(tVapor, S_out) (it cannot boil below its own boiling point); the vapor leaves at tVapor.
 *  `nea` (K) is the non-equilibrium allowance: the brine does not quite reach equilibrium, so it leaves that much hotter. */
export function flash(feed: Brine, tVapor: number, nea = 0): { vapor: Vapor; brine: Brine } {
  // Unknown vapor mass d: out brine salinity s' = s·m/(m-d); out temperature = tVapor + BPE(tVapor, s') + NEA.
  const energy = (d: number) => {
    const sOut = feed.s * feed.m / (feed.m - d);
    const tOut = tVapor + bpe(tVapor, sOut) + nea;
    return brineHeat(feed) - (feed.m - d) * enthalpy(tOut, sOut) - d * vaporEnthalpy(tVapor);
  };
  if (energy(0) <= 0) return { vapor: { m: 0, t: tVapor }, brine: { ...feed } };
  // Flashing cannot concentrate the brine beyond the validity range of the property correlations.
  let lo = 0, hi = feed.m * (1 - feed.s / S_MAX) * 0.9999;
  if (energy(hi) > 0) throw new RangeError('The feed holds more heat than can flash within the supported salinity range; check the temperatures.');
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (energy(mid) > 0) lo = mid; else hi = mid; }
  const d = (lo + hi) / 2, sOut = feed.s * feed.m / (feed.m - d);
  return { vapor: { m: d, t: tVapor }, brine: { m: feed.m - d, s: sOut, t: tVapor + bpe(tVapor, sOut) + nea } };
}

/** Heat released when steam of mass m condenses at t (kW). */
export const condensingDuty = (m: number, t: number) => m * latentHeat(t);

export interface Balance { mass: number; salt: number; energy: number }

/** Residuals of a unit balance (in minus out). Mass and salt in kg/s, energy in kW. A closed model has all three near zero. */
export function closure(inBrine: Brine[], outBrine: Brine[], inVapor: Vapor[] = [], outVapor: Vapor[] = [], heatIn = 0): Balance {
  const sum = (f: (x: Brine) => number, list: Brine[]) => list.reduce((a, x) => a + f(x), 0);
  const sumV = (f: (x: Vapor) => number, list: Vapor[]) => list.reduce((a, x) => a + f(x), 0);
  return {
    mass: sum(x => x.m, inBrine) + sumV(x => x.m, inVapor) - sum(x => x.m, outBrine) - sumV(x => x.m, outVapor),
    salt: sum(saltFlow, inBrine) - sum(saltFlow, outBrine),
    energy: sum(brineHeat, inBrine) + sumV(vaporHeat, inVapor) + heatIn - sum(brineHeat, outBrine) - sumV(vaporHeat, outVapor),
  };
}
