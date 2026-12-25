import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { assado, CAIXA, folgaCamada } from '../../lib/assado';
import { music } from '../../lib/audio';
import type { SiteIndex } from '../../lib/content-types';
import { personagens, type Personagem } from '../data';
import { mediaFor, noteIdFromPath } from '../media';
import { live } from '../store';

/** telas de scroll da saída: o último retrato e o texto se apagam, fica só a cor */
const SAIDA = 0.6;

function suave(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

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
  const retratos = useRef<HTMLElement[]>([]);
  const textos = useRef<HTMLElement[]>([]);
  const [active, setActive] = useState(-1);
  const [inView, setInView] = useState(false);

  // parallax pelo mouse: a figura anda mais que o arco (profundidade)
  // e a noite: passada a seção, a tela do último jogador encolhe até o traço da sessão em que ele chegou
  useEffect(() => {
    const el = section.current!;
    retratos.current = Array.from(el.querySelectorAll<HTMLElement>('.jog-portrait'));
    textos.current = Array.from(el.querySelectorAll<HTMLElement>('.jog-copy'));
    const ultimo = personagens[n - 1];
    let raf = 0;
    let mAntes = 0;
    let prog: HTMLElement | null = null;
    let alvo: HTMLElement | null = null;
    let nt: HTMLElement | null = null;
    const loop = () => {
      // o parallax só muda variáveis do retrato ativo: na seção inteira, cada quadro recalculava o estilo dos dez
      const ativo = retratos.current[live.player.index];
      if (ativo && !live.reducedMotion && live.player.visible) {
        ativo.style.setProperty('--mx', live.mouse.x.toFixed(3));
        ativo.style.setProperty('--my', live.mouse.y.toFixed(3));
      }
      prog ??= document.getElementById('progresso');
      nt ??= prog?.querySelector<HTMLElement>('.progresso-noite') ?? null;
      alvo ??= prog?.querySelector<HTMLElement>(`.tick[data-s="${ultimo.primeiraSessao}"]`) ?? null;
      if (nt) {
        const vh = innerHeight;
        const d = vh - el.getBoundingClientRect().bottom; // scroll depois que o palco se soltou
        if (d <= 0 || d > vh * 3 || !prog) {
          nt.style.opacity = '0';
          el.classList.toggle('is-entregue', d > 0);
        } else {
          el.classList.add('is-entregue');
          const pr = prog.getBoundingClientRect();
          // posição do traço sem o transform da animação de entrada (offset* ignora transform)
          const base = (alvo?.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? pr;
          const tx = alvo ? base.left + alvo.offsetLeft : innerWidth / 2;
          const ty = alvo ? base.top + alvo.offsetTop : pr.top + vh * 0.4;
          const tw = alvo ? Math.max(2, alvo.offsetWidth) : 2;
          const th = alvo ? Math.max(2, alvo.offsetHeight) : 2;
          // termina quando o traço está a 62% da altura da tela
          const fim = Math.max(1, ty - pr.top + vh * 0.38);
          const m = Math.min(1, d / fim);
          const e = m < 0.5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) / 2;
          // encolhe como câmera recuando (escala exponencial) e anda junto até o traço
          const w = innerWidth * Math.pow(tw / innerWidth, e);
          const h = vh * Math.pow(th / vh, e);
          const fx = (innerWidth - w) / Math.max(1, innerWidth - tw);
          const fy = (vh - h) / Math.max(1, vh - th);
          nt.style.opacity = m >= 1 ? '0' : '1';
          nt.style.transform = `translate(${(tx * fx).toFixed(2)}px, ${(ty * fy).toFixed(2)}px) scale(${(w / innerWidth).toFixed(5)}, ${(h / vh).toFixed(5)})`;
          nt.style.setProperty('--acento', Math.pow(e, 3).toFixed(3));
          if (mAntes < 0.08 && m >= 0.08) music.fios();
          mAntes = m;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const el = section.current!;
    // o scroll da seção = um trecho por jogador + a saída (os fios)
    const fase = (s: ScrollTrigger) => {
      const total = Math.max(1, s.end - s.start);
      const jogo = Math.max(1, total - SAIDA * innerHeight);
      const passo = s.progress * total;
      return {
        pos: Math.min(1, passo / jogo) * n,
        saida: gsap.utils.clamp(0, 1, (passo - jogo) / (SAIDA * innerHeight)),
      };
    };
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => {
        const { pos, saida } = fase(s);
        el.style.setProperty('--escoa', suave(0, 0.8, saida).toFixed(4));
        const i = Math.min(n - 1, Math.floor(pos));
        const local = gsap.utils.clamp(0, 1, pos - i);
        live.player.index = i;
        live.player.progress = local;
        // só o retrato e o texto do jogador atual guardam o progresso (o estilo dos outros não se recalcula)
        retratos.current[i]?.style.setProperty('--local', local.toFixed(4));
        textos.current[i]?.style.setProperty('--local', local.toFixed(4));
        setActive((prev) => {
          if (prev !== i) music.player(personagens[i].id);
          return i;
        });
      },
      onToggle: (s) => {
        live.player.visible = s.isActive ? 1 : 0;
        if (s.isActive) {
          music.scene('jogadores');
          music.player(personagens[Math.max(0, Math.min(n - 1, Math.floor(fase(s).pos)))].id);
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
      style={{ height: `${n * 110 + SAIDA * 100}vh`, ['--pc' as string]: cur.cor, ['--pa' as string]: cur.corAcento }}
    >
      <div className="jog-stage">
        <div className="jog-bg" />
        {personagens.map((p, i) => (
          <PlayerPortrait
            key={p.id}
            p={p}
            side={i % 2 === 0 ? 'left' : 'right'}
            state={stateOf(i, active)}
            index={index}
          />
        ))}
        <div className="jog-escoa" aria-hidden />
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

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
/** a imagem assada tem folga em volta da caixa do recorte, para a sombra */
const NA_CAIXA = {
  left: pct(-CAIXA.lado / CAIXA.largura),
  top: pct(-CAIXA.topo / CAIXA.altura),
  width: pct(1 + (2 * CAIXA.lado) / CAIXA.largura),
  height: pct(1 + (CAIXA.topo + CAIXA.base) / CAIXA.altura),
};
const naCamada = (folga: number) => ({ width: pct(1 + 2 * folga), margin: pct(-folga) });

function stateOf(i: number, active: number): 'on' | 'past' | 'next' {
  return i === active ? 'on' : i < active ? 'past' : 'next';
}

/** memo: a troca de jogador só muda o estado de dois retratos; os outros oito não precisam renderizar de novo */
const PlayerPortrait = memo(function PlayerPortrait({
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
      style={{ ['--pc' as string]: p.cor, ['--pa' as string]: p.corAcento, ['--escala' as string]: p.escala ?? 1 }}
    >
      <div className={`arch ${p.recorte || media?.alpha ? 'has-cutout' : ''} ${p.esfumar ? 'is-esfumado' : ''}`}>
        {p.recorte || media?.alpha ? (
          <div className="peca">
            {p.recorte ? (
              <img className="assado" src={assado(p.id)} alt={p.nome} draggable={false} style={NA_CAIXA} />
            ) : (
              <img src={media!.src} alt={p.nome} draggable={false} />
            )}
          </div>
        ) : media ? (
          <img
            src={media.src}
            alt={p.nome}
            draggable={false}
            style={p.mesclar ? { mixBlendMode: p.mesclar } : undefined}
          />
        ) : (
          <div className="arch-empty" />
        )}
        {p.camadas?.map((c, i) => (
          <div
            key={c.src}
            className="peca is-camada"
            aria-hidden
            style={{
              left: `${c.x}%`,
              top: `${c.y}%`,
              width: `${c.largura}%`,
              ['--prof' as string]: c.prof,
              ['--giro' as string]: `${c.giro ?? 0}deg`,
              ['--vx' as string]: `${c.voo?.[0] ?? 0}vw`,
              ['--vy' as string]: `${c.voo?.[1] ?? 0}vh`,
            }}
          >
            <img className="assado" src={assado(p.id, `camada${i}`)} alt="" draggable={false} style={naCamada(folgaCamada(c, p.status))} />
          </div>
        ))}
        {p.status !== 'ativo' && <div className="memory-veil" />}
      </div>
    </figure>
  );
});

const PlayerCopy = memo(function PlayerCopy({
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
      {/* recém-chegado ainda sem nota no vault: sem ficha para ler */}
      {p.nota && (
        <Link className="jog-link" to={`/wiki/${noteIdFromPath(p.nota)}`} tabIndex={state === 'on' ? 0 : -1}>
          Ler a ficha <span aria-hidden>→</span>
        </Link>
      )}
    </article>
  );
});
