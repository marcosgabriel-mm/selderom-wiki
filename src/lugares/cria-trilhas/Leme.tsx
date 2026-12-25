import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { allowed } from '../../lib/spoiler';
import type { UltimaCena } from '../casas';
import { empurrar, leme, pousar, RUNAS } from './leme';

/** A última cena: o navio parado e a roda apagada. Cada runa que passa pelo ponteiro acende, e com as dezesseis ele sobe. */
export function Leme({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [quantas, setQuantas] = useState(leme.quantas);
  const [subiu, setSubiu] = useState(leme.subiu);
  const caixa = useRef<HTMLElement>(null);
  const descer = useRef<HTMLButtonElement>(null);
  const mao = useRef({ angulo: 0, quando: 0 }).current;

  useEffect(() => {
    leme.avisar = (n, s) => {
      setQuantas(n);
      setSubiu(s);
    };
    pousar();
    return () => void (leme.avisar = null);
  }, []);
  // quem sai da cena acha o navio no chão quando volta
  useEffect(() => {
    if (!aqui) pousar();
  }, [aqui]);
  useEffect(() => {
    aoVirar(subiu ? 1 : 0);
    if (subiu && caixa.current!.contains(document.activeElement)) descer.current!.focus({ preventScroll: true });
  }, [subiu, aoVirar]);

  const angulo = (e: PointerEvent<HTMLElement>) => {
    const q = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientX - q.left - q.width / 2, q.top + q.height / 2 - e.clientY);
  };
  const pega = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    [mao.angulo, mao.quando] = [angulo(e), e.timeStamp];
    leme.presa = true;
    leme.embalo = 0;
  };
  const gira = (e: PointerEvent<HTMLElement>) => {
    if (!leme.presa) return;
    const agora = angulo(e);
    let d = agora - mao.angulo;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    // no meio da roda um tremor vira meia volta: ali a mão não manda tanto
    d = Math.max(-0.5, Math.min(0.5, d));
    const dt = Math.max(8, e.timeStamp - mao.quando) / 1000;
    leme.embalo = leme.embalo * 0.6 + Math.max(-7, Math.min(7, d / dt)) * 0.4;
    [mao.angulo, mao.quando] = [agora, e.timeStamp];
    empurrar(d);
  };
  const solta = (e: PointerEvent<HTMLElement>) => {
    if (e.timeStamp - mao.quando > 90) leme.embalo = 0;
    leme.presa = false;
  };

  const depois = c.depois && allowed(c.depois.sessao, corte) ? ` ${c.depois.texto}` : '';
  return (
    <>
      <div className="lg-roda" data-gesto ref={(el) => void (leme.no = el)} onPointerDown={pega} onPointerMove={gira} onPointerUp={solta} onPointerCancel={solta} aria-hidden />
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={subiu ? '' : 'is-on'} inert={subiu}>
            <blockquote className="lg-dito">{c.texto}</blockquote>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={() => empurrar((Math.PI * 2) / 6)}>
                Empurrar
              </button>
              <p role="status">
                {quantas} de {RUNAS} runas
              </p>
            </div>
          </div>
          <div className={`lg-aurora${subiu ? ' is-on' : ''}`} inert={!subiu}>
            <p className="lg-palavra" aria-live="polite">
              {subiu && c.fecho}
            </p>
            {c.assina && <p>{c.assina + depois}</p>}
            {/* o foco chega aqui assim que ele sobe: um Enter a mais não pode derrubar o navio */}
            <button type="button" className="btn" ref={descer} onClick={() => leme.sobe > 0.6 && pousar()}>
              Pousar
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
