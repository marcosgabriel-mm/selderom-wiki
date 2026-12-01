import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { music } from '../../lib/audio';
import type { SiteIndex } from '../../lib/content-types';
import { personagens, type Personagem } from '../data';
import { mediaFor, noteIdFromPath } from '../media';
import { live } from '../store';

const STATUS_LABEL: Record<Personagem['status'], string> = {
  ativo: '',
  ausente: 'Seguiu outro caminho',
  morto: 'Descansa',
};

/**
 * Jogadores: um por scroll, alternando esquerda/direita. O fundo assume a cor do
 * personagem; o efeito (WebGL) é escolhido por live.player.
 */
export function Players({ index }: { index: SiteIndex | null }) {
  const n = personagens.length;
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(-1);
  const [inView, setInView] = useState(false);

  // parallax pelo mouse: a figura anda mais que o arco (profundidade)
  useEffect(() => {
    const el = section.current!;
    let raf = 0;
    const loop = () => {
      if (!live.reducedMotion && live.player.visible) {
        el.style.setProperty('--mx', live.mouse.x.toFixed(3));
        el.style.setProperty('--my', live.mouse.y.toFixed(3));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const el = section.current!;
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => {
        const pos = s.progress * n;
        const i = Math.min(n - 1, Math.floor(pos));
        const local = gsap.utils.clamp(0, 1, pos - i);
        live.player.index = i;
        live.player.progress = local;
        el.style.setProperty('--local', local.toFixed(4));
        setActive((prev) => {
          if (prev !== i) music.player(personagens[i].id);
          return i;
        });
      },
      onToggle: (s) => {
        live.player.visible = s.isActive ? 1 : 0;
        if (s.isActive) {
          music.scene('jogadores');
          music.player(personagens[Math.max(0, Math.min(n - 1, Math.floor(s.progress * n)))].id);
        }
        setInView(s.isActive);
        if (!s.isActive) live.player.index = -1;
      },
    });
    return () => {
      st.kill();
      live.player.index = -1;
      live.player.visible = 0;
    };
  }, [n]);

  const cur = personagens[Math.max(0, active)];

  return (
    <section
      id="jogadores"
      className="jogadores"
      ref={section}
      style={{ height: `${n * 110}vh`, ['--pc' as string]: cur.cor, ['--pa' as string]: cur.corAcento }}
    >
      <div className="jog-stage">
        <div className="jog-bg" />
        {personagens.map((p, i) => (
          <PlayerPortrait key={p.id} p={p} side={i % 2 === 0 ? 'left' : 'right'} state={stateOf(i, active)} index={index} />
        ))}
      </div>
      {/* texto acima do canvas de efeitos */}
      <div className={`jog-copy-layer ${inView ? 'is-on' : ''}`}>
        {personagens.map((p, i) => (
          <PlayerCopy key={p.id} p={p} side={i % 2 === 0 ? 'left' : 'right'} state={stateOf(i, active)} order={i} />
        ))}
      </div>
    </section>
  );
}

function stateOf(i: number, active: number): 'on' | 'past' | 'next' {
  return i === active ? 'on' : i < active ? 'past' : 'next';
}

function PlayerPortrait({
  p,
  side,
  state,
  index,
}: {
  p: Personagem;
  side: 'left' | 'right';
  state: 'on' | 'past' | 'next';
  index: SiteIndex | null;
}) {
  const media = mediaFor(index, p.imagem);
  return (
    <figure
      className={`jog-portrait side-${side} st-${state} status-${p.status}`}
      style={{ ['--pc' as string]: p.cor, ['--pa' as string]: p.corAcento }}
    >
      <div className={`arch ${p.recorte || media?.alpha ? 'has-cutout' : ''}`}>
        {p.recorte || media?.alpha ? (
          <img src={p.recorte ?? media!.src} alt={p.nome} draggable={false} />
        ) : media ? (
          <img src={media.src} alt={p.nome} draggable={false} style={p.mesclar ? { mixBlendMode: p.mesclar } : undefined} />
        ) : (
          <div className="arch-empty" />
        )}
        {p.status !== 'ativo' && <div className="memory-veil" />}
      </div>
    </figure>
  );
}

function PlayerCopy({
  p,
  side,
  state,
  order,
}: {
  p: Personagem;
  side: 'left' | 'right';
  state: 'on' | 'past' | 'next';
  order: number;
}) {
  const label = p.rotulo || STATUS_LABEL[p.status];
  return (
    <article className={`jog-copy side-${side} st-${state} status-${p.status}`} aria-hidden={state !== 'on'}>
      <span className="jog-num">
        {String(order + 1).padStart(2, '0')} · desde a sessão {p.primeiraSessao}
      </span>
      {label && <span className="jog-status">{label}</span>}
      <h3>{p.nome}</h3>
      <p className="jog-desc">{p.descricao}</p>
      <dl className="jog-info">
        {Object.entries(p.info).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {p.frase && (
        <blockquote className="jog-quote">
          <p>“{p.frase}”</p>
          {p.fraseSessao && <cite>sessão {p.fraseSessao}</cite>}
        </blockquote>
      )}
      <Link className="jog-link" to={`/wiki/${noteIdFromPath(p.nota)}`} tabIndex={state === 'on' ? 0 : -1}>
        Ler a ficha <span aria-hidden>→</span>
      </Link>
    </article>
  );
}
