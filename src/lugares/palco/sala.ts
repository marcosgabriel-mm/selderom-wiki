import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Medidas das pinturas (iguais às de scripts/lugar.mjs): tamanho, ponto de fuga e distância focal, em pixels. */
export const ARTE = { w: 1536, h: 1024, fx: 768, fy: 700, f: 920 };
/** o trecho da pintura que enche a tela: a altura numa tela comum, a largura numa muito larga */
export const QUADRO = { w: 1840, h: 920 };

/** Ponto da arte (x, y em pixels) na profundidade z, no mundo. A câmera do pintor está na origem e olha para -z. */
export const noMundo = (x: number, y: number, z: number, v = new Vector3(), { fx, fy } = ARTE as { fx: number; fy: number }) => v.set(((x - fx) / ARTE.f) * z, (-(y - fy) / ARTE.f) * z, -z);
/** altura do chão da roda, no mundo: o pé da escada (y 945) está a 1,126 da câmera */
export const CHAO = (-(945 - ARTE.fy) / ARTE.f) * 1.126;
/** altura do chão da nave, no alto da escada, onde as figuras pisam (z de 1,3 a 1,7) */
export const NAVE = -0.226;

export interface Sala {
  geo: BufferGeometry;
  /** a que distância o raio encosta na arquitetura */
  toque: (origem: Vector3, dir: Vector3) => number;
  /** profundidade da parede num ponto da arte */
  fundoEm: (x: number, y: number) => number;
  /** medidas da arte desta parede */
  arte: { w: number; h: number; fx: number; fy: number };
}
export const QUARTO = Math.PI / 2;

/** Lê uma malha (scripts/lugar.mjs) e ergue a parede: um vértice a cada poucos pixels da arte, na profundidade medida. */
export async function carregarSala(url: string): Promise<Sala> {
  const dados = new Uint16Array(await (await fetch(url)).arrayBuffer());
  const [nx, ny, passo, margem, w, h, fx, fy] = dados;
  const arte = { w, h, fx, fy };
  const inverso = dados.subarray(8); // 1/z, de 0 a 4
  const pos = new Float32Array(nx * ny * 3);
  const uv = new Float32Array(nx * ny * 2);
  const v = new Vector3();
  for (let j = 0, k = 0; j < ny; j++)
    for (let i = 0; i < nx; i++, k++) {
      const x = i * passo - margem;
      const y = j * passo;
      noMundo(x, y, 65535 / 4 / Math.max(1, inverso[k]), v, arte).toArray(pos, k * 3);
      uv[k * 2] = x / w;
      uv[k * 2 + 1] = 1 - y / h;
    }
  const indice = new Uint32Array((nx - 1) * (ny - 1) * 6);
  for (let j = 0, n = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      indice.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], n);
      n += 6;
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(new BufferAttribute(indice, 1));
  geo.computeVertexNormals();

  const fundoEm = (x: number, y: number) => {
    const i = Math.round((x + margem) / passo);
    const j = Math.round(y / passo);
    return 65535 / 4 / Math.max(1, inverso[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))]);
  };
  const v0 = new Vector3();
  const toque = (origem: Vector3, dir: Vector3) => {
    let t = 0.08;
    for (let k = 0; k < 44; k++, t += 0.03 + t * 0.03) {
      v0.copy(dir).multiplyScalar(t).add(origem);
      const z = -v0.z;
      if (z <= 0.02) continue;
      if (z >= fundoEm(fx + (v0.x / z) * ARTE.f, fy - (v0.y / z) * ARTE.f)) break;
    }
    return t;
  };
  return { geo, toque, fundoEm, arte };
}
