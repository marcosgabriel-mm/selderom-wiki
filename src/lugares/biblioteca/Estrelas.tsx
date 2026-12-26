import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import type { UltimaCena } from '../casas';
import { apagar, carta, FIGURAS, ligar, NOMES, passar } from './carta';
import { PINOS } from './pinos';

/** A última cena: a carta perdeu as figuras. Quem visita liga as estrelas do leão e do morcego, e a tinta dos quatro vira a planta de Lys. */
export function Estrelas({ c, aqui, virado, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [{ figura, passo }, setOnde] = useState({ figura: carta.figura, passo: carta.passo });
  const pronta = figura > 1;
  const caixa = useRef<HTMLElement>(null);
  const outra = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    carta.avisar = () => setOnde({ figura: carta.figura, passo: carta.passo });
    return () => void (carta.avisar = null);
  }, []);
  useEffect(() => aoVirar(0), [aoVirar]);
  // quem sai da cena acha o céu apagado quando volta
  useEffect(() => {
    if (!aqui) apagar();
  }, [aqui]);
  useEffect(() => {
    if (pronta && caixa.current!.contains(document.activeElement)) outra.current!.focus({ preventScroll: true });
  }, [pronta]);

  const mao = (e: PointerEvent<HTMLElement>) => {
    const tela = e.currentTarget.closest('.lg-tela')!.getBoundingClientRect();
    passar(e.clientX - tela.left, e.clientY - tela.top);
  };
  const pega = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    carta.presa = true;
    mao(e);
  };
  const leva = (e: PointerEvent<HTMLElement>) => void (carta.presa && mao(e));
  const larga = () => void (carta.presa = false);
  const nome = useCallback((i: number) => (el: HTMLElement | null) => void (carta.nomes[i] = el), []);

  return (
    <>
      <div className="lg-carta" data-gesto ref={(el) => void (carta.no = el)} onPointerDown={pega} onPointerMove={leva} onPointerUp={larga} onPointerCancel={larga} aria-hidden />
      <nav className="lg-pinos" aria-label="As casas de Lys em que dá para entrar" inert={!on || !pronta}>
        {PINOS.map((p, i) => (
          <span key={p.id} ref={nome(i)} className={`lg-pino is-${p.id}`}>
            <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden>
              <path d="M0 -8Q.9 -.9 8 0Q.9 .9 0 8Q-.9 .9 -8 0Q-.9 -.9 0 -8Z" />
            </svg>
            {p.lugar === 'biblioteca' ? <b>Você está aqui</b> : <Link to={`/lugares/${p.lugar}`}>{p.nome}</Link>}
          </span>
        ))}
      </nav>
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={pronta ? '' : 'is-on'} inert={pronta}>
            <p>{c.texto}</p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={ligar}>
                Ligar
              </button>
              <p role="status">{pronta ? '' : `${NOMES[figura]}: ${passo} de ${FIGURAS[figura].length}`}</p>
            </div>
          </div>
          <div className={`lg-aurora${pronta ? ' is-on' : ''}`} inert={!pronta}>
            <p aria-live="polite">{pronta && c.fecho}</p>
            {c.assina && <p className="lg-assina">{c.assina}</p>}
            {/* o foco chega aqui assim que o morcego fecha: um Enter a mais não pode apagar o céu */}
            <button type="button" className="btn" ref={outra} onClick={() => carta.cidade > 0.9 && apagar()}>
              Apagar o céu
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
