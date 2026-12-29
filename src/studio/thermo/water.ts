/** Pure water and saturated steam. Units: T in °C, P in kPa, enthalpy in kJ/kg.
 *
 *  - Saturation pressure and temperature: IAPWS-IF97 region 4 (closed form, R7-97(2012) eq. 29-31).
 *  - Liquid enthalpy, latent heat: Sharqawy, Lienhard, Zubair (2010), Desalination and Water Treatment 16, 354-380,
 *    pure-water correlations (valid 10-120 °C for enthalpy, 0-200 °C for latent heat).
 *  Accuracy against IAPWS-IF97 is checked in tests/thermo.test.ts. */

const N = [0, 0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7,
  0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3];

export const T_MIN = 0, T_MAX = 200;

function checkT(t: number, lo = T_MIN, hi = T_MAX) {
  if (!Number.isFinite(t) || t < lo || t > hi) throw new RangeError(`Temperature ${t} °C is outside ${lo}–${hi} °C.`);
}

/** Saturation pressure of pure water, kPa. 0.01–200 °C here (the IF97 region reaches 373.946 °C). */
export function satPressure(t: number): number {
  checkT(t);
  const T = t + 273.15, th = T + N[9] / (T - N[10]);
  const A = th * th + N[1] * th + N[2], B = N[3] * th * th + N[4] * th + N[5], C = N[6] * th * th + N[7] * th + N[8];
  return 1000 * (2 * C / (-B + Math.sqrt(B * B - 4 * A * C))) ** 4;
}

/** Saturation temperature of pure water, °C, for a pressure in kPa. */
export function satTemperature(pKpa: number): number {
  if (!Number.isFinite(pKpa) || pKpa < 0.5 || pKpa > 1555) throw new RangeError(`Pressure ${pKpa} kPa is outside 0.5–1555 kPa.`);
  const be = (pKpa / 1000) ** 0.25;
  const E = be * be + N[3] * be + N[6], F = N[1] * be * be + N[4] * be + N[7], G = N[2] * be * be + N[5] * be + N[8];
  const D = 2 * G / (-F - Math.sqrt(F * F - 4 * E * G));
  return (N[10] + D - Math.sqrt((N[10] + D) ** 2 - 4 * (N[9] + N[10] * D))) / 2 - 273.15;
}

/** Enthalpy of liquid water at temperature t (near saturation pressure), kJ/kg. Datum: liquid water at the triple point ≈ 0. */
export function liquidEnthalpy(t: number): number {
  checkT(t, 0, 120);
  return (141.355 + 4202.07 * t - 0.535 * t * t + 0.004 * t ** 3) / 1000;
}

/** Latent heat of vaporization of pure water, kJ/kg. */
export function latentHeat(t: number): number {
  checkT(t, 0, 200);
  return (2.5008991412e6 - 2.3691806479e3 * t + 2.6776439436e-1 * t * t - 8.1027544602e-3 * t ** 3 - 2.0799346624e-5 * t ** 4) / 1000;
}

/** Enthalpy of saturated steam at saturation temperature t, kJ/kg. */
export const vaporEnthalpy = (t: number) => liquidEnthalpy(t) + latentHeat(t);
