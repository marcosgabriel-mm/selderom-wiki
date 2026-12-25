#!/usr/bin/env node
/**
 * Assa as camadas de um quadro da galeria (/artes) e da landing: recorta, escurece o pé e grava em public/artes/<id>/.
 * Uso: node scripts/quadro.mjs <id> [--ver=/tmp/x.jpg]
 * As pinturas vêm do vault (Imagens/Geradas). Onde cada camada fica no quadro está em content/artes.json.
 * --ver: todas as camadas por cima do fundo, para conferir o recorte antes de abrir o site.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const ARTE = 'vault/Imagens/Geradas';
/** recorte: opções do recortar.mjs. pe: de onde até onde (fração da altura) o pé da figura afunda na cor `sombra`. tinta: ver `fumaca` */
const QUADROS = {
  sorvine: [
    { nome: 'fundo', de: 'quadro-sorvine-o-ceu.png' },
    { nome: 'filha', de: 'quadro-sorvine-resonance.png', recorte: ['26', '--ilhas=0.00004', '--fino'], tinta: true, leve: true, poupa: [0.5, 0.171, 0.152, 0.176] },
    { nome: 'tras', de: 'quadro-sorvine-corvo-paimon-e-nico.png', recorte: ['30', '--ilhas=0.00004', '--fino', '--luz=60'], pe: [0.45, 0.9], sombra: [7, 10, 19] },
    { nome: 'frente', de: 'quadro-sorvine-kael-mike-e-morgana.png', recorte: ['30', '--ilhas=0.00004', '--fino', '--luz=60'], pe: [0.66, 1.04], sombra: [7, 10, 19] },
  ],
  lys: [
    { nome: 'fundo', de: 'quadro-lys-sonata-sobre-o-orgao.png' },
    { nome: 'frente', de: 'quadro-lys-os-seis.png', recorte: ['30', '--ilhas=0.00004', '--fino', '--luz=60'], pe: [0.62, 1.04], sombra: [10, 17, 17] },
  ],
  exploradores: [
    { nome: 'fundo', de: 'quadro-exploradores-o-navio.png' },
    { nome: 'frente', de: 'quadro-exploradores-a-tripulacao.png', recorte: ['26', '--ilhas=0.00004', '--fino'], pe: [0.68, 1.04], sombra: [42, 47, 59] },
  ],
};

const id = process.argv[2];
const camadas = QUADROS[id];
if (!camadas) {
  console.error(`uso: node scripts/quadro.mjs <${Object.keys(QUADROS).join('|')}> [--ver=<jpg>]`);
  process.exit(1);
}
const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Fumaça pintada em papel cinza é tinta preta diluída: quanto mais perto do cinza, mais transparente, e a cor é sempre a da tinta.
 * Só vale embaixo e nas pontas do cabelo. O rosto, o disco e os galhos ficam com o recorte comum.
 */
async function fumaca(origem, recortada) {
  const a = await sharp(origem).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(recortada).ensureAlpha().raw().toBuffer();
  const { width: w, height: h } = a.info;
  const papel = [0, 1, 2].map((c) => a.data[(8 * w + 8) * 3 + c]);
  // o fio de luz do contorno é mais claro que o papel: vira brilho com transparência, senão a borda fica serrilhada
  const borda = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (b[(y * w + x) * 4 + 3] > 40) continue;
      for (let j = Math.max(0, y - 4); j <= Math.min(h - 1, y + 4); j++) for (let i = Math.max(0, x - 4); i <= Math.min(w - 1, x + 4); i++) borda[j * w + i] = 1;
    }
  for (let i = 0; i < w * h; i++) {
    const l = a.data[i * 3] * 0.3 + a.data[i * 3 + 1] * 0.59 + a.data[i * 3 + 2] * 0.11;
    if (!borda[i]) continue;
    if (l < papel[1]) {
      b[i * 4 + 3] = Math.min(b[i * 4 + 3], Math.round(255 * suave(3, 42, papel[1] - l)));
      continue;
    }
    b[i * 4 + 3] = Math.round(255 * Math.min(0.9, (l - papel[1]) / (250 - papel[1])));
    [b[i * 4], b[i * 4 + 1], b[i * 4 + 2]] = [236, 231, 220];
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inteira = suave(h * 0.76, h * 0.5, y + Math.max(0, Math.abs(x - w / 2) - w * 0.2));
      if (inteira === 1) continue;
      const i = y * w + x;
      const p = [0, 1, 2].map((c) => a.data[i * 3 + c]);
      // o vermelho dos olhos não é diluído
      const viva = suave(40, 90, Math.max(...p) - Math.min(...p));
      const tinta = Math.min(1, Math.max(viva, 1 - (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) / (papel[1] - 6)) * 1.3);
      const cheio = b[i * 4 + 3] / 255;
      const alfa = cheio * inteira + tinta * (1 - inteira);
      for (let c = 0; c < 3; c++) {
        const pura = tinta > 0.02 ? Math.max(0, Math.min(255, (p[c] - (1 - tinta) * papel[c]) / tinta)) : 0;
        b[i * 4 + c] = alfa > 0 ? Math.round((b[i * 4 + c] * cheio * inteira + pura * tinta * (1 - inteira)) / alfa) : 0;
      }
      b[i * 4 + 3] = Math.round(alfa * 255);
    }
  return sharp(b, { raw: { width: w, height: h, channels: 4 } });
}
/**
 * Tira o fio claro que o papel deixa em volta do recorte: perto da borda, pixel sem cor e bem mais claro que o miolo
 * vizinho recebe a cor do miolo. Cabelo branco e osso ficam, porque o miolo deles também é claro. `poupa`: o aro do disco.
 */
async function semFio(img, poupa) {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const antes = Buffer.from(data);
  const alfa = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : antes[(y * w + x) * 4 + 3]);
  const luz = (i) => antes[i] * 0.3 + antes[i + 1] * 0.59 + antes[i + 2] * 0.11;
  // distância até o vazio, até 4: só a borda interessa
  const beira = new Uint8Array(w * h).fill(9);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (alfa(x, y) > 60) continue;
      for (let j = -4; j <= 4; j++)
        for (let i = -4; i <= 4; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue;
          const d = Math.max(Math.abs(i), Math.abs(j));
          const k = (y + j) * w + x + i;
          if (d < beira[k]) beira[k] = d;
        }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (beira[k] > 3 || !antes[k * 4 + 3]) continue;
      if (poupa) {
        const r = Math.hypot(x - poupa[0] * w, y - poupa[1] * w) / w;
        if (r > poupa[2] && r < poupa[3]) continue;
      }
      let [r, g, b, n] = [0, 0, 0, 0];
      for (let j = -5; j <= 5; j++)
        for (let i = -5; i <= 5; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue;
          const v = (y + j) * w + x + i;
          if (beira[v] < 4 || antes[v * 4 + 3] < 200) continue;
          r += antes[v * 4];
          g += antes[v * 4 + 1];
          b += antes[v * 4 + 2];
          n++;
        }
      const i = k * 4;
      const l = luz(i);
      const croma = Math.max(antes[i], antes[i + 1], antes[i + 2]) - Math.min(antes[i], antes[i + 1], antes[i + 2]);
      // ponta fina (lâmina, corrente) não tem miolo: escurece só um pouco
      const miolo = n ? [r / n, g / n, b / n] : [antes[i] * 0.74, antes[i + 1] * 0.74, antes[i + 2] * 0.74];
      const lm = miolo[0] * 0.3 + miolo[1] * 0.59 + miolo[2] * 0.11;
      const t = suave(14, 50, l - lm) * suave(70, 34, croma);
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(antes[i + c] + (miolo[c] - antes[i + c]) * t);
    }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } });
}
/** o pé da figura entra na sombra e some antes da borda da pintura */
async function afundar(img, [de, ate], sombra) {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < info.height; y++) {
    const t = suave(de, ate, y / info.height);
    const some = 1 - suave(0.93, 0.995, y / info.height);
    if (!t && some === 1) continue;
    for (let i = y * info.width * 4; i < (y + 1) * info.width * 4; i += 4) {
      for (let c = 0; c < 3; c++) data[i + c] += (sombra[c] - data[i + c]) * 0.88 * t;
      data[i + 3] *= some;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
}

const saida = path.join('public/artes', id);
fs.mkdirSync(saida, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quadro-'));
await Promise.all(
  camadas.map(async (c) => {
    const origem = path.join(ARTE, c.de);
    let img = sharp(origem);
    if (c.recorte) {
      const r = path.join(tmp, `${c.nome}.webp`);
      execFileSync('node', ['scripts/recortar.mjs', origem, r, ...c.recorte]);
      img = c.tinta ? await fumaca(origem, r) : sharp(r);
      img = await semFio(img, c.poupa);
      if (c.pe) img = await afundar(img, c.pe, c.sombra);
    }
    const arq = path.join(saida, `${c.nome}.webp`);
    await img.webp(c.leve ? { quality: 74, alphaQuality: 70, effort: 6 } : { quality: 86, alphaQuality: 92, effort: 6 }).toFile(arq);
    console.log(`${arq} · ${Math.round(fs.statSync(arq).size / 1024)} KB`);
  }),
);
const ver = process.argv.find((a) => a.startsWith('--ver='))?.slice(6);
if (ver) {
  const [f, ...resto] = camadas.map((c) => path.join(saida, `${c.nome}.webp`));
  const m = await sharp(f).metadata();
  const input = await Promise.all(resto.map((r) => sharp(r).resize({ width: m.width }).png().toBuffer()));
  await sharp(f).composite(input.map((i) => ({ input: i, left: 0, top: 0 }))).jpeg({ quality: 88 }).toFile(ver);
}
fs.rmSync(tmp, { recursive: true });
