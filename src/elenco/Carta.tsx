import { memo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SiteIndex } from '../lib/content-types';
import { mediaFor } from '../landing/media';
import { STATUS, destino, inicialDe, temPagina, type Figurante } from './dados';
import { atravessar, carregarPagina } from './passagem';
import { viloes } from './viloes';

/**
 * Carta do elenco: moldura inclinada, a figura passa por cima da borda. Três artes possíveis:
 * busto recortado (arte nova), imagem do vault (arte antiga) ou nenhuma (a inicial, em tinta).
 */
export const Carta = memo(function Carta({
  f,
  index,
  ordem = 0,
  onFoco,
}: {
  f: Figurante;
  index: SiteIndex | null;
  ordem?: number;
  onFoco?: (f: Figurante | null) => void;
}) {
  const navigate = useNavigate();
  const figura = useRef<HTMLDivElement>(null);
  // a camada solta só baixa quando alguém olha para a carta
  const [olhada, setOlhada] = useState(false);
  const para = destino(f);
  const pagina = temPagina(f);
  const antiga = f.busto ? null : mediaFor(index, f.imagem ?? '');
  const rotulo = f.rotulo || STATUS[f.status];
  const arte = f.busto ? 'busto' : f.imagem ? 'antiga' : 'vazia';

  const olhar = () => {
    setOlhada(true);
    if (pagina) void carregarPagina();
    onFoco?.(f);
  };
  const clicar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!pagina || !para || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    atravessar(navigate, para, figura.current);
  };

  const miolo = (
    <>
      <span className="ct-moldura" aria-hidden>
        <span className="ct-fundo" />
      </span>
      <span className="ct-janela" aria-hidden>
        <span className="ct-figura" ref={figura}>
          {f.busto ? (
            <img src={f.busto} alt="" width={560} height={1130} loading={ordem < 10 ? 'eager' : 'lazy'} decoding="async" draggable={false} />
          ) : antiga ? (
            <img src={antiga.src} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: f.foco }} />
          ) : (
            <span className="ct-inicial">{inicialDe(f)}</span>
          )}
        </span>
        {olhada && f.solta && <img className="ct-solta" src={f.solta} alt="" draggable={false} />}
        <span className="ct-tarja" />
      </span>
      <span className="ct-texto">
        <span className="ct-papel">{f.papel}</span>
        <span className="ct-nome">{f.nome}</span>
        {rotulo && <span className="ct-rotulo">{rotulo}</span>}
      </span>
    </>
  );

  const props = {
    className: `ct arte-${arte} st-${f.status}${f.mesclar ? ' is-mesclada' : ''}${viloes.has(f.id) ? ' is-vilao' : ''}`,
    style: { '--pc': f.cor, '--pa': f.acento, '--o': ordem } as CSSProperties,
    onPointerEnter: olhar,
    onPointerLeave: () => onFoco?.(null),
    onFocus: olhar,
    onBlur: () => onFoco?.(null),
  };
  return para ? (
    <Link to={para} onClick={clicar} {...props}>
      {miolo}
    </Link>
  ) : (
    <div {...props}>{miolo}</div>
  );
});
