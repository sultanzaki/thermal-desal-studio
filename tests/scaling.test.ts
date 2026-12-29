import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { boundaryAt, brucitVerdict, buildScaleInput, caSO4Verdict, checkAnalysis, runScaling, solubilityGrid, standardIons, DEFAULT_SCALE_FEED, type Loader, type ScalePoint } from '../src/studio/scaling.ts';

const root = path.resolve(import.meta.dirname, '../public/vendor/phreeqc');
const load: Loader = async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/index.js')).href);
  const db = await mod.loadDefaultDatabase(pathToFileURL(path.join(root, 'dist/database/pitzer.dat')).href);
  return mod.default.create(db);
};
const feed = { salinity: 0.03517, ...DEFAULT_SCALE_FEED };
const pt = (tempC: number, salinity: number): ScalePoint => ({ label: `${tempC}`, tempC, salinity });

test('standard seawater at 25 C is supersaturated in calcite and undersaturated in gypsum', async () => {
  const [r] = await runScaling([pt(25, 0.03517)], feed, load);
  assert.ok(r.si.Calcite > 0.4 && r.si.Calcite < 1, `calcite ${r.si.Calcite}`);
  assert.ok(r.si.Gypsum < -0.4 && r.si.Gypsum > -1, `gypsum ${r.si.Gypsum}`);
  assert.ok(r.si.Brucite < -1.5, `brucite ${r.si.Brucite}`);
  assert.ok(r.ionicStrength > 0.6 && r.ionicStrength < 0.85, `I ${r.ionicStrength}`);
});

test('gypsum in concentrated seawater at 25 C saturates at a concentration factor of about 3', async () => {
  const [a, b] = await runScaling([pt(25, 0.07), pt(25, 0.11)], feed, load);
  assert.ok(a.si.Gypsum < 0 && b.si.Gypsum > 0, `${a.si.Gypsum} ${b.si.Gypsum}`);
});

test('calcium sulfate gets closer to saturation with temperature and with concentration', async () => {
  const rows = await runScaling([pt(60, 0.05), pt(80, 0.05), pt(100, 0.05), pt(100, 0.065), pt(100, 0.08)], feed, load);
  assert.ok(rows[0].si.Anhydrite < rows[1].si.Anhydrite && rows[1].si.Anhydrite < rows[2].si.Anhydrite);
  assert.ok(rows[2].si.Anhydrite < rows[3].si.Anhydrite && rows[3].si.Anhydrite < rows[4].si.Anhydrite);
});

test('the verdict follows the worst calcium sulfate phase and the accepted limit', async () => {
  const cool = caSO4Verdict(await runScaling([pt(40, 0.04)], feed, load));
  assert.equal(cool.status, 'ok');
  const rows = await runScaling([pt(120, 0.12)], feed, load);
  assert.equal(caSO4Verdict(rows).status, 'risk');
  assert.equal(caSO4Verdict(rows, rows[0].si.Anhydrite + 0.1).status, 'watch');
  assert.equal(caSO4Verdict(rows, rows[0].si.Anhydrite + 0.5).status, 'ok');
});

test('a custom analysis replaces standard seawater: more calcium and sulfate saturates sooner', async () => {
  const std = standardIons(feed.salinity), rich = { ...std, Ca: std.Ca * 1.3, SO4: std.SO4 * 1.3 };
  const [a] = await runScaling([pt(90, 0.06)], feed, load);
  const [b] = await runScaling([pt(90, 0.06)], { ...feed, ions: rich }, load);
  assert.ok(b.si.Anhydrite > a.si.Anhydrite + 0.15, `${a.si.Anhydrite} ${b.si.Anhydrite}`);
});

test('losing CO2 raises the pH and brings magnesium hydroxide closer', async () => {
  const [closed, degassed] = await Promise.all([runScaling([pt(100, 0.06)], feed, load), runScaling([pt(100, 0.06)], { ...feed, carbonate: 'degassed' }, load)]);
  assert.ok(degassed[0].pH > closed[0].pH + 0.5, `${closed[0].pH} ${degassed[0].pH}`);
  assert.ok(degassed[0].si.Brucite > closed[0].si.Brucite + 1);
  assert.equal(brucitVerdict(degassed).status, 'risk');
});

test('charge balance of the standard seawater analysis is small', () => {
  const c = checkAnalysis(standardIons(0.03517), 2.3);
  assert.ok(Math.abs(c.balancePct) < 2 && Math.abs(c.sumGkg - 35.17) < 0.3, `${c.balancePct} ${c.sumGkg}`);
});

test('the input rejects values that are not plain numbers or an analysis that does not balance', () => {
  assert.throws(() => buildScaleInput([pt(NaN, 0.04)], feed));
  assert.throws(() => buildScaleInput([{ label: 'x', tempC: '60; END' as unknown as number, salinity: 0.04 }], feed));
  assert.throws(() => buildScaleInput([pt(60, 0.04)], { ...feed, pH: 12 }));
  assert.throws(() => buildScaleInput([], feed));
  assert.throws(() => buildScaleInput([pt(60, 0.04)], { ...feed, ions: { ...standardIons(0.03517), Ca: 5000 } }), /charge balance/);
  assert.throws(() => buildScaleInput([pt(60, 0.04)], { ...feed, carbonate: 'x' as never }));
});

test('the solubility boundary moves to lower temperature as the brine gets saltier and as the limit drops', async () => {
  const g = await solubilityGrid(feed, load);
  const a = boundaryAt(g, 0.075, 0)!, c = boundaryAt(g, 0.1, 0)!;
  assert.ok(a.t > c.t && c.t > 50 && a.t < 131, `${a.t} ${c.t}`);
  assert.ok(boundaryAt(g, 0.075, -0.3)!.t < a.t);
  assert.ok(boundaryAt(g, 0.075, 0.2)!.t > a.t);
  assert.equal(boundaryAt(g, 0.2, 0), null);
});

test('reports include the scale formation section only when results exist', async () => {
  const { solveMed, DEFAULT_MED } = await import('../src/studio/med/model.ts');
  const { buildMedDocument } = await import('../src/studio/med/report.ts');
  const r = solveMed(DEFAULT_MED);
  const f = { salinity: DEFAULT_MED.feedS, ...DEFAULT_SCALE_FEED };
  const rows = await runScaling(r.effects.map(e => ({ label: `Effect ${e.i}`, tempC: e.tb, salinity: e.salinity })), f, load);
  const boundary = await solubilityGrid(f, load);
  const withScale = JSON.stringify(buildMedDocument(r, 'Plant', new Date(), undefined, { rows, boundary, feed: f, xLabel: 'Effect', limit: 0 }));
  assert.ok(withScale.includes('Scale formation (PHREEQC)') && withScale.includes('Effect 6') && withScale.includes('Pitzer'));
  assert.ok(!JSON.stringify(buildMedDocument(r, 'Plant')).includes('Scale formation'));
});
