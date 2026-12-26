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
/** meio da foto redonda, em fração da imagem, e o lado dela em fração da largura */
const MIOLO = { 'luva-do-doutor': [0.5, 0.42, 0.5], 'orbe-verde': [0.47, 0.44, 0.62], 'pedra-negra': [0.5, 0.4, 0.62], 'sinete-da-rainha': [0.4, 0.4, 0.62], 'lampiao-das-almas': [0.5, 0.48, 0.6] };
const exe = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const nav = await chromium.launch({ headless: true, executablePath: exe, args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
await Promise.all(
  ids.map(async (id) => {
    const p = await nav.newPage({ viewport: { width: 900, height: 1560 } });
    await p.goto(`${base}/relicario/${id}`);
    await p.addStyleTag({ content: '.rl-texto,.rl-gesto,.rl-fila,.rl-vinheta,.el-top,.grain{display:none!important}' });
    await p.waitForSelector('.is-pronto', { timeout: 30000 });
    await p.waitForTimeout(4500);
    const crua = await p.screenshot();
    const foto = await sharp(crua).extract({ left: 0, top: 30, width: 900, height: 1200 }).resize(720, 960).toBuffer();
    await sharp(foto).webp({ quality: 80 }).toFile(path.join(destino, `${id}.webp`));
    const [x, y, l] = MIOLO[id] ?? [0.5, 0.45, 0.6];
    const lado = Math.round(720 * l);
    const left = Math.max(0, Math.min(720 - lado, Math.round(720 * x - lado / 2)));
    const top = Math.max(0, Math.min(960 - lado, Math.round(960 * y - lado / 2)));
    await sharp(foto).extract({ left, top, width: lado, height: lado }).resize(128, 128).modulate({ brightness: 1.35 }).webp({ quality: 82 }).toFile(path.join(destino, `${id}-p.webp`));
    console.log('foto', id);
    await p.close();
  }),
);
await nav.close();
