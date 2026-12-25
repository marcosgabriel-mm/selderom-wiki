import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Medidas da arte da sala (iguais às de scripts/lugar.mjs): tamanho, ponto de fuga e distância focal, em pixels da arte. */
export const ARTE = { w: 736, h: 920, fx: 368, fy: 677, f: 920 };

/** Ponto da arte (x, y em pixels) na profundidade z, no mundo. A câmera do pintor está na origem e olha para -z. */
export const noMundo = (x: number, y: number, z: number, v = new Vector3()) => v.set(((x - ARTE.fx) / ARTE.f) * z, (-(y - ARTE.fy) / ARTE.f) * z, -z);
/** altura do chão no mundo: na arte, y 850 está a 1,6 da câmera */
export const CHAO = (-(850 - ARTE.fy) / ARTE.f) * 1.6;

export interface Sala {
  geo: BufferGeometry;
  /** acha onde o raio da câmera encosta na arquitetura */
  toque: (origem: Vector3, dir: Vector3, saida: Vector3) => Vector3;
  /** profundidade da parede num ponto da arte */
  fundoEm: (x: number, y: number) => number;
}

/** Lê malha.bin (scripts/lugar.mjs) e ergue a sala: um vértice a cada 5 pixels da arte, na profundidade medida. */
export async function carregarSala(url: string): Promise<Sala> {
  const dados = new Uint16Array(await (await fetch(url)).arrayBuffer());
  const [nx, ny, passo, margem] = dados;
  const inverso = dados.subarray(4); // 1/z, de 0 a 4
  const pos = new Float32Array(nx * ny * 3);
  const uv = new Float32Array(nx * ny * 2);
  const v = new Vector3();
  for (let j = 0, k = 0; j < ny; j++)
    for (let i = 0; i < nx; i++, k++) {
      const x = i * passo - margem;
      const y = j * passo;
      noMundo(x, y, 65535 / 4 / Math.max(1, inverso[k]), v).toArray(pos, k * 3);
      uv[k * 2] = x / ARTE.w;
      uv[k * 2 + 1] = 1 - y / ARTE.h;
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
  const toque = (origem: Vector3, dir: Vector3, saida: Vector3) => {
    let t = 0.08;
    for (let k = 0; k < 44; k++, t += 0.03 + t * 0.03) {
      saida.copy(dir).multiplyScalar(t).add(origem);
      const z = -saida.z;
      if (z <= 0.02) continue;
      if (z >= fundoEm(ARTE.fx + (saida.x / z) * ARTE.f, ARTE.fy - (saida.y / z) * ARTE.f)) break;
    }
    return saida;
  };
  return { geo, toque, fundoEm };
}
