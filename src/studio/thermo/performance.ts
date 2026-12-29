/** Sizing and performance indicators shared by MED, MSF and vapor-compression models. */

/** Log-mean temperature difference, K, from the two terminal differences. Falls back to the mean when they are nearly equal. */
export function lmtd(dt1: number, dt2: number): number {
  if (!(dt1 > 0) || !(dt2 > 0)) throw new RangeError('Both terminal temperature differences must be positive (temperature cross).');
  return Math.abs(dt1 - dt2) < 1e-6 * Math.max(dt1, dt2) ? (dt1 + dt2) / 2 : (dt1 - dt2) / Math.log(dt1 / dt2);
}

/** Heat transfer area, m², from duty (kW), overall coefficient U (kW/m²·K) and driving force (K). */
export function area(dutyKw: number, u: number, dt: number): number {
  if (!(u > 0) || !(dt > 0)) throw new RangeError('U and the temperature difference must be positive.');
  return dutyKw / (u * dt);
}

/** Gained output ratio: kg of distillate per kg of heating steam. */
export const gor = (distillate: number, heatingSteam: number) => distillate / heatingSteam;

/** Performance ratio: kg of distillate per 2326 kJ of heat input (the heat of 1 kg steam by the traditional definition). */
export const performanceRatio = (distillate: number, heatKw: number) => distillate * 2326 / heatKw;

/** Specific thermal energy, kWh per m³ of distillate (distillate density 1000 kg/m³ by default). */
export const specificThermalEnergy = (heatKw: number, distillate: number, rho = 1000) => heatKw * rho / (distillate * 3600);

/** Recovery of a plant that rejects a brine blowdown: D / F, and the salt balance relating feed and blowdown salinity. */
export const recovery = (distillate: number, feed: number) => distillate / feed;

/** Distillate flow for a feed F at salinity sf and a blowdown at salinity sb (distillate carries no salt): D = F (1 − sf/sb). */
export function distillateFromBlowdown(feed: number, sf: number, sb: number): number {
  if (!(sb > sf)) throw new RangeError('Blowdown salinity must exceed feed salinity.');
  return feed * (1 - sf / sb);
}

/** Concentration factor sb/sf for a recovery D/F. */
export const concentrationFactor = (rec: number) => 1 / (1 - rec);

/** Non-equilibrium allowance, K (El-Dessouky and Ettouney, 2002, Fundamentals of Salt Water Desalination):
 *  NEA = 33 · ΔT^0.55 / T_v, ΔT the flash temperature drop of the stage (K) and T_v the vapor temperature (°C). */
export function nonEquilibriumAllowance(flashDrop: number, tVapor: number): number {
  if (!(flashDrop >= 0) || !(tVapor > 0)) throw new RangeError('Flash drop must be ≥ 0 and the vapor temperature positive.');
  return 33 * flashDrop ** 0.55 / tVapor;
}
