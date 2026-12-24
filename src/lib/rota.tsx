import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Quantas vezes se trocou de página desde que o site abriu: a landing usa para saber se é visita ou volta. */
export const rota = { atual: null as string | null, trocas: 0 };

/** Fica antes das rotas no main.tsx, para o contador já estar certo quando a página nova desenha. */
export function Rastro() {
  const { pathname } = useLocation();
  if (rota.atual !== pathname) {
    if (rota.atual !== null) rota.trocas++;
    rota.atual = pathname;
  }
  return null;
}

/**
 * Volta para a página anterior do site; quem chegou por link direto vai para o início.
 * O índice é do react-router e mora no history.state: quem trocar a URL à mão deve manter o estado
 * (`history.replaceState(history.state, '', url)`), senão o botão perde o caminho.
 */
export function useVoltar() {
  const navigate = useNavigate();
  return useCallback(() => {
    if (((history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate('/');
  }, [navigate]);
}

export function Voltar({ onClick, dica = 'Voltar para a página anterior' }: { onClick?: () => void; dica?: string }) {
  const voltar = useVoltar();
  return (
    <button type="button" className="voltar" onClick={onClick ?? voltar} aria-label={dica} title={dica}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 12H5M11 6l-6 6 6 6" />
      </svg>
      <span>Voltar</span>
    </button>
  );
}
