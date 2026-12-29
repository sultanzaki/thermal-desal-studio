import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { buildScaleInput, caSO4Verdict, runScaling, DEFAULT_SCALE_FEED, type Loader, type ScalePoint } from '../src/studio/scaling.ts';

const root = path.resolve(import.meta.dirname, '../public/vendor/phreeqc');
const load: Loader = async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/index.js')).href);
  const db = await mod.loadDefaultDatabase(pathToFileURL(path.join(root, 'dist/database/phreeqc.dat')).href);
  return mod.default.create(db);
};
const feed = { salinity: 0.03517, ...DEFAULT_SCALE_FEED };
const pt = (tempC: number, salinity: number): ScalePoint => ({ label: `${tempC}`, tempC, salinity });

test('standard seawater at 25 C is supersaturated in calcite and undersaturated in gypsum', async () => {
  const [r] = await runScaling([pt(25, 0.03517)], feed, load);
  assert.ok(r.si.Calcite > 0.4 && r.si.Calcite < 0.9, `calcite ${r.si.Calcite}`);
  assert.ok(r.si.Gypsum < -0.5 && r.si.Gypsum > -1.1, `gypsum ${r.si.Gypsum}`);
  assert.ok(r.ionicStrength > 0.55 && r.ionicStrength < 0.75, `I ${r.ionicStrength}`);
});

test('calcium sulfate gets closer to saturation with temperature and with concentration', async () => {
  const rows = await runScaling([pt(60, 0.05), pt(80, 0.05), pt(100, 0.05), pt(100, 0.065), pt(100, 0.08)], feed, load);
  assert.ok(rows[0].si.Anhydrite < rows[1].si.Anhydrite && rows[1].si.Anhydrite < rows[2].si.Anhydrite);
  assert.ok(rows[2].si.Anhydrite < rows[3].si.Anhydrite && rows[3].si.Anhydrite < rows[4].si.Anhydrite);
});

test('the verdict follows the worst calcium sulfate phase', async () => {
  const cool = caSO4Verdict(await runScaling([pt(40, 0.04)], feed, load));
  assert.equal(cool.status, 'ok');
  const hot = caSO4Verdict(await runScaling([pt(120, 0.12)], feed, load));
  assert.equal(hot.status, 'risk');
});

test('the input rejects values that are not plain numbers', () => {
  assert.throws(() => buildScaleInput([pt(NaN, 0.04)], feed));
  assert.throws(() => buildScaleInput([{ label: 'x', tempC: '60; END' as unknown as number, salinity: 0.04 }], feed));
  assert.throws(() => buildScaleInput([pt(60, 0.04)], { ...feed, pH: 12 }));
  assert.throws(() => buildScaleInput([], feed));
});

test('reports include the scale formation section only when results exist', async () => {
  const { solveMed, DEFAULT_MED } = await import('../src/studio/med/model.ts');
  const { buildMedDocument } = await import('../src/studio/med/report.ts');
  const r = solveMed(DEFAULT_MED);
  const rows = await runScaling(r.effects.map(e => ({ label: `Effect ${e.i}`, tempC: e.tb, salinity: e.salinity })), { salinity: DEFAULT_MED.feedS, ...DEFAULT_SCALE_FEED }, load);
  const withScale = JSON.stringify(buildMedDocument(r, 'Plant', new Date(), undefined, { rows, feed: { salinity: DEFAULT_MED.feedS, ...DEFAULT_SCALE_FEED }, xLabel: 'Effect' }));
  assert.ok(withScale.includes('Scale formation (PHREEQC)') && withScale.includes('Effect 6'));
  assert.ok(!JSON.stringify(buildMedDocument(r, 'Plant')).includes('Scale formation'));
});

test('the solubility boundary moves to lower temperature as the brine gets saltier', async () => {
  const { solubilityBoundary, boundaryAt } = await import('../src/studio/scaling.ts');
  const b = await solubilityBoundary(feed, load);
  const a = boundaryAt(b, 0.075, 't0')!, c = boundaryAt(b, 0.1, 't0')!;
  assert.ok(a.t > c.t && c.t > 70 && a.t < 131, `${a.t} ${c.t}`);
  assert.ok(boundaryAt(b, 0.075, 'tWatch')!.t < a.t);
  assert.equal(boundaryAt(b, 0.2, 't0'), null);
});
