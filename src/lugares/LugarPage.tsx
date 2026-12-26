import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigationType, useParams } from 'react-router-dom';
import { cena as cenaDaLinha } from '../elenco/Costura';
import { figurante, noCorte, type Figurante } from '../elenco/dados';
import { Rosto } from '../elenco/Tear';
import { Topo } from '../elenco/Topo';
import { loadIndex } from '../landing/media';
import { sound } from '../lib/audio';
import type { SiteIndex, TempoEvento } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { allowed, useSpoiler } from '../lib/spoiler';
import { casas } from './casas';
import { lugares, type CenaLugar, type Lugar } from './dados';
import { cena } from './palco/estado';
import { Palco } from './palco/Palco';
import { QUARTO } from './palco/sala';
import { Portas } from './Portas';
import { useVolta, Volta } from './Volta';
import '../elenco/elenco.css';
import '../elenco/npc.css';
import './lugar.css';

/** quanto de rolagem cada cena ocupa, em alturas de tela */
const PASSO = 1.25;

export default function LugarPage() {
  const { id = '' } = useParams();
  const l = lugares.get(id);
  return l && casas[l.id] ? <Sala key={l.id} l={l} /> : <Navigate to="/mapa" replace />;
}

type CenaVista = Omit<CenaLugar, 'com'> & { ev: TempoEvento; com: Figurante[] };

/** O que houve numa das noites e quem estava lá. memo: na troca de cena só duas destas mudam. */
const Relato = memo(function Relato({ c, index, on }: { c: CenaVista; index: SiteIndex | null; on: boolean }) {
  return (
    <article className={`lg-cena${on ? ' is-on' : ''}`} inert={!on}>
      <p className="lg-onde">
        Sessão {c.ev.sessoes?.[1]}
        <span>{c.quando ?? c.ev.quando}</span>
      </p>
      <h2>{c.titulo}</h2>
      <p>{c.texto}</p>
      {c.falas && (
        // na sala elas estão escritas no ar; aqui, para quem lê com os ouvidos
        <ul className="sr-only">
          {c.falas.map((f) => (
            <li key={f.texto}>
              {f.quem}: {f.texto}
            </li>
          ))}
        </ul>
      )}
      {c.dica && <p className="lg-dica">{c.dica}</p>}
      {c.com.length > 0 && (
        <ul className="lg-rostos" aria-label="Quem estava lá">
          {c.com.map((f) => (
            <li key={f.id}>
              <Rosto f={f} index={index} />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
});

/** Entrar num lugar: a sala é uma só, e a rolagem passa pelas noites que ela viveu. */
function Sala({ l }: { l: Lugar }) {
  const corte = useSpoiler((s) => s.cutoff);
  const chegada = useNavigationType();
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [aberta, setAberta] = useState(false);
  const [ativa, setAtiva] = useState(0);
  const [fora, setFora] = useState(false);
  const palco = useRef<HTMLElement>(null);
  const base = `/lugares/${l.id}`;
  const casa = casas[l.id];
  const { lado, virado, pegou, virar, mao } = useVolta(aberta && !fora);

  const cenas = useMemo(
    () =>
      l.cenas.flatMap((c): CenaVista[] => {
        const ev = cenaDaLinha(c.evento, corte);
        if (!ev) return [];
        const com = c.com.flatMap((quem): Figurante[] => {
          const f = figurante(quem);
          const visto = f && noCorte(f, corte);
          return visto ? [visto] : [];
        });
        const texto = c.depois && allowed(c.depois.sessao, corte) ? `${c.texto} ${c.depois.texto}` : c.texto;
        return [{ ...c, ev, com, texto }];
      }),
    [l, corte],
  );
  const temFim = !l.fim.sessao || allowed(l.fim.sessao, corte);
  const nomes = useMemo(() => ['porta', ...cenas.map((c) => c.clima), ...(temFim ? [l.fim.clima] : [])], [cenas, l, temFim]);
  const climas = useMemo(() => nomes.map((n) => casa.climas[n]), [nomes, casa]);
  const total = climas.length;
  const noFim = temFim && ativa === total - 1;
  // a cena pode olhar para outra parede: é a partir dela que se conta o giro
  const [desvio, setDesvio] = useState(0);
  const deFrente = Math.round((climas[ativa]?.vira ?? 0) / QUARTO) + (noFim ? desvio : 0);

  useLayoutEffect(() => {
    if (chegada !== 'POP') scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cena.reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadIndex().then(setIndex);
    document.title = `${l.nome} · Selderom`;
    sound.scene('lugar');
    const mover = (e: PointerEvent) => {
      cena.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      cena.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
      cena.mouse.mexeu = true;
    };
    addEventListener('pointermove', mover, { passive: true });
    addEventListener('pointerdown', mover, { passive: true });
    return () => {
      removeEventListener('pointermove', mover);
      removeEventListener('pointerdown', mover);
      sound.lugar(null);
    };
  }, [l]);

  useEffect(() => {
    let atual = -1;
    const rolar = () => {
      // ao trocar de rota, a última rolagem chega com a sala já desmontada
      if (!palco.current) return;
      const topo = palco.current.offsetTop;
      cena.alvo = Math.max(0, Math.min(total - 1, (scrollY - topo) / (innerHeight * PASSO)));
      const i = Math.round(cena.alvo);
      if (i !== atual) setAtiva((atual = i));
      setFora(scrollY > topo + palco.current.offsetHeight + 40);
    };
    rolar();
    cena.em = cena.alvo;
    addEventListener('scroll', rolar, { passive: true });
    addEventListener('resize', rolar);
    return () => {
      removeEventListener('scroll', rolar);
      removeEventListener('resize', rolar);
    };
  }, [total]);

  useEffect(() => {
    if (aberta) sound.lugar(l.id, nomes[ativa] ?? 'porta');
  }, [ativa, aberta, nomes, l]);

  const aprontou = useCallback(() => {
    sound.porta();
    setAberta(true);
  }, []);
  const ir = (i: number) => scrollTo({ top: palco.current!.offsetTop + i * innerHeight * PASSO, behavior: cena.reduzido ? 'auto' : 'smooth' });

  return (
    <div className={`lg-page is-${l.id}`}>
      <Topo elenco />
      <main>
        <section className="lg-palco" ref={palco} style={{ height: `${(total - 1) * PASSO * 100 + 100}vh` }}>
          <div className={`lg-tela is-${nomes[ativa] ?? 'porta'}${virado ? ' is-virada' : ''}${pegou ? ' is-pega' : ''}`} {...mao}>
            <Palco base={base} casa={casa} climas={climas} aoAprontar={aprontou} parado={fora} />
            <div className="lg-sombra" aria-hidden />

            <Volta paredes={l.paredes} lado={(((lado + deFrente) % 4) + 4) % 4} virar={virar} />

            <header className={`lg-cena lg-capa${ativa === 0 && aberta && !virado ? ' is-on' : ''}`} inert={ativa !== 0 || virado}>
              <p className="lg-onde">{l.onde}</p>
              <h1>{l.nome}</h1>
              <p>
                {l.abertura} {l.aberturaDepois && allowed(l.aberturaDepois.sessao, corte) && l.aberturaDepois.texto}
              </p>
              {total > 1 && (
                <button type="button" className="lg-desce" onClick={() => ir(1)}>
                  Atravessar a porta
                  <svg width="12" height="26" viewBox="0 0 12 26" fill="none" stroke="currentColor" aria-hidden>
                    <path d="M6 0V24M1 18.5L6 24.5L11 18.5" />
                  </svg>
                </button>
              )}
            </header>

            {cenas.map((c, i) => (
              <Relato key={c.clima} c={c} index={index} on={ativa === i + 1 && !virado} />
            ))}

            {temFim && <casa.Fim c={l.fim} aqui={noFim} virado={virado} corte={corte} aoVirar={setDesvio} />}

            {total > 1 && (
              <nav className="lg-velas" aria-label="As noites deste lugar">
                {cenas.map((c, i) => (
                  <button
                    key={c.clima}
                    type="button"
                    className={`${ativa > i ? 'is-acesa' : ''}${ativa === i + 1 ? ' is-on' : ''}`}
                    style={{ '--n': i } as CSSProperties}
                    onClick={() => ir(i + 1)}
                    aria-label={`Sessão ${c.ev.sessoes?.[1]}: ${c.titulo}`}
                    aria-current={ativa === i + 1}
                  >
                    <span aria-hidden>S{String(c.ev.sessoes?.[1] ?? 0).padStart(3, '0')}</span>
                    <i aria-hidden>
                      <b />
                    </i>
                  </button>
                ))}
                {temFim && (
                  <button type="button" className={`is-fim${noFim ? ' is-on' : ''}`} onClick={() => ir(total - 1)} aria-label={l.fim.titulo} aria-current={noFim}>
                    <span aria-hidden>{l.fim.rotulo}</span>
                    <svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden>
                      {casa.icone}
                    </svg>
                  </button>
                )}
              </nav>
            )}
          </div>
        </section>

        <nav className="lg-saidas" aria-label="Sair daqui">
          <Link to={`/mapa?cidade=${l.mapa}`}>{l.saida ?? 'Voltar para a rua'}</Link>
          <Link to={`/wiki/${noteIdFromPath(l.nota)}`}>Ler a nota</Link>
          {cenas.length > 0 && <Link to={`/linha-do-tempo#${cenas[cenas.length - 1].evento}`}>Ver na linha do tempo</Link>}
        </nav>
      </main>
      <div className="grain" aria-hidden />
      <Portas aberta={aberta} nome={l.nome} selo={casa.selo} />
    </div>
  );
}
