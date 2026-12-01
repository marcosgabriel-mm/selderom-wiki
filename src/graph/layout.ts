import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d';
import type { GraphData } from '../lib/content-types';

export const GROUP_COLORS: Record<string, string> = {
  jogador: '#37f8fb',
  personagem: '#ece7dc',
  resumo: '#4a8fb0',
  local: '#e9c46a',
  entidade: '#b18cff',
  lore: '#d8a46a',
  teoria: '#ff6b6b',
  sistema: '#6b7280',
  outro: '#9ca3af',
};

export const GROUP_LABELS: Record<string, string> = {
  jogador: 'Jogadores',
  personagem: 'Personagens',
  resumo: 'Sessões',
  local: 'Lugares',
  entidade: 'Deuses e entidades',
  lore: 'Lore',
  teoria: 'Teorias',
  sistema: 'Sistema',
  outro: 'Outros',
};

export interface LaidNode {
  id: string;
  title: string;
  group: string;
  firstSession: number | null;
  degree: number;
  x: number;
  y: number;
  z: number;
  i: number;
}

export interface LaidGraph {
  nodes: LaidNode[];
  links: { a: number; b: number; firstSession: number | null }[];
  byId: Map<string, LaidNode>;
  neighbors: number[][];
}

/** raio típico do grafo em unidades de mundo */
export const RADIUS = 100;

let cache: Promise<LaidGraph> | null = null;

/** Carrega graph.json e calcula o layout 3D uma vez (síncrono, ~200 nós). */
export function loadGraph(): Promise<LaidGraph> {
  cache ??= fetch('/data/graph.json')
    .then((r) => r.json() as Promise<GraphData>)
    .then(layout);
  return cache;
}

function layout(data: GraphData): LaidGraph {
  const nodes = data.nodes.map((n, i) => ({ ...n, i, x: 0, y: 0, z: 0 })) as LaidNode[];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = data.links
    .filter((l) => byId.has(l.source) && byId.has(l.target))
    .map((l) => ({ source: l.source, target: l.target, firstSession: l.firstSession }));

  // espaço entre os nós vem do raio de colisão (grande) e não da repulsão: repulsão forte empurra
  // as pontas para longe e, depois de normalizar, aperta o miolo. A gravidade recolhe a cauda.
  // (medido: vizinho mais próximo 6,7 → 28 em unidades finais, sem nós colados)
  const sim = forceSimulation(nodes, 3)
    .force(
      'link',
      forceLink(links)
        .id((d: LaidNode) => d.id)
        .distance(40)
        .strength(0.5),
    )
    .force('charge', forceManyBody().strength(-40).distanceMax(150))
    .force('collide', forceCollide(20))
    .force('center', forceCenter(0, 0, 0))
    .force('gravity', (alpha: number) => {
      // puxa tudo (inclusive nós soltos) para o centro
      for (const n of nodes as (LaidNode & { vx: number; vy: number; vz: number })[]) {
        n.vx -= n.x * 0.1 * alpha;
        n.vy -= n.y * 0.1 * alpha;
        n.vz -= n.z * 0.1 * alpha;
      }
    })
    .stop();
  for (let k = 0; k < 300; k++) sim.tick();

  // normaliza: raio do percentil 90 vira RADIUS; extremos ficam numa casca
  const d = nodes.map((n) => Math.hypot(n.x, n.y, n.z)).sort((a, b) => a - b);
  const p90 = d[Math.floor(d.length * 0.9)] || 1;
  const k = RADIUS / p90;
  for (const n of nodes) {
    n.x *= k;
    n.y *= k;
    n.z *= k;
    const r = Math.hypot(n.x, n.y, n.z);
    if (r > RADIUS * 1.25) {
      const f = (RADIUS * 1.25) / r;
      n.x *= f;
      n.y *= f;
      n.z *= f;
    }
  }

  const out = links.map((l) => ({
    a: (l.source as unknown as LaidNode).i,
    b: (l.target as unknown as LaidNode).i,
    firstSession: l.firstSession,
  }));
  const neighbors: number[][] = nodes.map(() => []);
  for (const l of out) {
    neighbors[l.a].push(l.b);
    neighbors[l.b].push(l.a);
  }
  return { nodes, links: out, byId, neighbors };
}
