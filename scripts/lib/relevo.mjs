import sharp from 'sharp';

/** O que cabe na imagem de relevo (unidades da cena): de -FUNDO (cratera) a FAIXA - FUNDO. Igual a src/map/planta.ts. */
export const FAIXA = 4.2;
export const FUNDO = 2.4;

/** grava alturas em 16 bits (R alto, G baixo) com metade da resolução */
export async function gravarRelevo(alt, W, H, arquivo) {
  const [w, h] = [W >> 1, H >> 1];
  const o = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * 2 * W + x * 2;
      const m = (alt[i] + alt[i + 1] + alt[i + W] + alt[i + W + 1]) / 4;
      const v = Math.max(0, Math.min(65535, Math.round(((m + FUNDO) / FAIXA) * 65535)));
      o[(y * w + x) * 3] = v >> 8;
      o[(y * w + x) * 3 + 1] = v & 255;
    }
  }
  await sharp(o, { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true }).toFile(arquivo);
}
