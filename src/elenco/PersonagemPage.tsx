import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigationType, useParams } from 'react-router-dom';
import linhaJson from '../../content/linha-do-tempo.json';
import { personagens, type Personagem } from '../landing/data';
import { loadIndex, mediaFor } from '../landing/media';
import { detectTier, live } from '../landing/store';
import { sound } from '../lib/audio';
import type { LinhaDoTempo, SiteIndex } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { allowed, useSpoiler } from '../lib/spoiler';
import { Carta } from './Carta';
import { STATUS, destino, fichas, figurante, noCorte, npcs, todos, type Ficha } from './dados';
import { Marcas } from './Marcas';
import { NpcPage } from './NpcPage';
import { avisarChegada } from './passagem';
import { Topo } from './Topo';
import { VilaoPage } from './VilaoPage';
import { viloes } from './viloes';
import './elenco.css';
import './personagem.css';

const Efeito = lazy(() => import('./Efeito'));
const eventos = new Map((linhaJson as unknown as LinhaDoTempo).eventos.filter((e) => e.publicado !== false).map((e) => [e.id, e]));

export default function PersonagemPage() {
  const { id = '' } = useParams();
  const ficha = fichas.get(id);
  const p = personagens.find((x) => x.id === id);
  const npc = npcs.get(id);
  if (id === 'elise') return <Navigate to="/personagens/sonata" replace />;
  const vilao = viloes.get(id);
  if (vilao) return <VilaoPage key={id} v={vilao} />;
  if (npc) return <NpcPage key={id} ficha={npc} />;
  if (!ficha || !p) return <Navigate to="/personagens" replace />;
  return <Pagina key={id} ficha={ficha} p={p} />;
}

function Pagina({ ficha, p }: { ficha: Ficha; p: Personagem }) {
  const corte = useSpoiler((s) => s.cutoff);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const chegada = useNavigationType();
  const palco = useRef<HTMLElement>(null);
  const figura = useRef<HTMLImageElement>(null);
  const peso = useRef(1);
  const [longe, setLonge] = useState(false);
  const [comEfeito, setComEfeito] = useState(false);
  // o efeito da água, das brasas etc. se concentra no lado do retrato: pares à esquerda, como na landing
  const lado = personagens.indexOf(p) % 2 === 0 ? 'esq' : 'dir';

  const f = figurante(p.id)!;
  const vista = noCorte(f, corte) ?? f;
  const rotulo = vista.rotulo || STATUS[vista.status];
  const marcas = ficha.marcas.filter((m) => allowed(m.sessao, corte));
  const passagens = useMemo(
    () =>
      ficha.passagens.flatMap((x) => {
        const ev = eventos.get(x.evento);
        if (!ev || !allowed(ev.revelado ?? ev.sessoes?.[1], corte)) return [];
        return [{ ev, nota: x.nota }];
      }),
    [ficha, corte],
  );
  const lacos = ficha.lacos.flatMap((l) => {
    const alguem = figurante(l.id);
    const visto = alguem && allowed(l.sessao, corte) ? noCorte(alguem, corte) : null;
    return visto ? [{ ...l, f: visto }] : [];
  });
  const mesa = todos.filter((x) => x.grupo === 'mesa' && noCorte(x, corte));
  const fundoFrase = mediaFor(index, ficha.fundoFrase ?? '');
  const comFrase = !!p.frase && allowed(p.fraseSessao, corte);

  useLayoutEffect(() => {
    if (chegada !== 'POP') scrollTo(0, 0);
    const img = figura.current;
    if (!img || img.complete) avisarChegada();
    else img.decode().then(avisarChegada, avisarChegada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadIndex().then(setIndex);
    sound.scene('jogadores');
    sound.player(p.id);
    document.title = `${p.nome} · Selderom`;
    // o WebGL espera a figura assentar: compilar shader durante a passagem engasga
    const t = window.setTimeout(() => setComEfeito(true), 900);
    return () => {
      clearTimeout(t);
      sound.player(null);
    };
  }, [p]);

  // mouse e rolagem: um só laço, parado quando o palco sai da tela; as variáveis moram na figura e no nome
  useEffect(() => {
    live.tier = detectTier();
    live.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = palco.current!;
    const alvos = Array.from(el.querySelectorAll<HTMLElement>('[data-prof]'));
    let x = 0;
    let y = 0;
    let raf = 0;
    const mover = (e: PointerEvent) => {
      live.mouse.px = e.clientX;
      live.mouse.py = e.clientY;
      live.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      live.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
      live.mouse.moved = true;
    };
    const laco = () => {
      x += (live.mouse.x - x) * 0.08;
      y += (live.mouse.y - y) * 0.08;
      const s = scrollY / innerHeight;
      peso.current = Math.max(0, 1 - s * 1.25);
      if (!live.reducedMotion) {
        for (const a of alvos) {
          const k = Number(a.dataset.prof);
          a.style.transform = `translate3d(${(x * 14 * k).toFixed(2)}px, ${(-y * 9 * k + s * Number(a.dataset.sobe ?? 0) * innerHeight).toFixed(2)}px, 0)`;
        }
      }
      raf = requestAnimationFrame(laco);
    };
    const olho = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      setLonge(!e.isIntersecting);
      if (e.isIntersecting) raf = requestAnimationFrame(laco);
    });
    olho.observe(el);
    addEventListener('pointermove', mover, { passive: true });
    return () => {
      olho.disconnect();
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', mover);
    };
  }, []);

  const estilo = {
    '--pc': p.cor,
    '--pa': p.corAcento,
    '--letras': ficha.nomeGrande.length,
    '--fig-h': ficha.figura.altura,
    '--fig-x': ficha.figura.x,
    '--fig-y': ficha.figura.y,
    '--cel-h': ficha.celular.altura,
    '--cel-x': ficha.celular.x,
    '--cel-y': ficha.celular.y,
  } as CSSProperties;

  return (
    <div className={`pp-page lado-${lado} st-${vista.status}`} style={estilo}>
      <div className="grain" aria-hidden />
      <Topo elenco />

      <main>
        <section className="pp-palco" ref={palco}>
          <div className="pp-fundo" aria-hidden />
          <div className="pp-nome" data-prof="-0.6" data-sobe="0.28" aria-hidden>
            <span>{ficha.nomeGrande}</span>
          </div>
          <div className={`pp-figura${p.esfumar ? ' is-esfumada' : ''}${ficha.topoCortado ? ' is-cortada' : ''}`} data-prof="1" data-sobe="0.1">
            <img ref={figura} src={p.recorte} alt={p.nome} draggable={false} />
          </div>
          {comEfeito && (
            <Suspense fallback={null}>
              <Efeito p={p} palco={peso} parado={longe} />
            </Suspense>
          )}
          <div className="pp-texto">
            <p className="pp-epiteto">{ficha.epiteto}</p>
            <h1>
              {p.nome}
            </h1>
            <p className="pp-abertura">{ficha.abertura}</p>
            <dl>
              {Object.entries(p.info).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div>
                <dt>Na mesa</dt>
                <dd>{rotulo || `Desde a sessão ${p.primeiraSessao}`}</dd>
              </div>
            </dl>
            {p.nota && (
              <Link className="pp-link" to={`/wiki/${noteIdFromPath(p.nota)}`}>
                Ler a ficha <span aria-hidden>→</span>
              </Link>
            )}
          </div>
        </section>

        <div className="pp-corpo">
          {marcas.length > 0 && p.recorte && <Marcas titulo={ficha.tituloMarcas} marcas={marcas} arte={p.recorte} pose={ficha.pose} />}

          {comFrase && (
            <section className="pp-fala" aria-label="Uma fala">
              {ficha.fundoFrase
                ? fundoFrase && <img src={fundoFrase.src} alt="" loading="lazy" draggable={false} />
                : <img className="is-sombra" src={p.recorte} alt="" loading="lazy" draggable={false} />}
              <blockquote>
                <p>“{p.frase}”</p>
                {p.fraseSessao && <cite>sessão {p.fraseSessao}</cite>}
              </blockquote>
            </section>
          )}

          {passagens.length > 0 && (
            <section className="pp-passagens" aria-labelledby="pp-pass-t">
              <h2 id="pp-pass-t">{ficha.tituloPassagens}</h2>
              <ol>
                {passagens.map(({ ev, nota }) => (
                  <li key={ev.id} className={ev.morte ? 'is-morte' : ''}>
                    <Link to={`/linha-do-tempo#${ev.id}`}>
                      <small>{ev.sessoes ? `Sessão ${ev.sessoes[1]}` : 'Antes da mesa'}</small>
                      <strong>{ev.titulo}</strong>
                      <span>{nota}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {lacos.length > 0 && (
            <section className="pp-lacos" aria-labelledby="pp-lacos-t">
              <h2 id="pp-lacos-t">{ficha.tituloLacos}</h2>
              <ul>
                {lacos.map((l, i) => (
                  <li key={l.id}>
                    <Carta f={l.f} index={index} ordem={20 + i} />
                    <p>{l.texto}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav className="pp-mesa" aria-label="Outros jogadores">
            <Link to="/personagens" className="btn btn-ghost">
              Todos os personagens
            </Link>
            <ul>
              {mesa.map((x) => {
                const para = destino(x);
                const rosto = <img src={x.busto} alt="" loading="lazy" draggable={false} />;
                return (
                  <li key={x.id} style={{ '--pc': x.cor, '--pa': x.acento } as CSSProperties}>
                    {para && x.id !== p.id ? (
                      <Link to={para} aria-label={x.nome} title={x.nome}>
                        {rosto}
                      </Link>
                    ) : (
                      <span className={x.id === p.id ? 'is-aqui' : ''} title={x.nome} aria-current={x.id === p.id ? 'page' : undefined}>
                        {rosto}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </main>
    </div>
  );
}
