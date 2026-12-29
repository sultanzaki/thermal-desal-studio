import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MSF, MsfError, solveMsf, validateMsf, type MsfInput } from '../src/studio/msf/model.ts';
import { buildMsfDocument } from '../src/studio/msf/report.ts';

const run = (o: Partial<MsfInput> = {}) => solveMsf({ ...DEFAULT_MSF, ...o });
const cases: Partial<MsfInput>[] = [
  {}, { stages: 12, recoveryStages: 10 }, { stages: 30, recoveryStages: 26 }, { tbt: 90, steamT: 96 }, { nea: false },
  { capacity: 60000 }, { seawaterT: 20, feedT: 30 }, { feedS: 0.035, blowdownS: 0.065 }, { recoveryStages: 4 },
];

test('MSF: mass, salt and energy balances close for the whole plant', () => {
  for (const o of cases) {
    const r = run(o);
    assert.ok(Math.abs(r.balance.mass) < 1e-6, `mass ${JSON.stringify(o)} ${r.balance.mass}`);
    assert.ok(Math.abs(r.balance.salt) < 1e-6, `salt ${JSON.stringify(o)} ${r.balance.salt}`);
    assert.ok(r.balance.energyPct < 1e-4, `energy ${JSON.stringify(o)} ${r.balance.energyPct} %`);
  }
});
test('MSF: delivers the capacity; salt balance fixes makeup, recycle salinity and blowdown salinity', () => {
  for (const o of cases) {
    const r = run(o), c = r.input;
    assert.ok(Math.abs(r.distillate * 86.4 - c.capacity) < 1e-6 * c.capacity);
    assert.ok(Math.abs(r.feed - r.distillate / (1 - c.feedS / c.blowdownS)) < 1e-9);
    assert.ok(Math.abs(r.stages[c.stages - 1].salinity - c.blowdownS) < 1e-6);
    assert.ok(Math.abs(r.stages.reduce((a, s) => a + s.vapor, 0) - r.distillate) < 1e-6);
    const sR = (r.feed * c.feedS + (r.recycle - r.feed) * c.blowdownS) / r.recycle;
    assert.ok(Math.abs(r.recycleS - sR) < 1e-12);
  }
});
test('MSF: temperature profile (equal brine steps, vapor below brine, positive driving force in every stage)', () => {
  const r = run(), c = r.input, drop = (c.tbt - c.lastBrineT) / c.stages;
  r.stages.forEach((s, k) => {
    assert.ok(Math.abs(s.tb - (c.tbt - (k + 1) * drop)) < 1e-9);
    assert.ok(s.tv < s.tb && s.bpe > 0.3 && s.bpe < 2 && s.nea > 0 && s.nea < 3);
    assert.ok(s.tc < s.tv);
    assert.ok(s.tc - s.tubeIn > 0 && s.tc - s.tubeOut > 0 && s.area > 0);
    assert.equal(s.section, k < c.recoveryStages ? 'recovery' : 'reject');
  });
  // tubes warm toward the hot end in the recovery section and the heater finishes the job
  for (let k = 1; k < c.recoveryStages; k++) assert.ok(r.stages[k - 1].tubeOut > r.stages[k].tubeOut);
  assert.ok(Math.abs(r.heater.tin - r.stages[0].tubeOut) < 1e-12 && r.heater.tin < c.tbt && Math.abs(r.heater.tout - c.tbt) < 1e-12);
  assert.ok(Math.abs(r.stages[c.stages - 1].tubeIn - c.seawaterT) < 1e-9);
  assert.ok(Math.abs(r.stages[c.recoveryStages].tubeOut - c.feedT) < 1e-6);
});
test('MSF: indicators are in a sensible range and trend the right way', () => {
  const r = run();
  assert.ok(r.gor > 0.2 * r.input.stages && r.gor < 0.6 * r.input.stages, String(r.gor));
  assert.ok(r.specificArea > 1 && r.specificArea < 4, String(r.specificArea));
  assert.ok(r.recycleRatio > 5 && r.recycleRatio < 15);
  assert.ok(run({ stages: 12, recoveryStages: 10 }).gor < r.gor && r.gor < run({ stages: 30, recoveryStages: 26 }).gor);
  assert.ok(run({ recoveryStages: 4 }).gor < r.gor, 'less heat recovery needs more steam');
});
test('MSF: temperature losses cost driving force and area, not heat balance', () => {
  const withNea = run(), without = run({ nea: false });
  const ttd = (x: typeof withNea) => Math.min(...x.stages.map(s => s.tc - s.tubeOut));
  assert.ok(ttd(withNea) < ttd(without));
  assert.ok(withNea.totalArea > without.totalArea);
});
test('MSF: warnings', () => {
  assert.ok(run({ tbt: 112, steamT: 118 }).warnings.some(w => /110 °C/.test(w)));
  assert.ok(run({ stages: 12, recoveryStages: 10 }).warnings.some(w => /Flash range/.test(w)));
  assert.ok(run({ blowdownS: 0.075 }).warnings.some(w => /70 g\/kg/.test(w)));
  assert.equal(run().warnings.length, 0);
});
test('MSF: a fixed U scales area inversely', () => {
  const a = run({ uStage: 2, uHeater: 2 }), b = run({ uStage: 4, uHeater: 4 });
  assert.ok(Math.abs(a.totalArea / b.totalArea - 2) < 1e-9);
});
test('MSF: impossible designs are rejected with a reason', () => {
  assert.throws(() => run({ recoveryStages: 19 }), (e: Error) => e instanceof MsfError && /driving force/.test(e.message));
  assert.throws(() => run({ feedT: 46 }), (e: Error) => e instanceof MsfError && /driving force|reject section/.test(e.message));
  assert.throws(() => run({ steamT: 100 }), MsfError);
  assert.throws(() => run({ recoveryStages: 20 }), MsfError);
  assert.throws(() => run({ blowdownS: 0.03 }), MsfError);
  assert.throws(() => run({ capacity: NaN }), MsfError);
  assert.throws(() => validateMsf({ ...DEFAULT_MSF, feedT: 20 }), MsfError);
});
test('MSF: deterministic and quick enough for live editing', () => {
  const t = Date.now(); const a = run(); const ms = Date.now() - t;
  assert.deepEqual(a, run());
  assert.ok(ms < 1500, `${ms} ms`);
});
test('MSF report: lists inputs, results, every stage and the warnings', () => {
  const r = run({ stages: 12, recoveryStages: 10 });
  const text = JSON.stringify(buildMsfDocument(r, 'Plant Y', new Date('2026-01-02T00:00:00Z')));
  assert.ok(text.includes('Plant Y') && text.includes('2026-01-02') && text.includes('GOR'));
  for (const w of r.warnings) assert.ok(text.includes(w.slice(0, 25)));
  const t = JSON.parse(text).content.find((x: { table?: { headerRows?: number } }) => x.table?.headerRows === 1);
  assert.equal(t.table.body.length, r.stages.length + 2);
});
