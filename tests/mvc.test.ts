import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MVC, MvcError, solveMvc, validateMvc, type MvcInput } from '../src/studio/mvc/model.ts';
import { buildMvcDocument } from '../src/studio/mvc/report.ts';
import { isentropicCompression, satTemperature } from '../src/studio/thermo/index.ts';

const run = (o: Partial<MvcInput> = {}) => solveMvc({ ...DEFAULT_MVC, ...o });
const cases: Partial<MvcInput>[] = [{}, { lift: 4 }, { lift: 10 }, { brineT: 55, lift: 9 }, { capacity: 5000, compressors: 4 }, { etaIsentropic: 0.65 }, { seawaterT: 15 }, { blowdownS: 0.06 }];

test('MVC: mass, salt and energy balances close for the whole plant', () => {
  for (const o of cases) {
    const r = run(o);
    assert.ok(Math.abs(r.balance.mass) < 1e-9 && Math.abs(r.balance.salt) < 1e-9, JSON.stringify(o));
    assert.ok(r.balance.energyPct < 1e-6, `energy ${JSON.stringify(o)} ${r.balance.energyPct} %`);
  }
});
test('MVC: capacity and salt balance', () => {
  for (const o of cases) {
    const r = run(o), c = r.input;
    assert.ok(Math.abs(r.distillate * 86.4 - c.capacity) < 1e-9 * c.capacity);
    assert.ok(Math.abs(r.feed - r.distillate / (1 - c.feedS / c.blowdownS)) < 1e-12);
    assert.ok(Math.abs(r.recovery - (1 - c.feedS / c.blowdownS)) < 1e-12);
  }
});
test('MVC: compressor work matches the steam tables', () => {
  const r = run(), c = r.input;
  const t1 = c.brineT - r.bpe - c.suctionLoss, comp = isentropicCompression(t1, r.discharge.p);
  assert.ok(Math.abs(r.specificWork - comp.work / c.etaIsentropic) < 1e-9);
  assert.ok(Math.abs(satTemperature(r.discharge.p) - (t1 + c.lift)) < 1e-6);
  assert.ok(Math.abs(r.shaftPower - r.distillate * r.specificWork) < 1e-9);
  assert.ok(Math.abs(r.electricPower - r.shaftPower / c.etaElectric) < 1e-9);
  assert.ok(r.discharge.t > r.dischargeSat, 'real compression leaves the vapor superheated');
});
test('MVC: indicators are in a realistic range and trend the right way', () => {
  const r = run();
  assert.ok(r.specificEnergy > 8 && r.specificEnergy < 20, String(r.specificEnergy));
  assert.ok(r.bpe > 0.5 && r.bpe < 1.2);
  assert.ok(run({ lift: 12 }).specificEnergy > r.specificEnergy && run({ lift: 12 }).specificArea < r.specificArea, 'a bigger lift costs power and saves area');
  assert.ok(run({ etaIsentropic: 0.65 }).specificEnergy > r.specificEnergy);
  assert.ok(Math.abs(run({ capacity: 2000 }).specificEnergy - r.specificEnergy) < 1e-9, 'specific energy does not depend on scale');
  assert.ok(Math.abs(run({ capacity: 2000 }).specificArea - r.specificArea) < 1e-9);
  const big = run({ capacity: 5000, compressors: 4 });
  assert.ok(Math.abs(big.volumeFlowPerMachine * 4 - big.suctionVolumeFlow) < 1e-12);
});
test('MVC: the pre-heater recovers heat from both product streams', () => {
  const r = run(), p = r.preheater;
  assert.ok(p.hotIn > p.coldOut && p.hotOut > p.coldIn && p.hotOut - p.coldIn >= r.input.minApproach - 1e-9);
  assert.ok(r.feedPreheatedT < r.input.brineT && r.feedPreheatedT > r.input.seawaterT);
  assert.ok(Math.abs(p.duty - r.feed * (p.coldOut - p.coldIn) * 4) / p.duty < 0.1, 'duty is roughly feed·cp·ΔT');
});
test('MVC: fixed U scales area inversely', () => {
  const a = run({ uEvaporator: 2, uPreheater: 2 }), b = run({ uEvaporator: 4, uPreheater: 4 });
  assert.ok(Math.abs(a.totalArea / b.totalArea - 2) < 1e-9);
});
test('MVC: warnings', () => {
  assert.ok(run({ brineT: 75, lift: 5.5 }).warnings.some(w => /70 °C/.test(w)));
  assert.ok(run({ blowdownS: 0.075 }).warnings.some(w => /70 g\/kg/.test(w)));
  assert.equal(run().warnings.length, 0);
});
test('MVC: impossible designs are rejected with a reason', () => {
  assert.throws(() => run({ lift: 1.2 }), (e: Error) => e instanceof MvcError && /too little heat/.test(e.message));
  assert.throws(() => run({ brineT: 98, lift: 8 }), (e: Error) => e instanceof MvcError && /100 °C/.test(e.message));
  assert.throws(() => run({ capacity: NaN }), MvcError);
  assert.throws(() => run({ etaIsentropic: 1.2 }), MvcError);
  assert.throws(() => run({ blowdownS: 0.03 }), MvcError);
  assert.throws(() => validateMvc({ ...DEFAULT_MVC, compressors: 1.5 }), MvcError);
});
test('MVC: deterministic and fast', () => {
  const t = Date.now(); const a = run(); const ms = Date.now() - t;
  assert.deepEqual(a, run()); assert.ok(ms < 500, `${ms} ms`);
});
test('MVC report: lists inputs, results, heat exchangers and warnings', () => {
  const r = run({ brineT: 75, lift: 5.5 });
  const text = JSON.stringify(buildMvcDocument(r, 'Plant M', new Date('2026-01-02T00:00:00Z')));
  assert.ok(text.includes('Plant M') && text.includes('2026-01-02') && text.includes('Specific energy') && text.includes('Evaporator duty'));
  for (const w of r.warnings) assert.ok(text.includes(w.slice(0, 25)));
});
