import { construir, type Maquete } from './maquete/marcos';
import { desenho, FAIXA, FUNDO, LARGURA, medidas, type Planta, type PlantaJson, type Relevo } from './medidas';

/**
 * Tudo o que dá trabalho de CPU num mapa: ler o relevo, erguer as construções, tecer a malha da folha
 * e plantar o bosque. Roda num worker (oficina.worker.ts), para a página não travar enquanto isso;
 * sem three e sem DOM, só números. O que sai daqui vai direto para a placa.
 */
export interface Pedido {
  id: string;
  /** só o mapa-múndi traz a arte de fora (vem do vault); as cidades têm a sua em /mapas */
  arte?: string;
  alto: boolean;
  versao: number;
}
export interface MalhaFolha {
  pos: Float32Array;
  alt: Float32Array;
  idx: Uint32Array;
}
/** um tipo de árvore (ver planta.arvores): x, y, z, tamanho de cada uma e um número só seu */
export interface Bosque {
  tipo: number;
  inst: Float32Array;
  sem: Float32Array;
}
export interface Obra {
  json: PlantaJson;
  relevo: Relevo;
  maquete: Maquete;
  folha: MalhaFolha;
  bosques: Bosque[];
  imagens: { arte: ImageBitmap; limpo: ImageBitmap | null; chao: ImageBitmap; costa: ImageBitmap | null };
}

/**
 * Decodifica sem mexer na cor (o relevo guarda altura nos canais). Com `teto`, o que for mais largo já sai
 * reduzido daqui: subir a arte inteira (4000 x 3000) para a placa prendia a página no meio da rolagem.
 */
async function imagem(src: string, teto = Infinity): Promise<ImageBitmap> {
  const r = await fetch(src);
  if (!r.ok) throw new Error(`imagem do mapa não carregou: ${src}`);
  const opc = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } as const;
  const img = await createImageBitmap(await r.blob(), opc);
  if (img.width <= teto) return img;
  const menor = await createImageBitmap(img, { ...opc, resizeWidth: teto, resizeHeight: Math.round((img.height * teto) / img.width), resizeQuality: 'high' });
  img.close();
  return menor;
}

function pixels(img: ImageBitmap): Uint8ClampedArray {
  const opc = { willReadFrequently: true, colorSpace: 'srgb' } as const;
  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (typeof OffscreenCanvas !== 'undefined') ctx = new OffscreenCanvas(img.width, img.height).getContext('2d', opc) as OffscreenCanvasRenderingContext2D | null;
  else {
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    ctx = cv.getContext('2d', opc) as CanvasRenderingContext2D | null;
  }
  if (!ctx) throw new Error('sem canvas 2D para ler o relevo');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height).data;
}

function tecer(planta: Planta, alto: boolean): MalhaFolha {
  const { mx, mz } = medidas(planta);
  const cidade = planta.id !== 'selderom';
  // a normal vem da textura assada: a malha só precisa dar a silhueta
  const nx = alto ? (cidade && planta.id !== 'cratera' ? 220 : 320) : cidade ? 150 : 220;
  const nz = Math.round((nx * mz) / mx);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const alt = new Float32Array((nx + 1) * (nz + 1));
  const [w2, h2] = [LARGURA / 2, planta.prof / 2];
  for (let j = 0, k = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++, k++) {
      const x = -mx + (i * 2 * mx) / nx;
      const z = -mz + (j * 2 * mz) / nz;
      pos[k * 3] = x;
      pos[k * 3 + 2] = z;
      // o relevo morre um pouco antes da borda da arte: a margem é papel liso
      const borda = Math.min(w2 - Math.abs(x), h2 - Math.abs(z)) / 0.35;
      alt[k] = borda <= 0 ? 0 : planta.altura((x + w2) / planta.u, (z + h2) / planta.u) * Math.min(1, borda);
    }
  }
  const idx = new Uint32Array(nx * nz * 6);
  for (let j = 0, k = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const c = a + nx + 1;
      idx[k++] = a;
      idx[k++] = c;
      idx[k++] = a + 1;
      idx[k++] = a + 1;
      idx[k++] = c;
      idx[k++] = c + 1;
    }
  }
  return { pos, alt, idx };
}

function plantar(planta: Planta, alto: boolean): Bosque[] {
  const lista = planta.arvores.filter((_, i) => alto || i % 2 === 0);
  return [0, 1, 2, 3, 4].flatMap((tipo) => {
    const daqui = lista.filter((a) => (a[3] ?? 0) === tipo);
    if (!daqui.length) return [];
    const inst = new Float32Array(daqui.length * 4);
    const sem = new Float32Array(daqui.length);
    daqui.forEach(([x, y, r], i) => {
      inst[i * 4] = (x - planta.w / 2) * planta.u;
      inst[i * 4 + 1] = planta.altura(x, y) - 0.012;
      inst[i * 4 + 2] = (y - planta.h / 2) * planta.u;
      inst[i * 4 + 3] = r * planta.u;
      sem[i] = Math.abs(Math.sin(x * 3.7 + y * 9.1) * 4375.5) % 1;
    });
    return [{ tipo, inst, sem }];
  });
}

export async function fabricar({ id, arte, alto, versao }: Pedido): Promise<Obra> {
  const base = `/mapas/${id}`;
  const mundo = id === 'selderom';
  const [json, iArte, iChao, iRelevo, iLimpo, iCosta] = await Promise.all([
    fetch(`${base}.json?v=${versao}`).then((r) => r.json() as Promise<PlantaJson>),
    // a folha é pintada nesta largura (assar.ts): mais do que isso não aparece
    imagem(arte ?? `${base}.webp`, alto ? 2048 : 1280),
    imagem(`${base}-chao.webp?v=${versao}`),
    imagem(`${base}-relevo.webp?v=${versao}`),
    arte ? null : imagem(`${base}-limpo.webp`),
    mundo ? imagem(`${base}-costa.webp?v=${versao}`) : null,
  ]);
  const px = pixels(iRelevo);
  const relevo: Relevo = { w: iRelevo.width, h: iRelevo.height, alt: new Float32Array(iRelevo.width * iRelevo.height) };
  for (let i = 0; i < relevo.alt.length; i++) relevo.alt[i] = (((px[i * 4] << 8) | px[i * 4 + 1]) / 65535) * FAIXA - FUNDO;
  iRelevo.close();
  const planta = desenho(id, json, relevo);
  return {
    json,
    relevo,
    maquete: construir(planta),
    folha: tecer(planta, alto),
    bosques: plantar(planta, alto),
    imagens: { arte: iArte, limpo: iLimpo, chao: iChao, costa: iCosta },
  };
}

/** o que passa do worker para a página sem cópia */
export function bagagem(o: Obra): Transferable[] {
  const m = o.maquete.malha;
  return [
    o.relevo.alt.buffer,
    ...[m.pos, m.nor, m.uv, m.borda, m.cor, m.base, m.tipo, m.idx, o.folha.pos, o.folha.alt, o.folha.idx].map((a) => a.buffer),
    ...o.bosques.flatMap((b) => [b.inst.buffer, b.sem.buffer]),
    ...Object.values(o.imagens).filter((i) => i !== null),
  ] as Transferable[];
}
