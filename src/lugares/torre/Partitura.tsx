import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { allowed } from '../../lib/spoiler';
import type { UltimaCena } from '../casas';
import { arcada, fechar, PARTITURA, passar, pegar, porta, PORTA } from './arco';

/** A última cena: a porta é um violino, e quem visita passa o arco na partitura certa. Atrás dela está a pedra, e depois o escuro. */
export function Partitura({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [{ fase, nota }, setEstado] = useState({ fase: porta.fase, nota: porta.nota });
  const caixa = useRef<HTMLElement>(null);
  const arco = useRef<SVGSVGElement>(null);
  const botaoPegar = useRef<HTMLButtonElement>(null);
  const botaoLevantar = useRef<HTMLButtonElement>(null);
  const antes = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    porta.avisar = () => setEstado({ fase: porta.fase, nota: porta.nota });
    return () => void (porta.avisar = null);
  }, []);
  useEffect(() => aoVirar(0), [aoVirar]);
  // quem sai da cena deixa a porta como a encontrou
  useEffect(() => {
    if (!aqui && (porta.nota || porta.fase !== 'toca')) fechar();
  }, [aqui]);
  useEffect(() => {
    if (!caixa.current!.contains(document.activeElement)) return;
    if (fase === 'aberta') botaoPegar.current!.focus({ preventScroll: true });
    if (fase === 'acorda') botaoLevantar.current!.focus({ preventScroll: true });
  }, [fase]);

  const anda = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const escala = (PORTA.x1 - PORTA.x0) / r.width;
    const x = PORTA.x0 + (e.clientX - r.left) * escala;
    const y = PORTA.y0 + (e.clientY - r.top) * escala;
    if (antes.current) passar(x - antes.current.x, x, y, e.pointerType === 'touch' ? 27 : undefined);
    antes.current = { x, y };
    const a = arco.current!;
    a.style.opacity = '1';
    a.style.width = `${(r.width * 1.5).toFixed(0)}px`;
    // a ponta sobe de um lado e desce do outro, como braço de quem toca
    a.style.transform = `translate(${(e.clientX - r.width * 0.75).toFixed(1)}px,${(e.clientY - r.width * 0.045).toFixed(1)}px) rotate(${(((x - 768.5) / 100) * -5).toFixed(2)}deg)`;
  };
  const solta = () => {
    antes.current = null;
    arco.current!.style.opacity = '0';
  };
  useEffect(() => {
    if (fase !== 'toca' || !on) solta();
  }, [fase, on]);

  const dorme = fase === 'breu' || fase === 'acorda';
  return (
    <>
      <div className="lg-porta" data-gesto ref={(el) => void (porta.no = el)} onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), anda(e))} onPointerMove={anda} onPointerLeave={solta} onPointerCancel={solta} onPointerUp={(e) => e.pointerType === 'touch' && solta()} aria-hidden />
      <div className="lg-alvo" data-gesto ref={(el) => void (porta.pedra = el)} onClick={pegar} aria-hidden />
      <svg className="lg-arco" ref={arco} viewBox="0 0 400 24" aria-hidden>
        <path d="M14 15.5H372" className="is-crina" />
        <path d="M10 9.5C90 13.5 250 12.5 372 7.5L392 7.5" className="is-tinta" />
        <path d="M10 9.5C90 13.5 250 12.5 372 7.5L392 7.5" className="is-vara" />
        <path d="M8 8L14 17L18 11Z M352 8.5H376V17.5Q364 19.5 352 17Z" className="is-talao" />
      </svg>
      <div className={`lg-breu${fase === 'breu' ? ' is-on' : ''}${dorme && on ? ' is-cego' : ''}`} aria-hidden>
        <img src="/lugares/torre/rocha.webp" alt="" />
      </div>
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas lg-tres">
          <div className={fase === 'toca' ? 'is-on' : ''} inert={fase !== 'toca'}>
            <p>{c.texto}</p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={arcada}>
                Passar o arco
              </button>
              <p role="status">
                {nota} de {PARTITURA.length} notas
              </p>
            </div>
          </div>
          <div className={`lg-cedeu${fase === 'aberta' ? ' is-on' : ''}`} inert={fase !== 'aberta'}>
            <p aria-live="polite">{fase === 'aberta' && c.abre}</p>
            <button type="button" className="btn" ref={botaoPegar} onClick={pegar}>
              Pegar a pedra
            </button>
          </div>
          <div className={`lg-aurora${fase === 'acorda' ? ' is-on' : ''}`} inert={fase !== 'acorda'}>
            <p aria-live="polite">{fase === 'acorda' && c.fecho}</p>
            {c.depois && allowed(c.depois.sessao, corte) && <p className="lg-assina">{c.depois.texto}</p>}
            <button type="button" className="btn" ref={botaoLevantar} onClick={fechar}>
              Levantar
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
