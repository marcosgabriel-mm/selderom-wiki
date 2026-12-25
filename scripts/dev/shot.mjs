#!/usr/bin/env node
/**
 * Capturas headless para validar o visual (usa o Chrome do sistema).
 * Uso:
 *   node scripts/dev/shot.mjs <url> <saida-prefixo> [--size 1440x900] [--steps "enter;wait:2500;shot;scroll:0.2;shot"]
 * Passos: enter | enter:som (clica "Entrar em silêncio" / "Entrar com som") · wait:ms · shot · scroll:<fração 0..1 do documento> ·
 *         fps:<ms> (mede quadros por segundo) · scrollpx:<px> · move:x,y · click:x,y · key:<tecla> (ex.: ArrowRight) · eval:<js> · evalfile:<arquivo.js>
 *         wheel:x,y,delta[,vezes] (roda do mouse) · eval não aceita ponto e vírgula: use evalfile
 * --gpu usa a placa de vídeo da máquina (rápido, bom para medir FPS); sem ele, SwiftShader (lento, roda em qualquer lugar).
 * --gpu --vsync segura em 60 quadros, como no navegador de verdade: use para capturar e para procurar engasgo
 *   (sem vsync a fila da placa enche e aparecem pausas que ninguém vê).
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
  args: [
    ...(rest.includes('--gpu') ? ['--use-gl=angle', '--use-angle=gl-egl', ...(rest.includes('--vsync') ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
    '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
  ],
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
  } else if (cmd === 'wheel') {
    const [x, y, delta, vezes = 1] = arg.split(',').map(Number);
    await page.mouse.move(x, y);
    for (let i = 0; i < vezes; i++) {
      await page.mouse.wheel(0, delta);
      await page.waitForTimeout(60);
    }
  } else if (cmd === 'click') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.click(x, y);
  } else if (cmd === 'key') await page.keyboard.press(arg);
  else if (cmd === 'fps') {
    const r = await page.evaluate(
      (ms) =>
        new Promise((ok) => {
          const q = [];
          const t0 = performance.now();
          let a = t0;
          const f = (t) => {
            q.push(t - a);
            a = t;
            if (t - t0 < ms) requestAnimationFrame(f);
            else {
              q.sort((x, y) => x - y);
              ok({ fps: Math.round((q.length * 1000) / (t - t0)), mediana: +q[q.length >> 1].toFixed(1), pior5: +q[Math.floor(q.length * 0.95)].toFixed(1) });
            }
          };
          requestAnimationFrame(f);
        }),
      Number(arg) || 2000,
    );
    console.log('fps →', JSON.stringify(r));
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
