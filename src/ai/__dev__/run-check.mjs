// node src/ai/__dev__/run-check.mjs  — empacota check.ts (esbuild) e roda no Chrome headless,
// servindo public/data do disco. Não faz parte do app.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const out = '/tmp/ai-check/bundle.js';
await build({ entryPoints: ['src/ai/__dev__/check.ts'], bundle: true, format: 'iife', globalName: 'Check', outfile: out, platform: 'browser', logLevel: 'error' });
const exe = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, executablePath: exe });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.route('http://localhost:9/**', async (route) => {
  const u = new URL(route.request().url());
  if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' });
  const f = path.join('public', decodeURIComponent(u.pathname));
  if (fs.existsSync(f)) return route.fulfill({ contentType: 'application/json', body: fs.readFileSync(f) });
  return route.fulfill({ status: 404, body: 'nf' });
});
await page.goto('http://localhost:9/');
await page.addScriptTag({ content: fs.readFileSync(out, 'utf8') });
const res = await page.evaluate(() => Check.main());
let bad = 0;
for (const r of res) {
  if (!r.ok) bad++;
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `\n       ${r.detail}` : ''}`);
}
console.log(`\n${res.length - bad}/${res.length} ok`);
await browser.close();
process.exit(bad ? 1 : 0);
