import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { allowed } from '../../lib/spoiler';
import type { UltimaCena } from '../casas';
import { cais, naPaisagem, pousar, QUEM, recolher, soltarUma } from './cais';

/** A última cena: Kael não chegou. Quem visita deixa uma vela na água por cada um deles. */
export function Velas({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [{ postas, fim }, setEstado] = useState({ postas: cais.postas, fim: cais.fim });
  const caixa = useRef<HTMLElement>(null);
  const mao = useRef<SVGSVGElement>(null);
  const recolhe = useRef<HTMLButtonElement>(null);
  const solta = useRef<HTMLButtonElement>(null);
  const segura = useRef(false);

  useEffect(() => {
    cais.avisar = () => setEstado({ postas: cais.postas, fim: cais.fim });
    return () => void (cais.avisar = null);
  }, []);
  useEffect(() => aoVirar(0), [aoVirar]);
  // quem sai da cena leva as velas: na volta a mesa está cheia de novo
  useEffect(() => {
    if (!aqui && cais.postas) recolher();
  }, [aqui]);
  useEffect(() => {
    if (!caixa.current!.contains(document.activeElement)) return;
    if (fim) recolhe.current!.focus({ preventScroll: true });
    else if (postas === 0) solta.current!.focus({ preventScroll: true });
  }, [fim, postas]);

  const anda = (e: PointerEvent<HTMLElement>) => {
    const m = mao.current!;
    m.style.opacity = segura.current || e.pointerType === 'mouse' ? '1' : '0';
    m.style.transform = `translate(${e.clientX - 32}px,${e.clientY - 46}px) scale(${segura.current ? 1 : 0.82})`;
  };
  const some = () => {
    segura.current = false;
    mao.current!.style.opacity = '0';
  };
  const larga = (e: PointerEvent<HTMLElement>) => {
    if (!segura.current) return;
    pousar(...naPaisagem((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2));
    some();
  };
  useEffect(() => {
    if (!on || postas === QUEM.length) some();
  }, [on, postas]);

  return (
    <>
      <div
        className="lg-porta"
        data-gesto
        ref={(el) => void (cais.no = el)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          segura.current = true;
          anda(e);
        }}
        onPointerMove={anda}
        onPointerUp={larga}
        onPointerLeave={some}
        onPointerCancel={some}
        aria-hidden
      />
      <svg className="lg-barco" ref={mao} viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="22" r="20" className="is-brilho" />
        <path d="M8 40L18 45H46L56 40L48 56H16Z" className="is-casco" />
        <path d="M32 45L46 45L56 40L48 56H32Z" className="is-sombra" />
        <rect x="29.4" y="29" width="5.2" height="16" className="is-cera" />
        <path d="M32 13C36 19 36.5 22 35 25.500A3.6 3.6 0 0 1 29 25.500C27.5 22 29 19 32 13Z" className="is-chama" />
      </svg>
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={fim ? '' : 'is-on'} inert={fim}>
            <p>{c.texto}</p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-empurra">
              <button type="button" className="btn" ref={solta} onClick={soltarUma} aria-disabled={postas === QUEM.length}>
                Soltar uma vela
              </button>
              <p role="status">{postas ? `A de ${QUEM[postas - 1]}` : `${QUEM.length} velas`}</p>
            </div>
          </div>
          <div className={`lg-aurora${fim ? ' is-on' : ''}`} inert={!fim}>
            <p aria-live="polite">{fim && c.fecho}</p>
            {c.depois && allowed(c.depois.sessao, corte) && <p className="lg-assina">{c.depois.texto}</p>}
            <button type="button" className="btn" ref={recolhe} onClick={recolher}>
              Recolher as velas
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
