// Browser end-to-end check. Requires a running server (BASE_URL) on a *fresh, migrated* database and SETUP_TOKEN.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = process.env.BASE_URL || 'http://localhost:3100';
const SETUP = process.env.SETUP_TOKEN;
const PW = 'correct horse battery staple';
const log = m => console.log('•', m);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(400|401|403|404|409)/.test(m.text())) errors.push('console: ' + m.text()); });

  await page.goto(BASE + '/');
  assert.match(page.url(), /\/login$/); log('anonymous visitor is sent to /login');
  await page.goto(BASE + '/projects');
  assert.match(page.url(), /\/login$/); log('protected page redirects when signed out');

  await page.goto(BASE + '/setup');
  await page.fill('#token', 'wrong-code-wrong-code-wrong-code-wrong');
  await page.fill('#email', 'admin@example.com'); await page.fill('#password', PW);
  await page.click('text=Create administrator'); await page.waitForSelector('.alert.err'); log('setup rejects a wrong code');
  await page.fill('#token', SETUP); await page.click('text=Create administrator');
  await page.waitForURL('**/login'); log('first admin created');

  await page.fill('#email', 'admin@example.com'); await page.fill('#password', PW);
  await page.click('button:has-text("Sign in")'); await page.waitForURL('**/projects'); log('admin signed in');

  // Create a project, change the basis, save, reload.
  await page.click('button:has-text("New project")'); await page.fill('#pname', 'Plant A'); await page.click('dialog button:has-text("Create")');
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/); await page.waitForSelector('.studio');
  await page.waitForSelector('#load-example');
  assert.equal(await page.locator('.st-field:has-text("Distillate capacity") input').inputValue(), '0'); assert.equal(await page.locator('.st-kpi').count(), 0);
  assert.match(await page.locator('.st-status').innerText(), /Ready/); log('new project starts at 0 with an empty state');
  await page.click('#load-example'); await page.waitForSelector('.st-kpi'); log('example loads on request');
  const ex = async () => { if (await page.locator('#load-example').count()) await page.click('#load-example'); };
  const cap = page.locator('.st-field:has-text("Distillate capacity") input');
  await cap.fill('8000');
  await page.waitForFunction(() => /GOR/.test(document.body.innerText));
  await page.click('.st-head button:has-text("Save")');
  await page.waitForFunction(() => document.body.innerText.includes('All changes saved')); log('MED design edited, calculated and saved');
  await page.reload(); await page.waitForSelector('.st-kpi');
  assert.equal(await page.locator('.st-field:has-text("Distillate capacity") input').inputValue(), '8000'); log('changes persist after reload');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#med-pdf')]);
  const pdf = fs.readFileSync(await dl.path());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); assert.ok(pdf.length > 5000); assert.match(dl.suggestedFilename(), /^MED_Report_Plant_A_\d{8}\.pdf$/); log('PDF report downloads');
  // An impossible design shows the reason instead of numbers.
  await page.locator('.st-field:has-text("Number of effects") input').fill('24');
  await page.waitForSelector('.st-error-card'); log('impossible design explains itself');
  await page.locator('.st-field:has-text("Number of effects") input').fill('6');
  await page.waitForSelector('.st-kpi');
  // MSF: calculates, downloads its report, and shows reasons for impossible designs.
  await page.click('.st-tabs button:has-text("MSF")'); await ex(); await page.waitForSelector('#msf-pdf');
  assert.ok(/GOR/.test(await page.locator('.st-kpis').innerText())); log('MSF design calculates');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#msf-pdf')]);
  assert.equal(fs.readFileSync(await dl2.path()).subarray(0, 4).toString(), '%PDF'); assert.match(dl2.suggestedFilename(), /^MSF_Report_Plant_A_\d{8}\.pdf$/); log('MSF PDF downloads');
  await page.locator('.st-field:has-text("Heat recovery stages") input').fill('19');
  await page.waitForSelector('.st-error-card'); log('impossible MSF design explains itself');
  await page.locator('.st-field:has-text("Heat recovery stages") input').fill('17'); await page.waitForSelector('.st-kpi');
  // MVC and MED-TVC calculate and download their reports; impossible designs explain themselves.
  await page.click('.st-tabs button:has-text("MVC")'); await ex(); await page.waitForSelector('#mvc-pdf');
  assert.ok(/specific energy/i.test(await page.locator('.st-kpis').innerText())); log('MVC design calculates');
  const [dl3] = await Promise.all([page.waitForEvent('download'), page.click('#mvc-pdf')]);
  assert.equal(fs.readFileSync(await dl3.path()).subarray(0, 4).toString(), '%PDF'); assert.match(dl3.suggestedFilename(), /^MVC_Report_Plant_A_\d{8}\.pdf$/); log('MVC PDF downloads');
  await page.locator('.st-field:has-text("Compressor temperature lift") input').fill('1.2');
  await page.waitForSelector('.st-error-card'); log('impossible MVC design explains itself');
  await page.locator('.st-field:has-text("Compressor temperature lift") input').fill('5.5'); await page.waitForSelector('.st-kpi');
  await page.click('.st-tabs button:has-text("TVC")'); await ex(); await page.waitForSelector('#tvc-pdf');
  assert.ok(/entrainment ratio/i.test(await page.locator('.st-kpis').innerText())); log('MED-TVC design calculates');
  const [dl4] = await Promise.all([page.waitForEvent('download'), page.click('#tvc-pdf')]);
  assert.equal(fs.readFileSync(await dl4.path()).subarray(0, 4).toString(), '%PDF'); assert.match(dl4.suggestedFilename(), /^MED-TVC_Report_Plant_A_\d{8}\.pdf$/); log('MED-TVC PDF downloads');
  await page.click('#tab-compare'); await ex(); await page.waitForSelector('#cmp-pdf');
  assert.equal(await page.locator('.st-table tbody tr').count() >= 4, true); log('comparison shows all processes');
  const [dl5] = await Promise.all([page.waitForEvent('download'), page.click('#cmp-pdf')]);
  assert.equal(fs.readFileSync(await dl5.path()).subarray(0, 4).toString(), '%PDF'); assert.match(dl5.suggestedFilename(), /^Comparison_Plant_A_\d{8}\.pdf$/); log('comparison PDF downloads');
  // Compare rows open the matching process.
  await page.click('.st-bar-link:has-text("MSF")'); await page.waitForSelector('.st-tabs button[aria-selected=true]:has-text("MSF")'); log('comparison row opens its process');
  // Arrow keys move between tabs, Alt+number jumps, Ctrl+S saves.
  await page.focus('.st-tabs button[aria-selected=true]'); await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.st-tabs button[aria-selected=true]:has-text("MVC")');
  await page.keyboard.press('Alt+1'); await page.waitForSelector('.st-tabs button[aria-selected=true]:has-text("MED")'); log('tabs work from the keyboard');
  await page.reload(); await page.waitForSelector('.st-tabs button[aria-selected=true]:has-text("MED")');
  await page.click('.st-tabs button:has-text("MSF")'); await page.reload(); await page.waitForSelector('.st-tabs button[aria-selected=true]:has-text("MSF")'); log('last tab is remembered');
  await page.click('.st-tabs button:has-text("MED")');
  // Scale formation runs PHREEQC in the browser on request.
  await page.click('#pane-tab-scale'); await page.click('#scaling-run'); await page.waitForSelector('#scaling-verdict', { timeout: 30000 });
  assert.match(await page.locator('#scaling-verdict').innerText(), /Calcium sulfate/); log('scaling check runs PHREEQC');
  await page.selectOption('#scaling-card select >> nth=0', 'custom'); await page.selectOption('#scaling-card select >> nth=1', 'degassed'); await page.click('#scaling-run');
  await page.waitForSelector('#scaling-alkaline', { timeout: 30000 }); assert.match(await page.locator('#scaling-alkaline').innerText(), /Magnesium hydroxide/); log('own water analysis and degassed case run');
  const [dls] = await Promise.all([page.waitForEvent('download'), page.click('#med-pdf')]);
  assert.equal(fs.readFileSync(await dls.path()).subarray(0, 4).toString(), '%PDF'); fs.copyFileSync(await dls.path(), '/tmp/med-scaling.pdf'); log('MED PDF with scale formation downloads');
  // Reset can be undone; the diagram downloads as an image.
  await page.fill('.st-field:has-text("Number of effects") input', '4'); await page.click('button:has-text("Load example")');
  assert.equal(await page.inputValue('.st-field:has-text("Number of effects") input'), '6');
  await page.click('.st-undo button'); assert.equal(await page.inputValue('.st-field:has-text("Number of effects") input'), '4'); log('reset to defaults can be undone');
  await page.click('#pane-tab-flow'); const [png] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Save as PNG")')]);
  assert.equal(fs.readFileSync(await png.path()).subarray(1, 4).toString(), 'PNG'); assert.match(png.suggestedFilename(), /_flow_diagram\.png$/); log('diagram downloads as PNG');
  await page.fill('.st-field:has-text("Number of effects") input', '7');
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => /saved/i.test(document.querySelector('[data-testid=save-status]').textContent)); log('Ctrl+S saves');
  await page.fill('.st-field:has-text("Number of effects") input', '6'); await page.keyboard.press('Control+s');
  await page.waitForFunction(() => /saved/i.test(document.querySelector('[data-testid=save-status]').textContent));

  await page.goto(BASE + '/projects');
  await page.waitForSelector('.proj:has-text("Plant A")');
  assert.ok(/MED/.test(await page.locator('.proj:has-text("Plant A")').innerText())); log('project list shows the process');

  assert.deepEqual(errors, [], 'no browser errors: ' + errors.join('\n'));
  await browser.close();
  console.log('ALL E2E CHECKS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
