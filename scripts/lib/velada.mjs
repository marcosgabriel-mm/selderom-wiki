/**
 * A estátua coberta: alguém de pé sob um pano, com a espada para fora. Desenhada aqui, sem pintura nenhuma.
 * É a Silver do salão dos heróis enquanto ninguém contou como ela é: vencer o torneio dá direito ao pedestal, e o rosto fica para quando houver um.
 * O pano é um relevo (altura em cada ponto): corpo, mãos e rosto por baixo, e as dobras que saem de onde ele está preso.
 */
import sharp from 'sharp';
import { pedra } from './palacio.mjs';

const [W, H] = [800, 1520];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const azar = (i, j) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ruido = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  return (azar(i, j) * (1 - a) + azar(i + 1, j) * a) * (1 - b) + (azar(i, j + 1) * (1 - a) + azar(i + 1, j + 1) * a) * b;
};
const manso = (x, y) => ruido(x, y) * 0.65 + ruido(x * 2.1 + 9, y * 2.1 + 4) * 0.35 - 0.5;
/** meia largura do pano em cada altura (tudo em alturas da estátua, de cima para baixo) */
const BEIRA = [[0.012, 0.004], [0.02, 0.028], [0.04, 0.046], [0.075, 0.056], [0.11, 0.055], [0.14, 0.066], [0.175, 0.108], [0.22, 0.14], [0.34, 0.153], [0.47, 0.143], [0.6, 0.15], [0.75, 0.168], [0.88, 0.192], [0.96, 0.214], [1, 0.232]];
const largura = (y) => {
  let i = 0;
  while (i < BEIRA.length - 2 && y > BEIRA[i + 1][0]) i++;
  // curva que passa por todos os pontos, sem quina
  const [p, q, r, z] = [-1, 0, 1, 2].map((d) => BEIRA[clamp(i + d, 0, BEIRA.length - 1)]);
  const t = clamp((y - q[0]) / (r[0] - q[0]));
  const tan = (m, n) => ((n[1] - m[1]) / Math.max(1e-4, n[0] - m[0])) * (r[0] - q[0]);
  return (2 * t ** 3 - 3 * t * t + 1) * q[1] + (t ** 3 - 2 * t * t + t) * tan(p, r) + (3 * t * t - 2 * t ** 3) * r[1] + (t ** 3 - t * t) * tan(q, z);
};
/** dobra: crista redonda e vale em fio, cada uma com a sua altura */
const dobra = (u, s) => Math.pow(Math.abs(Math.sin(Math.PI * u)), 0.75) * (0.35 + 0.65 * azar(Math.floor(u), s));
const gota = (x, y, r) => Math.exp(-(x * x + y * y) / (r * r));
const trecho = (x, y, x0, y0, x1, y1) => {
  const t = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2));
  return Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0));
};
/** a espada: a guarda por cima do pano, a lâmina na fenda dele. Devolve a altura, ou nada */
function espada(x, y) {
  const guarda = 0.0065 + 0.005 * smooth(0.045, 0.066, Math.abs(x));
  if (Math.abs(x) < 0.066 && Math.abs(y - 0.505) < guarda) return 0.2 + 0.012 * (1 - Math.abs(y - 0.505) / guarda);
  const lamina = 0.0125 * smooth(0.986, 0.925, y);
  if (y > 0.505 && Math.abs(x) < lamina) return 0.09 + 0.014 * (1 - Math.abs(x) / 0.0125) - (Math.abs(x) < 0.0024 && y < 0.84 ? 0.006 : 0);
  return null;
}
function borrar(v, r) {
  let a = v;
  for (const [n, m, dx, dy] of [[W, H, 1, W], [H, W, W, 1], [W, H, 1, W], [H, W, W, 1]]) {
    const b = new Float32Array(v.length);
    for (let l = 0; l < m; l++) {
      let s = 0;
      for (let p = -r; p <= r; p++) s += a[l * dy + clamp(p, 0, n - 1) * dx];
      for (let p = 0; p < n; p++) {
        b[l * dy + p * dx] = s / (2 * r + 1);
        s += a[l * dy + Math.min(n - 1, p + r + 1) * dx] - a[l * dy + Math.max(0, p - r) * dx];
      }
    }
    a = b;
  }
  return a;
}

export async function velada(arquivo) {
  const alto = new Float32Array(W * H);
  const cobre = new Float32Array(W * H);
  const oque = new Uint8Array(W * H); // 1: o vão da fenda; 2: a espada
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const [x, y, k] = [(i - W / 2) / H, j / H, j * W + i];
      const [n, fino] = [manso(x * 9 + 3, y * 7), manso(x * 22, y * 16 + 5)];
      const w = largura(y) * (1 + 0.05 * manso(y * 14, 3) * smooth(0.2, 0.5, y) * Math.sign(x)) + 0.006 * Math.abs(Math.sin(y * 40 + Math.sign(x))) * smooth(0.5, 1, y);
      const t = x / Math.max(1e-4, w);
      const barra = 0.985 - 0.012 * Math.abs(Math.sin(t * 9)) - 0.012 * t * t;
      const ferro = espada(x, y);
      if (ferro !== null) {
        alto[k] = ferro;
        cobre[k] = 1;
        oque[k] = 2;
        continue;
      }
      if (Math.abs(t) >= 1 || y > barra || y < BEIRA[0][0]) continue;
      cobre[k] = clamp(Math.min((1 - Math.abs(t)) * w * H, (barra - y) * H) / 1.6);
      let h = 0.105 * Math.pow(1 - t * t, 0.62);
      // a cabeça, um pouco baixa: o pano não deixa ver mais que isso
      h += 0.034 * gota(x, (y - 0.07) * 0.8, 0.042);
      // o peito, os braços dobrados e as mãos no cabo da espada
      h += 0.018 * (gota(x - 0.05, y - 0.275, 0.045) + gota(x + 0.05, y - 0.275, 0.045));
      h += 0.04 * Math.exp(-((Math.min(trecho(x, y, -0.128, 0.37, -0.012, 0.448), trecho(x, y, 0.128, 0.37, 0.012, 0.448)) / 0.027) ** 2)) + 0.05 * gota(x, (y - 0.452) * 0.62, 0.028) + 0.012 * dobra(y * 62, 7) * gota(x, (y - 0.455) * 0.8, 0.028);
      h += 0.022 * gota(x - 0.064, (y - 0.7) * 0.6, 0.045);
      // dobras: da cabeça aos ombros; em arco entre os ombros; dos ombros para baixo; em leque, das mãos ao chão
      h += 0.013 * dobra(Math.atan2(x, y - 0.03) * 3.3 + n * 1.2 + 0.3, 1) * smooth(0.095, 0.14, y) * smooth(0.26, 0.17, y);
      const arco = y - 0.085 * (1 - (x / 0.125) ** 2) + n * 0.012;
      h += 0.016 * dobra(arco * 25, 2) * smooth(0.19, 0.23, y) * smooth(0.4, 0.33, y) * smooth(0.13, 0.085, Math.abs(x));
      const lado = Math.atan2(Math.abs(x) - 0.092, y - 0.12);
      h += 0.017 * dobra(lado * 11 + n * 1.1 + (x > 0 ? 0.4 : 0), x > 0 ? 3 : 4) * smooth(0.2, 0.34, y) * smooth(0.05, 0.1, Math.abs(x)) * smooth(0.62, 0.5, y);
      const leque = Math.atan2(x, y - 0.24);
      h += (0.02 + 0.012 * y) * dobra(leque * 13.5 + n * 1.5 + 0.5, 5) * smooth(0.46, 0.7, y) + 0.008 * dobra(leque * 27 + fino * 1.2, 6) * smooth(0.6, 0.95, y) + 0.003 * fino;
      // a fenda do pano, onde a lâmina desce
      const vao = y < 0.505 ? 0 : (0.012 + 0.026 * ((y - 0.505) / 0.495) ** 0.8) * (1 + 0.3 * manso(y * 9, 8 + Math.sign(x)));
      if (Math.abs(x) < vao) {
        h = 0;
        oque[k] = 1;
      } else h += 0.014 * smooth(vao + 0.013, vao, Math.abs(x)) * smooth(0.5, 0.54, y);
      alto[k] = h;
    }
  const [p1, p2, p3] = [borrar(alto, 3), borrar(alto, 14), borrar(alto, 48)];
  const LUZ = [-0.52, -0.58, 0.63];
  const out = Buffer.alloc(W * H * 4);
  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      const k = j * W + i;
      if (!cobre[k]) continue;
      const inclina = (d) => clamp(((alto[k + d] - alto[k - d]) * 0.55 + (p1[k + d] - p1[k - d]) * 0.45) * (H / 2), -4, 4);
      const [gx, gy] = [inclina(1), inclina(W)];
      const clara = clamp((-gx * LUZ[0] - gy * LUZ[1] + LUZ[2]) / Math.hypot(gx, gy, 1));
      const [vale, oco, longe] = [clamp((p1[k] - alto[k]) * 150), clamp((p2[k] - p1[k]) * 38), clamp((p3[k] - p1[k]) * 9)];
      const [x, y] = [i / 7, j / 7];
      const trama = Math.sin((x * 0.9 + y * 1.25) * 3.1 + 2 * ruido(x * 0.3, y * 0.3)) > 0.25 ? smooth(0.46, 0.2, clara) * 0.1 : 0;
      let t = 0.2 + 0.72 * clara ** 0.85 - 0.5 * vale - 0.34 * oco - 0.16 * longe - trama + 0.07 * (ruido(x * 1.6, y * 1.6) - 0.5) + 0.05 * (ruido(x * 0.12, y * 0.2) - 0.5);
      if (oque[k] === 1) t = 0;
      if (oque[k] === 2) t = Math.max(0.5, t) + (i < W / 2 ? 0.2 : 0);
      pedra(clamp((0.1 + 0.88 * t) * (0.35 + 0.65 * cobre[k]) * (1 - 0.1 * (j / H)))).forEach((v, c) => (out[k * 4 + c] = v));
      out[k * 4 + 3] = 255 * cobre[k];
    }
  const inteira = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  await sharp(await sharp(inteira).trim({ threshold: 4 }).toBuffer()).resize({ height: 760 }).webp({ quality: 84, alphaQuality: 88 }).toFile(arquivo);
}
