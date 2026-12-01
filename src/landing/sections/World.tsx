import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import mapaJson from '../../../content/mapa.json';
import { loadGraph, type LaidGraph, type LaidNode } from '../../graph/layout';
import { music } from '../../lib/audio';
import type { SiteIndex } from '../../lib/content-types';
import { mediaFor, noteIdFromPath } from '../media';
import { live } from '../store';
import { Registros } from './Finale';

const GraphTeaser = lazy(() => import('../../graph/GraphTeaser'));

const world = mapaJson.mapas[0];
/** a rede usa as mesmas proporções do pergaminho (4:3) */
const RW = 1000;
const RH = 750;

function clamp01(x: number) {
  return Math.min(1, Math.max(0, x));
}
function suave(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Onde cada lugar do mapa pousa no grafo: quem tem nota no vault pousa na própria nota
 * (Serentia, Sorvine); os outros, em notas espalhadas pelo grafo inteiro (sempre a mais longe
 * das já escolhidas), para a rede do mapa se abrir na forma do grafo em vez de se espremer.
 * `fixo[i]` marca quem tem destino certo (os outros podem trocar entre si para não cruzar).
 */
function escolherAncoras(g: LaidGraph) {
  const usados = new Set<string>();
  const ids = world.pinos.map(() => '');
  const fixo = world.pinos.map(() => false);
  world.pinos.forEach((p, i) => {
    const id = 'nota' in p && p.nota ? noteIdFromPath(p.nota) : '';
    if (id && g.byId.has(id) && !usados.has(id)) {
      ids[i] = id;
      fixo[i] = true;
      usados.add(id);
    }
  });
  // só a parte do grafo que fica na tela: o núcleo (centro dos mais ligados) e até 65% da distância
  let w = 0;
  const c = { x: 0, y: 0, z: 0 };
  for (const n of g.nodes) {
    const k = n.degree * n.degree;
    w += k;
    c.x += n.x * k;
    c.y += n.y * k;
    c.z += n.z * k;
  }
  if (w) ((c.x /= w), (c.y /= w), (c.z /= w));
  const raio = (n: LaidNode) => Math.hypot(n.x - c.x, n.y - c.y, n.z - c.z);
  const raios = g.nodes.map(raio).sort((a, b) => a - b);
  const limite = raios[Math.floor(raios.length * 0.65)] ?? Infinity;
  const candidatos = g.nodes.filter((n) => !usados.has(n.id) && n.degree >= 2 && raio(n) <= limite);
  const escolhidos = g.nodes.filter((n) => usados.has(n.id));
  if (!escolhidos.length && candidatos.length) escolhidos.push(candidatos.sort((a, b) => b.degree - a.degree)[0]);
  const longe = (n: LaidNode) => Math.min(...escolhidos.map((e) => Math.hypot(n.x - e.x, n.y - e.y, n.z - e.z)));
  ids.forEach((id, i) => {
    if (id) return;
    let melhor: LaidNode | null = null;
    let d = -1;
    for (const n of candidatos) {
      if (usados.has(n.id)) continue;
      const dn = longe(n);
      if (dn > d) {
        d = dn;
        melhor = n;
      }
    }
    if (!melhor) return;
    ids[i] = melhor.id;
    usados.add(melhor.id);
    escolhidos.push(melhor);
  });
  return { ids, fixo, pos: new Float32Array(ids.length * 2).fill(NaN) };
}

/** troca os destinos livres para que a ordem em volta do centro seja a mesma (os voos não se cruzam) */
function atribuir(de: { x: number; y: number }[], para: { x: number; y: number }[], fixo: boolean[]) {
  const alvo = de.map((_, i) => i);
  const livres = de.map((_, i) => i).filter((i) => !fixo[i] && Number.isFinite(para[i].x));
  if (livres.length < 2) return alvo;
  const centro = (pts: { x: number; y: number }[]) => ({
    x: livres.reduce((s, i) => s + pts[i].x, 0) / livres.length,
    y: livres.reduce((s, i) => s + pts[i].y, 0) / livres.length,
  });
  const cd = centro(de);
  const cp = centro(para);
  const porAngulo = (pts: { x: number; y: number }[], c: { x: number; y: number }) =>
    [...livres].sort((a, b) => Math.atan2(pts[a].y - c.y, pts[a].x - c.x) - Math.atan2(pts[b].y - c.y, pts[b].x - c.x));
  const origem = porAngulo(de, cd);
  const destino = porAngulo(para, cp);
  origem.forEach((i, n) => (alvo[i] = destino[n]));
  return alvo;
}

/**
 * Mapa e registros num palco só, preso enquanto o scroll conta a passagem:
 * o pergaminho chega de pé e se deita na mesa (--abre); o papel apaga e os lugares se ligam
 * por fios (--liga); a mesa cai e os pontos levantam voo, puxando os fios, até pousarem nos
 * nós do grafo (--solta, camada .mundo-voo); dali o resto das notas cresce sessão a sessão
 * (--grafo); por fim entra o texto dos registros (--fim).
 */
export function World({ index }: { index: SiteIndex | null }) {
  const media = mediaFor(index, world.imagem);
  const section = useRef<HTMLElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const voo = useRef<SVGSVGElement>(null);
  const cresce = useRef(0);
  const crescimento = useMemo(() => () => cresce.current, []);
  const [ancoras, setAncoras] = useState<ReturnType<typeof escolherAncoras> | null>(null);

  useEffect(() => {
    let vivo = true;
    loadGraph().then((g) => vivo && setAncoras(escolherAncoras(g)));
    return () => {
      vivo = false;
    };
  }, []);

  // cada lugar se liga aos dois mais próximos; os fios nascem de Serentia para fora
  const rede = useMemo(() => {
    const pts = world.pinos.map((p) => ({ x: p.x * RW, y: p.y * RH }));
    const vistos = new Set<string>();
    const fios: { a: number; b: number }[] = [];
    pts.forEach((p, i) => {
      pts
        .map((q, j) => ({ j, d: Math.hypot(q.x - p.x, q.y - p.y) }))
        .filter((o) => o.j !== i)
        .sort((u, v) => u.d - v.d)
        .slice(0, 2)
        .forEach(({ j }) => {
          const k = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (vistos.has(k)) return;
          vistos.add(k);
          fios.push({ a: i, b: j });
        });
    });
    const o = pts[0];
    const dist = (f: { a: number; b: number }) =>
      Math.min(Math.hypot(pts[f.a].x - o.x, pts[f.a].y - o.y), Math.hypot(pts[f.b].x - o.x, pts[f.b].y - o.y));
    fios.sort((u, v) => dist(u) - dist(v));
    return { pts, fios };
  }, []);

  useEffect(() => {
    let raf = 0;
    const antes = { abre: -1, liga: -1, solta: -1, grafo: -1, fim: -1, voo: -1 };
    let alvo: number[] | null = null;
    let pinos: SVGCircleElement[] = [];
    let pontos: SVGCircleElement[] = [];
    let linhas: SVGLineElement[] = [];
    const xy = world.pinos.map(() => ({ x: 0, y: 0, e: 0 }));
    const loop = () => {
      const el = plane.current;
      if (el && !live.reducedMotion) {
        el.style.setProperty('--mx', live.mouse.x.toFixed(3));
        el.style.setProperty('--my', live.mouse.y.toFixed(3));
      }
      const sec = section.current;
      const tr = trilho.current;
      const pc = palco.current;
      const sv = voo.current;
      if (sec && tr && pc && sv) {
        const vh = innerHeight;
        const r = tr.getBoundingClientRect();
        if (r.top < vh * 1.2 && r.bottom > -vh * 0.2) {
          const preso = Math.max(1, r.height - vh);
          const entra = clamp01((vh - r.top) / vh);
          const fase = clamp01(-r.top / preso);
          const v = {
            abre: fase > 0 ? 0.4 + 0.6 * suave(0, 0.14, fase) : 0.4 * entra,
            liga: suave(0.16, 0.34, fase),
            solta: suave(0.4, 0.56, fase),
            grafo: suave(0.55, 0.61, fase),
            fim: suave(0.88, 0.96, fase),
            voo: clamp01((fase - 0.4) / 0.18),
          };
          cresce.current = clamp01((fase - 0.61) / 0.29);
          for (const k of ['abre', 'liga', 'solta', 'grafo', 'fim'] as const) {
            if (v[k] !== antes[k]) sec.style.setProperty(`--${k}`, v[k].toFixed(4));
          }
          pc.classList.toggle('is-voando', v.voo > 0);
          pc.classList.toggle('is-grafo', v.grafo > 0.6);
          pc.classList.toggle('is-fim', v.fim > 0.6);

          // o voo: cada ponto sai de onde está no mapa e pousa no seu nó do grafo
          const tela = ancoras && v.voo > 0 && fase < 0.63;
          sv.style.opacity = tela ? String(1 - suave(0.57, 0.62, fase)) : '0';
          if (tela && ancoras) {
            if (!pinos.length) pinos = [...pc.querySelectorAll<SVGCircleElement>('.mundo-rede circle')];
            if (!pontos.length) pontos = [...sv.querySelectorAll<SVGCircleElement>('circle')];
            if (!linhas.length) linhas = [...sv.querySelectorAll<SVGLineElement>('line')];
            const pr = pc.getBoundingClientRect();
            const cv = pc.querySelector('.mundo-grafo canvas')?.getBoundingClientRect();
            const de = pinos.map((c) => {
              const b = c.getBoundingClientRect();
              return { x: b.left + b.width / 2 - pr.left, y: b.top + b.height / 2 - pr.top };
            });
            const para = ancoras.ids.map((_, k) => ({
              x: cv ? cv.left - pr.left + ancoras.pos[k * 2] : NaN,
              y: cv ? cv.top - pr.top + ancoras.pos[k * 2 + 1] : NaN,
            }));
            alvo ??= atribuir(de, para, ancoras.fixo);
            de.forEach((p, i) => {
              const q = para[alvo![i]];
              const t = easeInOut(clamp01((v.voo - (i / de.length) * 0.3) / 0.7));
              const ok = Number.isFinite(q.x) && Number.isFinite(q.y);
              const tx = ok ? q.x : p.x;
              const ty = ok ? q.y : p.y - vh * 0.3;
              // sobe em arco: sai da mesa para cima antes de pousar
              xy[i].x = p.x + (tx - p.x) * t;
              xy[i].y = p.y + (ty - p.y) * t - Math.sin(Math.PI * t) * vh * 0.1;
              xy[i].e = t;
              pontos[i]?.setAttribute('cx', xy[i].x.toFixed(1));
              pontos[i]?.setAttribute('cy', xy[i].y.toFixed(1));
            });
            rede.fios.forEach((f, k) => {
              const l = linhas[k];
              if (!l) return;
              l.setAttribute('x1', xy[f.a].x.toFixed(1));
              l.setAttribute('y1', xy[f.a].y.toFixed(1));
              l.setAttribute('x2', xy[f.b].x.toFixed(1));
              l.setAttribute('y2', xy[f.b].y.toFixed(1));
              l.style.opacity = (0.55 * (1 - 0.8 * Math.max(xy[f.a].e, xy[f.b].e))).toFixed(3);
            });
          } else if (v.voo <= 0) {
            alvo = null; // na volta, recalcula os destinos (o grafo terá girado)
          }

          if (antes.abre >= 0) {
            if (antes.abre < 0.25 && v.abre >= 0.25) music.papel();
            if (antes.liga < 0.15 && v.liga >= 0.15) music.constelacao();
            if (antes.voo < 0.05 && v.voo >= 0.05) music.fios();
            if (antes.grafo < 0.5 && v.grafo >= 0.5) music.chime(1);
          }
          Object.assign(antes, v);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ancoras, rede]);

  const total = world.pinos.length;

  return (
    <section id="mundo" className="mundo" ref={section}>
      <header className="sec-head">
        <p className="eyebrow">O mundo</p>
        <h2>O mapa termina onde a gente parou de andar.</h2>
      </header>
      <div className="mundo-trilho" ref={trilho}>
        <div className="mundo-palco" ref={palco}>
          <Link className="mundo-viewport" to="/mapa" aria-label="Abrir o mapa interativo">
            <div className="mundo-plane" ref={plane}>
              {media && <img src={media.src} alt="Mapa de Selderom" draggable={false} />}
              <svg className="mundo-rede" viewBox={`0 0 ${RW} ${RH}`} preserveAspectRatio="none" aria-hidden>
                {rede.fios.map((f, k) => (
                  <path
                    key={`${f.a}-${f.b}`}
                    d={`M ${rede.pts[f.a].x} ${rede.pts[f.a].y} L ${rede.pts[f.b].x} ${rede.pts[f.b].y}`}
                    pathLength={1}
                    style={{ ['--k' as string]: (k / rede.fios.length).toFixed(3) }}
                  />
                ))}
                {rede.pts.map((p, i) => (
                  <circle
                    key={world.pinos[i].id}
                    cx={p.x}
                    cy={p.y}
                    r={world.pinos[i].nome === '???' ? 7 : 5}
                    className={world.pinos[i].nome === '???' ? 'is-mystery' : ''}
                  />
                ))}
              </svg>
              {world.pinos.map((p, i) => (
                <span
                  key={p.id}
                  className={`pin ${'destaque' in p && p.destaque ? 'pin-big' : ''} ${p.nome === '???' ? 'pin-mystery' : ''}`}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, ['--k' as string]: (i / total).toFixed(3) }}
                >
                  <i />
                  <b>{p.nome}</b>
                </span>
              ))}
              <div className="mundo-fog" />
            </div>
            <span className="mundo-cta">Abrir o mapa</span>
          </Link>
          <div className="mundo-grafo">
            <Suspense fallback={null}>
              <GraphTeaser
                crescimento={crescimento}
                centrar
                distancia={innerWidth < 700 ? 330 : 225}
                ancoras={ancoras ?? undefined}
              />
            </Suspense>
          </div>
          {/* os pontos do mapa em voo até o grafo (posições escritas pelo laço acima) */}
          <svg className="mundo-voo" ref={voo} aria-hidden>
            {rede.fios.map((f) => (
              <line key={`${f.a}-${f.b}`} />
            ))}
            {world.pinos.map((p) => (
              <circle key={p.id} r={p.nome === '???' ? 6 : 4.5} className={p.nome === '???' ? 'is-mystery' : ''} />
            ))}
          </svg>
          <div className="mundo-registros">
            <Registros />
          </div>
        </div>
      </div>
    </section>
  );
}
