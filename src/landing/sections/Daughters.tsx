import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, useState } from 'react';
import type { SiteIndex } from '../../lib/content-types';
import { music } from '../../lib/audio';
import { antagonistas, type Filha } from '../data';
import { mediaFor, noteIdFromPath } from '../media';
import { Dissolve } from './Dissolve';

const SOLFEJO = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si', 'Dó'];

/**
 * Posições do retrato de família (x em % da largura, fileira de trás/frente).
 * A ordem de entrada preenche do centro para as pontas.
 */
const SLOTS: { x: number; row: 'front' | 'back' }[] = [
  { x: 40, row: 'front' },
  { x: 60, row: 'front' },
  { x: 43.5, row: 'back' },
  { x: 56.5, row: 'back' },
  { x: 20, row: 'front' },
  { x: 80, row: 'front' },
  { x: 30.5, row: 'back' },
  { x: 69.5, row: 'back' },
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
    const st = ScrollTrigger.create({
      trigger: section.current,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => {
        const pos = s.progress * (n + 1.4) - 1;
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

  return (
    <section
      id="filhas"
      className={`filhas ${complete ? 'is-complete' : ''}`}
      ref={section}
      style={{ height: `${(n + 2.4) * 100}vh` }}
    >
      <div className="filhas-stage">
        <header className={`filhas-head ${active < 0 ? 'is-intro' : ''}`}>
          <p className="eyebrow">Antagonistas</p>
          <h2>{antagonistas.titulo}</h2>
          <p className="filhas-sub">{antagonistas.subtitulo}</p>
        </header>

        <div className="portrait-frame" aria-label="Retrato das Filhas do Maestro">
          <div className="portrait-light" />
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
  const kind = !filha.revelado ? 'unknown' : filha.morto ? 'dead' : 'known';
  const href = filha.revelado && filha.nota ? `/wiki/${noteIdFromPath(filha.nota)}` : undefined;

  const body =
    kind === 'dead' && media ? (
      <Dissolve src={media.src} progress={dissolve} active={current} />
    ) : media ? (
      <img src={media.src} alt={filha.revelado ? filha.nome : 'Filha desconhecida'} draggable={false} />
    ) : (
      <Silhouette variant={order} />
    );

  const cls = [
    'figure',
    `row-${slot.row}`,
    media?.alpha ? 'is-cutout' : '',
    `kind-${kind}`,
    shown ? 'is-shown' : '',
    current ? 'is-current' : '',
  ].join(' ');

  // --spread (CSS) afasta as figuras do centro no celular
  const style = { left: `calc(50% + ${slot.x - 50}% * var(--spread, 1))`, ['--d' as string]: `${(order % 4) * 0.04}s` };
  const inner = (
    <>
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
