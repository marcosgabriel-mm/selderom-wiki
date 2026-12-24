import type { Planta } from '../planta';
import { COR, type Construtor, type Tipo } from './construtor';
import type { Obra } from './marcos';

/**
 * A cratera da grande explosão (fim do arco 1, S021 e S022): construções e destroços, em pixels da arte (1280×720).
 * A chave é o `id` do pino em content/mapa.json; o que começa com "_" é só cenário.
 * O chão e o relevo vêm de scripts/cratera.mjs; aqui só o que se ergue sobre eles.
 */

type P3 = [number, number, number];
type P4 = [number, number, number, number];
interface Estilo {
  tipo?: Tipo;
  cor?: string;
  traco?: boolean;
}

const CRATERA_C = { x: 640, y: 340 };
const RAD = Math.PI / 180;
/** rocha da cratera, mais escura que a pedra das cidades: a cena é de noite */
const ROCHA = '#6a6055';

const semente = (s: number) => {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** altura do chão num ponto local, em px, relativa à origem de `em` (sem giro, ou com o mesmo giro) */
function chaoDe(p: Planta, ox: number, oy: number, graus = 0) {
  const [cs, sn] = [Math.cos(graus * RAD), Math.sin(graus * RAD)];
  const h0 = p.altura(ox, oy);
  return (x: number, z: number) => (p.altura(ox + x * cs - z * sn, oy + x * sn + z * cs) - h0) / p.u;
}

/** caixa girada: centro, tamanho e giros (graus) em z (roll), x (pitch) e y (yaw) */
function caixaR(c: Construtor, [cx, cy, cz]: P3, [w, h, d]: P3, o: Estilo & { yaw?: number; pitch?: number; roll?: number } = {}) {
  const [a, b, e] = [w / 2, h / 2, d / 2];
  const [ro, pi, ya] = [(o.roll ?? 0) * RAD, (o.pitch ?? 0) * RAD, (o.yaw ?? 0) * RAD];
  const q = (x: number, y: number, z: number): P3 => {
    const [x1, y1] = [x * Math.cos(ro) - y * Math.sin(ro), x * Math.sin(ro) + y * Math.cos(ro)];
    const [y2, z2] = [y1 * Math.cos(pi) - z * Math.sin(pi), y1 * Math.sin(pi) + z * Math.cos(pi)];
    return [cx + x1 * Math.cos(ya) - z2 * Math.sin(ya), cy + y2, cz + x1 * Math.sin(ya) + z2 * Math.cos(ya)];
  };
  const op: Estilo = { tipo: o.tipo ?? 'liso', cor: o.cor ?? ROCHA, traco: o.traco };
  c.face([q(-a, -b, e), q(a, -b, e), q(a, b, e), q(-a, b, e)], op);
  c.face([q(a, -b, e), q(a, -b, -e), q(a, b, -e), q(a, b, e)], op);
  c.face([q(a, -b, -e), q(-a, -b, -e), q(-a, b, -e), q(a, b, -e)], op);
  c.face([q(-a, -b, -e), q(-a, -b, e), q(-a, b, e), q(-a, b, -e)], op);
  c.face([q(-a, b, e), q(a, b, e), q(a, b, -e), q(-a, b, -e)], op);
  c.face([q(-a, -b, -e), q(a, -b, -e), q(a, -b, e), q(-a, -b, e)], op);
}

interface Anel {
  y: number;
  x: number;
  z: number;
  rx: number;
  rz: number;
}
/** malha por anéis elípticos empilhados (a palma da mão, o pulso) */
function loft(c: Construtor, aneis: Anel[], n: number, o: Estilo) {
  const pt = (k: number, r: Anel): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [r.x + Math.cos(a) * r.rx, r.y, r.z + Math.sin(a) * r.rz];
  };
  for (let j = 0; j < aneis.length - 1; j++) {
    for (let k = 0; k < n; k++) c.face([pt(k + 1, aneis[j]), pt(k, aneis[j]), pt(k, aneis[j + 1]), pt(k + 1, aneis[j + 1])], o);
  }
  const topo = aneis[aneis.length - 1];
  for (let k = 0; k < n; k++) c.face([pt(k + 1, topo), pt(k, topo), [topo.x, topo.y, topo.z]], o);
}

/** disco irregular achatado no chão: marca de queimado, fenda */
function mancha(c: Construtor, cx: number, cz: number, raios: number[], y: number, o: Estilo & { esticar?: number }) {
  const n = raios.length;
  const pt = (k: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * raios[k % n] * (o.esticar ?? 1), y, cz + Math.sin(a) * raios[k % n]];
  };
  for (let k = 0; k < n; k++) c.face([pt(k + 1), pt(k), [cx, y, cz]], { tipo: 'liso', traco: false, ...o });
}

/** laje que sai do chão e tomba para fora: o lado de dentro (−x) fica no alto */
function laje(c: Construtor, x: number, z: number, w: number, h: number, d: number, tomba: number, o: Estilo = {}) {
  caixaR(c, [x, h / 2 * Math.cos(tomba * RAD) + 1, z], [w, h, d], { roll: -tomba, ...o });
}

// ============================================================================ a mão

/** pontos de um dedo: [x, y, z, raio], com juntas grossas e a ponta fina; `giro` abre o dedo, `curva` dobra cada falange para a frente (+z) */
function dedo(base: P3, giro: number, comp: number, r0: number, curva: [number, number, number], lado = 0): P4[] {
  const falanges = [0.46, 0.3, 0.24];
  const raiosMeio = [0.92, 0.77, 0.6];
  const raiosJunta = [0.92, 0.76, 0.14];
  const pts: P4[] = [[base[0], base[1], base[2], r0]];
  let [x, y, z] = base;
  falanges.forEach((f, j) => {
    const [g, t] = [giro * RAD, curva[j] * RAD];
    const dir: P3 = [Math.sin(g) * Math.cos(t) + lado * Math.sin(t) * 0.2, Math.cos(g) * Math.cos(t), Math.sin(t)];
    const l = comp * f;
    pts.push([x + dir[0] * l * 0.5, y + dir[1] * l * 0.5, z + dir[2] * l * 0.5, r0 * raiosMeio[j]]);
    [x, y, z] = [x + dir[0] * l, y + dir[1] * l, z + dir[2] * l];
    // a junta é um nó: um pouco mais grossa que as falanges
    pts.push([x, y, z, r0 * raiosJunta[j] + (j < 2 ? 0.9 : 0)]);
  });
  return pts;
}

const mao: Obra = (c, m) => {
  // tinta que ainda guarda um calor surdo: 'alma' acende de dentro, e a mão se lê mesmo longe do lampião
  const PELE = { tipo: 'alma', cor: '#33160f', traco: false } as const;
  c.em(CRATERA_C.x, CRATERA_C.y, 0, m);

  // a fenda: o chão aberto, escuro, com um fio de brasa por baixo
  const fenda = [26, 15, 38, 17, 30, 14, 40, 18, 27, 15, 36, 16].map((r) => r * 0.85);
  mancha(c, 0, 0, fenda.map((r) => r * 1.12), 0.4, { cor: COR.sangue, tipo: 'alma', esticar: 1.6 });
  mancha(c, 0, 0, fenda, 1, { cor: '#0c0908', esticar: 1.6 });

  // braço, pulso e palma num só molde: o pulso é estreito, a palma larga e achatada, inclinada para trás
  const aneis: Anel[] = [
    { y: -14, x: 0, z: 0, rx: 16, rz: 16 },
    { y: 8, x: 1, z: 0, rx: 13.5, rz: 13.5 },
    { y: 28, x: 0, z: -1, rx: 11.5, rz: 11 },
    { y: 42, x: 0, z: -2, rx: 11, rz: 9 },
    { y: 52, x: 0, z: -4, rx: 18, rz: 9.6 },
    { y: 66, x: 0, z: -6, rx: 27, rz: 10.6 },
    { y: 82, x: 0, z: -8, rx: 28.5, rz: 10.2 },
    { y: 94, x: 0, z: -9, rx: 25, rz: 8.6 },
    { y: 100, x: 0, z: -10, rx: 20, rz: 7 },
  ];
  loft(c, aneis, 12, PELE);
  const sup = (y: number) => {
    const k = Math.max(0, aneis.findIndex((a) => a.y >= y) - 1);
    const [a, b] = [aneis[k], aneis[Math.min(aneis.length - 1, k + 1)]];
    const t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t };
  };

  // dedos, do polegar ao mínimo: abertos em leque e pouco dobrados, como quem estica a mão para fora do rasgo
  const topo = 96;
  const zTopo = sup(topo).z;
  const dedos: [number, number, number, number, [number, number, number]][] = [
    // x da base, giro, comprimento, raio, curva por falange
    [-17, -24, 76, 6.4, [4, 16, 34]],
    [-5.5, -8, 90, 6.8, [2, 12, 30]],
    [7, 9, 82, 6.5, [4, 16, 36]],
    [18, 27, 64, 5.6, [6, 22, 44]],
  ];
  dedos.forEach(([x, g, l, r, curva], i) => c.tubo(dedo([x, topo, zTopo + 1], g, l, r, curva, i - 1.5), { ...PELE, n: 7 }));
  // polegar: sai do lado da palma, mais baixo, aberto para fora
  c.tubo(
    [
      [-24, 56, -3, 8.4],
      [-35, 64, 0, 7.4],
      [-46, 76, 3, 6.6],
      [-54, 89, 6, 6],
      [-58, 101, 9, 5.2],
      [-60, 110, 13, 4.2],
      [-60, 117, 17, 1],
    ],
    { ...PELE, n: 7 },
  );
  // tendões e veios de brasa no dorso da mão e no pulso
  for (const [u, fase] of [[-0.62, 0.4], [-0.2, 1.7], [0.22, 3.1], [0.62, 0.9]] as const) {
    const veio: P4[] = [];
    for (let y = -6; y <= 92; y += 11) {
      const s = sup(y);
      const a = Math.PI / 2 + u * 0.85 + 0.09 * Math.sin(y * 0.09 + fase);
      veio.push([s.x + Math.cos(a) * s.rx * 1.02, y, s.z + Math.sin(a) * s.rz * 1.02 + 0.6, 0.8]);
    }
    c.tubo(veio, { tipo: 'alma', cor: COR.sangue, n: 3 });
  }
  // lascas do véu: o rasgo por onde a mão veio, de cada lado e atrás (finas, poucas)
  const lascas: [number, number, number, number, number][] = [
    // x, z, altura, inclinação x, inclinação z
    [-56, -8, 120, -16, 0], [-46, 18, 62, -10, 7], [-38, -22, 150, -8, -6], [-14, -28, 128, 0, -9],
    [20, -26, 156, 4, -8], [44, -14, 118, 14, -5], [58, 8, 84, 16, 2], [42, 22, 48, 9, 8],
  ];
  lascas.forEach(([x, z, h, ix, iz], i) => {
    const r = 2.1 + (i % 3) * 0.5;
    c.tubo(
      [
        [x, 0, z, r],
        [x + ix * 0.45, h * 0.5, z + iz * 0.45, r * 0.6],
        [x + ix, h, z + iz, 0.3],
      ],
      { tipo: 'alma', cor: COR.sangue, n: 3 },
    );
  });
  // lábios de rocha arrancados em volta da fenda
  const acaso = semente(5);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + acaso() * 0.4;
    const [x, z] = [Math.cos(a) * (46 + acaso() * 14) * 1.35, Math.sin(a) * (30 + acaso() * 8)];
    caixaR(c, [x, 5 + acaso() * 3, z], [14 + acaso() * 10, 5, 9 + acaso() * 6], { yaw: -a / RAD + 90, roll: -(24 + acaso() * 26), cor: '#564d44' });
  }
};

/** pedras que o rasgo levantou e não largou */
const _suspensas: Obra = (c, _m, p) => {
  const r = semente(11);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + r() * 0.35;
    const raio = 62 + r() * 58;
    const t = 3.6 + r() * 5.6;
    // um torrão irregular: dois cones colados pela base, achatados
    c.em(CRATERA_C.x + Math.cos(a) * raio * 1.25, CRATERA_C.y + Math.sin(a) * raio * 0.85, r() * 360, -1, p.altura(CRATERA_C.x, CRATERA_C.y));
    c.joia(0, 0, t, t * (1.5 + r()), { y: 40 + r() * 150, n: 5 + (k % 2), tipo: 'liso', cor: r() > 0.5 ? '#6b6053' : '#564d44' });
  }
};

// ============================================================================ onde Weisel respirava

const weisel: Obra = (c, m, p) => {
  c.em(566, 452, 0, m);
  const chao = chaoDe(p, 566, 452);
  const MADEIRA = { tipo: 'liso', cor: COR.madeira } as const;
  // marcas de queimado: o chão escurecido em volta de onde ele ficou
  mancha(c, 2, 0, [17, 12, 19, 13, 21, 12, 17, 14, 18, 11], 0.35, { cor: '#1b1511' });
  mancha(c, -14, 11, [7, 5, 8, 5.5, 7, 5], 0.4, { cor: '#15100d' });
  mancha(c, 16, -9, [6, 8, 5, 7, 6, 8], 0.4, { cor: '#17120e' });
  for (const [x, z, g] of [[-22, -3, 20], [20, 8, -35], [-6, -18, 80], [10, 17, 5]] as const) caixaR(c, [x, 0.9, z], [10, 1.2, 1.4], { yaw: g, ...MADEIRA, tipo: 'liso', cor: '#1b1511' });
  // a maca: duas varas, a lona, os pés e um cobertor dobrado; vazia, ainda com a marca do corpo
  const yawM = 12;
  const lona = '#7b6a50';
  for (const s of [-6.2, 6.2]) caixaR(c, [s * Math.cos(yawM * RAD), 3.1, s * Math.sin(yawM * RAD)], [1.4, 1.4, 38], { yaw: -yawM, ...MADEIRA });
  caixaR(c, [0, 3.4, 0], [11.5, 0.7, 31], { yaw: -yawM, tipo: 'liso', cor: lona });
  for (const [dx, dz] of [[-6.2, -17], [6.2, -17], [-6.2, 17], [6.2, 17]] as const) {
    const [cs, sn] = [Math.cos(-yawM * RAD), Math.sin(-yawM * RAD)];
    caixaR(c, [dx * cs - dz * sn, 1.6, dx * sn + dz * cs], [1.6, 3.4, 1.6], { ...MADEIRA });
  }
  caixaR(c, [0, 4.4, 10], [9, 1.4, 7], { yaw: -yawM, tipo: 'liso', cor: '#5f5645' });
  caixaR(c, [0.5, 4.1, -7], [10, 0.5, 11], { yaw: -yawM + 3, tipo: 'liso', cor: '#3a2f27' }); // a lona chamuscada onde ele estava
  // a lanterna acesa, numa vara cravada ao lado da cabeceira
  c.torre(-14, -16, 0.7, 20, { y: 0, n: 5, ...MADEIRA });
  c.caixa(-14, -16, 4.6, 0.7, 0.7, { y: 17.4, ...MADEIRA, gira: 90 });
  c.caixa(-14, -16, 3.2, 3.2, 4.4, { y: 12.6, tipo: 'luz', cor: COR.luz });
  c.cone(-14, -16, 2.6, 2, { y: 17, n: 4, tipo: 'liso', cor: COR.tinta });
  // o caderno aberto sobre uma pedra, e o estojo
  c.cupula(15, 12, 4.6, { alto: 2.6, n: 7, tipo: 'liso', cor: ROCHA, y: chao(15, 12) - 0.5 });
  caixaR(c, [15, 3.2, 12], [7.4, 0.9, 5.4], { yaw: 22, tipo: 'liso', cor: '#5a3b2a' });
  caixaR(c, [13.6, 3.8, 12.1], [3.4, 0.5, 4.8], { yaw: 22, tipo: 'liso', cor: COR.osso });
  caixaR(c, [17, 3.8, 12.4], [3.4, 0.5, 4.8], { yaw: 24, roll: 4, tipo: 'liso', cor: COR.osso });
  caixaR(c, [22, 1.4, 4], [6, 3, 3.6], { yaw: 40, ...MADEIRA });
  // um pedaço de tecido queimado preso numa pedra
  caixaR(c, [-20, 1.8, 9], [3.6, 3.6, 3.6], { yaw: 20, pitch: 15 });
};

// ============================================================================ o chão que sobrou

const poupado: Obra = (c, m, p) => {
  c.em(812, 300, 0, m);
  const chao = chaoDe(p, 812, 300);
  const r = semente(3);
  const CAPIM = ['#6c7a46', '#7d8a52', '#5e6c3f'];
  // capim: tufos de lâminas finas por todo o topo, menos onde há banco e poste
  for (let k = 0, f = 0; f < 46 && k < 400; k++) {
    const [a, d] = [r() * Math.PI * 2, Math.sqrt(r()) * 27];
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (Math.hypot(x + 3, z) < 9 || Math.hypot(x - 10, z - 2) < 4) continue;
    f++;
    const y = chao(x, z) - 0.5;
    for (let b = 0; b < 4; b++) {
      const t = r() * Math.PI * 2;
      c.cone(x + Math.cos(t) * 1.6, z + Math.sin(t) * 1.6, 0.8, 5 + r() * 5, { y, n: 3, tipo: 'liso', cor: CAPIM[(f + b) % 3], traco: false });
    }
  }
  // cerca quebrada pelo lado leste: três estacas de pé, uma torta, uma caída e os varões soltos
  const estacas: [number, number][] = [];
  for (let k = 0; k < 7; k++) {
    const a = (-38 + k * 15) * RAD;
    estacas.push([Math.cos(a) * 25.5, Math.sin(a) * 25.5]);
  }
  estacas.forEach(([x, z], k) => {
    if (k === 3) {
      caixaR(c, [x - 1, 1.2, z + 2], [1.6, 11, 1.6], { roll: 84, yaw: 20, tipo: 'liso', cor: COR.madeira }); // caída
    } else if (k === 5) {
      caixaR(c, [x, 5, z], [1.6, 10, 1.6], { roll: -18, tipo: 'liso', cor: COR.madeira }); // torta
    } else {
      c.caixa(x, z, 1.7, 1.7, k % 2 ? 11 : 8, { y: chao(x, z) - 1, tipo: 'liso', cor: COR.madeira });
    }
  });
  for (const [k, alto] of [[0, 6], [1, 5.2], [4, 6], [5, 4.6]] as const) {
    const [[x0, z0], [x1, z1]] = [estacas[k], estacas[k + 1]];
    const l = Math.hypot(x1 - x0, z1 - z0);
    caixaR(c, [(x0 + x1) / 2, alto, (z0 + z1) / 2], [l, 1, 0.9], { yaw: -Math.atan2(z1 - z0, x1 - x0) / RAD, roll: k === 4 ? 12 : 0, tipo: 'liso', cor: '#5a4330' });
  }
  caixaR(c, [estacas[3][0] + 3, 0.6, estacas[3][1] + 8], [12, 0.9, 1], { yaw: 70, tipo: 'liso', cor: '#5a4330' });
  // o banco do meio, de frente para o buraco
  caixaR(c, [-3, 5.4, 0], [14, 1.3, 4.4], { yaw: 8, tipo: 'liso', cor: '#6b4c33' });
  caixaR(c, [-3.2, 8.2, -2.2], [14, 4.2, 0.9], { yaw: 8, tipo: 'liso', cor: '#6b4c33' });
  for (const s of [-5.5, 5.5]) caixaR(c, [-3 + s * Math.cos(8 * RAD), 2.4, s * Math.sin(-8 * RAD)], [1.4, 5.6, 4], { yaw: 8, tipo: 'liso', cor: COR.madeira });
  // o poste com a lanterna que não apagou
  c.torre(10, 2, 0.9, 30, { y: -1, n: 5, tipo: 'liso', cor: COR.madeira });
  c.caixa(10, 2, 7, 0.8, 0.8, { y: 26, tipo: 'liso', cor: COR.madeira, gira: 0 });
  c.caixa(13.6, 2, 3, 3, 4.4, { y: 21.4, tipo: 'luz', cor: COR.luz });
  c.cone(13.6, 2, 2.6, 2, { y: 25.6, n: 4, tipo: 'liso', cor: COR.tinta });
};

// ============================================================================ a arquibancada

const arena: Obra = (c, m, p) => {
  c.em(250, 560, 0, m);
  const chao = chaoDe(p, 250, 560);
  const r = semente(9);
  const [CX, N, TIERS] = [16, 12, 4];
  const MAD = '#6b4c33';
  // meia-lua de degraus voltada para o campo (leste), do sudoeste ao noroeste; os de cima do sudoeste tombaram
  for (let t = 0; t < TIERS; t++) {
    const raio = 38 + t * 7;
    const alto = 5 + t * 4.6;
    for (let j = 0; j < N; j++) {
      const a = (90 + ((j + 0.5) / N) * 180) * RAD;
      const [x, z] = [CX + Math.cos(a) * raio * 1.04, Math.sin(a) * raio * 0.82];
      const yaw = Math.atan2(0.82 * Math.cos(a), -1.04 * Math.sin(a)) / RAD;
      const g = chao(x, z);
      const larg = ((Math.PI * raio) / N) * 1.06;
      const caido = t >= 2 && j >= 7 && j <= 9;
      const some = t === 3 && j === 8;
      if (some) continue;
      if (caido) {
        const queda = 18 + r() * 14;
        caixaR(c, [x + Math.cos(a) * 4, g + alto * 0.3, z + Math.sin(a) * 3], [larg, alto * 0.6, 7], { yaw, pitch: queda, roll: (r() - 0.5) * 24, tipo: 'pedra', cor: COR.pedra });
        caixaR(c, [x + Math.cos(a) * 9, g + 2.4 + r() * 2, z + Math.sin(a) * 6], [larg * 0.95, 1.2, 6.2], { yaw: yaw + (r() - 0.5) * 30, pitch: queda * 1.4, tipo: 'liso', cor: MAD });
        continue;
      }
      caixaR(c, [x, g + (alto - 2) / 2, z], [larg, alto + 2, 7.4], { yaw, tipo: 'pedra', cor: COR.pedra });
      caixaR(c, [x, g + alto + 0.7, z], [larg * 0.98, 1.4, 6.6], { yaw, tipo: 'liso', cor: t % 2 ? '#5e4330' : MAD });
    }
  }
  // tábuas soltas pelo campo e um pedaço do degrau
  for (let k = 0; k < 7; k++) caixaR(c, [10 + r() * 24, 0.7, (r() - 0.5) * 34], [9 + r() * 6, 1.1, 1.8], { yaw: r() * 180, roll: (r() - 0.5) * 12, tipo: 'liso', cor: MAD });
  caixaR(c, [-2, 2, 22], [10, 4, 7], { yaw: 35, pitch: 14, tipo: 'pedra', cor: COR.pedra });
  // o cercado do campo de luta: estacas baixas, algumas faltando
  for (let k = 0; k < 18; k++) {
    if (k === 4 || k === 5 || k === 13) continue;
    const a = (k / 18) * Math.PI * 2;
    const [x, z] = [CX + Math.cos(a) * 29, Math.sin(a) * 22];
    if (x < CX - 6) continue; // o lado das arquibancadas já tem degrau
    c.caixa(x, z, 1.3, 1.3, 7 - (k % 3), { y: chao(x, z) - 1, tipo: 'liso', cor: COR.madeira });
  }
  // mastros no alto, bandeirolas de sangue e osso, e um fio de bandeiras entre eles
  const mastros: [number, number, number][] = [];
  for (const g of [105, 135, 165, 195, 225, 255]) {
    const a = g * RAD;
    const [x, z] = [CX + Math.cos(a) * 68 * 1.04, Math.sin(a) * 68 * 0.82];
    mastros.push([x, chao(x, z), z]);
  }
  mastros.forEach(([x, y, z], k) => {
    const alta = k === 4 ? 24 : 38; // o do sudoeste quebrou
    c.torre(x, z, 0.9, alta, { y: y - 1, n: 4, tipo: 'liso', cor: COR.madeira });
    const f = k % 2 ? COR.osso : COR.sangue;
    const tri: P3[] = [[x, y + alta, z], [x - 10, y + alta - 3, z - 2], [x, y + alta - 6, z]];
    c.face(tri, { tipo: 'liso', cor: f, traco: false }).face([tri[1], tri[0], tri[2]], { tipo: 'liso', cor: f, traco: false });
  });
  for (let k = 0; k < mastros.length - 1; k++) {
    if (k === 3) continue; // o fio rompeu
    const [[x0, y0, z0], [x1, y1, z1]] = [mastros[k], mastros[k + 1]];
    c.tubo([[x0, y0 + 33, z0, 0.3], [(x0 + x1) / 2, (y0 + y1) / 2 + 29, (z0 + z1) / 2, 0.3], [x1, y1 + 33, z1, 0.3]], { tipo: 'liso', cor: COR.osso, n: 3 });
    for (let b = 1; b < 6; b++) {
      const f = b / 6;
      const [bx, bz] = [x0 + (x1 - x0) * f, z0 + (z1 - z0) * f];
      const by = y0 + 33 - 4 * Math.sin(f * Math.PI) + (y1 - y0) * f;
      const cor = (k + b) % 2 ? COR.sangue : COR.osso;
      const [ux, uz] = [(x1 - x0) / Math.hypot(x1 - x0, z1 - z0), (z1 - z0) / Math.hypot(x1 - x0, z1 - z0)];
      const tri: P3[] = [[bx - ux * 1.6, by, bz - uz * 1.6], [bx + ux * 1.6, by, bz + uz * 1.6], [bx, by - 5, bz]];
      c.face(tri, { tipo: 'liso', cor, traco: false }).face([tri[1], tri[0], tri[2]], { tipo: 'liso', cor, traco: false });
    }
  }
};

// ============================================================================ o Cria-Trilhas, pousado

const dirigivel: Obra = (c, m, p) => {
  const g = 20;
  c.em(1040, 520, g, m);
  const chao = chaoDe(p, 1040, 520, g);
  const [K, DY] = [1.5, 34];
  const P = ([x, y, z, r]: P4): P4 => [x * K, y * K + DY, z * K, r * K];
  const casco: P4[] = [[-30, 0, 0, 0.5], [-25, 0, 0, 5], [-15, 0, 0, 9], [0, 0, 0, 10.5], [14, 0, 0, 9.4], [24, 0, 0, 6], [31, 0, 0, 1]];
  c.tubo(casco.map(P), { tipo: 'telhado', cor: '#8a6f55', n: 12 });
  c.tubo(casco.map(([x, y, z, r]) => P([x * 0.9, y + 2.2, z, r * 0.94])), { cor: COR.osso, n: 12 });
  // gôndola
  c.tubo(([[-26, -15, 0, 0.8], [-18, -18, 0, 3.4], [4, -19, 0, 4], [18, -17, 0, 3], [30, -13, 0, 0.6]] as P4[]).map(P), { cor: '#5b4030', n: 8 });
  caixaR(c, [-3, DY - 24, 0], [36, 6, 7.5], { tipo: 'liso', cor: '#7a5a42' });
  for (const x of [-16, -4, 8, 18]) for (const z of [-3, 3]) c.tubo([[x * K, DY - 21, z * K, 0.45], [x * K * 0.95, DY - 9, z * K * 1.6, 0.45]], { cor: COR.tinta, n: 3 });
  // lemes de sangue, como no desenho
  for (const [x, y, z, k] of [[-30, 2, 0, 1], [-26, 9, 0, 1.2], [-24, -13, 0, 1]] as const) {
    const f: P3[] = [[x * K, y * K + DY, z * K], [(x - 15 * k) * K, (y + 5 * k) * K + DY, z * K + 1], [(x - 2) * K, (y + 7 * k) * K + DY, z * K]];
    c.face(f, { tipo: 'liso', cor: COR.sangue }).face([f[1], f[0], f[2]], { tipo: 'liso', cor: COR.sangue });
  }
  c.torre(0, 0, 2.4, 9, { y: DY + 16.5, n: 7, tipo: 'telhado', cor: '#7a5a42' }).cone(0, 0, 3.6, 7.5, { y: DY + 25.5, n: 7, cor: '#8a6f55' });
  c.caixa(42, 0, 2.4, 2.4, 2.4, { y: DY - 23, tipo: 'luz', cor: COR.luz }).caixa(-12, 4.2, 2.4, 1, 2.4, { y: DY - 22, tipo: 'luz', cor: COR.luz });
  // a rampa descida da porta da gôndola até o chão, com guarda-corpo, e as caixas ao pé dela
  const lado = 7;
  caixaR(c, [6, 6.6, lado + 12], [9, 1.2, 25], { pitch: 14, tipo: 'liso', cor: '#7a5a42' });
  for (const s of [1.5, 10.5]) caixaR(c, [s, 9, lado + 12], [0.7, 0.8, 25], { pitch: 14, tipo: 'liso', cor: COR.madeira });
  c.caixa(2, 34, 7, 7, 6.5, { y: chao(2, 34) - 1, tipo: 'liso', cor: COR.madeira }).caixa(10, 38, 5, 5, 5, { y: chao(10, 38) - 1, tipo: 'liso', cor: '#5a4330', gira: 30 });
  c.torre(-6, 36, 2.6, 5.6, { y: chao(-6, 36) - 1, n: 8, tipo: 'liso', cor: COR.madeira });
  // estacas e cordas
  const presos: [number, number, number, number, number][] = [
    // estaca x, z; ponto do casco x, y, z
    [62, -16, 40, 28, -6], [62, 16, 40, 28, 6], [-62, -16, -40, 28, -6], [-62, 16, -40, 28, 6], [0, -46, 2, 26, -14], [0, 46, 2, 26, 14],
  ];
  for (const [sx, sz, hx, hy, hz] of presos) {
    const gs = chao(sx, sz);
    c.torre(sx, sz, 1.3, 11, { y: gs - 2, n: 4, tipo: 'liso', cor: COR.madeira });
    c.tubo(
      [
        [hx, hy + DY - 28 + 8, hz, 0.5],
        [(hx + sx) / 2, (hy + DY - 28) / 2 + gs / 2 + 3, (hz + sz) / 2, 0.5],
        [sx, gs + 8, sz, 0.5],
      ],
      { tipo: 'liso', cor: '#9a8a68', n: 3 },
    );
  }
};

// ============================================================================ cenário

/** raio, em px, da crista da borda num ângulo: onde o relevo para de subir e começa a descer */
function cristaDe(p: Planta, a: number) {
  let [melhor, rm] = [-9, 200];
  for (let r = 150; r < 440; r += 4) {
    const h = p.altura(CRATERA_C.x + Math.cos(a) * r * 1.22, CRATERA_C.y + Math.sin(a) * r * 0.88);
    if (h > melhor) [melhor, rm] = [h, r];
  }
  return rm;
}

/** lajes arrancadas do chão e tombadas para fora, na borda, e blocos soltos */
const _destrocos: Obra = (c, _m, p) => {
  const r = semente(17);
  const N = 26;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 + (r() - 0.5) * 0.18;
    const rr = cristaDe(p, a) * (1.0 + r() * 0.16);
    const [x, y] = [CRATERA_C.x + Math.cos(a) * rr * 1.22, CRATERA_C.y + Math.sin(a) * rr * 0.88];
    if (y < 40 || y > 680 || x < 60 || x > 1220) continue;
    c.em(x, y, (a / RAD) % 360, -1);
    const w = 13 + r() * 14;
    // x local = para fora; a laje cai para fora, com a ponta de dentro levantada
    laje(c, 0, 0, w, 3.4 + r() * 2, 9 + r() * 10, 18 + r() * 28, { cor: r() > 0.4 ? ROCHA : '#5f564b' });
    if (r() > 0.45) laje(c, 14 + r() * 8, (r() - 0.5) * 16, 7 + r() * 5, 3, 6 + r() * 4, 40 + r() * 40, { cor: '#554c43' });
  }
};

/** lascas de rocha cravadas nos degraus, apontando para cima */
const _lascas: Obra = (c, _m, p) => {
  const r = semente(23);
  for (let k = 0; k < 46; k++) {
    const a = r() * Math.PI * 2;
    const [rr, f] = [cristaDe(p, a), 0.42 + r() * 0.52];
    const [x, y] = [CRATERA_C.x + Math.cos(a) * rr * f * 1.22, CRATERA_C.y + Math.sin(a) * rr * f * 0.88];
    if (Math.hypot(x - 566, y - 452) < 42 || Math.hypot(x - 812, y - 300) < 50 || Math.hypot(x - 640, y - 340) < 64) continue;
    c.em(x, y, r() * 360, -1);
    const [alto, base] = [9 + r() * 20, 2.4 + r() * 3.4];
    c.torre(0, 0, base, alto, { y: -3, n: 4, r2: base * 0.12, tipo: 'liso', cor: r() > 0.5 ? '#6f665a' : '#554c43', gira: r() * 90 });
    if (r() > 0.6) c.torre(base * 1.2, base * 0.6, base * 0.6, alto * 0.6, { y: -3, n: 4, r2: 0.2, tipo: 'liso', cor: '#5f564b' });
  }
};

/** a estrada cortada pela cratera: a carroça virada, as placas e o que caiu dela */
const _estrada: Obra = (c, m, p) => {
  void m;
  // carroça virada na ponta leste da estrada
  c.em(892, 526, -24, -1);
  const chao = chaoDe(p, 892, 526, -24);
  const MAD = { tipo: 'liso', cor: COR.madeira } as const;
  caixaR(c, [0, 8, 0], [22, 3, 12], { roll: 168, ...MAD, cor: '#5a4330' }); // o leito, de cabeça para baixo
  for (const z of [-5.4, 5.4]) caixaR(c, [0, 4.4, z], [21, 5, 1.2], { roll: 168, ...MAD });
  caixaR(c, [26, 4, -2], [22, 1.6, 1.6], { yaw: 14, roll: 20, ...MAD }); // o timão
  c.torre(-14, 15, 6.6, 1.4, { y: chao(-14, 15), n: 10, tipo: 'liso', cor: COR.madeira }); // uma roda caída de lado
  c.torre(-14, 15, 1.2, 1.9, { y: chao(-14, 15), n: 6, tipo: 'liso', cor: COR.tinta });
  const roda: P4[] = Array.from({ length: 13 }, (_, k) => {
    const t = (k / 12) * Math.PI * 2;
    return [9 + Math.cos(t) * 6.6, 6.8 + Math.sin(t) * 6.6, 16, 0.55];
  });
  c.tubo(roda, { tipo: 'liso', cor: COR.madeira, n: 4 });
  for (let k = 0; k < 5; k++) {
    const t = (k / 5) * Math.PI * 2 + 0.4;
    c.tubo([[9, 6.8, 16, 0.4], [9 + Math.cos(t) * 6.4, 6.8 + Math.sin(t) * 6.4, 16, 0.4]], { tipo: 'liso', cor: COR.madeira, n: 3 });
  }
  // um barril deitado, sacas e caixas espalhadas
  c.tubo([[-4, 2.8, 22, 2.8], [4, 2.8, 22.6, 2.8]], { tipo: 'liso', cor: '#6b4c33', n: 8 });
  c.cupula(-18, -8, 4, { alto: 2.6, n: 7, tipo: 'liso', cor: '#8a7a5c', y: chao(-18, -8) - 1 });
  c.cupula(-12, -12, 3.4, { alto: 2.2, n: 7, tipo: 'liso', cor: '#7b6a50', y: chao(-12, -12) - 1 });
  caixaR(c, [20, 2.2, 17], [6, 4.4, 5], { yaw: 40, ...MAD });
  // placas: uma de pé na beira da estrada, outra tombada
  for (const [x, y, g, caida] of [[462, 538, 8, false], [862, 508, -30, true]] as const) {
    c.em(x, y, g, -1);
    const ch = chaoDe(p, x, y, g);
    if (!caida) {
      c.torre(0, 0, 1, 20, { y: -2, n: 5, ...MAD });
      caixaR(c, [0.4, 17, 0.6], [15, 6.4, 1], { roll: 3, tipo: 'liso', cor: '#6b4c33' });
      caixaR(c, [-8, 10.5, 1.2], [11, 4.4, 0.9], { roll: -9, tipo: 'liso', cor: '#5e4330' });
    } else {
      caixaR(c, [0, ch(0, 0) + 1.4, 0], [1.8, 1.6, 20], { yaw: 15, ...MAD });
      caixaR(c, [4, ch(4, 6) + 1, 9], [14, 1.2, 6], { yaw: 25, roll: 6, tipo: 'liso', cor: '#6b4c33' });
    }
  }
};

export const CRATERA: Record<string, Obra> = { mao, weisel, poupado, arena, dirigivel, _suspensas, _destrocos, _lascas, _estrada };
