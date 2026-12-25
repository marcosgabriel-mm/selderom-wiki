import type { Ferrovia, Planta } from '../medidas';
import { COR, type Construtor } from './construtor';

/** A linha do trem no mapa-múndi: por onde passa, a que altura e a obra. Roda no worker: sem three e sem DOM. */

const LEITO = 0.8; // px do aterro acima do chão
const TOPO = 1.5; // px do alto do trilho acima do chão

/** altura do leito (unidades) em cada ponto: o maior chão em volta, amaciado, para o relevo não engolir o trilho */
function perfil(p: Planta, { pts, fechada }: Ferrovia): number[] {
  const n = pts.length;
  const em = (k: number) => (fechada ? (k + n) % n : Math.min(n - 1, Math.max(0, k)));
  let h = pts.map(([x, y]) => Math.max(p.altura(x, y), ...[0, 1, 2, 3, 4, 5].map((k) => p.altura(x + Math.cos(k * 1.047) * 4, y + Math.sin(k * 1.047) * 4))));
  h = h.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map((k) => h[em(i + k)])));
  for (let v = 0; v < 6; v++) h = h.map((a, i) => (h[em(i - 1)] + 2 * a + h[em(i + 1)]) / 4);
  return h.map((a) => a + LEITO * p.u);
}

/** Um lugar na linha, em px da arte; `h` (unidades) é o alto do trilho. */
export interface Lugar {
  x: number;
  y: number;
  h: number;
}
export interface Linha {
  /** comprimento em px */
  total: number;
  /** distância de cada estação, em ordem */
  paradas: number[];
  em: (s: number, sai: Lugar) => Lugar;
}

/** a linha medida em px percorridos, para o trem andar por igual (só para linha fechada) */
export function linhaDe(p: Planta, f: Ferrovia): Linha {
  const { pts } = f;
  const n = pts.length;
  const h = perfil(p, f);
  const ate = [0];
  for (let i = 0; i < n; i++) ate.push(ate[i] + Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
  const total = ate[n];
  return {
    total,
    paradas: f.paradas.map((i) => ate[i]).sort((a, b) => a - b),
    em: (s0, sai) => {
      const s = ((s0 % total) + total) % total;
      // os pontos são quase iguais: o palpite cai em cima ou ao lado
      let i = Math.min(n - 1, Math.floor((s / total) * n));
      while (i > 0 && ate[i] > s) i--;
      while (i < n - 1 && ate[i + 1] <= s) i++;
      const t = (s - ate[i]) / (ate[i + 1] - ate[i]);
      const j = (i + 1) % n;
      sai.x = pts[i][0] + (pts[j][0] - pts[i][0]) * t;
      sai.y = pts[i][1] + (pts[j][1] - pts[i][1]) * t;
      sai.h = h[i] + (h[j] - h[i]) * t + (TOPO - LEITO) * p.u;
      return sai;
    },
  };
}

type P3 = [number, number, number];

/** aterro, dormentes, trilhos e estações; onde a linha foi cortada, só o que sobrou */
export function assentar(c: Construtor, p: Planta, f: Ferrovia) {
  const { pts, fechada, paradas, corte } = f;
  const n = pts.length;
  const h = perfil(p, f);
  const falta = (x: number, y: number) => !!corte && Math.hypot(x - corte[0], y - corte[1]) < corte[2];
  // para que lado fica a direita em cada ponto: a emenda dos trechos não abre na curva
  const lado = pts.map((_, i) => {
    const [a, b] = fechada ? [pts[(i + n - 1) % n], pts[(i + 1) % n]] : [pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  });
  for (let i = 0; i < (fechada ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const [mx, my, mh] = [(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2, (h[i] + h[j]) / 2];
    if (falta(mx, my)) continue;
    c.em(mx, my, 0, -1, mh);
    const q = (k: number, l: number, y: number): P3 => [pts[k][0] + lado[k][0] * l - mx, (h[k] - mh) / p.u + y, pts[k][1] + lado[k][1] * l - my];
    const barra = (de: number, ate: number, pe: number, topo: number, abre: number, cor: string) => {
      const o = { tipo: 'liso', cor, traco: false } as const;
      c.face([q(i, ate, topo), q(j, ate, topo), q(j, de, topo), q(i, de, topo)], o);
      c.face([q(i, ate + abre, pe), q(j, ate + abre, pe), q(j, ate, topo), q(i, ate, topo)], o);
      c.face([q(j, de - abre, pe), q(i, de - abre, pe), q(i, de, topo), q(j, de, topo)], o);
    };
    barra(-2.3, 2.3, -5, 0, 2, '#7d7263');
    // onde a linha acaba (ou foi cortada), o aterro tem frente
    const acaba = (k: number, viz: number) => (!fechada && (viz < 0 || viz >= n)) || (viz >= 0 && viz < n && falta((pts[k][0] + pts[viz][0]) / 2, (pts[k][1] + pts[viz][1]) / 2));
    const frente = { tipo: 'liso', cor: '#5f564a', traco: false } as const;
    if (acaba(i, i - 1)) c.face([q(i, -4.3, -5), q(i, 4.3, -5), q(i, 2.3, 0), q(i, -2.3, 0)], frente);
    if (acaba(j, j + 1)) c.face([q(j, 4.3, -5), q(j, -4.3, -5), q(j, -2.3, 0), q(j, 2.3, 0)], frente);
    for (const s of [-1.2, 1.2]) barra(s - 0.3, s + 0.3, 0, TOPO - LEITO, 0, '#2a2624');
    const g = (Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]) * 180) / Math.PI;
    c.caixa(0, 0, 0.9, 3.9, 0.35, { gira: g, y: 0, tipo: 'liso', cor: COR.madeira, traco: false });
  }
  for (const i of paradas) {
    // a estação: plataforma, casa comprida e um lampião em cada ponta, do lado direito de quem vai
    const g = (Math.atan2(-lado[i][0], lado[i][1]) * 180) / Math.PI;
    c.em(pts[i][0], pts[i][1], g, -1, h[i]);
    c.caixa(0, 5, 17, 4.4, 1.4, { y: -0.1, tipo: 'pedra', cor: '#a89c86' }).casa(0, 6, 4, 10, 3.6, 2.6, { y: 1.2, gira: 90, telha: '#6f7f86', beiral: 0.7 });
    for (const x of [-7.4, 7.4]) c.caixa(x, 4, 0.4, 0.4, 3.6, { y: 1.3, tipo: 'liso', cor: COR.tinta }).caixa(x, 4, 1, 1, 1.1, { y: 4.9, tipo: 'luz', cor: COR.luz });
  }
  if (corte) {
    // o que ficou da ponte: pilares quebrados na água e trilho torcido nas duas beiras
    const [cx, cy, r] = corte;
    for (const [dx, dy, alto] of [[-0.6, -5.2, 5], [0.6, -1, 2.6], [-0.4, 4.6, 4.2]]) c.em(cx + dx, cy + dy, dx * 30).caixa(0, 0, 3.2, 2, alto, { tipo: 'pedra', cor: '#8b8170' });
    const beiras = pts.map((_, i) => i).filter((i) => i > 0 && falta(...pts[i]) !== falta(...pts[i - 1]));
    beiras.forEach((i, k) => {
      const [ux, uy] = [cx - pts[i][0], cy - pts[i][1]].map((v) => v / Math.max(1, r));
      c.em(pts[i][0], pts[i][1], 0, -1, h[i]);
      for (const s of [-1.2, 1.2]) {
        const [x, z] = [lado[i][0] * s, lado[i][1] * s];
        c.tubo([[x - ux * 2, 0.4, z - uy * 2, 0.35], [x + ux * 2, 0.9, z + uy * 2, 0.35], [x + ux * 4 + s * 0.8, 2.6 + k, z + uy * 4, 0.3], [x + ux * 4.6 + s * 1.8, 4.6 - s, z + uy * 4.4, 0.2]], { cor: '#2a2624', n: 4 });
      }
    });
  }
}
