#!/usr/bin/env node
/**
 * Página de um personagem inteira em duas folhas: palco, cada detalhe na lente, fala, passagens e laços.
 * Uso: node scripts/dev/ficha.mjs <id> [pasta]     (precisa do npm run dev aberto; ~30 s)
 * Saída: <pasta>/<id>-desk.jpg (1440×900) e <id>-cel.jpg (390×844). Erro de console sai no terminal.
 */
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import fs from 'node:fs';

const [, , id, pasta = '/tmp/fichas'] = process.argv;
fs.mkdirSync(pasta, { recursive: true });
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ headless: true, executablePath, args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });

async function folha(nome, width, height, colunas, escala) {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => console.log(`[${nome}] ERRO`, e.message));
  p.on('console', (m) => m.type() === 'error' && console.log(`[${nome}] ERRO`, m.text()));
  await p.goto(`http://localhost:5173/personagens/${id}`, { waitUntil: 'networkidle' });
  if (!p.url().endsWith(id)) throw new Error(`/personagens/${id} não abriu (ficha ausente ou JSON inválido?)`);
  const fotos = [];
  const foto = async () => fotos.push(await p.screenshot());
  const ir = (sel, margem = 0) =>
    p.evaluate(([s, m]) => { const e = document.querySelector(s); if (e) scrollTo(0, scrollY + e.getBoundingClientRect().top - m); return !!e; }, [sel, margem]);
  await p.waitForTimeout(2600);
  await foto();
  const lente = width < 900 ? '.pp-lente' : '.pp-marcas';
  if (await ir(lente, 20)) {
    await p.waitForTimeout(900);
    if (await p.locator('.pp-lente.is-pose').count()) await foto();
    const n = await p.locator('.pp-marca button').count();
    for (let i = 0; i < n; i++) {
      const botao = p.locator('.pp-marca button').nth(i);
      if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click();
      await p.mouse.move(2, 2);
      await ir(lente, 20);
      await p.waitForTimeout(1500);
      await foto();
    }
  }
  for (const s of ['.pp-fala', '.pp-passagens', '.pp-lacos']) {
    if (!(await ir(s))) continue;
    await p.waitForTimeout(700);
    await foto();
  }
  const w = Math.round(width * escala);
  const h = Math.round(height * escala);
  const pecas = await Promise.all(fotos.map(async (f, i) => ({ input: await sharp(f).resize(w, h).toBuffer(), left: (i % colunas) * w, top: Math.floor(i / colunas) * h })));
  const saida = `${pasta}/${id}-${nome}.jpg`;
  await sharp({ create: { width: w * colunas, height: h * Math.ceil(fotos.length / colunas), channels: 3, background: '#444' } }).composite(pecas).jpeg({ quality: 86 }).toFile(saida);
  console.log(saida);
  await p.close();
}
await Promise.all([folha('desk', 1440, 900, 3, 0.5), folha('cel', 390, 844, 5, 0.85)]);
await b.close();
