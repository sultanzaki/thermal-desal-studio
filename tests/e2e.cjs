// Browser end-to-end check. Requires a running server (BASE_URL) on a *fresh, migrated* database and SETUP_TOKEN.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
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
  await page.click('[role="radio"]:has-text("MSF")');
  await page.fill('.st-grid label:has-text("Seawater feed") input', '750');
  await page.click('.st-head button:has-text("Save")');
  await page.waitForFunction(() => document.body.innerText.includes('All changes saved')); log('project edited and saved');
  await page.reload(); await page.waitForSelector('.studio');
  assert.equal(await page.inputValue('.st-grid label:has-text("Seawater feed") input'), '750');
  assert.equal(await page.getAttribute('[role="radio"]:has-text("MSF")', 'aria-checked'), 'true'); log('changes persist after reload');

  // The list shows the process and feed.
  await page.goto(BASE + '/projects');
  await page.waitForSelector('.proj:has-text("Plant A")');
  assert.ok(/MSF/.test(await page.locator('.proj:has-text("Plant A")').innerText())); log('project list shows the process');

  assert.deepEqual(errors, [], 'no browser errors: ' + errors.join('\n'));
  await browser.close();
  console.log('ALL E2E CHECKS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
