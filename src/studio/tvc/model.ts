/** MED-TVC design model: a MED plant whose heating steam is produced by a thermocompressor (steam-jet ejector).
 *
 *  Motive steam (high pressure) entrains vapor from the last effect and delivers the mix to the first effect at the heating
 *  steam pressure. The multi-effect part is the MED model unchanged ([med/model.ts]); this module adds:
 *   - the ejector (thermo/ejector.ts) between motive pressure, last-effect vapor pressure and heating steam pressure,
 *   - the split of the heating steam into motive steam M and entrained vapor E = Ra·M,
 *   - the reduced duty of the final condenser, because E no longer reaches it.
 *  The product is the same distillate as in the MED model: the entrained vapor condenses in effect 1 and is product, while the
 *  condensate of the motive steam returns to the boiler.
 *
 *  Not modelled: ejector off-design behaviour, desuperheating spray (the superheat of the discharge is reported and warned about),
 *  steam boiler, multiple ejectors, vapor taken from an intermediate effect. Units: kg/s, °C, kPa, kW. */
import { solveMed, DEFAULT_MED, MedError, validateMed, type MedInput, type MedResult } from '../med/model.ts';
import {
  DEFAULT_EJECTOR, EjectorError, enthalpy, liquidEnthalpy, performanceRatio, satPressure, satTemperature, solveEjector, specificThermalEnergy,
  satLiquid, satVapor, vaporEnthalpy, type EjectorResult,
} from '../thermo/index.ts';

export interface TvcInput extends MedInput {
  /** Motive steam pressure, kPa (saturated). */
  motiveP: number;
  etaNozzle: number;
  etaMixing: number;
  etaDiffuser: number;
}

export const DEFAULT_TVC: TvcInput = { ...DEFAULT_MED, effects: 6, steamT: 66, tbt: 63, lastVaporT: 40, motiveP: 800, ...DEFAULT_EJECTOR };

export interface TvcResult {
  med: MedResult;
  input: TvcInput;
  ejector: EjectorResult;
  pMotive: number; pSuction: number; pDischarge: number;
  motive: number;           // kg/s
  entrained: number;        // kg/s
  heatingSteam: number;     // kg/s into effect 1
  motiveDuty: number;       // kW, motive steam latent heat taken from the boiler
  gor: number;              // distillate / motive steam
  performanceRatio: number;
  specificEnergy: number;   // kWh/m³ of motive-steam latent heat
  gorMed: number;           // same plant without the ejector
  condenser: { vapor: number; duty: number; lmtd: number; area: number; cooling: number; coolingReject: number };
  totalArea: number; specificArea: number;
  balance: { mass: number; ejectorEnergy: number };
  warnings: string[];
}

export class TvcError extends Error {}

export function validateTvc(c: TvcInput): void {
  const bad = (m: string) => { throw new TvcError(m); };
  try { validateMed(c); } catch (e) { if (e instanceof MedError) throw new TvcError(e.message); throw e; }
  const p = (v: number, lo: number, hi: number, l: string) => { if (!Number.isFinite(v) || v < lo || v > hi) bad(`${l} must be between ${lo} and ${hi}.`); };
  p(c.motiveP, 100, 1500, 'Motive steam pressure (kPa)');
  p(c.etaNozzle, 0.3, 1, 'Nozzle efficiency'); p(c.etaMixing, 0.3, 1, 'Mixing efficiency'); p(c.etaDiffuser, 0.3, 1, 'Diffuser efficiency');
}

export function solveTvc(c: TvcInput): TvcResult {
  validateTvc(c);
  let med: MedResult;
  try { med = solveMed(c); } catch (e) { if (e instanceof MedError) throw new TvcError(e.message); throw e; }
  const pDis = satPressure(c.steamT), pSuc = satPressure(c.lastVaporT);
  let ej: EjectorResult;
  try { ej = solveEjector({ pMotive: c.motiveP, pSuction: pSuc, pDischarge: pDis, etaNozzle: c.etaNozzle, etaMixing: c.etaMixing, etaDiffuser: c.etaDiffuser }); }
  catch (e) { if (e instanceof EjectorError) throw new TvcError(e.message); throw e; }
  const S = med.steam, M = S / (1 + ej.entrainmentRatio), E = S - M;
  const tc = med.condenser.tc;
  const lamC = vaporEnthalpy(tc) - liquidEnthalpy(tc);
  const vaporToCondenser = med.condenser.duty / lamC;
  if (E > vaporToCondenser) throw new TvcError(`The ejector would entrain ${E.toFixed(1)} kg/s but only ${vaporToCondenser.toFixed(1)} kg/s of vapor leaves the last effect. Lower the motive pressure or raise the heating steam temperature.`);
  const duty = med.condenser.duty - E * lamC;
  const dh = enthalpy(c.coolingOutT, c.feedS) - enthalpy(c.seawaterT, c.feedS);
  const cooling = duty / dh;
  if (cooling < med.feed - 1e-9) throw new TvcError(`After the ejector takes ${E.toFixed(1)} kg/s of vapor the condenser warms only ${cooling.toFixed(1)} kg/s of seawater to ${c.coolingOutT} °C, but the plant needs ${med.feed.toFixed(1)} kg/s of feed. Lower the cooling outlet temperature.`);
  const lmtd = med.condenser.lmtd, area = duty / (med.condenser.u * lmtd);
  const tm = satTemperature(c.motiveP), hm = satVapor(tm).h;
  const motiveDuty = M * (hm - satLiquid(tm).h);
  const D = med.distillate, effectsArea = med.effects.reduce((a, e) => a + e.area, 0);
  const total = effectsArea + area;
  const warnings = [...med.warnings];
  if (ej.superheat > 60) warnings.push(`Ejector discharge is ${ej.superheat.toFixed(0)} K superheated: very large for a desuperheater; check the ejector efficiencies.`);
  if (ej.entrainmentRatio < 0.3) warnings.push(`Entrainment ratio ${ej.entrainmentRatio.toFixed(2)} is low: the thermocompressor saves little steam at this motive pressure.`);
  if (pDis / pSuc > 6) warnings.push(`Compression ratio ${(pDis / pSuc).toFixed(1)} is high for one ejector; plants usually stay below about 5.`);
  return {
    med, input: c, ejector: ej, pMotive: c.motiveP, pSuction: pSuc, pDischarge: pDis, motive: M, entrained: E, heatingSteam: S, motiveDuty,
    gor: D / M, performanceRatio: performanceRatio(D, motiveDuty), specificEnergy: specificThermalEnergy(motiveDuty, D), gorMed: med.gor,
    condenser: { vapor: vaporToCondenser - E, duty, lmtd, area, cooling, coolingReject: cooling - med.feed },
    totalArea: total, specificArea: total / c.capacity,
    balance: { mass: S - M - E, ejectorEnergy: (M * hm + E * satVapor(c.lastVaporT).h) - S * ej.dischargeH },
    warnings,
  };
}
