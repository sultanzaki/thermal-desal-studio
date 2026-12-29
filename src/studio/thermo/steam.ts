/** Superheated and saturated steam from IAPWS-IF97 region 2, plus wet-steam states along the saturation line.
 *  Units: T in °C, P in kPa, h in kJ/kg, s in kJ/(kg·K), v in m³/kg. Valid 0.01–200 °C saturation, up to 350 °C and 1.5 MPa for superheat.
 *
 *  Saturated liquid comes from region 1, so all states
 *  here share the IAPWS enthalpy datum (liquid at the triple point = 0). */
import { R1_I, R1_J, R1_N, R2_IDEAL_J, R2_IDEAL_N, R2_RES_I, R2_RES_J, R2_RES_N } from './if97-region2.ts';
import { latentHeat, satPressure, satTemperature } from './water.ts';

const R = 0.461526;   // kJ/(kg·K)

export interface SteamState { t: number; p: number; h: number; s: number; v: number }

/** Properties of steam at temperature t (°C) and pressure p (kPa), from the IF97 region 2 basic equation. */
export function steamAt(t: number, p: number): SteamState {
  if (!(t >= 0 && t <= 350) || !(p > 0.1 && p <= 1500)) throw new RangeError(`Steam state ${t} °C, ${p} kPa is outside the supported range.`);
  const T = t + 273.15, pi = p / 1000, tau = 540 / T;
  let g0 = Math.log(pi), g0t = 0;
  for (let k = 0; k < R2_IDEAL_N.length; k++) { g0 += R2_IDEAL_N[k] * tau ** R2_IDEAL_J[k]; g0t += R2_IDEAL_N[k] * R2_IDEAL_J[k] * tau ** (R2_IDEAL_J[k] - 1); }
  let gr = 0, grt = 0, grp = 0;
  for (let k = 0; k < R2_RES_N.length; k++) {
    const n = R2_RES_N[k], i = R2_RES_I[k], j = R2_RES_J[k], x = tau - 0.5;
    gr += n * pi ** i * x ** j; grt += n * j * pi ** i * x ** (j - 1); grp += n * i * pi ** (i - 1) * x ** j;
  }
  return { t, p, h: tau * (g0t + grt) * R * T, s: R * (tau * (g0t + grt) - (g0 + gr)), v: pi * (1 / pi + grp) * R * T / p / 1 };
}

/** Saturated vapor at saturation temperature t. */
export function satVapor(t: number): SteamState {
  const p = satPressure(t), st = steamAt(t, p);
  return st;
}

/** Saturated liquid enthalpy and entropy at t (°C), from the IF97 region 1 basic equation at the saturation pressure (0–200 °C). */
export function satLiquid(t: number): { h: number; s: number } {
  if (!(t >= 0 && t <= 200)) throw new RangeError(`Saturated liquid at ${t} °C is outside 0–200 °C.`);
  const T = t + 273.15, tau = 1386 / T, pi = satPressure(t) / 1000 / 16.53;
  let g = 0, gt = 0;
  for (let k = 0; k < R1_N.length; k++) {
    const a = (7.1 - pi) ** R1_I[k], b = tau - 1.222;
    g += R1_N[k] * a * b ** R1_J[k]; gt += R1_N[k] * R1_J[k] * a * b ** (R1_J[k] - 1);
  }
  return { h: tau * gt * R * T, s: R * (tau * gt - g) };
}

/** Temperature (°C) of steam with enthalpy h at pressure p, for h at or above saturated vapor. */
export function steamTemperatureFromH(h: number, p: number): number {
  const ts = satTemperature(p);
  let lo = ts, hi = 350;
  if (h < steamAt(lo, p).h - 1e-6) throw new RangeError('Enthalpy is below saturated vapor.');
  for (let k = 0; k < 70; k++) { const mid = (lo + hi) / 2; if (steamAt(mid, p).h < h) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Entropy of a state given by enthalpy and pressure: superheated steam, or wet steam below saturated vapor. */
export function entropyFromHP(h: number, p: number): number {
  const ts = satTemperature(p), g = steamAt(ts, p);
  if (h >= g.h) return steamAt(steamTemperatureFromH(h, p), p).s;
  const f = satLiquid(ts), x = (h - f.h) / (g.h - f.h);
  return f.s + x * (g.s - f.s);
}

/** Enthalpy of the state with entropy s at pressure p (isentropic end state). */
export function enthalpyFromSP(s: number, p: number): number {
  const ts = satTemperature(p), g = steamAt(ts, p);
  if (s >= g.s) {
    let lo = ts, hi = 350;
    for (let k = 0; k < 70; k++) { const mid = (lo + hi) / 2; if (steamAt(mid, p).s < s) lo = mid; else hi = mid; }
    return steamAt((lo + hi) / 2, p).h;
  }
  const f = satLiquid(ts), x = (s - f.s) / (g.s - f.s);
  return f.h + x * (g.h - f.h);
}

/** Isentropic compression of saturated vapor at tIn (°C) to pressure pOut (kPa). Returns the end state and the ideal work, kJ/kg. */
export function isentropicCompression(tIn: number, pOut: number): { inlet: SteamState; outlet: SteamState; work: number } {
  const inlet = satVapor(tIn);
  if (!(pOut > inlet.p)) throw new RangeError('Discharge pressure must exceed the suction pressure.');
  const h2 = enthalpyFromSP(inlet.s, pOut), t2 = steamTemperatureFromH(h2, pOut);
  return { inlet, outlet: steamAt(t2, pOut), work: h2 - inlet.h };
}

export { latentHeat };
