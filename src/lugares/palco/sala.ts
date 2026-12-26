import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Medidas das pinturas (iguais às de scripts/lugar.mjs), em pixels: tamanho e distância focal. O ponto de fuga vem na malha de cada parede. */
export const ARTE = { w: 1536, h: 1024, f: 920 };
/** o trecho da pintura que enche a tela: a altura numa tela comum, a largura numa muito larga */
export const QUADRO = { w: 1840, h: 920 };

/** Ponto da arte (x, y em pixels) na profundidade z, no mundo. A câmera do pintor está na origem e olha para -z. */
export const noMundo = (x: number, y: number, z: number, v: Vector3, { fx, fy }: { fx: number; fy: number }) => v.set(((x - fx) / ARTE.f) * z, (-(y - fy) / ARTE.f) * z, -z);
/** altura do chão da roda, no mundo */
export const CHAO = -0.3;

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

/** O chão que a pintura não mostra, da borda de baixo dela até o meio da sala: o ladrilho continua, espelhado na borda. Um quarto de piso por parede. */
export function pisoPerto({ w, h, fx, fy }: Sala['arte']) {
  const [CHAO_REAL, N] = [0.36, 18];
  const borda = (CHAO_REAL * ARTE.f) / (h - fy);
  const [pos, uv, luz, normal, indice]: number[][] = [[], [], [], [], []];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const z = (j / N) * borda * 1.04;
      const x = ((i / N) * 2 - 1) * z;
      const la = 2 * borda - z;
      pos.push(x, -CHAO_REAL - 0.0004, -z);
      uv.push((fx + (x / la) * ARTE.f) / w, 1 - (fy + (CHAO_REAL * ARTE.f) / la) / h);
      luz.push(0, 0);
      normal.push(0, 1, 0);
      if (i < N && j < N) {
        const a = j * (N + 1) + i;
        indice.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
      }
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geo.setAttribute('aLuz', new BufferAttribute(new Float32Array(luz), 2));
  geo.setIndex(indice);
  return geo;
}
