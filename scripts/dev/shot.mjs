#!/usr/bin/env node
/**
 * Capturas headless para validar o visual (usa o Chrome do sistema).
 * Uso:
 *   node scripts/dev/shot.mjs <url> <saida-prefixo> [--size 1440x900] [--steps "enter;wait:2500;shot;scroll:0.2;shot"]
 * Passos: enter | enter:som (clica "Entrar em silêncio" / "Entrar com som") · wait:ms · shot · scroll:<fração 0..1 do documento> ·
 *         scrollpx:<px> · move:x,y · click:x,y · eval:<js> · evalfile:<arquivo.js>
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [, , url, prefix = '/tmp/selderom-shot', ...rest] = process.argv;
const opt = (name, def) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : def;
};
const [w, h] = opt('size', '1440x900').split('x').map(Number);
const steps = opt('steps', 'wait:3000;shot').split(';').filter(Boolean);
const exe = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));

const browser = await chromium.launch({
  headless: true,
  executablePath: exe,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
const logs = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'networkidle' });

let n = 0;
for (const s of steps) {
  const [cmd, arg] = [s.split(':')[0], s.slice(s.indexOf(':') + 1)];
  if (cmd === 'wait') await page.waitForTimeout(Number(arg));
  else if (cmd === 'enter') {
    // na volta à landing o loader é pulado; sem botão, segue em frente
    await page
      .getByText(arg === 'som' ? 'Entrar com som' : 'Entrar em silêncio')
      .click({ timeout: 20000 })
      .catch(() => console.log('enter: botão não encontrado (seguindo)'));
  } else if (cmd === 'scroll') {
    await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), Number(arg));
  } else if (cmd === 'scrollpx') {
    await page.evaluate((y) => window.scrollTo(0, y), Number(arg));
  } else if (cmd === 'move') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.move(x, y, { steps: 12 });
  } else if (cmd === 'click') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.click(x, y);
  } else if (cmd === 'evalfile') {
    console.log('eval →', await page.evaluate(fs.readFileSync(arg, 'utf8')));
  } else if (cmd === 'eval') {
    console.log('eval →', await page.evaluate(arg));
  } else if (cmd === 'shot') {
    const file = `${prefix}-${String(++n).padStart(2, '0')}.png`;
    await page.screenshot({ path: file });
    console.log('shot →', file);
  }
}
if (logs.length) console.log(logs.slice(0, 30).join('\n'));
await browser.close();
