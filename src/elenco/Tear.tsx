import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mediaFor } from '../landing/media';
import { sound } from '../lib/audio';
import type { TempoEvento, SiteIndex } from '../lib/content-types';
import { destino, inicialDe, nomeCurto, temPagina, todos, type Figurante } from './dados';
import { atravessar } from './passagem';

export interface Encontro {
  ev: TempoEvento;
  texto: string;
  com: Figurante[];
}
interface Fio {
  chave: string;
  no: number;
  id: string;
  cor: string;
}
interface Ponto {
  x: number;
  y: number;
}
type Foco = { fios: string[]; no?: number; id?: string } | null;

const curva = (a: Ponto, b: Ponto, desvio = 0) => {
  const meio = (b.x - a.x) * 0.5;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}C${(a.x + meio).toFixed(1)} ${(a.y + desvio).toFixed(1)} ${(b.x - meio).toFixed(1)} ${(b.y + desvio).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
};

/**
 * A linha de vida de um NPC: cada encontro é um nó, e de cada nó sai um fio, na cor de quem estava lá, até o rosto da pessoa.
 * Passar o mouse num fio (ou num rosto, ou num encontro) puxa a corda: ela vibra e toca. Quem morreu tem a linha cortada no último nó.
 */
export function Tear({ encontros, index, morto }: { encontros: Encontro[]; index: SiteIndex | null; morto: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);
  const nos = useRef<(HTMLElement | null)[]>([]);
  const faces = useRef(new Map<string, HTMLElement>());
  const cordas = useRef(new Map<string, SVGPathElement>());
  const [geo, setGeo] = useState<{ nos: Ponto[]; rostos: Record<string, Ponto>; w: number; h: number } | null>(null);
  const [foco, setFoco] = useState<Foco>(null);

  const { gente, fios } = useMemo(() => {
    const onde = new Map<string, { f: Figurante; nos: number[] }>();
    encontros.forEach((e, i) =>
      e.com.forEach((f) => {
        const x = onde.get(f.id) ?? { f, nos: [] };
        x.nos.push(i);
        onde.set(f.id, x);
      }),
    );
    // cada rosto fica na altura média dos seus encontros: menos fios se cruzam
    const media = (x: { nos: number[] }) => x.nos.reduce((s, n) => s + n, 0) / x.nos.length;
    const lista = [...onde.values()].sort((a, b) => media(a) - media(b));
    return {
      gente: lista.map((x) => x.f),
      fios: lista.flatMap((x) => x.nos.map((no): Fio => ({ chave: `${no}-${x.f.id}`, no, id: x.f.id, cor: x.f.acento ?? 'var(--bone-dim)' }))),
    };
  }, [encontros]);

  useLayoutEffect(() => {
    const el = caixa.current!;
    const medir = () => {
      const c = el.getBoundingClientRect();
      const rostos: Record<string, Ponto> = {};
      for (const [id, r] of faces.current) {
        const b = r.getBoundingClientRect();
        rostos[id] = { x: b.left - c.left, y: b.top - c.top + b.height / 2 };
      }
      setGeo({
        w: c.width,
        h: c.height,
        nos: encontros.map((_, i) => {
          const b = nos.current[i]!.getBoundingClientRect();
          return { x: b.left - c.left + b.width / 2, y: b.top - c.top + b.height / 2 };
        }),
        rostos,
      });
    };
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(el);
    // a fonte muda a altura das linhas sem mudar a da caixa
    document.fonts.ready.then(medir);
    return () => olho.disconnect();
  }, [encontros]);

  // as cordas puxadas vibram num laço só, que para quando a última assenta
  const vivas = useRef(new Map<string, number>());
  const raf = useRef(0);
  const geoAtual = useRef(geo);
  geoAtual.current = geo;
  const vibrar = useCallback(() => {
    const g = geoAtual.current;
    const agora = performance.now();
    for (const [chave, t0] of vivas.current) {
      const fio = fios.find((f) => f.chave === chave);
      const el = cordas.current.get(chave);
      const t = (agora - t0) / 1000;
      const fim = t > 1.1;
      if (fio && el && g) el.setAttribute('d', curva(g.nos[fio.no], g.rostos[fio.id], fim ? 0 : 13 * Math.exp(-4.2 * t) * Math.sin(t * 52)));
      if (fim) vivas.current.delete(chave);
    }
    raf.current = vivas.current.size ? requestAnimationFrame(vibrar) : 0;
  }, [fios]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // de um fio ao vizinho o mouse passa por um vão: sem a espera, tudo acenderia e apagaria no caminho
  const espera = useRef(0);
  useEffect(() => () => clearTimeout(espera.current), []);
  const puxar = (alvo: NonNullable<Foco>) => {
    clearTimeout(espera.current);
    setFoco(alvo);
    const forca = 1 / Math.sqrt(Math.max(1, alvo.fios.length));
    const ids = new Set(alvo.fios.map((c) => fios.find((f) => f.chave === c)!.id));
    ids.forEach((id) => sound.corda(todos.findIndex((x) => x.id === id), forca));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    alvo.fios.forEach((c) => vivas.current.set(c, performance.now()));
    if (!raf.current) raf.current = requestAnimationFrame(vibrar);
  };
  const soltar = () => {
    clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setFoco(null), 110);
  };
  const doNo = (no: number) => ({ no, fios: fios.filter((f) => f.no === no).map((f) => f.chave) });
  const doRosto = (id: string) => ({ id, fios: fios.filter((f) => f.id === id).map((f) => f.chave) });
  const noAceso = (i: number) => !foco || foco.no === i || (foco.no === undefined && fios.some((f) => f.no === i && foco.fios.includes(f.chave)));
  const rostoAceso = (id: string) => !foco || foco.id === id || fios.some((f) => f.id === id && foco.fios.includes(f.chave));

  const topo = geo?.nos[0];
  const base = geo?.nos[geo.nos.length - 1];

  return (
    <div className={`tr${foco ? ' tem-foco' : ''}`} ref={caixa}>
      {geo && topo && base && (
        <svg className="tr-fios" width={geo.w} height={geo.h} aria-hidden>
          <defs>
            <linearGradient id="tr-vida" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={topo.y - 70} y2={morto ? base.y : geo.h + 40}>
              <stop offset="0" stopColor="var(--bone)" stopOpacity="0" />
              <stop offset="0.14" stopColor="var(--bone)" stopOpacity="0.5" />
              <stop offset={morto ? 1 : 0.86} stopColor="var(--bone)" stopOpacity="0.5" />
              <stop offset="1" stopColor="var(--bone)" stopOpacity={morto ? 0.5 : 0} />
            </linearGradient>
          </defs>
          <rect className="tr-vida" x={topo.x - 0.5} y={topo.y - 70} width={1} height={(morto ? base.y : geo.h + 40) - topo.y + 70} fill="url(#tr-vida)" />
          {fios.map((f) => {
            const d = geo.rostos[f.id] && curva(geo.nos[f.no], geo.rostos[f.id]);
            return d ? (
              <g key={f.chave}>
                <path
                  ref={(el) => {
                    if (el) cordas.current.set(f.chave, el);
                    else cordas.current.delete(f.chave);
                  }}
                  className={`tr-fio${foco?.fios.includes(f.chave) ? ' is-on' : ''}`}
                  d={d}
                  pathLength={1}
                  style={{ stroke: f.cor, '--n': f.no } as CSSProperties}
                />
                <path className="tr-toque" d={d} onPointerEnter={(e) => e.pointerType === 'mouse' && puxar({ fios: [f.chave] })} onPointerLeave={soltar} />
              </g>
            ) : null;
          })}
        </svg>
      )}

      <ol className="tr-nos">
        {encontros.map(({ ev, texto, com }, i) => (
          <li key={ev.id} className={`${noAceso(i) ? '' : 'is-off'}${morto && i === encontros.length - 1 ? ' is-morte' : ''}`} style={{ '--n': i } as CSSProperties}>
            <Link
              to={`/linha-do-tempo#${ev.id}`}
              onPointerEnter={(e) => e.pointerType === 'mouse' && puxar(doNo(i))}
              onPointerLeave={soltar}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && puxar(doNo(i))}
              onBlur={soltar}
            >
              <small>{ev.sessoes ? `Sessão ${ev.sessoes[1]}` : 'Antes da mesa'}</small>
              <strong>{ev.titulo}</strong>
              <span>{texto}</span>
              {com.length > 0 && <span className="sr-only">Com {com.map((f) => f.nome).join(', ')}.</span>}
            </Link>
            <i
              aria-hidden
              ref={(el) => {
                nos.current[i] = el;
              }}
            />
          </li>
        ))}
      </ol>

      <ul className="tr-rostos" aria-label="Quem estava lá">
        {gente.map((f) => (
          <li key={f.id} className={rostoAceso(f.id) ? '' : 'is-off'}>
            <Rosto
              f={f}
              index={index}
              guarda={(el) => {
                if (el) faces.current.set(f.id, el);
                else faces.current.delete(f.id);
              }}
              onEntra={() => puxar(doRosto(f.id))}
              onSai={soltar}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rosto pequeno em moldura inclinada, com o nome ao lado. Leva à página da pessoa. */
export function Rosto({
  f,
  index,
  guarda,
  onEntra,
  onSai,
}: {
  f: Figurante;
  index: SiteIndex | null;
  guarda?: (el: HTMLElement | null) => void;
  onEntra?: () => void;
  onSai?: () => void;
}) {
  const navigate = useNavigate();
  const arte = useRef<HTMLSpanElement>(null);
  const para = destino(f);
  const antiga = f.busto ? null : mediaFor(index, f.imagem ?? '');
  const clicar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!para || !temPagina(f) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    atravessar(navigate, para, arte.current);
  };
  const miolo = (
    <>
      <span className={`tr-moldura${f.mesclar ? ' is-mesclada' : ''}`} ref={guarda}>
        <span ref={arte}>
          {f.busto ? (
            <img className="is-busto" src={f.busto} alt="" decoding="async" draggable={false} />
          ) : antiga ? (
            <img src={antiga.src} alt="" decoding="async" draggable={false} style={{ objectPosition: f.foco }} />
          ) : (
            <b>{inicialDe(f)}</b>
          )}
        </span>
      </span>
      <span className="tr-nome">{nomeCurto(f)}</span>
    </>
  );
  const props = {
    className: `tr-rosto st-${f.status}`,
    style: { '--pc': f.cor ?? 'var(--ink-3)', '--pa': f.acento ?? 'var(--bone)' } as CSSProperties,
    onPointerEnter: (e: { pointerType: string }) => e.pointerType === 'mouse' && onEntra?.(),
    onPointerLeave: onSai,
  };
  return para ? (
    <Link to={para} aria-label={f.nome} onClick={clicar} onFocus={(e) => e.currentTarget.matches(':focus-visible') && onEntra?.()} onBlur={onSai} {...props}>
      {miolo}
    </Link>
  ) : (
    <span {...props}>{miolo}</span>
  );
}
