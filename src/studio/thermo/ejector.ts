/** One-dimensional steam-jet ejector (thermocompressor) model.
 *
 *  Motive steam (saturated vapor at pMotive) expands in the nozzle to the suction pressure; the entrained vapor (saturated
 *  at pSuction) is picked up and mixed with momentum conservation; the mixed stream is recompressed in the diffuser to the
 *  discharge pressure. Efficiencies lump the real losses: nozzle (velocity), mixing (momentum) and diffuser (pressure recovery).
 *  Based on the standard constant-pressure-mixing treatment (Keenan, Neumann and Lustwerk 1950; Huang et al. 1999).
 *  Properties: IAPWS-IF97 region 2 plus saturation line (steam.ts). Units: kPa, kJ/kg, m/s. */
import { enthalpyFromSP, entropyFromHP, satLiquid, satVapor, steamAt, steamTemperatureFromH } from './steam.ts';
import { satTemperature } from './water.ts';

export interface EjectorInput {
  pMotive: number;
  pSuction: number;
  pDischarge: number;
  etaNozzle?: number;
  etaMixing?: number;
  etaDiffuser?: number;
}
export interface EjectorResult {
  /** Entrained vapor per kg of motive steam. */
  entrainmentRatio: number;
  compressionRatio: number;
  expansionRatio: number;
  nozzleVelocity: number;
  /** Discharge state: enthalpy (kJ/kg), temperature (°C), superheat above saturation (K) and vapor quality (1 = dry). */
  dischargeH: number;
  dischargeT: number;
  superheat: number;
  quality: number;
}

export const DEFAULT_EJECTOR = { etaNozzle: 0.9, etaMixing: 0.9, etaDiffuser: 0.85 };

export class EjectorError extends Error {}

export function solveEjector(input: EjectorInput): EjectorResult {
  const { pMotive, pSuction, pDischarge } = input;
  const eN = input.etaNozzle ?? DEFAULT_EJECTOR.etaNozzle, eM = input.etaMixing ?? DEFAULT_EJECTOR.etaMixing, eD = input.etaDiffuser ?? DEFAULT_EJECTOR.etaDiffuser;
  for (const [v, l] of [[eN, 'nozzle'], [eM, 'mixing'], [eD, 'diffuser']] as const) if (!(v > 0.3 && v <= 1)) throw new EjectorError(`The ${l} efficiency must be between 0.3 and 1.`);
  if (!(pSuction > 0 && pDischarge > pSuction && pMotive > pDischarge)) throw new EjectorError('Pressures must satisfy motive > discharge > suction > 0.');
  if (pMotive > 1500 || pSuction < 1) throw new EjectorError('Motive pressure up to 1500 kPa and suction pressure from 1 kPa are supported.');
  const tm = satTemperature(pMotive), te = satTemperature(pSuction);
  const m = satVapor(tm), e = satVapor(te);
  // Nozzle: isentropic expansion to the suction pressure (wet), actual drop scaled by efficiency.
  const hNs = enthalpyFromSP(m.s, pSuction);
  const dhN = eN * (m.h - hNs);
  const u = Math.sqrt(2000 * dhN);
  const residual = (ra: number) => {
    const h0 = (m.h + ra * e.h) / (1 + ra);
    const uMix = eM * u / (1 + ra);
    const ke = uMix * uMix / 2000;
    const hMix = h0 - ke;
    const sMix = entropyFromHP(hMix, pSuction);
    return enthalpyFromSP(sMix, pDischarge) - (hMix + eD * ke);   // > 0: the diffuser cannot reach the discharge pressure
  };
  let lo = 1e-4, hi = 20;
  if (residual(lo) > 0) throw new EjectorError('The ejector cannot reach this discharge pressure from this motive pressure, even with almost no entrainment. Raise the motive pressure or lower the compression ratio.');
  if (residual(hi) < 0) hi = 1e3;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (residual(mid) < 0) lo = mid; else hi = mid; }
  const ra = (lo + hi) / 2;
  const hD = (m.h + ra * e.h) / (1 + ra), ts = satTemperature(pDischarge), g = steamAt(ts, pDischarge);
  const f = satLiquid(ts);
  const dry = hD >= g.h;
  const tD = dry ? steamTemperatureFromH(hD, pDischarge) : ts;
  return {
    entrainmentRatio: ra, compressionRatio: pDischarge / pSuction, expansionRatio: pMotive / pSuction, nozzleVelocity: u,
    dischargeH: hD, dischargeT: tD, superheat: tD - ts, quality: dry ? 1 : (hD - f.h) / (g.h - f.h),
  };
}
