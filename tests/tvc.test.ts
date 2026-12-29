import test from 'node:test';
import assert from 'node:assert/strict';
import { solveMed } from '../src/studio/med/model.ts';
import { DEFAULT_TVC, TvcError, solveTvc, validateTvc, type TvcInput } from '../src/studio/tvc/model.ts';
import { buildTvcDocument } from '../src/studio/tvc/report.ts';
import { satPressure, solveEjector } from '../src/studio/thermo/index.ts';

const run = (o: Partial<TvcInput> = {}) => solveTvc({ ...DEFAULT_TVC, ...o });
const cases: Partial<TvcInput>[] = [{}, { motiveP: 500 }, { motiveP: 1200 }, { effects: 8, steamT: 70, tbt: 67 }, { capacity: 20000 }, { feedMode: 'forward' }, { etaNozzle: 0.95 }];

test('TVC: the ejector delivers the heating steam and its balances close', () => {
  for (const o of cases) {
    const r = run(o);
    assert.ok(Math.abs(r.motive + r.entrained - r.heatingSteam) < 1e-9 && Math.abs(r.balance.mass) < 1e-9);
    assert.ok(Math.abs(r.entrained / r.motive - r.ejector.entrainmentRatio) < 1e-9);
    assert.ok(Math.abs(r.balance.ejectorEnergy) < 1e-6, `ejector energy ${r.balance.ejectorEnergy}`);
    assert.ok(Math.abs(r.pDischarge - satPressure(r.input.steamT)) < 1e-9 && Math.abs(r.pSuction - satPressure(r.input.lastVaporT)) < 1e-9);
  }
});
test('TVC: the MED part is the MED model; the ejector improves GOR by the entrainment ratio', () => {
  for (const o of cases) {
    const r = run(o), m = solveMed({ ...DEFAULT_TVC, ...o });
    assert.deepEqual(r.med.effects, m.effects);
    assert.ok(Math.abs(r.gor - r.gorMed * (1 + r.ejector.entrainmentRatio)) < 1e-9);
    assert.ok(Math.abs(r.gor - r.med.distillate / r.motive) < 1e-12);
  }
});
test('TVC: the ejector matches the standalone ejector model', () => {
  const r = run(), e = solveEjector({ pMotive: 800, pSuction: r.pSuction, pDischarge: r.pDischarge });
  assert.ok(Math.abs(e.entrainmentRatio - r.ejector.entrainmentRatio) < 1e-12);
});
test('TVC: the final condenser loses exactly the entrained vapor', () => {
  const r = run(), lam = r.med.condenser.duty / (r.condenser.vapor + r.entrained);
  assert.ok(Math.abs(r.condenser.duty - r.condenser.vapor * lam) / r.condenser.duty < 1e-9);
  assert.ok(r.condenser.duty < r.med.condenser.duty && r.condenser.area < r.med.condenser.area);
  assert.ok(r.condenser.cooling >= r.med.feed && r.condenser.cooling < r.med.cooling);
});
test('TVC: trends', () => {
  const r = run();
  assert.ok(r.gor > r.gorMed * 1.2 && r.gor < r.gorMed * 2, `${r.gor} vs ${r.gorMed}`);
  assert.ok(run({ motiveP: 1200 }).ejector.entrainmentRatio > r.ejector.entrainmentRatio);
  assert.ok(run({ motiveP: 500 }).gor < r.gor);
  assert.ok(run({ etaDiffuser: 0.7 }).gor < r.gor);
  assert.ok(Math.abs(run({ capacity: 20000 }).gor - r.gor) < 1e-9, 'GOR does not depend on scale');
});
test('TVC: impossible designs are rejected with a reason', () => {
  assert.throws(() => run({ motiveP: 60 }), TvcError);
  assert.throws(() => run({ motiveP: 70, steamT: 90, tbt: 85 }), (e: Error) => e instanceof TvcError && /discharge pressure|motive/i.test(e.message));
  assert.throws(() => run({ etaMixing: 0.1 }), TvcError);
  assert.throws(() => run({ effects: 12 }), TvcError);
  assert.throws(() => validateTvc({ ...DEFAULT_TVC, motiveP: NaN }), TvcError);
});
test('TVC report: ejector section and headline numbers', () => {
  const r = run();
  const text = JSON.stringify(buildTvcDocument(r, 'Plant T', new Date('2026-01-02T00:00:00Z')));
  assert.ok(text.includes('Plant T') && text.includes('MED-TVC') && text.includes('Entrainment ratio') && text.includes('Thermocompressor'));
});
