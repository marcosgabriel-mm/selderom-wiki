/** Medidas e tipos da folha, sem three: valem na página e na oficina (worker). */

/** largura da arte na cena, em unidades (vale para o mundo e para as cidades) */
export const LARGURA = 16;
/** papel que fica no rolo depois de aberto */
export const SOBRA = 0.55;
/** papel em branco em volta da arte (fora o que sobra no rolo) */
const MARGEM_X = 0.75;
const MARGEM_Z = 0.6;

/** O que cabe na imagem de relevo: de -FUNDO (cratera) a FAIXA - FUNDO. Igual a scripts/lib/relevo.mjs. */
export const FAIXA = 4.2;
export const FUNDO = 2.4;

export interface Ferrovia {
  /** um ponto a cada 3 px da arte, mais ou menos */
  pts: [number, number][];
  /** anel: o último ponto liga no primeiro */
  fechada: boolean;
  /** índices em `pts` onde há estação */
  paradas: number[];
  /** x, y, raio do trecho destruído; por linha cortada não passa trem */
  corte?: [number, number, number];
}

export interface PlantaJson {
  w: number;
  h: number;
  /** centro x, y, largura, comprimento, graus (pixels da arte) */
  casas: [number, number, number, number, number][];
  /** x, y, raio, tipo (0 copa, 1 pinheiro, 2 morta, 3 arbusto, 4 pedra) */
  arvores: [number, number, number, number?][];
  paredes: { alt: number; pts: [number, number][] }[];
  ruas: { l: number; pts: [number, number][] }[];
  trilhos: [number, number][] | null;
  /** só no mundo: a linha do trem */
  ferrovias?: Ferrovia[];
  /** só no mundo, onde a estrada cruza um rio: centro x, y, graus, vão */
  pontes?: [number, number, number, number][];
  /** só no mundo: x, y, tipo (0 vilarejo, 1 moinho, 2 farol, 3 vigia, 4 ruína, 5 cais), graus */
  lugares?: [number, number, number, number][];
}

/** o relevo cru, em unidades da cena, linha a linha */
export interface Relevo {
  w: number;
  h: number;
  alt: Float32Array;
}

/** O desenho de um mapa: o que está onde e a que altura (gerado por scripts/cidade.mjs, relevo.mjs e cratera.mjs). */
export interface Planta extends PlantaJson {
  id: string;
  /** unidades da cena por pixel da arte */
  u: number;
  /** profundidade na cena */
  prof: number;
  /** altura do terreno (unidades) num ponto em pixels da arte */
  altura: (x: number, y: number) => number;
  relevo: Relevo;
}

export function desenho(id: string, json: PlantaJson, relevo: Relevo): Planta {
  const { w: rw, h: rh, alt } = relevo;
  return {
    ...json,
    id,
    u: LARGURA / json.w,
    prof: (LARGURA * json.h) / json.w,
    relevo,
    altura: (x, y) => {
      const fx = Math.min(rw - 1.001, Math.max(0, (x / json.w) * rw - 0.5));
      const fy = Math.min(rh - 1.001, Math.max(0, (y / json.h) * rh - 0.5));
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
      const [a, b] = [fx - ix, fy - iy];
      const i = iy * rw + ix;
      return (alt[i] * (1 - a) + alt[i + 1] * a) * (1 - b) + (alt[i + rw] * (1 - a) + alt[i + rw + 1] * a) * b;
    },
  };
}

/** metade da folha, em unidades */
export function medidas(planta: { prof: number }) {
  return { mx: LARGURA / 2 + MARGEM_X + SOBRA, mz: planta.prof / 2 + MARGEM_Z };
}
