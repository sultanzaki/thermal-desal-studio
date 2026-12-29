import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MED, MedError, solveMed, validateMed, type MedInput } from '../src/studio/med/model.ts';

const run = (o: Partial<MedInput> = {}) => solveMed({ ...DEFAULT_MED, ...o });
const cases: Partial<MedInput>[] = [
  {}, { feedMode: 'forward' }, { effects: 4 }, { effects: 8, steamT: 66 }, { effects: 10, steamT: 68, tbt: 65, lastVaporT: 38, feedMode: 'forward' },
  { capacity: 20000, tbt: 60, steamT: 63 }, { seawaterT: 20, coolingOutT: 30 }, { feedS: 0.035, blowdownS: 0.065 },
];

test('MED: mass, salt and energy balances close for the whole plant', () => {
  for (const o of cases) {
    const r = run(o);
    assert.ok(Math.abs(r.balance.mass) < 1e-6, `mass ${JSON.stringify(o)} ${r.balance.mass}`);
    assert.ok(Math.abs(r.balance.salt) < 1e-9, `salt ${JSON.stringify(o)} ${r.balance.salt}`);
    assert.ok(r.balance.energyPct < 1e-4, `energy ${JSON.stringify(o)} ${r.balance.energyPct} %`);
  }
});
test('MED: delivers the requested capacity, blowdown at the salinity limit, salt-free distillate balance', () => {
  for (const o of cases) {
    const r = run(o);
    assert.ok(Math.abs(r.distillate * 86.4 - r.input.capacity) < 1e-6 * r.input.capacity);
    const last = r.effects[r.effects.length - 1];
    assert.ok(Math.abs(last.salinity - r.input.blowdownS) < 1e-6, `${last.salinity}`);
    assert.ok(Math.abs(r.feed - r.distillate - r.blowdown) < 1e-6);
    assert.ok(Math.abs(r.recovery - (1 - r.input.feedS / r.input.blowdownS)) < 1e-9);
  }
});
test('MED: temperature profile is consistent (top brine, equal vapor steps, positive driving forces)', () => {
  const r = run();
  assert.ok(Math.abs(r.effects[0].tb - r.input.tbt) < 1e-6);
  assert.ok(Math.abs(r.effects[r.effects.length - 1].tv - r.input.lastVaporT) < 1e-9);
  const steps = r.effects.slice(1).map((e, k) => r.effects[k].tv - e.tv);
  for (const s of steps) assert.ok(Math.abs(s - steps[0]) < 1e-9);
  for (const e of r.effects) { assert.ok(e.dt > 0 && e.area > 0 && e.vapor > 0); assert.ok(e.tb > e.tv); assert.ok(e.bpe > 0.2 && e.bpe < 2.5); }
  for (let k = 1; k < r.effects.length; k++) assert.ok(Math.abs(r.effects[k].tc - (r.effects[k - 1].tv - r.input.lineLoss)) < 1e-12);
});
test('MED: GOR is in the published range for a plant without feed pre-heaters and grows with the number of effects', () => {
  const g = (n: number) => run({ effects: n, steamT: 66 }).gor;
  for (const n of [4, 6, 8]) assert.ok(g(n) > 0.6 * n && g(n) < 1.0 * n, `N=${n} GOR=${g(n)}`);
  assert.ok(g(4) < g(6) && g(6) < g(8));
});
test('MED: specific heat transfer area is in a plausible band, and more effects need more area', () => {
  const sa = (n: number) => run({ effects: n }).specificArea;      // m² per m³/day
  assert.ok(sa(6) > 2 && sa(6) < 6, String(sa(6)));
  assert.ok(sa(4) < sa(6) && sa(6) < sa(8));
});
test('MED: parallel feed gives more GOR than forward feed without pre-heaters, and forward feed keeps hot brine fresher', () => {
  const pf = run(), ff = run({ feedMode: 'forward' });
  assert.ok(pf.gor > ff.gor);
  assert.ok(ff.effects[0].salinity < pf.effects[0].salinity);
});
test('MED: warnings flag scale risks and uneven design', () => {
  assert.ok(run({ tbt: 72, steamT: 75 }).warnings.some(w => /70 °C/.test(w)));
  assert.ok(run({ feedMode: 'parallel', blowdownS: 0.07 }).warnings.some(w => /g\/kg limit/.test(w)));
  assert.ok(!run().warnings.some(w => /g\/kg limit/.test(w)), 'the default design stays inside the limit');
  assert.ok(run({ feedMode: 'forward' }).warnings.some(w => /areas differ/.test(w)));
});
test('MED: a fixed U scales area inversely', () => {
  const a = run({ uEffect: 2, uCondenser: 2 }), b = run({ uEffect: 4, uCondenser: 4 });
  assert.ok(Math.abs(a.totalArea / b.totalArea - 2) < 1e-9);
});
test('MED: impossible designs are rejected with a reason', () => {
  assert.throws(() => run({ effects: 24, tbt: 60, steamT: 63, lastVaporT: 45 }), (e: Error) => e instanceof MedError && /driving force|range/.test(e.message));
  assert.throws(() => run({ coolingOutT: 45, lastVaporT: 40 }), MedError);
  assert.throws(() => run({ blowdownS: 0.03 }), MedError);
  assert.throws(() => run({ effects: 1 }), MedError);
  assert.throws(() => run({ capacity: NaN }), MedError);
  assert.throws(() => validateMed({ ...DEFAULT_MED, steamT: 60, tbt: 63 }), MedError);
});
test('MED: results are deterministic', () => {
  assert.deepEqual(run(), run());
});

import { buildMedDocument } from '../src/studio/med/report.ts';
test('MED report: the document lists inputs, results, every effect and the warnings', () => {
  const r = run();
  const doc = buildMedDocument(r, 'Plant X', new Date('2026-01-02T00:00:00Z'));
  const text = JSON.stringify(doc);
  assert.ok(text.includes('Plant X') && text.includes('2026-01-02') && text.includes('GOR'));
  for (const w of r.warnings) assert.ok(text.includes(w.slice(0, 30)));
  assert.equal((doc.content as unknown[]).length > 5, true);
  const effectsTable = JSON.parse(text).content.find((x: { table?: { headerRows?: number } }) => x.table?.headerRows === 1);
  assert.equal(effectsTable.table.body.length, r.effects.length + 2);   // header + effects + condenser
});
