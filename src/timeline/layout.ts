import linhaJson from '../../content/linha-do-tempo.json';
import progressoJson from '../../content/progresso.json';
import type { LinhaDoTempo, TempoEra, TempoEvento } from '../lib/content-types';
import { allowed } from '../lib/spoiler';

export const DADOS = linhaJson as unknown as LinhaDoTempo;

/**
 * Posição na linha é por ORDEM, não por tempo real: as origens do universo e os dias de um ano
 * não cabem na mesma régua. Cada evento ocupa uma unidade (marco e virada, um pouco mais), cada era
 * deixa um vão, e a era em aberto ganha um trecho tracejado depois do "agora".
 */
export const UNIT_MARCO = 1.6;
export const UNIT_VIRADA = 1.9;
export const UNIT_MINOR = 1;
export const UNIT_GAP = 3;
export const UNIT_ABERTA = 6;

export interface TLEra {
  era: TempoEra;
  /** início da faixa (separador) e fim, em unidades */
  s: number;
  e: number;
  aberta: boolean;
}

export interface TLPoint {
  ev: TempoEvento;
  /** índice na lista visível */
  i: number;
  /** posição (centro), em unidades */
  u: number;
  /** impacto: 4 virada, 3 marco, 2 notável, 1 detalhe (define tamanho e zoom em que aparece) */
  peso: 1 | 2 | 3 | 4;
  /** peso >= 3: ponto grande, visível já sem zoom */
  marco: boolean;
  era: number;
  /** carimbo de sessão: "S014" ou "S019–S021" */
  stamp: string | null;
}

export interface TLArc {
  id: string;
  nome: string;
  s: number;
  e: number;
}

export interface TLLayout {
  eras: TLEra[];
  points: TLPoint[];
  arcs: TLArc[];
  /** unidades da linha inteira (inclui o trecho tracejado) */
  total: number;
  /** onde a linha sólida termina ("agora"), null se não há era em aberto */
  nowU: number | null;
}

const pad3 = (n: number) => String(n).padStart(3, '0');

export function stampOf(ev: TempoEvento): string | null {
  if (!ev.sessoes) return null;
  const [a, b] = ev.sessoes;
  return a === b ? `S${pad3(a)}` : `S${pad3(a)}–S${pad3(b)}`;
}

export function sessionLabel(ev: TempoEvento): string | null {
  if (!ev.sessoes) return null;
  const [a, b] = ev.sessoes;
  return a === b ? `Sessão ${a}` : `Sessões ${a} a ${b}`;
}

/** um evento aparece se está publicado e a mesa dele já passou do corte de spoiler */
export function eventoVisivel(ev: TempoEvento, cutoff: number | null): boolean {
  if (ev.publicado === false) return false;
  return allowed(ev.revelado ?? ev.sessoes?.[1] ?? null, cutoff);
}

export function buildLayout(cutoff: number | null): TLLayout {
  const eras: TLEra[] = [];
  const points: TLPoint[] = [];
  let cursor = 0;
  let nowU: number | null = null;

  for (const era of DADOS.eras) {
    const evs = DADOS.eventos.filter((e) => e.era === era.id && eventoVisivel(e, cutoff));
    if (era.aberta) {
      const s = cursor;
      nowU = s + UNIT_GAP / 2;
      cursor = nowU + UNIT_ABERTA;
      eras.push({ era, s, e: cursor, aberta: true });
      continue;
    }
    if (!evs.length) continue;
    const s = cursor;
    let c = s + UNIT_GAP / 2;
    const eraIdx = eras.length;
    for (const ev of evs) {
      const peso = ev.peso ?? (ev.marco ? 3 : 1);
      const w = peso === 4 ? UNIT_VIRADA : peso === 3 ? UNIT_MARCO : UNIT_MINOR;
      points.push({ ev, i: points.length, u: c + w / 2, peso, marco: peso >= 3, era: eraIdx, stamp: stampOf(ev) });
      c += w;
    }
    cursor = c + UNIT_GAP / 2;
    eras.push({ era, s, e: cursor, aberta: false });
  }

  const arcs: TLArc[] = [];
  for (const a of progressoJson.arcos) {
    const mine = eras.filter((x) => x.era.arco === a.id);
    if (!mine.length) continue;
    arcs.push({ id: a.id, nome: a.nome, s: mine[0].s, e: mine[mine.length - 1].e });
  }
  return { eras, points, arcs, total: cursor, nowU };
}

/* ---------------------------------------------------------------------------
 * Colisão de rótulos (gulosa): marcos primeiro, depois os pequenos. Cada rótulo tenta acima ou
 * abaixo da linha, em até duas alturas; a segunda altura ganha uma linha-guia até o ponto,
 * então nenhum outro rótulo pode cobrir essa guia.
 * ------------------------------------------------------------------------- */

export type Side = 'up' | 'down';
export interface Slot {
  side: Side;
  tier: 1 | 2;
}
export interface LabelBox {
  key: number;
  /** centro do ponto, em px (qualquer origem, só importa a distância relativa) */
  x: number;
  /** largura do rótulo em px (já com folga) */
  w: number;
  prefer: Side;
}
export interface Obstacle {
  side: Side;
  tier: 1 | 2;
  x0: number;
  x1: number;
}

interface Iv {
  a: number;
  b: number;
}
const hit = (list: Iv[], a: number, b: number) => list.some((r) => a < r.b && b > r.a);

export function placeLabels(boxes: LabelBox[], tiers: 1 | 2, obstacles: Obstacle[] = []): Map<number, Slot> {
  const t1: Record<Side, Iv[]> = { up: [], down: [] };
  const t2: Record<Side, Iv[]> = { up: [], down: [] };
  const guides: Record<Side, number[]> = { up: [], down: [] };
  for (const o of obstacles) (o.tier === 1 ? t1 : t2)[o.side].push({ a: o.x0, b: o.x1 });
  const out = new Map<number, Slot>();

  for (const b of boxes) {
    const a0 = b.x - b.w / 2;
    const a1 = b.x + b.w / 2;
    const other: Side = b.prefer === 'up' ? 'down' : 'up';
    const tries: Slot[] = [
      { side: b.prefer, tier: 1 },
      { side: other, tier: 1 },
      ...(tiers === 2 ? ([{ side: b.prefer, tier: 2 }, { side: other, tier: 2 }] as Slot[]) : []),
    ];
    for (const s of tries) {
      if (s.tier === 1) {
        if (hit(t1[s.side], a0, a1)) continue;
        if (guides[s.side].some((g) => g > a0 - 3 && g < a1 + 3)) continue;
        t1[s.side].push({ a: a0, b: a1 });
      } else {
        if (hit(t2[s.side], a0, a1)) continue;
        // a guia desce até o ponto: não pode cruzar um rótulo da primeira altura
        if (hit(t1[s.side], b.x - 3, b.x + 3)) continue;
        t2[s.side].push({ a: a0, b: a1 });
        guides[s.side].push(b.x);
      }
      out.set(b.key, s);
      break;
    }
  }
  return out;
}
