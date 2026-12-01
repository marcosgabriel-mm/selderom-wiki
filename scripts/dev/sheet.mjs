#!/usr/bin/env node
/**
 * Junta capturas numa folha de contatos (2 colunas, numeradas) para revisar de uma vez.
 * Uso: node scripts/dev/sheet.mjs <saida.jpg> <img1.png> <img2.png> ...
 */
import sharp from 'sharp';

const [, , out, ...files] = process.argv;
if (!out || !files.length) {
  console.error('uso: node scripts/dev/sheet.mjs saida.jpg a.png b.png ...');
  process.exit(1);
}
const W = 720;
const H = 450;
const cols = 2;
const rows = Math.ceil(files.length / cols);
const tiles = await Promise.all(
  files.map(async (f, i) => {
    const label = Buffer.from(
      `<svg width="44" height="24"><rect width="44" height="24" fill="#ff00ff"/><text x="8" y="17" font-family="monospace" font-size="14">${i + 1}</text></svg>`,
    );
    const img = await sharp(f).resize(W, H, { fit: 'fill' }).composite([{ input: label, left: 0, top: 0 }]).png().toBuffer();
    return { input: img, left: (i % cols) * W, top: Math.floor(i / cols) * H };
  }),
);
await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: '#ff00ff' } })
  .composite(tiles)
  .jpeg({ quality: 82 })
  .toFile(out);
console.log('folha →', out);
