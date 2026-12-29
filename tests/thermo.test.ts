import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as th from '../src/studio/thermo/index.ts';

const ref = JSON.parse(readFileSync(new URL('./fixtures/thermo-reference.json', import.meta.url), 'utf8')) as {
  steam: { t: number; p_kpa: number; hf: number; hg: number; hfg: number }[];
  seawater: { t: number; s: number; rho: number; cp: number; h: number }[];
  bpe: { t: number; s: number; bpe: number }[];
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const near = (a: number, b: number, tol: number, what: string) => assert.ok(rel(a, b) <= tol, `${what}: ${a} vs ${b} (${(rel(a, b) * 100).toFixed(3)} %)`);

test('steam: saturation pressure matches IAPWS-IF97 and the 100 °C anchor', () => {
  near(th.satPressure(100), 101.4180, 1e-5, 'Psat(100 °C)');
  for (const r of ref.steam) near(th.satPressure(r.t), r.p_kpa, 1e-5, `Psat(${r.t})`);
});
test('steam: Tsat inverts Psat', () => {
  for (const t of [5, 25, 60, 100, 150, 195]) assert.ok(Math.abs(th.satTemperature(th.satPressure(t)) - t) < 1e-6, `T=${t}`);
});
test('steam: liquid enthalpy, vapor enthalpy and latent heat track IAPWS-IF97 (10–120 °C)', () => {
  for (const r of ref.steam) {
    near(th.liquidEnthalpy(r.t), r.hf, 0.003, `hf(${r.t})`);
    near(th.latentHeat(r.t), r.hfg, 0.002, `hfg(${r.t})`);
    near(th.vaporEnthalpy(r.t), r.hg, 0.001, `hg(${r.t})`);
  }
});
test('seawater: density, specific heat and enthalpy track IAPWS-08 (0–80 °C, 0–120 g/kg)', () => {
  for (const r of ref.seawater) {
    // IAPWS-08 is only reliable up to 0.12 kg/kg at low temperature; above 60 °C and 70 g/kg it departs from the measured data the MIT correlation was fitted to.
    if (!(r.t >= 60 && r.s >= 0.07)) near(th.density(r.t, r.s), r.rho, 0.003, `rho(${r.t},${r.s})`);
    near(th.specificHeat(r.t, r.s), r.cp, 0.005, `cp(${r.t},${r.s})`);
    if (r.t >= 10) assert.ok(Math.abs(th.enthalpy(r.t, r.s) - r.h) < 0.5, `h(${r.t},${r.s}) ${th.enthalpy(r.t, r.s)} vs ${r.h}`);
  }
});
test('seawater: textbook anchor 35 g/kg at 25 °C', () => {
  near(th.density(25, 0.035), 1023.3, 0.002, 'rho');
  assert.ok(th.specificHeat(25, 0.035) > 3.97 && th.specificHeat(25, 0.035) < 4.01);
});
test('seawater: boiling point elevation tracks the IAPWS-08 chemical-potential result', () => {
  for (const r of ref.bpe) assert.ok(Math.abs(th.bpe(r.t, r.s) - r.bpe) < 0.03 + 0.06 * r.bpe, `BPE(${r.t},${r.s}) ${th.bpe(r.t, r.s)} vs ${r.bpe}`);
  assert.equal(th.bpe(60, 0), 0);
  assert.ok(th.bpe(60, 0.07) > th.bpe(60, 0.035));
});
test('seawater: vapor pressure is lower than pure water, and latent heat shrinks with salt', () => {
  assert.ok(th.vaporPressure(50, 0.035) < th.satPressure(50));
  assert.ok(th.brineLatentHeat(50, 0.07) < th.latentHeat(50));
});
test('seawater: ranges are enforced', () => {
  assert.throws(() => th.enthalpy(130, 0.035), RangeError);
  assert.throws(() => th.density(25, 0.2), RangeError);
  assert.throws(() => th.satPressure(-5), RangeError);
});
test('seawater: temperatureFromEnthalpy inverts enthalpy; TDS conversion round-trips', () => {
  for (const [t, s] of [[20, 0.035], [70, 0.07], [110, 0.05]]) assert.ok(Math.abs(th.temperatureFromEnthalpy(th.enthalpy(t, s), s) - t) < 1e-6);
  const s = th.salinityFromTds(45000, 25);
  assert.ok(Math.abs(th.tdsFromSalinity(s, 25) - 45000) < 1e-3);
  assert.ok(s > 0.043 && s < 0.044);
});

test('mixing conserves mass, salt and energy', () => {
  const a = th.brine(10, 30, 0.035), b = th.brine(4, 60, 0.07);
  const m = th.mix([a, b]);
  const c = th.closure([a, b], [m]);
  assert.ok(Math.abs(c.mass) < 1e-9 && Math.abs(c.salt) < 1e-9 && Math.abs(c.energy) < 1e-6, JSON.stringify(c));
  assert.ok(m.t > 30 && m.t < 60);
});
test('flash: closes the balances, brine leaves above vapor temperature by its BPE, more drop gives more vapor', () => {
  const feed = th.brine(100, 70, 0.045);
  const f = th.flash(feed, 65);
  const c = th.closure([feed], [f.brine], [], [f.vapor]);
  assert.ok(Math.abs(c.mass) < 1e-9 && Math.abs(c.salt) < 1e-7 && Math.abs(c.energy) < 1e-3, JSON.stringify(c));
  assert.ok(f.vapor.m > 0 && f.brine.s > feed.s);
  assert.ok(Math.abs(f.brine.t - (65 + th.bpe(65, f.brine.s))) < 1e-9);
  assert.ok(th.flash(feed, 60).vapor.m > f.vapor.m);
  assert.equal(th.flash(feed, 80).vapor.m, 0);   // already cooler than the flash temperature
  const withNea = th.flash(feed, 65, 0.3);
  assert.ok(withNea.vapor.m < f.vapor.m, 'a non-equilibrium allowance leaves less vapor');
});
test('flash: yield matches the textbook estimate m·cp·ΔT/hfg', () => {
  const feed = th.brine(100, 70, 0.035), f = th.flash(feed, 65);
  const approx = 100 * 3.99 * (70 - 65 - th.bpe(65, 0.035)) / th.latentHeat(65);
  assert.ok(rel(f.vapor.m, approx) < 0.06, `${f.vapor.m} vs ${approx}`);
});

test('performance: LMTD, area, GOR and specific energy', () => {
  assert.ok(Math.abs(th.lmtd(10, 10) - 10) < 1e-9);
  assert.ok(Math.abs(th.lmtd(20, 5) - 15 / Math.log(4)) < 1e-9);
  assert.throws(() => th.lmtd(5, -1), RangeError);
  assert.equal(th.area(1000, 2.5, 4), 100);
  assert.equal(th.gor(9, 1), 9);
  assert.ok(Math.abs(th.performanceRatio(1, 2326) - 1) < 1e-12);
  assert.ok(Math.abs(th.specificThermalEnergy(3600, 1) - 1000) < 1e-9);   // 3600 kW over 3.6 m3/h of distillate = 1000 kWh per m3
});
test('performance: recovery and blowdown salt balance', () => {
  const d = th.distillateFromBlowdown(100, 0.035, 0.07);
  assert.equal(d, 50);
  assert.equal(th.concentrationFactor(th.recovery(d, 100)), 2);
  assert.throws(() => th.distillateFromBlowdown(100, 0.07, 0.035), RangeError);
});
test('performance: NEA is in the textbook range (0.1–1 K) for typical stages', () => {
  const n = th.nonEquilibriumAllowance(2.5, 60);
  assert.ok(n > 0.1 && n < 1, String(n));
});

test('steam: superheated enthalpy, entropy and volume match IAPWS-IF97 region 2', () => {
  const ref = JSON.parse(readFileSync(new URL('./fixtures/thermo-reference.json', import.meta.url), 'utf8')) as { superheated: { t: number; p: number; h: number; s: number; v: number }[]; compression: { t1: number; p2: number; h1: number; h2s: number; t2s: number }[]; satliquid: { t: number; h: number; s: number }[] };
  for (const r of ref.superheated) {
    const x = th.steamAt(r.t, r.p);
    near(x.h, r.h, 1e-6, `h(${r.t},${r.p})`); near(x.s, r.s, 1e-6, `s(${r.t},${r.p})`); near(x.v, r.v, 1e-6, `v(${r.t},${r.p})`);
  }
  for (const r of ref.satliquid) { const f = th.satLiquid(r.t); near(f.h, r.h, 1e-4, `hf(${r.t})`); near(f.s, r.s, 1e-4, `sf(${r.t})`); }
  for (const r of ref.compression) {
    const c = th.isentropicCompression(r.t1, r.p2);
    near(c.inlet.h, r.h1, 1e-5, 'h1'); near(c.outlet.h, r.h2s, 1e-5, `h2s(${r.t1}->${r.p2})`); assert.ok(Math.abs(c.outlet.t - r.t2s) < 0.05);
  }
  assert.throws(() => th.isentropicCompression(60, 10), RangeError);
});
test('steam: inverse functions and wet states are consistent', () => {
  const x = th.steamAt(120, 60);
  assert.ok(Math.abs(th.steamTemperatureFromH(x.h, 60) - 120) < 1e-6);
  const g = th.satVapor(60), f = th.satLiquid(60);
  assert.ok(Math.abs(th.entropyFromHP(g.h, g.p) - g.s) < 1e-6);
  const half = th.entropyFromHP((g.h + f.h) / 2, g.p);
  assert.ok(half > f.s && half < g.s);
  assert.ok(Math.abs(th.enthalpyFromSP(half, g.p) - (g.h + f.h) / 2) < 1e-6);
});

test('ejector: energy and momentum bookkeeping, plausible entrainment, and trends', () => {
  const base = { pMotive: 800, pSuction: 20, pDischarge: 40 };
  const r = th.solveEjector(base);
  assert.ok(r.entrainmentRatio > 0.3 && r.entrainmentRatio < 2.5, String(r.entrainmentRatio));
  assert.equal(r.compressionRatio, 2); assert.equal(r.expansionRatio, 40);
  // discharge enthalpy is the mass-weighted stagnation enthalpy of the two inlet streams
  const hm = th.satVapor(th.satTemperature(800)).h, he = th.satVapor(th.satTemperature(20)).h;
  assert.ok(Math.abs(r.dischargeH - (hm + r.entrainmentRatio * he) / (1 + r.entrainmentRatio)) < 1e-9);
  assert.ok(r.superheat >= 0 && r.quality <= 1);
  assert.ok(th.solveEjector({ ...base, pMotive: 1200 }).entrainmentRatio > r.entrainmentRatio, 'more motive pressure entrains more');
  assert.ok(th.solveEjector({ ...base, pDischarge: 30 }).entrainmentRatio > r.entrainmentRatio, 'less compression entrains more');
  assert.ok(th.solveEjector({ ...base, etaDiffuser: 0.7 }).entrainmentRatio < r.entrainmentRatio);
  assert.throws(() => th.solveEjector({ pMotive: 800, pSuction: 5, pDischarge: 600 }), th.EjectorError);
  assert.throws(() => th.solveEjector({ ...base, pDischarge: 10 }), th.EjectorError);
  assert.throws(() => th.solveEjector({ ...base, etaNozzle: 1.5 }), th.EjectorError);
});
