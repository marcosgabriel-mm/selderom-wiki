import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { progresso } from '../data';


/** Linha do tempo dos arcos + o palpite da IA sobre quanto da história já passou. */
export function Progress() {
  const { palpite, arcos } = progresso;
  const meter = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const el = meter.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = () => {
          const t = Math.min(1, (performance.now() - start) / 1800);
          setShown(Math.round(palpite.porcentagem * (1 - Math.pow(1 - t, 3))));
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [palpite.porcentagem]);

  return (
    <section id="progresso" className="progresso">
      <header className="sec-head">
        <p className="eyebrow">Progresso da história</p>
        <h2>Setenta e uma noites à mesa, e a marca ainda não tem nome.</h2>
      </header>

      <div className="timeline" role="list">
        {arcos.map((a) => {
          const fim = a.fim ?? a.inicio;
          const span = Math.max(1, fim - a.inicio + 1);
          return (
            <div
              key={a.id}
              role="listitem"
              className={`arc ${a.fim === null ? 'arc-open' : ''}`}
              style={{ flexGrow: a.fim === null ? 12 : span }}
            >
              <div className="arc-ticks">
                {a.fim !== null &&
                  Array.from({ length: span }, (_, k) => {
                    const s = a.inicio + k;
                    return (
                      <Link
                        key={s}
                        className="tick"
                        to={`/wiki/resumos/resumo-da-sessao-${String(s).padStart(3, '0')}`}
                        title={`Sessão ${s}`}
                        aria-label={`Sessão ${s}`}
                      />
                    );
                  })}
              </div>
              <h3>{a.nome}</h3>
              <p className="arc-range">
                {a.fim === null ? 'por vir' : `sessões ${a.inicio}–${a.fim}`}
              </p>
              <p>{a.resumo}</p>
            </div>
          );
        })}
      </div>

      <div className="guess" ref={meter}>
        <div className="guess-num">
          <span>{shown}</span>
          <small>%</small>
        </div>
        <div className="guess-body">
          <p className="eyebrow">Palpite da IA</p>
          <h3>{palpite.resumo}</h3>
          <div className="guess-bar">
            <i style={{ width: `${shown}%` }} />
          </div>
          <ul>
            {palpite.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className="guess-note">Um palpite feito a partir das pontas soltas. Só o mestre sabe o tamanho do fio.</p>
        </div>
      </div>
    </section>
  );
}
