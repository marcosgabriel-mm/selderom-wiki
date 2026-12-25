import type { NavigateFunction } from 'react-router-dom';

/**
 * Da carta para a página: a figura da carta vira a figura grande (View Transitions).
 * O navegador fotografa a tela antiga, espera a página nova avisar que montou e mistura as duas.
 * Sem suporte, ou com movimento reduzido, troca de página do jeito comum.
 */
const NOME = 'figura-personagem';
let chegou: (() => void) | null = null;

export const carregarPagina = () => import('./PersonagemPage');

export function atravessar(navigate: NavigateFunction, para: string, figura: HTMLElement | null) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate(para);
    return;
  }
  // o nome só pode existir em um elemento por vez: entra na carta clicada e morre com ela
  // e sai da figura grande, quando a passagem começa na página de outro personagem
  document.querySelectorAll<HTMLElement>('.pp-figura, .np-janela, .vl-palco, .vl-cartaz').forEach((el) => el.style.setProperty('view-transition-name', 'none'));
  figura?.style.setProperty('view-transition-name', NOME);
  const troca = document.startViewTransition(async () => {
    await carregarPagina();
    const montou = new Promise<void>((ok) => {
      chegou = ok;
      setTimeout(ok, 900);
    });
    navigate(para);
    await montou;
  });
  // passagem interrompida (aba escondida, clique em cima de clique): a página troca do mesmo jeito
  troca.ready.catch(() => undefined);
  troca.finished.finally(() => figura?.style.removeProperty('view-transition-name')).catch(() => undefined);
}

/** A página nova chama quando a figura já pode ser desenhada. */
export function avisarChegada() {
  chegou?.();
  chegou = null;
}
