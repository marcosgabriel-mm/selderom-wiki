import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { quadroDe } from "../../artes/dados";
import { Quadro } from "../../artes/Quadro";
import { personagens, progresso, type Personagem } from "../data";

/** sessão → personagens que chegaram nela (a noite fica acesa na cor de quem chegou) */
const ULTIMO = personagens[personagens.length - 1];
const CHEGADAS = personagens.reduce<Record<number, Personagem[]>>((acc, p) => {
  (acc[p.primeiraSessao] ??= []).push(p);
  return acc;
}, {});

/** Linha do tempo dos arcos + o palpite da IA sobre quanto da história já passou. */
export function Progress() {
  const { palpite, arcos, interludios = [] } = progresso;
  const meter = useRef<HTMLDivElement>(null);
  const linha = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [noites, setNoites] = useState(false);

  useEffect(() => {
    const el = linha.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setNoites(true);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
      {/* o quadro do grupo encolhendo até a noite em que o último chegou (Grupo.tsx conduz) */}
      <div className="progresso-noite" aria-hidden style={{ ["--pa" as string]: ULTIMO.corAcento }}>
        <Quadro q={quadroDe("sorvine")} enfeite />
      </div>
      <header className="sec-head">
        <p className="eyebrow">Progresso da história</p>
        <h2>Setenta e duas noites à mesa, e a marca ainda não tem nome.</h2>
      </header>

      <div
        className={`timeline ${noites ? "is-in" : ""}`}
        role="list"
        ref={linha}
      >
        {arcos.map((a) => {
          const fim = a.fim ?? a.inicio;
          const span = Math.max(1, fim - a.inicio + 1);
          const entre = interludios.filter((i) => i.depois === a.id);
          return (
            <Fragment key={a.id}>
              <div
                role="listitem"
                className={`arc ${a.fim === null ? "arc-open" : ""}`}
                style={{ flexGrow: a.fim === null ? 12 : span }}
              >
                <div className="arc-ticks">
                  {a.fim !== null &&
                    Array.from({ length: span }, (_, k) => {
                      const s = a.inicio + k;
                      const quem = CHEGADAS[s];
                      const rotulo = quem
                        ? `Sessão ${s} · chega ${quem.map((p) => p.nome).join(", ")}`
                        : `Sessão ${s}`;
                      return (
                        <Link
                          key={s}
                          className={`tick ${quem ? "is-chegada" : ""}`}
                          data-s={s}
                          style={{
                            ["--k" as string]: s - 1,
                            ["--c" as string]: quem?.[0].corAcento,
                          }}
                          to={`/wiki/resumos/resumo-da-sessao-${String(s).padStart(3, "0")}`}
                          title={rotulo}
                          aria-label={rotulo}
                        >
                          {quem?.map((p, n) => (
                            <i
                              key={p.id}
                              style={{
                                ["--c" as string]: p.corAcento,
                                ["--n" as string]: n,
                              }}
                            />
                          ))}
                        </Link>
                      );
                    })}
                </div>
                <h3>{a.nome}</h3>
                <p className="arc-range">
                  {a.fim === null ? "por vir" : `sessões ${a.inicio}–${a.fim}`}
                </p>
                <p>{a.resumo}</p>
              </div>
              {entre.map((i) => {
                const quem = CHEGADAS[i.sessao];
                const rotulo = quem
                  ? `Sessão ${i.sessao} · ${i.nome} · chega ${quem.map((p) => p.nome).join(", ")}`
                  : `Sessão ${i.sessao} · ${i.nome}`;
                return (
                  // sessão avulsa entre dois arcos: um traço sozinho no vão (sem resumo, não é link)
                  <div
                    key={i.sessao}
                    role="listitem"
                    className="interludio"
                    title={rotulo}
                    aria-label={rotulo}
                  >
                    <div className="arc-ticks">
                      <span
                        className={`tick ${quem ? "is-chegada" : ""}`}
                        data-s={i.sessao}
                        style={{
                          ["--k" as string]: i.sessao - 1,
                          ["--c" as string]: quem?.[0].corAcento,
                        }}
                      >
                        {quem?.map((p, n) => (
                          <i
                            key={p.id}
                            style={{
                              ["--c" as string]: p.corAcento,
                              ["--n" as string]: n,
                            }}
                          />
                        ))}
                      </span>
                    </div>
                    <p className="interludio-nome">
                      {i.sessao}
                      <span className="interludio-sep"> · </span>
                      {i.nome}
                    </p>
                  </div>
                );
              })}
            </Fragment>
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
          <p className="guess-note">
            Um palpite feito a partir das pontas soltas. Só o mestre sabe o
            tamanho do fio.
          </p>
        </div>
      </div>
    </section>
  );
}
