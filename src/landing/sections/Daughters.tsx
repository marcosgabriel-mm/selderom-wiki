import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { SiteIndex } from '../../lib/content-types';
import { music } from '../../lib/audio';
import { antagonistas, personagens, type Filha } from '../data';
import { mediaFor, noteIdFromPath } from '../media';
import { live } from '../store';
import { Dissolve } from './Dissolve';

const SOLFEJO = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
const EXTENSO = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];

/** título do fundo do mergulho, contado dos dados: "Nove nomes. Cinco ainda respondem." */
function chamada() {
  const n = personagens.length;
  const vivos = personagens.filter((p) => p.status === 'ativo').length;
  const num = (x: number) => EXTENSO[x] ?? String(x);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (vivos === n) return `${cap(num(n))} nomes. Todos ainda respondem.`;
  if (vivos === 1) return `${cap(num(n))} nomes. Só um ainda responde.`;
  return `${cap(num(n))} nomes. ${cap(num(vivos))} ainda respondem.`;
}

/** telas de scroll do mergulho no espelho d'água, no fim da seção (ponte para os jogadores) */
const MERGULHO = 1.8;

const suave = (a: number, b: number, x: number) => {
  const t = gsap.utils.clamp(0, 1, (x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Posições do retrato de família (x em % da largura, fileira de trás/frente).
 * Sete filhas: quatro na frente e três atrás, nos vãos. A ordem de entrada
 * preenche do centro para as pontas.
 */
const SLOTS: { x: number; row: 'front' | 'back' }[] = [
  { x: 38, row: 'front' },
  { x: 62, row: 'front' },
  { x: 50, row: 'back' },
  { x: 26, row: 'back' },
  { x: 74, row: 'back' },
  { x: 14, row: 'front' },
  { x: 86, row: 'front' },
];

/** As Filhas do Maestro: a cada scroll uma entra no retrato, até a família ficar completa. */
export function Daughters({ index }: { index: SiteIndex | null }) {
  const filhas = antagonistas.filhas;
  const n = filhas.length;
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(-1);
  const [local, setLocal] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = section.current!;
    const retrato = n + 1.4;
    let antes = 0;
    // cada valor vai só em quem o usa: posto na seção, o estilo das sete Filhas era recalculado a cada quadro
    const mundo = el.querySelector<HTMLElement>('.filhas-mundo')!;
    const agua = el.querySelector<HTMLElement>('.mergulho')!;
    const titulo = el.querySelector<HTMLElement>('.mergulho-titulo')!;
    const textos = Array.from(mundo.querySelectorAll<HTMLElement>(':scope > .filhas-head, :scope > .filha-caption, :scope > .portrait-note, :scope > .staff'));
    let reflexo = -1;
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => {
        // em telas: primeiro o retrato, depois o mergulho
        const x = s.progress * (retrato + MERGULHO);
        const m = gsap.utils.clamp(0, 1, (x - retrato) / MERGULHO);
        // estado por frame vai direto no CSS (sem re-render)
        // os textos saem antes de a câmera descer (senão sobem por cima do menu do topo)
        const somem = (1 - suave(0, 0.08, m)).toFixed(4);
        for (const t of textos) t.style.setProperty('--textos', somem);
        const desce = suave(0.06, 0.6, m);
        mundo.style.transform = desce ? `translateY(calc(var(--subida) * ${(-desce).toFixed(4)})) scale(${(1 + desce * 0.16).toFixed(4)})` : '';
        agua.style.setProperty('--desce', desce.toFixed(4));
        agua.style.setProperty('--fundo', suave(0.1, 0.85, m).toFixed(4));
        const chega = suave(0.55, 0.85, m).toFixed(4);
        agua.style.setProperty('--titulo', chega);
        titulo.style.setProperty('--titulo', chega);
        // o reflexo clareia em degraus: cada mudança manda refazer a ondulação (filtro SVG) das sete
        const degrau = Math.round(desce * 5) / 5;
        if (degrau !== reflexo) mundo.style.setProperty('--reflexo', String((reflexo = degrau)));
        if (antes < 0.4 && m >= 0.4) music.mergulho();
        else if (antes >= 0.4 && m < 0.4) music.mergulho(true);
        antes = m;

        const pos = Math.min(x, retrato) - 1;
        const i = Math.min(n - 1, Math.floor(pos));
        setLocal(gsap.utils.clamp(0, 1, pos - i));
        setActive((prev) => {
          if (prev !== i) music.daughters(i, filhas);
          return i;
        });
      },
      onToggle: (s) => {
        if (s.isActive) music.scene('filhas');
      },
    });
    return () => st.kill();
  }, [n, filhas]);

  const complete = active === n - 1 && local > 0.35;
  const known = filhas.filter((f) => f.revelado).length;
  const focus = active < 0 ? -1 : hover !== null && hover <= active ? hover : active;
  const focused = focus >= 0 ? filhas[focus] : null;
  // no celular o retrato corre para deixar a filha em foco no meio da tela
  const focoX = complete || focus < 0 ? 50 : (SLOTS[focus] ?? SLOTS[focus % SLOTS.length]).x;

  return (
    <section
      id="filhas"
      className={`filhas ${complete ? 'is-complete' : ''}`}
      ref={section}
      style={{
        height: `${(n + 2.4 + MERGULHO) * 100}vh`,
        ['--pc' as string]: personagens[0]?.cor ?? '#050506',
      }}
    >
      <div className="filhas-stage">
        <Petalas on={active >= 0} camada="back" />

        {/* o mundo do retrato: sobe e cresce quando a câmera desce para a água */}
        <div className="filhas-mundo">
          <header className={`filhas-head ${active < 0 ? 'is-intro' : ''}`}>
            <p className="eyebrow">Antagonistas</p>
            <h2>{antagonistas.titulo}</h2>
            <p className="filhas-sub">{antagonistas.subtitulo}</p>
          </header>

          <div
            className="portrait-frame"
            aria-label="Retrato das Filhas do Maestro"
            style={{ ['--foco' as string]: String(focoX) }}
          >
            <div className="portrait-light" />
            <div className="portrait-water" aria-hidden />
            {filhas.map((f, i) => (
              <Figure
                key={f.id}
                filha={f}
                order={i}
                slot={SLOTS[i] ?? SLOTS[i % SLOTS.length]}
                shown={i <= active}
                current={i === active}
                dissolve={i === active ? local * 0.42 : i < active ? 0.42 : 0}
                index={index}
                onHover={(on) => setHover(on ? i : null)}
              />
            ))}
            <div className="portrait-flash" />
          </div>

          <div className={`filha-caption ${focused ? 'is-on' : ''}`} aria-live="polite">
            {focused && (
              <>
                <span className="filha-num">
                  {String(focus + 1).padStart(2, '0')} / {String(n).padStart(2, '0')} · {SOLFEJO[focus] ?? ''}
                </span>
                <h3 className={focused.revelado ? '' : 'is-unknown'}>
                  {focused.revelado && focused.nome ? focused.nome : '???'}
                </h3>
                <p>
                  {focused.morto && <span className="filha-dead">Silenciada</span>}
                  {focused.revelado ? focused.epigrafe : 'Ainda não entrou na música.'}
                </p>
              </>
            )}
          </div>

          <p className={`portrait-note ${complete ? 'is-on' : ''}`}>
            Retrato incompleto · {known} de {n} identificadas
          </p>

          <Staff filhas={filhas} active={active} />
        </div>

        <Mergulho />

        <header className="mergulho-titulo" aria-hidden>
          <p className="eyebrow">Jogadores</p>
          <h2>{chamada()}</h2>
        </header>

        <Petalas on={active >= 0} camada="front" />
        <AguaFiltro />
      </div>
    </section>
  );
}

function Figure({
  filha,
  order,
  slot,
  shown,
  current,
  dissolve,
  index,
  onHover,
}: {
  filha: Filha;
  order: number;
  slot: { x: number; row: 'front' | 'back' };
  shown: boolean;
  current: boolean;
  dissolve: number;
  index: SiteIndex | null;
  onHover: (on: boolean) => void;
}) {
  const media = mediaFor(index, filha.imagem);
  const src = filha.recorte ?? media?.src ?? null;
  const cutout = Boolean(filha.recorte || media?.alpha);
  const kind = !filha.revelado ? 'unknown' : filha.morto ? 'dead' : 'known';
  const href = filha.revelado && filha.nota ? `/wiki/${noteIdFromPath(filha.nota)}` : undefined;
  const brilho = filha.brilho ? (
    <img className="figure-brilho" src={filha.brilho} alt="" aria-hidden draggable={false} />
  ) : null;

  const body =
    kind === 'dead' && src ? (
      <Dissolve src={src} progress={dissolve} active={current} />
    ) : src ? (
      <>
        <img src={src} alt={filha.revelado ? filha.nome : 'Filha desconhecida'} draggable={false} />
        {brilho}
      </>
    ) : (
      <Silhouette variant={order} />
    );

  // reflexo na água: a morta continua inteira ali, a água ainda lembra dela
  const reflex =
    cutout && src ? (
      <div className="figure-reflex" aria-hidden>
        <img src={src} alt="" draggable={false} />
        {brilho}
      </div>
    ) : null;

  const cls = [
    'figure',
    `row-${slot.row}`,
    cutout ? 'is-cutout' : '',
    src ? '' : 'is-vazio',
    `kind-${kind}`,
    shown ? 'is-shown' : '',
    current ? 'is-current' : '',
  ].join(' ');

  // --spread (CSS) afasta as figuras do centro no celular
  const style = {
    left: `calc(50% + ${slot.x - 50}% * var(--spread, 1))`,
    ['--d' as string]: `${(order % 4) * 0.04}s`,
  };
  const inner = (
    <>
      {reflex}
      <div className="figure-body">{body}</div>
      <span className="figure-tag">{filha.revelado && filha.nome ? filha.nome : '???'}</span>
    </>
  );

  return href ? (
    <a
      className={cls}
      style={style}
      href={href}
      tabIndex={shown ? 0 : -1}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      {inner}
    </a>
  ) : (
    <div className={cls} style={style} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}>
      {inner}
    </div>
  );
}

/**
 * Pétalas cor de sangue caindo devagar pelo retrato. Duas camadas: atrás das figuras
 * e na frente, maiores e desfocadas. Só CSS (transform), nada por frame em JS.
 */
function Petalas({ on, camada }: { on: boolean; camada: 'back' | 'front' }) {
  const petalas = useMemo(() => {
    const total = live.tier === 'high' ? 18 : 10;
    const n = camada === 'front' ? Math.round(total * 0.35) : total;
    let seed = camada === 'front' ? 11 : 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: n }, () => ({
      '--x': `${rnd() * 100}%`,
      '--dx': `${(rnd() - 0.35) * 28}vw`,
      '--dur': `${13 + rnd() * 11}s`,
      '--delay': `${-rnd() * 24}s`,
      '--size': `${(camada === 'front' ? 11 : 5) + rnd() * 7}px`,
      '--spin': `${(rnd() > 0.5 ? 1 : -1) * (200 + rnd() * 420)}deg`,
      '--flip': `${1.4 + rnd() * 2.2}s`,
    })) as CSSProperties[];
  }, [camada]);
  return (
    <div className={`petalas is-${camada} ${on ? 'is-on' : ''}`} aria-hidden>
      {petalas.map((style, i) => (
        <span key={i} className="petala" style={style}>
          <i />
        </span>
      ))}
    </div>
  );
}

/**
 * Passagem para os jogadores: a superfície atravessa a tela, a água assume a cor do
 * primeiro jogador (o mesmo fundo da seção dele, para a emenda não aparecer), com
 * raios de luz vindos de cima e bolhas subindo.
 */
function Mergulho() {
  const bolhas = useMemo(() => {
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: live.tier === 'high' ? 16 : 9 }, () => ({
      '--x': `${4 + rnd() * 92}%`,
      '--size': `${3 + rnd() * 9}px`,
      '--dur': `${5 + rnd() * 6}s`,
      '--delay': `${-rnd() * 10}s`,
      '--sway': `${(rnd() - 0.5) * 6}vw`,
    })) as CSSProperties[];
  }, []);
  return (
    <div className="mergulho" aria-hidden>
      <div className="mergulho-agua" />
      <div className="mergulho-raios" />
      <div className="mergulho-bolhas">
        {bolhas.map((style, i) => (
          <span key={i} style={style} />
        ))}
      </div>
      <div className="mergulho-superficie" />
    </div>
  );
}

/** ondulação do reflexo (turbulência parada; quem se mexe é a luz da água) */
function AguaFiltro() {
  return (
    <svg className="agua-defs" width="0" height="0" aria-hidden>
      <filter id="filhas-agua" x="-5%" y="0" width="110%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.004 0.07" numOctaves="2" seed="4" result="ruido" />
        <feDisplacementMap in="SourceGraphic" in2="ruido" scale="16" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

function Staff({ filhas, active }: { filhas: Filha[]; active: number }) {
  const W = 1000;
  const gap = 14;
  const top = 30;
  return (
    <svg className="staff" viewBox={`0 0 ${W} 120`} preserveAspectRatio="none" aria-hidden>
      {[0, 1, 2, 3, 4].map((l) => (
        <line key={l} x1="0" x2={W} y1={top + l * gap} y2={top + l * gap} />
      ))}
      {filhas.map((f, i) => {
        const x = 120 + (i * (W - 240)) / (filhas.length - 1);
        const y = top + 4 * gap + 7 - i * (gap / 2);
        const cls = [
          'note',
          i === active ? 'is-active' : '',
          i <= active ? 'is-played' : '',
          f.revelado ? 'is-known' : 'is-unknown',
          f.morto ? 'is-dead' : '',
        ].join(' ');
        return (
          <g key={f.id} className={cls} transform={`translate(${x} ${y})`}>
            {y > top + 4 * gap && <line className="ledger" x1="-14" x2="14" y1="0" y2="0" />}
            <ellipse rx="9" ry="6.2" transform="rotate(-20)" />
            {f.morto && <line className="strike" x1="-13" y1="9" x2="13" y2="-9" />}
            <text y={top + 4 * gap + 44 - y} textAnchor="middle">
              {SOLFEJO[i] ?? ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Silhuetas femininas (três desenhos) para filhas sem imagem. */
const SIL_PATHS = [
  // cabelo longo
  'M150 34c-32 0-52 26-52 62 0 30 4 58-4 96-4 20 8 32 24 36-30 10-54 30-62 66L40 420h220l-16-126c-8-36-32-56-62-66 16-4 28-16 24-36-8-38-4-66-4-96 0-36-20-62-52-62z',
  // coque alto e ombros largos
  'M150 20c-14 0-24 9-24 20 0 6 3 11 7 15-15 8-25 25-25 47 0 26 14 46 34 52v20c-24 4-44 12-60 26-26 22-34 58-38 110l-4 110h220l-4-110c-4-52-12-88-38-110-16-14-36-22-60-26v-20c20-6 34-26 34-52 0-22-10-39-25-47 4-4 7-9 7-15 0-11-10-20-24-20z',
  // véu
  'M150 26c-40 0-64 36-64 80 0 40 6 74-14 112-20 38-26 110-32 202h220c-6-92-12-164-32-202-20-38-14-72-14-112 0-44-24-80-64-80z',
];

function Silhouette({ variant }: { variant: number }) {
  const d = SIL_PATHS[variant % SIL_PATHS.length];
  const flip = variant % 2 ? -1 : 1;
  return (
    <svg viewBox="0 0 300 420" className="silhouette" style={{ transform: `scaleX(${flip})` }} aria-hidden>
      <path d={d} className="sil-fill" />
      <path d={d} className="sil-rim" />
    </svg>
  );
}
