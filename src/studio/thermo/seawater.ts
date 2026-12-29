/** Seawater thermophysical properties.
 *
 *  Correlations: Sharqawy, Lienhard, Zubair (2010), "Thermophysical properties of seawater: a review of existing
 *  correlations and data", Desalination and Water Treatment 16, 354-380; updated in Nayar et al. (2016), Desalination 390, 1-24.
 *  Salinity S is the mass fraction of dissolved salt (kg/kg, 0.035 = 35 g/kg). T in °C, P in kPa.
 *
 *  Valid: 0–120 °C and 0–120 g/kg (density to 180 °C and 150 g/kg, BPE to 200 °C). Outside this range the functions throw. */
import { latentHeat, satPressure } from './water.ts';

export const S_MAX = 0.12;

function check(t: number, s: number, tMax = 120) {
  if (!Number.isFinite(t) || t < 0 || t > tMax) throw new RangeError(`Temperature ${t} °C is outside 0–${tMax} °C.`);
  if (!Number.isFinite(s) || s < 0 || s > S_MAX) throw new RangeError(`Salinity ${s} kg/kg is outside 0–${S_MAX} kg/kg.`);
}

/** Density, kg/m³, at the reference pressure (the higher of 1 atm and the saturation pressure; liquid density hardly depends on pressure). */
export function density(t: number, s: number): number {
  check(t, s, 180);
  const rw = 9.9992293295e2 + 2.0341179217e-2 * t - 6.1624591598e-3 * t ** 2 + 2.2614664708e-5 * t ** 3 - 4.6570659168e-8 * t ** 4;
  const d = 8.0200240891e2 * s - 2.0005183488 * s * t + 1.6771024982e-2 * s * t ** 2 - 3.0600536746e-5 * s * t ** 3 - 1.6132224742e-5 * s * s * t ** 2;
  return rw + d;
}

/** Specific heat, kJ/(kg·K), at 1 atm. */
export function specificHeat(t: number, s: number): number {
  check(t, s, 180);
  const S = s * 1000, T = 1.00024 * (t + 273.15);
  const A = 5.328 - 9.76e-2 * S + 4.04e-4 * S * S;
  const B = -6.913e-3 + 7.351e-4 * S - 3.15e-6 * S * S;
  const C = 9.6e-6 - 1.927e-6 * S + 8.23e-9 * S * S;
  const D = 2.5e-9 + 1.666e-9 * S - 7.125e-12 * S * S;
  return A + B * T + C * T * T + D * T ** 3;
}

/** Specific enthalpy, kJ/kg. Datum: pure liquid water at the triple point = 0, same as the steam functions. */
export function enthalpy(t: number, s: number): number {
  check(t, s);
  const hw = 141.355 + 4202.07 * t - 0.535 * t * t + 0.004 * t ** 3;
  const b = [-2.34825e4, 3.15183e5, 2.80269e6, -1.44606e7, 7.82607e3, -4.41733e1, 2.1394e-1, -1.99108e4, 2.77846e4, 9.72801e1];
  const h = hw - s * (b[0] + b[1] * s + b[2] * s * s + b[3] * s ** 3 + b[4] * t + b[5] * t * t + b[6] * t ** 3 + b[7] * s * t + b[8] * s * s * t + b[9] * s * t * t);
  return h / 1000;
}

/** Boiling point elevation, K: how much hotter the brine boils than pure water at the same pressure. T is the pure-water saturation temperature. */
export function bpe(t: number, s: number): number {
  check(t, s, 200);
  const a = [-4.5838530457e-4, 2.8230948284e-1, 1.7945189194e1, 1.5361752708e-4, 5.2669058133e-2, 6.5604855793];
  const A = a[0] * t * t + a[1] * t + a[2], B = a[3] * t * t + a[4] * t + a[5];
  return A * s * s + B * s;
}

/** Vapor pressure of seawater, kPa. */
export function vaporPressure(t: number, s: number): number {
  check(t, s, 180);
  const S = s * 1000;
  return satPressure(t) * Math.exp(-4.5818e-4 * S - 2.0443e-6 * S * S);
}

/** Latent heat of the brine at temperature t, kJ/kg. */
export const brineLatentHeat = (t: number, s: number) => (check(t, s, 200), latentHeat(t) * (1 - s));

/** Temperature (°C) at which seawater of salinity s has specific enthalpy h (kJ/kg). Used for adiabatic mixing and flashing. */
export function temperatureFromEnthalpy(h: number, s: number): number {
  let lo = 0, hi = 120;
  if (h < enthalpy(lo, s) - 1e-9 || h > enthalpy(hi, s) + 1e-9) throw new RangeError(`Enthalpy ${h} kJ/kg is outside the 0–120 °C range.`);
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (enthalpy(mid, s) < h) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Mass fraction (kg/kg) from a TDS in mg/L measured at temperature t (default 25 °C). */
export function salinityFromTds(tdsMgL: number, t = 25): number {
  let s = tdsMgL / 1e6;
  for (let i = 0; i < 30; i++) s = tdsMgL / 1e3 / density(t, Math.min(s, S_MAX));
  if (s > S_MAX) throw new RangeError(`TDS ${tdsMgL} mg/L is above the supported ${S_MAX * 1000} g/kg.`);
  return s;
}

/** TDS in mg/L at temperature t for mass-fraction salinity s. */
export const tdsFromSalinity = (s: number, t = 25) => s * density(t, s) * 1e3;
