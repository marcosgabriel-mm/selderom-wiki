import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';
import { loadIndex } from '../landing/media';
import { sound } from '../lib/audio';
import type { SiteIndex } from '../lib/content-types';
import { extenso, maiuscula } from '../lib/extenso';
import { useSpoiler } from '../lib/spoiler';
import { Carta } from './Carta';
import { grupos, noCorte, todos, type Figurante } from './dados';
import { Topo } from './Topo';
import './elenco.css';

const LUGAR = 'selderom:elenco';

/** Setas andam pela grade como numa tela de seleção: vizinha mais próxima naquela direção. */
function andar(e: KeyboardEvent<HTMLElement>) {
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const atual = (e.target as HTMLElement).closest<HTMLElement>('a.ct');
  if (!dir || !atual) return;
  const a = atual.getBoundingClientRect();
  let melhor: HTMLElement | null = null;
  let menor = Infinity;
  for (const c of e.currentTarget.querySelectorAll<HTMLElement>('a.ct')) {
    if (c === atual) continue;
    const b = c.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const frente = dx * dir[0] + dy * dir[1];
    const lado = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
    if (frente < 20 || (dir[0] !== 0 && lado > a.height / 2)) continue;
    const custo = frente + lado * 2;
    if (custo < menor) {
      menor = custo;
      melhor = c;
    }
  }
  if (!melhor) return;
  e.preventDefault();
  melhor.focus({ preventScroll: true });
  melhor.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export default function ElencoPage() {
  const corte = useSpoiler((s) => s.cutoff);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [busca, setBusca] = useSearchParams();
  const chegada = useNavigationType();
  const luz = useRef<HTMLDivElement>(null);
  const soleira = useRef<HTMLDivElement>(null);
  const [presa, setPresa] = useState(false);

  const visiveis = useMemo(() => todos.map((f) => noCorte(f, corte)).filter((f): f is Figurante => !!f), [corte]);
  const secoes = useMemo(
    () => grupos.map((g) => ({ g, gente: visiveis.filter((f) => f.grupo === g.id) })).filter((s) => s.gente.length > 0),
    [visiveis],
  );
  const pedido = busca.get('grupo');
  const filtro = secoes.some((s) => s.g.id === pedido) ? pedido : null;
  const mostradas = filtro ? secoes.filter((s) => s.g.id === filtro) : secoes;

  useEffect(() => {
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = 'Personagens · Selderom';
  }, []);

  // os filtros só ganham fundo quando grudam no alto e as cartas passam por baixo
  useEffect(() => {
    const olho = new IntersectionObserver(([e]) => setPresa(!e.isIntersecting && e.boundingClientRect.top < 0));
    olho.observe(soleira.current!);
    return () => olho.disconnect();
  }, []);

  // quem volta de uma página cai na carta de onde saiu; quem chega de fora começa do alto
  useLayoutEffect(() => {
    scrollTo(0, chegada === 'POP' ? Number(sessionStorage.getItem(LUGAR) ?? 0) : 0);
    let relogio = 0;
    const rolou = () => {
      clearTimeout(relogio);
      relogio = window.setTimeout(() => sessionStorage.setItem(LUGAR, String(Math.round(scrollY))), 120);
    };
    addEventListener('scroll', rolou, { passive: true });
    return () => {
      clearTimeout(relogio);
      removeEventListener('scroll', rolou);
    };
    // só na entrada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a cor de quem está sob o mouse toma o fundo. Direto no elemento: a grade não renderiza de novo
  const acender = useCallback((f: Figurante | null) => {
    const el = luz.current;
    if (!el) return;
    if (f?.cor) el.style.setProperty('--luz', f.cor);
    el.classList.toggle('is-acesa', !!f?.cor);
  }, []);

  const filtrar = (id: string | null) => {
    setBusca(id ? { grupo: id } : {}, { replace: true, preventScrollReset: true });
    sound.chime(0.3);
  };

  let ordem = 0;
  return (
    <div className="el-page">
      <div className="el-luz" ref={luz} aria-hidden />
      <div className="grain" aria-hidden />
      <Topo />

      <main>
        <div className="el-cabeca">
          <h1>
            Personagens <small>{visiveis.length}</small>
          </h1>
          <p className="el-sub">{maiuscula(extenso(visiveis.filter((f) => f.grupo === 'mesa').length))} sentaram à mesa. Os outros cruzaram o caminho deles, e nem todos saíram andando.</p>
        </div>

        <div ref={soleira} aria-hidden />
        <div className={`el-filtros${presa ? ' is-presa' : ''}`} role="group" aria-label="Filtrar por grupo">
          <button type="button" aria-pressed={!filtro} onClick={() => filtrar(null)}>
            Todos
          </button>
          {secoes.map(({ g, gente }) => (
            <button key={g.id} type="button" aria-pressed={filtro === g.id} onClick={() => filtrar(g.id)}>
              {g.nome} <small>{gente.length}</small>
            </button>
          ))}
        </div>

        <div onKeyDown={andar}>
          {mostradas.map(({ g, gente }) => (
            <section key={g.id} className={`el-grupo is-${g.id}`} aria-labelledby={`g-${g.id}`}>
              <header>
                <h2 id={`g-${g.id}`}>{g.nome}</h2>
                <p>{g.texto}</p>
              </header>
              <ul className="el-grade">
                {gente.map((f) => (
                  <li key={f.id}>
                    <Carta f={f} index={index} ordem={ordem++} onFoco={acender} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
