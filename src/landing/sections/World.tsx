import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import mapaJson from '../../../content/mapa.json';
import { loadGraph, type LaidGraph, type LaidNode } from '../../graph/layout';
import { music } from '../../lib/audio';
import type { SiteIndex } from '../../lib/content-types';
import type { PassoPapiro } from '../../map/Papiro';
import { mediaFor, noteIdFromPath } from '../media';
import { Registros } from './Finale';

const GraphTeaser = lazy(() => import('../../graph/GraphTeaser'));
const Papiro = lazy(() => import('../../map/Papiro'));

const world = {
  ...mapaJson.mapas[0],
  imagem: mapaJson.mapas[0].imagem ?? '',
  pinos: mapaJson.mapas[0].pinos.map((p) => ({ ...p, misterio: 'misterio' in p && p.misterio === true })),
};
/** proporções do pergaminho (4:3), só para medir quem é vizinho de quem */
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
 * o papiro chega enrolado e se abre (--abre); a terra sobe do papel e os lugares acendem (--ergue);
 * a luz apaga e os lugares se ligam por fios (--liga); a mesa cai e os pontos levantam voo, puxando
 * os fios, até pousarem nos nós do grafo (--solta); dali o resto das notas cresce sessão a sessão
 * (--grafo); por fim entra o texto dos registros (--fim).
 * O papiro é WebGL (map/Papiro.tsx) e publica em `tela` onde cada lugar está; nomes e rede são DOM por cima.
 */
export function World({ index }: { index: SiteIndex | null }) {
  const media = mediaFor(index, world.imagem);
  const section = useRef<HTMLElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const rede2d = useRef<SVGSVGElement>(null);
  const passo = useRef<PassoPapiro>({ abre: 0, ergue: 0, liga: 0, solta: 0 });
  const lerPasso = useMemo(() => () => passo.current, []);
  const tela = useMemo(() => new Float32Array(world.pinos.length * 2).fill(NaN), []);
  /** quem desenha agora: o papiro até os pontos pousarem, o grafo dali em diante (os dois só no voo) */
  const [vez, setVez] = useState({ perto: false, papiro: false, grafo: false });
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
    return { fios };
  }, []);

  // o mapa é pesado para montar: começa cinco telas antes, para estar pronto sem pressa quando a seção chega
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setVez((v) => ({ ...v, perto: true })), io.disconnect()), { rootMargin: '500% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const antes = { abre: -1, ergue: -1, liga: -1, solta: -1, grafo: -1, fim: -1, voo: -1 };
    let alvo: number[] | null = null;
    let quem = '';
    let tinhaMapa = true;
    const pc = palco.current;
    const sv = rede2d.current;
    const sec = section.current;
    const tr = trilho.current;
    if (!pc || !sv || !sec || !tr) return;
    const nomes = [...pc.querySelectorAll<HTMLElement>('.pin')];
    const pontos = [...sv.querySelectorAll<SVGCircleElement>('circle')];
    const linhas = [...sv.querySelectorAll<SVGPathElement>('path')];
    const xy = world.pinos.map(() => ({ x: 0, y: 0, e: 0 }));
    // quem fica com o nome quando dois disputam o mesmo lugar: os de destaque, depois o mistério, depois a ordem do mapa
    const letreiros = nomes.map((n) => n.querySelector('b')!);
    const peso = (i: number) => (nomes[i].classList.contains('pin-big') ? 0 : world.pinos[i].misterio ? 1 : 2);
    const ordem = nomes.map((_, i) => i).sort((a, b) => peso(a) - peso(b) || a - b);
    let caixas: { w: number; h: number; alto: number }[] = [];
    const medir = () => (caixas = nomes.map((n, i) => ({ w: letreiros[i].offsetWidth, h: letreiros[i].offsetHeight, alto: n.offsetHeight })));
    medir();
    document.fonts?.ready.then(medir);
    addEventListener('resize', medir);
    const arrumarNomes = (vw: number) => {
      const postos: { x: number; y: number; w: number; h: number }[] = [];
      for (const i of ordem) {
        const px = tela[i * 2];
        const { w, h, alto } = caixas[i];
        // perto da borda, o nome escorrega para dentro da tela; a haste continua no lugar
        const x = Math.min(vw - w / 2 - 10, Math.max(w / 2 + 10, px));
        const y = tela[i * 2 + 1] - alto;
        const cabe =
          px > 0 && px < vw && y > 56 && !postos.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 6 && Math.abs(o.y - y) < (o.h + h) / 2 - 2);
        nomes[i].classList.toggle('sem-nome', !cabe);
        if (!cabe) continue;
        letreiros[i].style.transform = x === px ? '' : `translateX(${(x - px).toFixed(1)}px)`;
        postos.push({ x, y, w, h });
      }
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const vh = innerHeight;
      const r = tr.getBoundingClientRect();
      const naTela = r.top < vh * 1.2 && r.bottom > -vh * 0.2;
      const preso = Math.max(1, r.height - vh);
      const entra = clamp01((vh - r.top) / vh);
      const fase = clamp01(-r.top / preso);
      const papiro = naTela && fase < 0.66;
      const grafo = naTela && fase > 0.42;
      if (quem !== `${papiro}${grafo}`) {
        quem = `${papiro}${grafo}`;
        setVez((v) => ({ ...v, papiro, grafo }));
      }
      if (!naTela) return;
      const v = {
        abre: fase > 0 ? 0.14 + 0.86 * suave(0, 0.17, fase) : 0.14 * suave(0.45, 1, entra),
        ergue: suave(0.12, 0.3, fase),
        liga: suave(0.37, 0.49, fase),
        solta: suave(0.52, 0.65, fase),
        grafo: suave(0.64, 0.69, fase),
        fim: suave(0.9, 0.97, fase),
        voo: clamp01((fase - 0.52) / 0.145),
      };
      Object.assign(passo.current, { abre: v.abre, ergue: v.ergue, liga: v.liga, solta: v.solta });
      cresce.current = clamp01((fase - 0.69) / 0.22);
      for (const k of ['ergue', 'liga', 'solta', 'grafo', 'fim'] as const) {
        if (v[k] !== antes[k]) sec.style.setProperty(`--${k}`, v[k].toFixed(4));
      }
      if (v.grafo > 0.6 !== antes.grafo > 0.6) pc.classList.toggle('is-grafo', v.grafo > 0.6);
      if (v.fim > 0.6 !== antes.fim > 0.6) pc.classList.toggle('is-fim', v.fim > 0.6);

      // nomes, rede e voo: tudo parte de onde o papiro diz que cada lugar está
      const temMapa = Number.isFinite(tela[0]);
      if (temMapa !== tinhaMapa) pc.classList.toggle('sem-mapa', !(tinhaMapa = temMapa));
      sv.style.opacity = temMapa && v.liga > 0 ? String(1 - suave(0.665, 0.7, fase)) : '0';
      if (temMapa && papiro) {
        const cv = v.voo > 0 ? pc.querySelector('.mundo-grafo canvas')?.getBoundingClientRect() : undefined;
        const pr = cv ? pc.getBoundingClientRect() : undefined;
        const de = world.pinos.map((_, i) => ({ x: tela[i * 2], y: tela[i * 2 + 1] }));
        const para = cv && pr && ancoras ? ancoras.ids.map((_, k) => ({ x: cv.left - pr.left + ancoras.pos[k * 2], y: cv.top - pr.top + ancoras.pos[k * 2 + 1] })) : null;
        if (para && ancoras) alvo ??= atribuir(de, para, ancoras.fixo);
        else alvo = null; // na volta, recalcula os destinos (o grafo terá girado)
        de.forEach((p, i) => {
          const q = para && alvo ? para[alvo[i]] : null;
          const t = q ? easeInOut(clamp01((v.voo - (i / de.length) * 0.3) / 0.7)) : 0;
          const ok = q && Number.isFinite(q.x) && Number.isFinite(q.y);
          const tx = ok ? q.x : p.x;
          const ty = ok ? q.y : p.y - vh * 0.3;
          // sobe em arco: sai da mesa para cima antes de pousar
          xy[i].x = p.x + (tx - p.x) * t;
          xy[i].y = p.y + (ty - p.y) * t - Math.sin(Math.PI * t) * vh * 0.1;
          xy[i].e = t;
          if (v.liga < 0.5) nomes[i].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
          if (v.liga > 0) {
            pontos[i].setAttribute('cx', xy[i].x.toFixed(1));
            pontos[i].setAttribute('cy', xy[i].y.toFixed(1));
          }
        });
        if (v.ergue > 0.4 && v.liga < 0.5) arrumarNomes(innerWidth);
        if (v.liga > 0) {
          rede.fios.forEach((f, k) => {
            const [a, b] = [xy[f.a], xy[f.b]];
            linhas[k].setAttribute('d', `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
            linhas[k].style.setProperty('--voa', (1 - 0.8 * Math.max(a.e, b.e)).toFixed(3));
          });
        }
      }

      if (antes.abre >= 0) {
        if (antes.abre < 0.2 && v.abre >= 0.2) music.desenrola();
        if (antes.ergue < 0.08 && v.ergue >= 0.08) music.ergue();
        if (antes.liga < 0.15 && v.liga >= 0.15) music.constelacao();
        if (antes.voo < 0.05 && v.voo >= 0.05) music.fios();
        if (antes.grafo < 0.5 && v.grafo >= 0.5) music.chime(1);
      }
      Object.assign(antes, v);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', medir);
    };
  }, [ancoras, rede, tela]);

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
            {vez.perto && media && (
              <Suspense fallback={null}>
                <Papiro arte={media.src} passo={lerPasso} pinos={world.pinos} tela={tela} ativo={vez.papiro} />
              </Suspense>
            )}
            {world.pinos.map((p, i) => (
              <span key={p.id} className={`pin ${'destaque' in p && p.destaque ? 'pin-big' : ''} ${p.misterio ? 'pin-mystery' : ''}`} style={{ ['--k' as string]: (i / total).toFixed(3) }}>
                <i />
                <b>{p.nome}</b>
              </span>
            ))}
            <span className="mundo-cta">Abrir o mapa</span>
          </Link>
          <div className="mundo-grafo">
            <Suspense fallback={null}>
              <GraphTeaser
                crescimento={crescimento}
                centrar
                distancia={innerWidth < 700 ? 330 : 225}
                ancoras={ancoras ?? undefined}
                ativo={vez.grafo}
              />
            </Suspense>
          </div>
          {/* a rede entre os lugares, que depois voa até o grafo (posições em px do palco, escritas pelo laço acima) */}
          <svg className="mundo-rede" ref={rede2d} aria-hidden>
            {rede.fios.map((f, k) => (
              <path key={`${f.a}-${f.b}`} pathLength={1} style={{ ['--k' as string]: (k / rede.fios.length).toFixed(3) }} />
            ))}
            {world.pinos.map((p) => (
              <circle key={p.id} r={p.misterio ? 6 : 4.5} className={p.misterio ? 'is-mystery' : ''} />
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
