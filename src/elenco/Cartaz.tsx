import { useRef, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { noteIdFromPath } from '../lib/slug';
import { allowed } from '../lib/spoiler';
import { STATUS, inicialDe, type Figurante } from './dados';
import { useProfundidade } from './profundidade';
import type { FichaVilao } from './viloes';

/** Quebra o nome em duas linhas quando ele é comprido, sem deixar "O" ou "Um" sozinho, e devolve o tamanho que cabe. */
function compor(nome: string) {
  const palavras = nome.split(' ');
  let linhas = [nome];
  if (nome.length > 10)
    for (let i = 1; i < palavras.length; i++) {
      const par = [palavras.slice(0, i).join(' '), palavras.slice(i).join(' ')];
      if (par[0].length > 2 && Math.max(...par.map((l) => l.length)) < Math.max(...linhas.map((l) => l.length))) linhas = par;
    }
  const maior = Math.max(...linhas.map((l) => l.length));
  return { linhas, vw: Math.min(11, 41 / (maior * 0.47)), cel: Math.min(21, 86 / (maior * 0.47)) };
}

/** O topo de um vilão: parede de papel, a figura em tinta (ou a inicial, se ainda não há retrato) e um sinal que é só dele. */
export function Cartaz({ v, f, corte }: { v: FichaVilao; f: Figurante; corte: number | null }) {
  const caixa = useRef<HTMLElement>(null);
  const nome = compor(f.nome);
  const situacao = f.rotulo || STATUS[f.status];
  useProfundidade(caixa);

  return (
    <section className={`vl-cartaz de-${v.id}`} ref={caixa}>
      <div className="vl-sinal" data-prof={-14} aria-hidden>
        {SINAIS[v.id]?.(corte)}
      </div>
      {v.arte ? (
        <div className="vl-arte" data-prof={16} style={{ '--h': `${v.arte.altura}vh`, '--x': `${v.arte.x}vw` } as CSSProperties}>
          <img src={v.arte.src} alt={v.arte.alt} draggable={false} />
          {v.arte.brilho && <img className="vl-brilho" src={v.arte.brilho} alt="" draggable={false} />}
        </div>
      ) : (
        <div className="vl-letra" role="img" aria-label={`${f.nome}, ainda sem retrato`}>
          {[40, 26].map((k) => (
            <span key={k} className="is-eco" data-prof={k}>
              {inicialDe(f)}
            </span>
          ))}
          <span data-prof={10}>{inicialDe(f)}</span>
        </div>
      )}
      <div className="vl-frente" data-prof={-26} aria-hidden>
        {FRENTES[v.id]?.()}
      </div>
      <header>
        <p className="vl-funcao">
          {f.papel}
          {situacao && <span>{situacao}</span>}
        </p>
        <h1 style={{ '--t': `${nome.vw.toFixed(2)}vw`, '--tc': `${nome.cel.toFixed(2)}vw` } as CSSProperties} aria-label={f.nome}>
          {nome.linhas.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </h1>
        <p className="vl-abertura">{v.abertura}</p>
        {f.nota && (
          <Link className="np-link" to={`/wiki/${noteIdFromPath(f.nota)}`}>
            Ler a ficha <span aria-hidden>→</span>
          </Link>
        )}
      </header>
    </section>
  );
}

// ---------------- o sinal de cada um: fica atrás da figura e se move devagar ----------------
/** espiral que converge para um ponto: o último desenho do caderno de Struude */
const ESPIRAL = Array.from({ length: 361 }, (_, i) => {
  const a = (i / 360) * Math.PI * 2 * 6.5;
  const r = 480 * Math.pow(i / 360, 1.35);
  return `${i ? 'L' : 'M'}${(500 + Math.cos(a) * r).toFixed(1)} ${(500 + Math.sin(a) * r).toFixed(1)}`;
}).join('');
const CORVO = 'M0 6C9-3 17-4 24 5C31-5 40-5 50 3C40 2 33 5 27 12L24 10L21 12C15 6 8 4 0 6Z';
const CORVOS = [
  [56, 20, 1.5, 0],
  [63, 12, 0.9, -7],
  [88, 26, 1.1, -13],
  [48, 34, 0.7, -4],
  [94, 11, 0.8, -19],
];
/** altura de cada nota na pauta, de Dó a Si, em meias linhas a partir da de baixo */
const NOTAS = [-2, -1, 0, 1, 2, 3, 4];
/** o número da filha de Mordaem, escrito pela parede toda; o canto do texto e o do menu ficam limpos */
const PAREDE = Array.from({ length: 63 }, (_, i) => [(i % 9) * 11.5 + (((i / 9) | 0) % 2) * 5 + ((i * 7) % 5) - 3, 9 + ((i / 9) | 0) * 12.5 + ((i * 11) % 7)]).filter(([x, y]) => x > 45 || y < 31);
const onda = (x: number) => Math.sin(x / 210) * 34 - x * 0.05;

const SINAIS: Record<string, (corte: number | null) => ReactNode> = {
  struude: () => (
    <svg className="vl-espiral" viewBox="0 0 1000 1000">
      <path d={ESPIRAL} />
      <circle cx="500" cy="500" r="7" />
    </svg>
  ),
  // sete notas numa pauta: Dó caiu, Ré soou, as outras ainda estão vazias
  maestro: (corte) => (
    <svg className="vl-pauta" viewBox="0 0 1440 520" preserveAspectRatio="none">
      {[0, 1, 2, 3, 4].map((l) => (
        <path key={l} d={Array.from({ length: 49 }, (_, i) => `${i ? 'L' : 'M'}${i * 30} ${(330 - l * 34 + onda(i * 30)).toFixed(1)}`).join('')} />
      ))}
      {NOTAS.map((n, i) => {
        const x = 96 + i * 82;
        const caiu = i === 0 && allowed(18, corte);
        const y = 330 - n * 17 + onda(x) + (caiu ? 40 : 0);
        return (
          <g key={n} className={caiu ? 'is-caida' : i === 1 && allowed(71, corte) ? 'is-soou' : ''} transform={`translate(${x} ${y.toFixed(1)}) rotate(${caiu ? 64 : -18})`}>
            <ellipse rx="21" ry="14" />
            <path d="M19-4L46-104" />
          </g>
        );
      })}
    </svg>
  ),
  resonance: () => [0, 1, 2, 3].map((i) => <i key={i} className="vl-onda" style={{ '--i': i } as CSSProperties} />),
  eris: () => [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className="vl-fumo" style={{ '--i': i } as CSSProperties} />),
  mordaem: () => (
    <div className="vl-parede">
      {PAREDE.map(([x, y], i) => (
        <b key={i} style={{ left: `${x}%`, top: `${y}%`, fontSize: `calc(var(--u) * ${4 + ((i * 7) % 6) * 1.6})`, rotate: `${((i * 13) % 23) - 11}deg`, opacity: 0.14 + ((i * 5) % 7) * 0.06 }}>
          033
        </b>
      ))}
    </div>
  ),
};

// ---------------- o que passa na frente da figura ----------------
const FRENTES: Record<string, () => ReactNode> = {
  struude: () =>
    CORVOS.map(([x, y, s, d], i) => (
      <svg key={i} className="vl-corvo" viewBox="0 -4 50 18" style={{ left: `${x}%`, top: `${y}%`, width: `${s * 5.2}vw`, '--d': `${d}s` } as CSSProperties}>
        <path d={CORVO} />
      </svg>
    )),
  oros: () =>
    [0, 1].map((i) => (
      <svg key={i} className="vl-sabre" viewBox="0 0 1000 100">
        <path d="M150 50C420 44 740 32 1000 0C780 62 440 76 150 68Z" />
        <path d="M0 52L138 48V28H156V92H138V70L0 74Z" />
        <path d="M147 90C110 118 30 116 6 72" />
      </svg>
    )),
  // o que custou o anel: duas pérolas e uma moeda de prata
  kromo: () => (
    <>
      {[
        { x: -19, y: -25, s: 10, d: 0 },
        { x: -12, y: -11, s: 7, d: -3 },
      ].map((p) => (
        <svg key={p.x} className="vl-prata" viewBox="-52 -52 104 104" style={lugar(p)}>
          <circle r="50" fill="#e9e4d9" strokeWidth="2" />
          <path d="M46 10A48 48 0 0 1-20 45A58 58 0 0 0 46 10Z" fill="#8b867d" stroke="none" />
          <ellipse cx="-17" cy="-20" rx="13" ry="8" transform="rotate(-40)" fill="#fff" stroke="none" />
        </svg>
      ))}
      <svg className="vl-prata" viewBox="-52 -52 104 104" style={lugar({ x: 10, y: 4, s: 21, d: -5 })}>
        <circle r="50" fill="#c9c6bf" strokeWidth="1.5" />
        <circle r="46" fill="none" strokeWidth="5" strokeDasharray="1.2 2.2" />
        <circle r="39" fill="#dedbd3" strokeWidth="1" />
        <path d="M34 19A39 39 0 0 1-31 23A50 50 0 0 0 34 19Z" fill="#8f8b84" stroke="none" />
      </svg>
    </>
  ),
};

/** posição a partir do centro da figura, na unidade dos sinais */
function lugar({ x, y, s, d }: { x: number; y: number; s: number; d: number }) {
  return { left: `calc(var(--cx) + var(--u) * ${x})`, top: `calc(var(--cy) + var(--u) * ${y})`, '--s': s, '--d': `${d}s` } as CSSProperties;
}
