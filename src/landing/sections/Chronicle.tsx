import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSpoiler } from '../../lib/spoiler';
import { buildLayout, placeLabels, type LabelBox, type Obstacle, type Slot } from '../../timeline/layout';

/**
 * Vitrine da linha do tempo: a mesma régua da página (/linha-do-tempo), comprimida e estática,
 * só com os marcos. Ao entrar na tela a linha corre da esquerda para a direita e os marcos
 * acendem em sequência (transições de CSS, sem laço por frame). Tudo é um link para a página.
 */
export function Chronicle() {
  const cutoff = useSpoiler((s) => s.cutoff);
  const layout = useMemo(() => buildLayout(cutoff), [cutoff]);
  const marcos = useMemo(() => layout.points.filter((p) => p.marco), [layout]);
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [on, setOn] = useState(false);

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el);
    setW(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setOn(true);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const narrow = w > 0 && w < 560;
  const { total, nowU, eras } = layout;

  // colisão dos rótulos na largura real: marcos alternam entre acima e abaixo; sobra some
  const slots = useMemo(() => {
    if (!w) return new Map<number, Slot>();
    const per = narrow ? 6.2 : 7.1;
    // as viradas escolhem lugar primeiro; depois os marcos
    const ordem = [...marcos].sort((a, b) => b.peso - a.peso);
    const boxes: LabelBox[] = ordem.map((p, k) => {
      const bw = p.ev.curto.length * per + 14;
      // o rótulo encosta na borda em vez de ser cortado; a colisão já conta com o deslocamento
      const x = Math.min(w - bw / 2, Math.max(bw / 2, (p.u / total) * w));
      return { key: p.i, x, w: bw, prefer: k % 2 === 0 ? 'up' : 'down' };
    });
    const obs: Obstacle[] = nowU === null ? [] : [{ side: 'down', tier: 1, x0: (nowU / total) * w - 34, x1: (nowU / total) * w + 34 }];
    return placeLabels(boxes, narrow ? 1 : 2, obs);
  }, [marcos, total, nowU, w, narrow]);

  const pct = (u: number) => `${((u / total) * 100).toFixed(3)}%`;

  return (
    <section id="cronica" className={`cronica ${on ? 'is-in' : ''}`} ref={root}>
      <header className="sec-head">
        <p className="eyebrow">A linha do tempo</p>
        <h2>O mundo não começou na taverna.</h2>
      </header>

      <Link to="/linha-do-tempo" className="cr-link" aria-label="Abrir a linha do tempo">
        <div className="cr-stage" aria-hidden>
          <div className="cr-track" ref={track}>
            <div className="cr-axis" style={{ width: nowU === null ? '100%' : pct(nowU) }} />
            {nowU !== null && (
              <>
                <div className="cr-open" style={{ left: pct(nowU), width: pct(total - nowU) }} />
                <div className="cr-now" style={{ left: pct(nowU) }}>
                  <span>agora</span>
                </div>
              </>
            )}

            {eras.map((e, i) => {
              const next = eras[i + 2] ? (eras[i + 2].s / total) * w : w;
              const avail = next - (e.s / total) * w - 10;
              const show = !e.aberta && w > 0 && avail >= (narrow ? 62 : 54);
              return (
                <div key={e.era.id}>
                  <i className="cr-sep" style={{ left: pct(e.s) }} />
                  {show && (
                    <span className="cr-era" data-row={i % 2} style={{ left: pct(e.s), maxWidth: avail }}>
                      {e.era.nome}
                    </span>
                  )}
                </div>
              );
            })}

            {marcos.map((p, k) => {
              const sl = slots.get(p.i);
              const bw = p.ev.curto.length * (narrow ? 6.2 : 7.1) + 14;
              const x = (p.u / total) * w;
              const sh = Math.min(w - bw / 2, Math.max(bw / 2, x)) - x;
              return (
                <span
                  key={p.ev.id}
                  className={`cr-pt ${p.peso === 4 ? 'is-virada' : ''} ${p.ev.morte ? 'is-morte' : ''} ${p.ev.paralelo ? 'is-paralelo' : ''}`}
                  style={{ left: pct(p.u), ['--k' as string]: k }}
                >
                  <i />
                  {sl && (
                    <b
                      className="cr-lbl"
                      data-slot={`${sl.side}${sl.tier}`}
                      style={sh ? { translate: `calc(-50% + ${Math.round(sh)}px) 0` } : undefined}
                    >
                      {p.ev.curto}
                    </b>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      </Link>

      <p className="cr-cta">
        <Link to="/linha-do-tempo" className="btn">
          Abrir a linha do tempo
        </Link>
      </p>
    </section>
  );
}
