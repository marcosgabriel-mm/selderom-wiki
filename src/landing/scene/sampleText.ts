/**
 * Desenha um texto num canvas 2D e devolve pontos amostrados dentro das letras.
 * Cada ponto sabe a qual letra pertence e se está no contorno (para o "contorno branco"
 * da marca sombria).
 */
export interface TextSample {
  home: Float32Array; // xyz
  letter: Float32Array;
  edge: Float32Array; // 0..1
  count: number;
  width: number; // largura do texto em unidades de mundo
  height: number;
  letterCenters: { x: number; y: number; w: number; h: number }[];
}

export function sampleText(
  text: string,
  family: string,
  weight: number,
  count: number,
  worldWidth: number,
  tracking = 0.04,
): TextSample {
  const fontPx = 320;
  const pad = 80;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = `${weight} ${fontPx}px ${family}`;
  const advances = [...text].map((ch) => measure.measureText(ch).width);
  const track = fontPx * tracking;
  const totalW = advances.reduce((a, b) => a + b, 0) + track * (text.length - 1);

  const cw = Math.ceil(totalW + pad * 2);
  const ch = Math.ceil(fontPx * 1.4 + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.font = `${weight} ${fontPx}px ${family}`;
  ctx.textBaseline = 'middle';

  const ranges: [number, number][] = [];
  let x = pad;
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x, ch / 2);
    ranges.push([x, x + advances[i]]);
    x += advances[i] + track;
  }

  const { data } = ctx.getImageData(0, 0, cw, ch);
  const alpha = (px: number, py: number) =>
    px < 0 || py < 0 || px >= cw || py >= ch ? 0 : data[(py * cw + px) * 4 + 3];

  // candidatos: pixels dentro das letras (passo 1px)
  const cand: number[] = [];
  const letterBox = text.split('').map(() => ({ x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }));
  for (let py = 0; py < ch; py++) {
    for (let px = 0; px < cw; px++) {
      if (alpha(px, py) > 140) {
        cand.push(px, py);
        const li = letterIndex(px, ranges);
        const b = letterBox[li];
        if (px < b.x0) b.x0 = px;
        if (px > b.x1) b.x1 = px;
        if (py < b.y0) b.y0 = py;
        if (py > b.y1) b.y1 = py;
      }
    }
  }

  const scale = worldWidth / totalW;
  const cx = cw / 2;
  const cy = ch / 2;
  const n = cand.length / 2;
  const home = new Float32Array(count * 3);
  const letter = new Float32Array(count);
  const edge = new Float32Array(count);
  const R = 5; // raio do contorno em px

  for (let i = 0; i < count; i++) {
    const k = Math.floor(Math.random() * n) * 2;
    const px = cand[k] + Math.random() - 0.5;
    const py = cand[k + 1] + Math.random() - 0.5;
    const ipx = Math.round(px);
    const ipy = Math.round(py);
    // contorno: algum vizinho a R px está fora da letra
    let out = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      if (alpha(ipx + Math.round(Math.cos(ang) * R), ipy + Math.round(Math.sin(ang) * R)) < 100) out++;
    }
    edge[i] = Math.min(1, out / 3);
    home[i * 3] = (px - cx) * scale;
    home[i * 3 + 1] = -(py - cy) * scale;
    home[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
    letter[i] = letterIndex(ipx, ranges);
  }

  const letterCenters = letterBox.map((b) => ({
    x: ((b.x0 + b.x1) / 2 - cx) * scale,
    y: -((b.y0 + b.y1) / 2 - cy) * scale,
    w: (b.x1 - b.x0) * scale,
    h: (b.y1 - b.y0) * scale,
  }));

  return {
    home,
    letter,
    edge,
    count,
    width: totalW * scale,
    height: fontPx * scale,
    letterCenters,
  };
}

function letterIndex(px: number, ranges: [number, number][]) {
  for (let i = 0; i < ranges.length; i++) {
    const next = ranges[i + 1];
    if (!next || px < (ranges[i][1] + next[0]) / 2) return i;
  }
  return ranges.length - 1;
}
