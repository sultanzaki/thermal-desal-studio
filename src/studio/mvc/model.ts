/** MVC (mechanical vapor compression) design model: single-effect evaporator, one compressor stage, one lumped feed pre-heater.
 *
 *  Design problem: for a required distillate capacity and a chosen evaporator temperature and compressor temperature lift, find
 *  the compressor power, evaporator and pre-heater areas, and the temperatures the products leave at.
 *
 *  Model:
 *   - Brine in the evaporator is at the blowdown salinity and boils at `brineT`; the vapor is pure water at brineT − BPE.
 *     Feed F = D / (1 − Sf/Sb) (salt-free distillate).
 *   - Vapor reaches the compressor as saturated vapor `suctionLoss` K below the evaporator vapor temperature. The compressor raises the
 *     saturation temperature by `lift`; real work = isentropic work / efficiency (IAPWS-IF97 region 2 steam).
 *   - The compressed vapor is desuperheated and condensed on the evaporator tubes at the discharge saturation temperature. The
 *     driving force of the evaporator is that temperature minus the brine temperature.
 *   - A lumped counter-current pre-heater warms the feed from the products (distillate and blowdown). The evaporator energy balance
 *     fixes the temperature the feed must reach; the pre-heater balance then fixes the temperature the products leave at.
 *   - Not modelled: multi-effect MVC, non-condensable gases and venting, pumps, makeup heat, heat loss, compressor map.
 *  Units: kg/s, °C, kW, kPa, kg/kg, m². */
import {
  area, bpe, enthalpy, isentropicCompression, liquidEnthalpy, lmtd, S_MAX, satPressure, specificThermalEnergy, steamAt,
  steamTemperatureFromH, temperatureFromEnthalpy, type SteamState,
} from '../thermo/index.ts';
import { uEvaporator } from '../med/model.ts';

export interface MvcInput {
  capacity: number;
  /** Brine boiling temperature in the evaporator, °C. */
  brineT: number;
  /** Increase of saturation temperature across the compressor, K. */
  lift: number;
  /** Temperature drop of the vapor between evaporator and compressor suction, K. */
  suctionLoss: number;
  /** Isentropic efficiency of the compressor. */
  etaIsentropic: number;
  /** Combined motor, drive and mechanical efficiency (electric power = shaft power / this). */
  etaElectric: number;
  seawaterT: number;
  feedS: number;
  blowdownS: number;
  /** Smallest acceptable temperature difference at the cold end of the pre-heater, K. */
  minApproach: number;
  /** Number of compressors working in parallel (for the per-machine volume flow). */
  compressors: number;
  uEvaporator?: number;
  uPreheater?: number;
}

export const DEFAULT_MVC: MvcInput = {
  capacity: 1000, brineT: 65, lift: 5.5, suctionLoss: 0.5, etaIsentropic: 0.75, etaElectric: 0.92, seawaterT: 28,
  feedS: 0.04, blowdownS: 0.07, minApproach: 2, compressors: 1,
};

export interface MvcResult {
  input: MvcInput;
  distillate: number; feed: number; blowdown: number; recovery: number;
  vaporT: number; bpe: number;
  suction: SteamState; discharge: SteamState; dischargeSat: number;
  compressionRatio: number;
  specificWork: number;          // kJ/kg of vapor, real
  shaftPower: number; electricPower: number;     // kW
  specificEnergy: number;        // kWh/m³, electric
  suctionVolumeFlow: number;     // m³/s
  volumeFlowPerMachine: number;
  evaporator: { duty: number; tc: number; tb: number; dt: number; u: number; area: number };
  preheater: { duty: number; hotIn: number; hotOut: number; coldIn: number; coldOut: number; lmtd: number; u: number; area: number };
  feedPreheatedT: number; productsOutT: number;
  totalArea: number; specificArea: number;
  balance: { mass: number; salt: number; energy: number; energyPct: number };
  warnings: string[];
}

export class MvcError extends Error {}

export function validateMvc(c: MvcInput): void {
  const bad = (m: string) => { throw new MvcError(m); };
  const f = (v: number, lo: number, hi: number, label: string) => { if (!Number.isFinite(v) || v < lo || v > hi) bad(`${label} must be between ${lo} and ${hi}.`); };
  f(c.capacity, 1, 1e6, 'Capacity (m³/day)');
  f(c.brineT, 30, 100, 'Brine temperature (°C)');
  f(c.lift, 1, 30, 'Compressor temperature lift (K)');
  f(c.suctionLoss, 0, 5, 'Suction loss (K)');
  f(c.etaIsentropic, 0.4, 0.95, 'Isentropic efficiency');
  f(c.etaElectric, 0.5, 1, 'Electric efficiency');
  f(c.seawaterT, 0, 45, 'Seawater temperature (°C)');
  f(c.feedS, 0.005, 0.08, 'Seawater salinity (kg/kg)');
  f(c.blowdownS, 0.01, S_MAX, 'Blowdown salinity (kg/kg)');
  f(c.minApproach, 0.5, 10, 'Minimum approach (K)');
  if (!Number.isInteger(c.compressors) || c.compressors < 1 || c.compressors > 50) bad('Number of compressors must be a whole number from 1 to 50.');
  if (c.uEvaporator !== undefined) f(c.uEvaporator, 0.2, 8, 'U evaporator (kW/m²K)');
  if (c.uPreheater !== undefined) f(c.uPreheater, 0.2, 8, 'U pre-heater (kW/m²K)');
  if (c.blowdownS <= c.feedS) bad('Blowdown salinity must exceed seawater salinity.');
  if (c.seawaterT >= c.brineT - 5) bad('Seawater must be at least 5 K colder than the brine.');
}

export function solveMvc(c: MvcInput): MvcResult {
  validateMvc(c);
  const D = c.capacity * 1000 / 86400, F = D / (1 - c.feedS / c.blowdownS), B = F - D;
  // Vapor temperature: brine boils at brineT, vapor sits BPE below it.
  let tv = c.brineT - 0.5;
  for (let k = 0; k < 30; k++) tv = c.brineT - bpe(tv, c.blowdownS);
  const tSuction = tv - c.suctionLoss, tDis = tSuction + c.lift;
  if (tDis > 100) throw new MvcError(`Discharge saturation temperature ${tDis.toFixed(1)} °C is above the supported 100 °C. Lower the brine temperature or the lift.`);
  const pDis = satPressure(tDis);
  const comp = isentropicCompression(tSuction, pDis);
  const wReal = comp.work / c.etaIsentropic, h2 = comp.inlet.h + wReal;
  // Real discharge state: temperature at the discharge pressure that has enthalpy h2.
  const outlet = steamAt(steamTemperatureFromH(h2, pDis), pDis);
  const hfC = liquidEnthalpy(tDis);
  const Q = D * (h2 - hfC);
  const tcEff = tDis, dtEv = tcEff - c.brineT;
  const hB = enthalpy(c.brineT, c.blowdownS);
  // Evaporator balance fixes the enthalpy the feed must have on arrival.
  const hFeedIn = (D * comp.inlet.h + B * hB - Q) / F;
  let tFeed: number;
  try { tFeed = temperatureFromEnthalpy(hFeedIn, c.feedS); } catch { throw new MvcError('The evaporator balance needs a feed temperature outside 0–120 °C; check the inputs.'); }
  // Pre-heater: feed gains what the products lose; products leave at a common temperature.
  const duty = F * (enthalpy(tFeed, c.feedS) - enthalpy(c.seawaterT, c.feedS));
  const hotOutResid = (t: number) => D * (hfC - liquidEnthalpy(t)) + B * (hB - enthalpy(t, c.blowdownS)) - duty;
  let lo = 0, hi = c.brineT;
  if (hotOutResid(lo) < 0) throw new MvcError('The products cannot give up enough heat to bring the feed to the required temperature.');
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (hotOutResid(mid) > 0) lo = mid; else hi = mid; }
  const tOut = (lo + hi) / 2;
  if (tOut - c.seawaterT < c.minApproach - 1e-9) throw new MvcError(`The compressor adds too little heat: the products would leave only ${(tOut - c.seawaterT).toFixed(1)} K above the seawater, below the ${c.minApproach} K minimum approach. Raise the temperature lift or the brine temperature.`);
  if (!(dtEv > 0.2)) throw new MvcError(`The evaporator driving force ${dtEv.toFixed(2)} K is too small: the lift (${c.lift} K) must exceed the boiling point elevation and suction loss.`);
  const thotIn = (D * tDis + B * c.brineT) / (D + B);
  const d1 = thotIn - tFeed, d2 = tOut - c.seawaterT;
  if (!(d1 > 0) || !(d2 > 0)) throw new MvcError('The pre-heater has a temperature cross: the feed would end hotter than the products entering it.');
  const lm = lmtd(d1, d2), up = c.uPreheater ?? 3.0, ue = c.uEvaporator ?? uEvaporator(c.brineT);
  const evap = { duty: Q, tc: tcEff, tb: c.brineT, dt: dtEv, u: ue, area: area(Q, ue, dtEv) };
  const ph = { duty, hotIn: thotIn, hotOut: tOut, coldIn: c.seawaterT, coldOut: tFeed, lmtd: lm, u: up, area: area(duty, up, lm) };
  const shaft = D * wReal, electric = shaft / c.etaElectric;
  const volume = D * comp.inlet.v;
  // Whole plant: feed at seawater temperature plus work on the vapor in; products out.
  const inE = F * enthalpy(c.seawaterT, c.feedS) + shaft;
  const outE = D * liquidEnthalpy(tOut) + B * enthalpy(tOut, c.blowdownS);
  const energy = inE - outE;
  const warnings: string[] = [];
  if (c.brineT > 70) warnings.push(`Brine temperature ${c.brineT} °C is above 70 °C: scaling without antiscalant is likely.`);
  if (c.blowdownS > 0.07) warnings.push(`Blowdown salinity ${(c.blowdownS * 1000).toFixed(0)} g/kg is above 70 g/kg: calcium sulphate scale is likely.`);
  if (dtEv < 1.5) warnings.push(`Evaporator driving force is ${dtEv.toFixed(2)} K: the evaporator will be very large.`);
  if (outlet.t - tDis > 40) warnings.push(`Discharge superheat is ${(outlet.t - tDis).toFixed(0)} K: desuperheating by distillate spray is needed before the condenser.`);
  if (pDis / comp.inlet.p > 2.5) warnings.push(`Pressure ratio ${(pDis / comp.inlet.p).toFixed(2)}: single-stage compression of water vapor is usually limited to about 2 to 2.5.`);
  const total = evap.area + ph.area;
  return {
    input: c, distillate: D, feed: F, blowdown: B, recovery: D / F, vaporT: tv, bpe: c.brineT - tv, suction: comp.inlet, discharge: outlet, dischargeSat: tDis,
    compressionRatio: pDis / comp.inlet.p, specificWork: wReal, shaftPower: shaft, electricPower: electric, specificEnergy: specificThermalEnergy(electric, D),
    suctionVolumeFlow: volume, volumeFlowPerMachine: volume / c.compressors, evaporator: evap, preheater: ph, feedPreheatedT: tFeed, productsOutT: tOut,
    totalArea: total, specificArea: total / c.capacity,
    balance: { mass: F - D - B, salt: F * c.feedS - B * c.blowdownS, energy, energyPct: Math.abs(energy) / Math.max(shaft, 1e-9) * 100 }, warnings,
  };
}

