import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, LinearFilter, SRGBColorSpace, Texture } from 'three';
import { detectTier } from '../landing/store';
import type { Malha } from './maquete/construtor';
import { desenho, type Planta } from './medidas';
import type { Bosque, MalhaFolha, Obra, Pedido } from './oficina';
import type { Recado } from './oficina.worker';

export { LARGURA, type Planta } from './medidas';

/** muda junto com o formato do relevo, para o navegador não misturar arquivo velho com código novo */
const VERSAO = 4;

/** Uma planta já fabricada: o desenho, as malhas (só números) e as imagens que a pintura vai usar. */
export interface PlantaViva extends Planta {
  maquete: { malha: Malha; indice: Map<string, number>; topo: Map<string, number> };
  folha: MalhaFolha;
  bosques: Bosque[];
  arte: Texture;
  /** a arte sem casas e árvores: o chão depois que a cidade se ergue (nas plantas sem casas é a própria arte) */
  limpo: Texture;
  chao: Texture;
  /** só no mundo: distância de cada ponto do mar até a terra */
  costa: Texture | null;
}

/** só alimenta a pintura assada (assar.ts), que a lê uma vez e solta: sem mipmap */
function textura(img: ImageBitmap, cor: boolean) {
  const t = new Texture(img);
  if (cor) t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------ o operário (worker)
let operario: Worker | null = null;
let quebrado = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined';
let conta = 0;
const espera = new Map<number, { pedido: Pedido; ok: (o: Obra) => void; nao: (e: unknown) => void }>();

/** navegador sem worker de módulo: o mesmo trabalho, na própria página */
const emCasa = (p: Pedido) => import('./oficina').then((m) => m.fabricar(p));

function encomendar(pedido: Pedido): Promise<Obra> {
  if (quebrado) return emCasa(pedido);
  if (!operario) {
    operario = new Worker(new URL('./oficina.worker.ts', import.meta.url), { type: 'module' });
    operario.onmessage = ({ data }: MessageEvent<Recado>) => {
      const e = espera.get(data.n);
      espera.delete(data.n);
      if ('obra' in data) e?.ok(data.obra);
      else e?.nao(new Error(data.erro));
    };
    // o worker nem chegou a abrir: quem esperava é atendido aqui mesmo
    operario.onerror = () => {
      quebrado = true;
      operario?.terminate();
      operario = null;
      const fila = [...espera.values()];
      espera.clear();
      fila.forEach((e) => emCasa(e.pedido).then(e.ok, e.nao));
    };
  }
  return new Promise((ok, nao) => {
    const n = ++conta;
    espera.set(n, { pedido, ok, nao });
    operario!.postMessage({ ...pedido, n });
  });
}

const cache = new Map<string, Promise<PlantaViva>>();

/** `arte` só é passada quando a imagem vem do vault (mapa-múndi); as cidades têm a sua em /mapas. */
export function carregarPlanta(id: string, arte?: string): Promise<PlantaViva> {
  let p = cache.get(id);
  if (!p) {
    p = encomendar({ id, arte, alto: detectTier() === 'high', versao: VERSAO }).then((o) => {
      const tArte = textura(o.imagens.arte, true);
      return {
        ...desenho(id, o.json, o.relevo),
        maquete: o.maquete,
        folha: o.folha,
        bosques: o.bosques,
        arte: tArte,
        limpo: o.imagens.limpo ? textura(o.imagens.limpo, true) : tArte,
        chao: textura(o.imagens.chao, false),
        costa: o.imagens.costa && textura(o.imagens.costa, false),
      };
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

/** as listas do Construtor viram geometria do three */
export function geometriaDe(m: Malha) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new BufferAttribute(m.nor, 3));
  g.setAttribute('aUv', new BufferAttribute(m.uv, 2));
  g.setAttribute('aBorda', new BufferAttribute(m.borda, 4));
  g.setAttribute('color', new BufferAttribute(m.cor, 3));
  g.setAttribute('aBase', new BufferAttribute(m.base, 4));
  g.setAttribute('aTipo', new BufferAttribute(m.tipo, 1));
  g.setIndex(new BufferAttribute(m.idx, 1));
  return g;
}
