import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import linhaJson from '../../content/linha-do-tempo.json';
import type { LinhaDoTempo, SiteIndex } from '../lib/content-types';
import { allowed } from '../lib/spoiler';
import { figurante, noCorte, type Figurante } from './dados';
import { Rosto } from './Tear';
import type { FichaVilao } from './viloes';

const eventos = new Map((linhaJson as unknown as LinhaDoTempo).eventos.filter((e) => e.publicado !== false).map((e) => [e.id, e]));

/** A cena, se ela já aconteceu no corte de spoiler. */
export function cena(id: string, corte: number | null) {
  const ev = eventos.get(id);
  return ev && allowed(ev.revelado ?? ev.sessoes?.[1], corte) ? ev : undefined;
}

interface Ponto {
  x: number;
  y: number;
}

/** As cenas da pessoa: no papel, antes de saberem quem era; na tinta, depois. Um fio só costura as duas metades, e a morte o corta. */
export function Costura({ v, index, corte }: { v: FichaVilao; index: SiteIndex | null; corte: number | null }) {
  const lista = useRef<HTMLDivElement>(null);
  const nos = useRef<(HTMLElement | null)[]>([]);
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const fios = useRef<SVGSVGElement>(null);

  const passos = useMemo(
    () =>
      [...v.linha, { ...v.fim, lado: 'fim' }].flatMap((p) => {
        const ev = cena(p.evento, corte);
        if (!ev) return [];
        const com = p.com.flatMap((id): Figurante[] => {
          const x = figurante(id);
          const visto = x && noCorte(x, corte);
          return visto ? [visto] : [];
        });
        return [{ ...p, ev, com }];
      }),
    [v, corte],
  );

  const fechou = passos.at(-1)?.lado === 'fim';

  useLayoutEffect(() => {
    const el = lista.current!;
    const medir = () => {
      const c = el.getBoundingClientRect();
      setPontos(
        passos.map((_, i) => {
          const b = nos.current[i]!.getBoundingClientRect();
          return { x: b.left - c.left + b.width / 2, y: b.top - c.top + b.height / 2 };
        }),
      );
    };
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(el);
    document.fonts.ready.then(medir);
    return () => olho.disconnect();
  }, [passos]);

  // quem entra na tela puxa o fio até si; quem ficou para trás numa rolagem rápida já conta como visto.
  // A classe vai direto no elemento: redesenhar a lista inteira a cada entrada engasgava a rolagem
  useEffect(() => {
    let ate = -1;
    const vista = new IntersectionObserver(
      (es) => {
        const maior = Math.max(-1, ...es.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.i)));
        while (ate < maior) {
          ate++;
          nos.current[ate]?.parentElement?.classList.add('is-on');
          fios.current?.children[ate - 1]?.classList.add('is-on');
        }
      },
      { rootMargin: '0px 0px -22% 0px' },
    );
    nos.current.forEach((n) => n && vista.observe(n));
    return () => vista.disconnect();
  }, [passos]);

  return (
    <section className="vl-costura" aria-labelledby="vl-titulo">
      <header>
        {/* com o corte de spoiler no meio da história, o título e a frase entregariam o final */}
        <h2 id="vl-titulo">{fechou ? v.titulo : 'Até aqui'}</h2>
        {fechou && <p>{v.sub}</p>}
      </header>
      <div className={`vl-linha${fechou ? '' : ' sem-fim'}${v.fim.morte ? ' is-morte' : ''}`} ref={lista}>
        {v.lados && (
          <div className="vl-lados">
            <p>{v.lados[0]}</p>
            <p>{v.lados[1]}</p>
          </div>
        )}
        <svg className="vl-fio" ref={fios} aria-hidden>
          {pontos.slice(1).map((b, i) => {
            const a = pontos[i];
            const m = (b.y - a.y) * 0.5;
            return <path key={i} pathLength={1} d={`M${a.x} ${a.y}C${a.x} ${a.y + m} ${b.x} ${b.y - m} ${b.x} ${b.y}`} />;
          })}
        </svg>
        <ol>
          {passos.map(({ lado, ev, texto, com }, i) => (
            <li key={ev.id} className={`is-${lado}`}>
              <i
                aria-hidden
                data-i={i}
                ref={(el) => {
                  nos.current[i] = el;
                }}
              />
              <div>
                <Link to={`/linha-do-tempo#${ev.id}`}>
                  <small>{ev.sessoes ? `Sessão ${ev.sessoes[1]}` : 'Antes da mesa'}</small>
                  <strong>{ev.titulo}</strong>
                </Link>
                <p>{texto}</p>
                {com.length > 0 && (
                  <ul aria-label="Quem estava lá">
                    {com.map((f) => (
                      <li key={f.id}>
                        <Rosto f={f} index={index} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
