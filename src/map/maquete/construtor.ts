import type { Planta } from '../medidas';

/** cor da paleta em luz linear, como o three espera nos vértices (este arquivo roda no worker, sem three) */
const tintas = new Map<string, P3>();
function tinta(hex: string): P3 {
  let c = tintas.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    const linear = (v: number) => (v < 0.04045 ? v * 0.0773993808 : (v * 0.9478672986 + 0.0521327014) ** 2.4);
    c = [linear((n >> 16) / 255), linear(((n >> 8) & 255) / 255), linear((n & 255) / 255)];
    tintas.set(hex, c);
  }
  return c;
}

/** o que a face é (o shader da maquete desenha janelas, telhas, luz...) */
export const TIPO = { parede: 0, telhado: 1, pedra: 2, luz: 3, liso: 4, alma: 5 } as const;
export type Tipo = keyof typeof TIPO;

export const COR = {
  cal: '#cdbf9f',
  calEscura: '#a8977a',
  telha: '#5d4c3b',
  telhaFria: '#4c4e4d',
  pedra: '#8d8474',
  madeira: '#4a3524',
  tinta: '#17130f',
  osso: '#ece7dc',
  luz: '#ffcf8f',
  alma: '#37f8fb',
  sangue: '#a3242c',
  gelo: '#d8d6cc',
} as const;

interface Opc {
  tipo?: Tipo;
  cor?: string;
  y?: number;
  /** false: sem contorno de nanquim (coisa redonda, feita de faces miúdas) */
  traco?: boolean;
  /** graus, em torno do próprio centro */
  gira?: number;
}
type P3 = [number, number, number];

/** tudo o que o Construtor ergueu, em listas prontas para a placa (viram geometria em planta.ts → geometriaDe) */
export interface Malha {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  /** distância de cada vértice às arestas da face, para o traço de nanquim */
  borda: Float32Array;
  cor: Float32Array;
  /** x e z do pé, altura do chão, marco */
  base: Float32Array;
  tipo: Float32Array;
  idx: Uint32Array;
}

/**
 * Monta geometria em pixels da arte (x para leste, z para o sul, y para cima) e entrega tudo num buffer só.
 * Cada vértice sabe a base do prédio (para subir com a onda) e a distância às arestas (para o traço de nanquim).
 */
export class Construtor {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private borda: number[] = [];
  private cor: number[] = [];
  private base: number[] = [];
  private tipo: number[] = [];
  private idx: number[] = [];
  private ox = 0;
  private oz = 0;
  private oy = 0;
  private cos = 1;
  private sen = 0;
  private marco = -1;
  private semente = 0;
  /** ponto mais alto (unidades) de cada marco, para o rótulo */
  topos = new Map<number, number>();

  constructor(private planta: Planta) {}

  /** muda a origem: centro (px), giro (graus) e índice do marco */
  em(x: number, y: number, graus = 0, marco = -1, chao?: number) {
    const a = (graus * Math.PI) / 180;
    this.ox = x;
    this.oz = y;
    this.oy = chao ?? this.planta.altura(x, y);
    this.cos = Math.cos(a);
    this.sen = Math.sin(a);
    this.marco = marco;
    this.semente = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1;
    return this;
  }

  /** polígono convexo e plano (3 ou 4 pontos, anti-horário visto de fora) */
  face(p: P3[], { tipo = 'parede', cor = COR.cal, traco = true }: Opc = {}) {
    const { u, w, h } = this.planta;
    const n = p.length;
    const [ax, ay, az] = p[0];
    let [ex, ey, ez] = [(p[1][0] - ax) * u, (p[1][1] - ay) * u, (p[1][2] - az) * u];
    const [fx, fy, fz] = [(p[n - 1][0] - ax) * u, (p[n - 1][1] - ay) * u, (p[n - 1][2] - az) * u];
    let [nx, ny, nz] = [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
    const ln = Math.hypot(nx, ny, nz);
    if (ln < 1e-7) return this;
    nx /= ln;
    ny /= ln;
    nz /= ln;
    const le = Math.hypot(ex, ey, ez) || 1;
    ex /= le;
    ey /= le;
    ez /= le;
    const [vx, vy, vz] = [ny * ez - nz * ey, nz * ex - nx * ez, nx * ey - ny * ex];
    const i0 = this.pos.length / 3;
    const c = tinta(cor);
    const [bx, bz] = [(this.ox - w / 2) * u, (this.oz - h / 2) * u];
    for (let i = 0; i < n; i++) {
      const [qx, qy, qz] = [p[i][0] * u, p[i][1] * u, p[i][2] * u];
      const y = this.oy + qy;
      this.pos.push(qx * this.cos - qz * this.sen + bx, y, qx * this.sen + qz * this.cos + bz);
      this.nor.push(nx * this.cos - nz * this.sen, ny, nx * this.sen + nz * this.cos);
      const [dx, dy, dz] = [qx - ax * u, qy - ay * u, qz - az * u];
      this.uv.push(dx * ex + dy * ey + dz * ez, dx * vx + dy * vy + dz * vz);
      for (let k = 0; k < 4; k++) {
        let d = 9;
        if (traco && k < n) {
          const [a, b] = [p[k], p[(k + 1) % n]];
          const [gx, gy, gz] = [(b[0] - a[0]) * u, (b[1] - a[1]) * u, (b[2] - a[2]) * u];
          const [hx, hy, hz] = [qx - a[0] * u, qy - a[1] * u, qz - a[2] * u];
          const l = Math.hypot(gx, gy, gz);
          if (l > 1e-6) d = Math.hypot(hy * gz - hz * gy, hz * gx - hx * gz, hx * gy - hy * gx) / l;
        }
        this.borda.push(d);
      }
      this.cor.push(c[0], c[1], c[2]);
      this.base.push(bx, bz, this.oy, this.marco);
      this.tipo.push(TIPO[tipo] + this.semente * 0.9);
      if (this.marco >= 0) this.topos.set(this.marco, Math.max(this.topos.get(this.marco) ?? -Infinity, y));
    }
    for (let k = 1; k < n - 1; k++) this.idx.push(i0, i0 + k, i0 + k + 1);
    return this;
  }

  private giro(cx: number, cz: number, g = 0) {
    const a = (g * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return (x: number, y: number, z: number): P3 => [cx + x * c - z * s, y, cz + x * s + z * c];
  }

  /** caixa de w × d, do chão (y) até y + h */
  caixa(cx: number, cz: number, w: number, d: number, h: number, o: Opc & { topo?: Tipo; corTopo?: string } = {}) {
    const q = this.giro(cx, cz, o.gira);
    const [a, b, y0, y1] = [w / 2, d / 2, o.y ?? -3, (o.y ?? 0) + h];
    this.face([q(-a, y0, b), q(a, y0, b), q(a, y1, b), q(-a, y1, b)], o);
    this.face([q(a, y0, b), q(a, y0, -b), q(a, y1, -b), q(a, y1, b)], o);
    this.face([q(a, y0, -b), q(-a, y0, -b), q(-a, y1, -b), q(a, y1, -b)], o);
    this.face([q(-a, y0, -b), q(-a, y0, b), q(-a, y1, b), q(-a, y1, -b)], o);
    this.face([q(-a, y1, b), q(a, y1, b), q(a, y1, -b), q(-a, y1, -b)], { tipo: o.topo ?? 'liso', cor: o.corTopo ?? o.cor });
    return this;
  }

  /** casa: paredes e telhado de duas águas com a cumeeira ao longo de d */
  casa(cx: number, cz: number, w: number, d: number, h: number, ht: number, o: Opc & { telha?: string; beiral?: number } = {}) {
    const q = this.giro(cx, cz, o.gira);
    const [a, b, y0, y1, y2] = [w / 2, d / 2, o.y ?? -3, (o.y ?? 0) + h, (o.y ?? 0) + h + ht];
    const e = o.beiral ?? 1;
    const t: Opc = { tipo: 'telhado', cor: o.telha ?? COR.telha };
    this.face([q(-a, y0, b), q(a, y0, b), q(a, y1, b), q(-a, y1, b)], o);
    this.face([q(-a, y1, b), q(a, y1, b), q(0, y2, b)], o);
    this.face([q(a, y0, -b), q(-a, y0, -b), q(-a, y1, -b), q(a, y1, -b)], o);
    this.face([q(a, y1, -b), q(-a, y1, -b), q(0, y2, -b)], o);
    this.face([q(a, y0, b), q(a, y0, -b), q(a, y1, -b), q(a, y1, b)], o);
    this.face([q(-a, y0, -b), q(-a, y0, b), q(-a, y1, b), q(-a, y1, -b)], o);
    const k = ht / a; // o beiral desce na mesma inclinação
    this.face([q(a + e, y1 - e * k, b + e), q(a + e, y1 - e * k, -b - e), q(0, y2, -b - e), q(0, y2, b + e)], t);
    this.face([q(-a - e, y1 - e * k, -b - e), q(-a - e, y1 - e * k, b + e), q(0, y2, b + e), q(0, y2, -b - e)], t);
    return this;
  }

  /** telhado de quatro águas (ou pirâmide, se w = d) sobre uma caixa já feita */
  quatroAguas(cx: number, cz: number, w: number, d: number, ht: number, o: Opc = {}) {
    const q = this.giro(cx, cz, o.gira);
    const y = o.y ?? 0;
    const [a, b] = [w / 2, d / 2];
    const m = Math.max(0, b - a);
    const t: Opc = { tipo: 'telhado', cor: o.cor ?? COR.telha };
    this.face([q(-a, y, b), q(a, y, b), q(0, y + ht, m)], t);
    this.face([q(a, y, -b), q(-a, y, -b), q(0, y + ht, -m)], t);
    if (m > 0.01) {
      this.face([q(a, y, b), q(a, y, -b), q(0, y + ht, -m), q(0, y + ht, m)], t);
      this.face([q(-a, y, -b), q(-a, y, b), q(0, y + ht, m), q(0, y + ht, -m)], t);
    } else {
      this.face([q(a, y, b), q(a, y, -b), q(0, y + ht, 0)], t);
      this.face([q(-a, y, -b), q(-a, y, b), q(0, y + ht, 0)], t);
    }
    return this;
  }

  /** torre de n lados: raio r na base, r2 no topo (0 = cone) */
  torre(cx: number, cz: number, r: number, h: number, o: Opc & { n?: number; r2?: number; tampa?: boolean } = {}) {
    const n = o.n ?? 10;
    const r2 = o.r2 ?? r;
    const [y0, y1] = [o.y ?? -3, (o.y ?? 0) + h];
    const pt = (k: number, raio: number, y: number): P3 => {
      const a = (k / n) * Math.PI * 2 + ((o.gira ?? 0) * Math.PI) / 180;
      return [cx + Math.cos(a) * raio, y, cz + Math.sin(a) * raio];
    };
    for (let k = 0; k < n; k++) {
      if (r2 < 0.01) this.face([pt(k + 1, r, y0), pt(k, r, y0), pt(k, 0, y1)], o);
      else this.face([pt(k + 1, r, y0), pt(k, r, y0), pt(k, r2, y1), pt(k + 1, r2, y1)], o);
      if (r2 > 0.01 && o.tampa !== false) this.face([pt(k + 1, r2, y1), pt(k, r2, y1), [cx, y1, cz]], { tipo: 'liso', cor: o.cor });
    }
    return this;
  }
  cone(cx: number, cz: number, r: number, h: number, o: Opc & { n?: number } = {}) {
    return this.torre(cx, cz, r, h, { tipo: 'telhado', cor: COR.telha, ...o, r2: 0 });
  }

  /** meia esfera (achatada por `alto`) */
  cupula(cx: number, cz: number, r: number, o: Opc & { alto?: number; n?: number } = {}) {
    const n = o.n ?? 12;
    const m = 4;
    const alto = o.alto ?? r;
    for (let j = 0; j < m; j++) {
      const [a0, a1] = [(j / m) * (Math.PI / 2), ((j + 1) / m) * (Math.PI / 2)];
      this.torre(cx, cz, r * Math.cos(a0), alto * (Math.sin(a1) - Math.sin(a0)), {
        ...o,
        tipo: o.tipo ?? 'telhado',
        n,
        y: (o.y ?? 0) + alto * Math.sin(a0),
        r2: j === m - 1 ? 0 : r * Math.cos(a1),
        tampa: false,
        traco: o.traco ?? false,
      });
    }
    return this;
  }

  /** galpão de teto em arco, com o eixo ao longo de d */
  arco(cx: number, cz: number, w: number, d: number, h: number, flecha: number, o: Opc & { telha?: string } = {}) {
    const q = this.giro(cx, cz, o.gira);
    const [a, b, y] = [w / 2, d / 2, o.y ?? 0];
    const n = 8;
    this.face([q(a, y - 1, b), q(a, y - 1, -b), q(a, y + h, -b), q(a, y + h, b)], o);
    this.face([q(-a, y - 1, -b), q(-a, y - 1, b), q(-a, y + h, b), q(-a, y + h, -b)], o);
    const pt = (k: number, z: number) => {
      const t = (k / n) * Math.PI;
      return q(Math.cos(t) * a, y + h + Math.sin(t) * flecha, z);
    };
    for (let k = 0; k < n; k++) this.face([pt(k, b), pt(k, -b), pt(k + 1, -b), pt(k + 1, b)], { tipo: 'telhado', cor: o.telha ?? COR.telhaFria });
    return this;
  }

  /** muro que acompanha o terreno (pontos em pixels da arte, fora do referencial local) */
  muro(pts: [number, number][], alt: number, esp = 2, torres = 0) {
    const px = alt / this.planta.u;
    for (let k = 0; k < pts.length - 1; k++) {
      const [[x0, y0], [x1, y1]] = [pts[k], pts[k + 1]];
      const total = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.round(total / 14));
      const g = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      for (let t = 0; t < n; t++) {
        const f = (t + 0.5) / n;
        this.em(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, g);
        this.caixa(0, 0, total / n + 0.6, esp, px, { tipo: 'pedra', cor: COR.pedra, y: 0 });
        this.caixa(0, 0, (total / n) * 0.42, esp + 0.5, px * 1.2, { tipo: 'pedra', cor: COR.pedra });
      }
      if (torres && total > 10) this.em(x0, y0).torre(0, 0, torres, px * 1.7, { tipo: 'pedra', cor: COR.pedra, n: 8 }).cone(0, 0, torres * 1.25, px * 0.9, { y: px * 1.7, n: 8 });
    }
    return this;
  }

  /** bipirâmide: a estrela, a joia, a chama */
  joia(cx: number, cz: number, r: number, h: number, o: Opc & { n?: number } = {}) {
    const y = o.y ?? 0;
    this.torre(cx, cz, 0.02, h * 0.5, { tipo: 'alma', cor: COR.alma, n: 4, ...o, y, r2: r, tampa: false });
    this.torre(cx, cz, r, h * 0.5, { tipo: 'alma', cor: COR.alma, n: 4, ...o, y: y + h * 0.5, r2: 0 });
    return this;
  }

  /** tubo por uma lista de pontos locais [x, y, z, raio] */
  tubo(pts: [number, number, number, number][], o: Opc & { n?: number } = {}) {
    const n = o.n ?? 7;
    const vezes = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unidade = (a: P3): P3 => {
      const l = Math.hypot(...a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
    const anel = pts.map(([x, y, z, r], i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const t = unidade([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const e1 = unidade(vezes(t, Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
      const e2 = vezes(t, e1);
      return Array.from({ length: n }, (_, k): P3 => {
        const g = (k / n) * Math.PI * 2;
        const [c, s] = [Math.cos(g) * r, Math.sin(g) * r];
        return [x + e1[0] * c + e2[0] * s, y + e1[1] * c + e2[1] * s, z + e1[2] * c + e2[2] * s];
      });
    });
    for (let i = 0; i < anel.length - 1; i++) {
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n;
        this.face([anel[i][k], anel[i][l], anel[i + 1][l], anel[i + 1][k]], { tipo: 'liso', traco: false, ...o });
      }
    }
    return this;
  }

  malha(): Malha {
    const f = (a: number[]) => new Float32Array(a);
    return { pos: f(this.pos), nor: f(this.nor), uv: f(this.uv), borda: f(this.borda), cor: f(this.cor), base: f(this.base), tipo: f(this.tipo), idx: new Uint32Array(this.idx) };
  }
}
