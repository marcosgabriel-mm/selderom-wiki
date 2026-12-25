/**
 * Retratos "assados": sombra, sépia, desbotado, contorno e reflexo já desenhados na imagem pelo `npm run content`
 * (scripts/lib/assar.ts), em public/media/assado. Em CSS, cada um desses filtros travava a chegada do retrato.
 * Este arquivo é o acordo entre quem desenha e quem mostra: as folgas valem para os dois lados.
 */

/** a figura do jogador, em larguras do arco: a caixa do recorte e a folga em volta, onde a sombra cabe */
export const CAIXA = { largura: 1.18, altura: 1.624, lado: 0.2, topo: 0.1, base: 0.27 };
/** folga em volta das Filhas (fração da tela 3:4), para o brilho do contorno */
export const FOLGA_FILHA = 0.05;

/** folga da camada da frente, em fração da largura dela; esfumada ou desbotada não tem sombra para caber */
export const folgaCamada = (c: { largura: number; esfumar?: boolean }, status: string) => (c.esfumar || status !== 'ativo' ? 0 : 20 / c.largura);

export const assado = (id: string, peca = '') => `/media/assado/${id}${peca && `-${peca}`}.webp`;
