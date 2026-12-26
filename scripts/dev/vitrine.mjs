#!/usr/bin/env node
/**
 * Fotografa os objetos do relicário para a vitrine e a fila: public/relicario/vitrine/<id>.webp e <id>-p.webp.
 * Com o site no ar em dev:  node scripts/dev/vitrine.mjs http://localhost:5173 [id ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const [, , base = 'http://localhost:5173', ...pedidos] = process.argv;
const raiz = path.resolve(import.meta.dirname, '../..');
const ids = pedidos.length ? pedidos : JSON.parse(fs.readFileSync(path.join(raiz, 'content/relicario.json'), 'utf8')).objetos.map((o) => o.id);
const destino = path.join(raiz, 'public/relicario/vitrine');
fs.mkdirSync(destino, { recursive: true });
/** a cena deitada mostra a peça inteira, à direita do meio. [x, y, lado] em fração da largura da foto */
const LARG = 1760;
const ALTO = 1500;
/** a foto da vitrine, com folga em volta */
const QUADRO = { 'luva-do-doutor': [0.65, 0.448, 0.79], 'orbe-verde': [0.652, 0.44, 0.76], 'pedra-negra': [0.655, 0.385, 0.79], 'lampiao-das-almas': [0.677, 0.41, 0.79], 'sinete-da-rainha': [0.625, 0.4, 0.76] };
/** a redonda da fila, fechada no que a peça tem de mais dela */
const MIOLO = { 'luva-do-doutor': [0.66, 0.35, 0.36], 'orbe-verde': [0.6, 0.33, 0.42], 'pedra-negra': [0.655, 0.36, 0.42], 'lampiao-das-almas': [0.677, 0.41, 0.32], 'sinete-da-rainha': [0.55, 0.26, 0.4] };
const LADO = 800;
/** a beirada some: na página a peça fica solta no escuro, sem caixa */
const mascara = Buffer.alloc(LADO * LADO);
for (let y = 0; y < LADO; y++)
  for (let x = 0; x < LADO; x++) {
    const [u, v] = [Math.abs((x + 0.5) / LADO - 0.5) * 2, Math.abs((y + 0.5) / LADO - 0.5) * 2];
    const k = Math.min(1, Math.max(0, (1 - (u ** 3 + v ** 3) ** (1 / 3)) / 0.24));
    mascara[y * LADO + x] = Math.round(255 * k * k * (3 - 2 * k));
  }
const recorta = async (crua, [cx, cy, l], saida) => {
  const lado = Math.round(l * LARG);
  // o que passa da foto vira escuro
  const larga = await sharp(crua).removeAlpha().extend({ top: 400, bottom: 400, left: 400, right: 400, background: '#050506' }).toBuffer();
  return sharp(larga)
    .extract({ left: Math.round(cx * LARG - lado / 2) + 400, top: Math.round(cy * LARG - lado / 2) + 400, width: lado, height: lado })
    .resize(saida, saida)
    .toBuffer();
};
const exe = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const nav = await chromium.launch({ headless: true, executablePath: exe, args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
await Promise.all(
  ids.map(async (id) => {
    const p = await nav.newPage({ viewport: { width: LARG, height: ALTO } });
    await p.goto(`${base}/relicario/${id}`);
    await p.addStyleTag({ content: '.rl-texto,.rl-gesto,.rl-fila,.rl-vinheta,.el-top,.grain{display:none!important}' });
    await p.waitForSelector('.is-pronto', { timeout: 30000 });
    await p.waitForTimeout(4500);
    const crua = await p.screenshot();
    const foto = await sharp(await recorta(crua, QUADRO[id] ?? [0.65, 0.43, 0.79], LADO)).modulate({ brightness: id === 'pedra-negra' ? 1.35 : 1.1 }).toBuffer();
    // o fundo da foto é mais escuro que a página: o que é quase preto também fica transparente
    const { data } = await sharp(foto).removeAlpha().blur(1.2).raw().toBuffer({ resolveWithObject: true });
    const alfa = Buffer.from(mascara.map((a, i) => Math.round(a * Math.min(1, Math.max(0, (Math.max(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) - 7) / 22)))));
    await sharp(foto).joinChannel(alfa, { raw: { width: LADO, height: LADO, channels: 1 } }).webp({ quality: 82, alphaQuality: 90 }).toFile(path.join(destino, `${id}.webp`));
    await sharp(await recorta(crua, MIOLO[id] ?? [0.65, 0.4, 0.4], 128)).modulate({ brightness: 1.35 }).webp({ quality: 82 }).toFile(path.join(destino, `${id}-p.webp`));
    console.log('foto', id);
    await p.close();
  }),
);
await nav.close();
