import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { allowed } from '../../lib/spoiler';
import type { UltimaCena } from '../casas';
import { DENTES, descer, erguer, grade, largar } from './grade';

/** A última cena: a grade caiu. Quem visita a ergue com a mão, dente por dente, e a lua sobe junto por trás do templo. */
export function Grade({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [dente, setDente] = useState(grade.dente);
  const [aberta, setAberta] = useState(grade.aberta);
  const caixa = useRef<HTMLElement>(null);
  const soltar = useRef<HTMLButtonElement>(null);
  const y = useRef(0);

  useEffect(() => {
    grade.avisar = (d, a) => {
      setDente(d);
      setAberta(a);
    };
    return () => void (grade.avisar = null);
  }, []);
  useEffect(() => aoVirar(0), [aoVirar]);
  useEffect(() => {
    if (aberta && caixa.current!.contains(document.activeElement)) soltar.current!.focus({ preventScroll: true });
  }, [aberta]);

  const pega = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    y.current = e.clientY;
    grade.presa = true;
  };
  const puxa = (e: PointerEvent<HTMLElement>) => {
    if (!grade.presa) return;
    // pesa: a mão sobe o vão inteiro e a grade sobe pouco mais da metade
    erguer(((y.current - e.clientY) / grade.alto) * 0.62);
    y.current = e.clientY;
  };

  const depois = c.depois && allowed(c.depois.sessao, corte) ? c.depois.texto : null;
  return (
    <>
      <div className="lg-grade" data-gesto ref={(el) => void (grade.no = el)} onPointerDown={pega} onPointerMove={puxa} onPointerUp={largar} onPointerCancel={largar} aria-hidden />
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={aberta ? '' : 'is-on'} inert={aberta}>
            <p>{c.texto}</p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={() => erguer(0.25)}>
                Erguer
              </button>
              <p role="status">
                {dente} de {DENTES} dentes
              </p>
            </div>
          </div>
          <div className={`lg-aurora${aberta ? ' is-on' : ''}`} inert={!aberta}>
            <p aria-live="polite">{aberta && c.fecho}</p>
            {c.assina && <p className="lg-assina">{c.assina}</p>}
            {depois && c.segue && (
              <p className="lg-segue">
                {depois} <Link to={`/lugares/${c.segue.lugar}`}>{c.segue.texto}</Link>
              </p>
            )}
            <button type="button" className="btn" ref={soltar} onClick={() => grade.noite > 0.5 && descer()}>
              Soltar a grade
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
