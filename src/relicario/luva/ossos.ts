import { Bone, BufferAttribute, BufferGeometry, Matrix4, Mesh, Quaternion, Skeleton, SkinnedMesh, Vector3, type Material, type Object3D } from 'three';
import type { Pecas } from '../comum/modelo';

export const DEDOS = ['polegar', 'indicador', 'medio', 'anelar', 'minimo'] as const;
export type DadosDaLuva = Pecas & { punho: number[]; dedos: Record<string, number[][]>; raios: Record<string, number[]> };

const passo = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Os ossos da luva. Em repouso todos têm giro zero, então o eixo de cada junta vale no espaço da
 * luva e no do osso. Osso 0 é o antebraço, 1 é a mão, e cada dedo tem três.
 */
export function esqueleto(d: DadosDaLuva) {
  const raiz = new Bone();
  const mao = new Bone();
  mao.position.fromArray(d.punho);
  raiz.add(mao);
  const ossos: Bone[] = [raiz, mao];
  const dedos = DEDOS.map((nome, k) => {
    const js = d.dedos[nome].map((p) => new Vector3().fromArray(p));
    let pai: Bone = mao;
    let de = new Vector3().fromArray(d.punho);
    const meus: Bone[] = [];
    const eixos: Vector3[] = [];
    // o polegar fecha na direção dos outros dedos; os outros, na da palma
    const palma = k === 0 ? new Vector3(0.62, 0, -0.78) : new Vector3(0, 0, -1);
    for (let i = 0; i < 3; i++) {
      const o = new Bone();
      o.position.copy(js[i]).sub(de);
      pai.add(o);
      de = js[i];
      pai = o;
      meus.push(o);
      ossos.push(o);
      eixos.push(js[i + 1].clone().sub(js[i]).cross(palma).normalize());
    }
    return { js, ossos: meus, eixos, ponta: js[3].clone().sub(js[2]), raios: d.raios[nome] };
  });
  raiz.updateMatrixWorld(true);
  return { raiz, mao, dedos, ossos, esq: new Skeleton(ossos) };
}
export type Esqueleto = ReturnType<typeof esqueleto>;

/** tira a malha da compressão e a prende nos ossos: cada ponto segue o dedo mais perto, com a dobra suave nas juntas */
export function veste(peca: Object3D, E: Esqueleto, mat: (nome: string) => Material) {
  peca.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(peca.matrixWorld).invert().premultiply(new Matrix4().compose(peca.position, peca.quaternion, peca.scale));
  const saida: SkinnedMesh[] = [];
  const v = new Vector3();
  const q = new Vector3();
  const M = new Matrix4();
  peca.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const de = o.geometry as BufferGeometry;
    M.multiplyMatrices(inv, o.matrixWorld);
    const n = de.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const pesos = new Float32Array(17);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(de.attributes.position as BufferAttribute, i).applyMatrix4(M).toArray(pos, i * 3);
      q.fromBufferAttribute(de.attributes.normal as BufferAttribute, i).transformDirection(M).toArray(nor, i * 3);
      if (de.attributes.uv) uv.set([de.attributes.uv.getX(i), de.attributes.uv.getY(i)], i * 2);
      pesos.fill(0);
      // de quem é este ponto
      let k = 0;
      let perto = 9;
      E.dedos.forEach((f, j) => {
        for (let b = 0; b < 3; b++) {
          const [a, c] = [f.js[b], f.js[b + 1]];
          const l2 = a.distanceToSquared(c);
          const t = Math.min(1, Math.max(0, q.copy(v).sub(a).dot(c.clone().sub(a)) / l2));
          const dist = q.lerpVectors(a, c, t).distanceTo(v) - (f.raios[b] + (f.raios[b + 1] - f.raios[b]) * t);
          if (dist < perto) {
            perto = dist;
            k = j;
          }
        }
      });
      const f = E.dedos[k];
      const punho = passo(-0.13, 0.11, v.y - E.mao.position.y);
      const ao = (b: number, larg: number) => {
        const dir = q.copy(f.js[b + 1]).sub(f.js[b]).normalize();
        return passo(-larg, larg, dir.dot(v) - dir.dot(f.js[b]));
      };
      const w1 = ao(0, k ? 0.1 : 0.13) * (k ? 1 : passo(0.1, 0.0, perto));
      const w2 = ao(1, 0.065) * w1;
      const w3 = ao(2, 0.05) * w2;
      pesos[0] = 1 - punho;
      pesos[1] = punho * (1 - w1);
      const b0 = 2 + k * 3;
      pesos[b0] = punho * (w1 - w2);
      pesos[b0 + 1] = punho * (w2 - w3);
      pesos[b0 + 2] = punho * w3;
      const ordem = [0, 1, b0, b0 + 1, b0 + 2].sort((a, b) => pesos[b] - pesos[a]).slice(0, 4);
      const soma = ordem.reduce((s, x) => s + pesos[x], 0);
      ordem.forEach((x, j) => {
        si[i * 4 + j] = x;
        sw[i * 4 + j] = pesos[x] / soma;
      });
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    g.setIndex(de.index!.clone());
    const m = new SkinnedMesh(g, mat((o.material as Material).name));
    m.frustumCulled = false;
    m.bind(E.esq, new Matrix4());
    saida.push(m);
  });
  return saida;
}

/** flexão das três juntas e abertura para o lado, em radianos, do polegar ao mínimo */
export type Pose = readonly (readonly [number, number, number, number])[];
export const SOLTA: Pose = [
  [0.18, 0.12, 0.1, 0.02],
  [0.2, 0.34, 0.2, 0.0],
  [0.32, 0.46, 0.28, 0.0],
  [0.44, 0.56, 0.32, 0.0],
  [0.5, 0.6, 0.35, -0.02],
];
export const PUNHO: Pose = [
  [0.45, 0.5, 0.55, 0.0],
  [1.05, 1.25, 0.75, 0.04],
  [1.1, 1.3, 0.8, 0.0],
  [1.12, 1.3, 0.8, -0.03],
  [1.12, 1.25, 0.8, -0.08],
];
export const ABERTA: Pose = [
  [-0.12, -0.08, -0.05, 0.16],
  [-0.06, 0.03, 0.02, 0.1],
  [-0.1, 0.02, 0.02, 0.02],
  [-0.06, 0.04, 0.03, -0.06],
  [0.0, 0.05, 0.04, -0.16],
];

const FRENTE = new Vector3(0, 0, 1);
const g = new Quaternion();
export function posa(E: Esqueleto, dedo: number, a: number, b: number, c: number, abre: number) {
  const f = E.dedos[dedo];
  f.ossos[0].quaternion.setFromAxisAngle(FRENTE, abre).multiply(g.setFromAxisAngle(f.eixos[0], a));
  f.ossos[1].quaternion.setFromAxisAngle(f.eixos[1], b);
  f.ossos[2].quaternion.setFromAxisAngle(f.eixos[2], c);
}
