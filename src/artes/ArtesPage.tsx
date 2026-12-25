import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { figurante, noCorte } from '../elenco/dados';
import { Rosto } from '../elenco/Tear';
import { Topo } from '../elenco/Topo';
import { loadIndex } from '../landing/media';
import { sound } from '../lib/audio';
import type { SiteIndex } from '../lib/content-types';
import { allowed, useSpoiler } from '../lib/spoiler';
import { quadros, type QuadroArte } from './dados';
import { mover, Quadro } from './Quadro';
import '../elenco/elenco.css';
import '../elenco/npc.css';
import './artes.css';

const LUGAR = 'selderom:artes';
const preso = (x: number) => Math.min(1, Math.max(-1, x));

/** A pintura grande, para passear por ela com a rolagem ou com o dedo. */
function Lupa({ q, onFechar }: { q: QuadroArte; onFechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = caixa.current!;
    const raiz = document.documentElement;
    el.showModal();
    raiz.style.overflow = 'hidden';
    el.scrollTo((el.scrollWidth - el.clientWidth) / 2, 0);
    return () => {
      raiz.style.overflow = '';
    };
  }, []);
  return (
    <dialog className="ar-lupa" ref={caixa} aria-label={`${q.rotulo}: ${q.titulo}`} onClose={onFechar} onClick={() => caixa.current!.close()}>
      <div className="ar-perto">
        <Quadro q={q} />
      </div>
      <button type="button" className="ar-fechar">
        Fechar
      </button>
    </dialog>
  );
}

function Peca({ q, index, corte, onAbrir }: { q: QuadroArte; index: SiteIndex | null; corte: number | null; onAbrir: (q: QuadroArte) => void }) {
  const aberto = allowed(q.sessao, corte);
  const gente = q.com.flatMap((id) => {
    const f = figurante(id);
    return (f && noCorte(f, corte)) ?? [];
  });
  if (!aberto)
    return (
      <li className="ar-peca is-coberta">
        <div className="ar-moldura">
          <div className="ar-pano" />
        </div>
        <div className="ar-placa">
          <p className="eyebrow">{q.rotulo}</p>
          <h2>Coberto</h2>
          <p>
            Este quadro conta até a sessão {q.sessao}, e você parou na {corte}. O pano sai quando você chegar lá.
          </p>
        </div>
      </li>
    );
  return (
    <li className="ar-peca" id={q.id}>
      <button type="button" className="ar-moldura" data-quadro={q.id} aria-label={`Ver de perto: ${q.titulo}`} onClick={() => onAbrir(q)}>
        <Quadro q={q} enfeite />
      </button>
      <div className="ar-placa">
        <p className="eyebrow">{q.rotulo}</p>
        <h2>{q.titulo}</h2>
        <p>{q.texto}</p>
        <p className="sr-only">{q.descricao}</p>
        <ul className="ar-rostos" aria-label="Quem está no quadro">
          {gente.map((f) => (
            <li key={f.id}>
              <Rosto f={f} index={index} />
            </li>
          ))}
        </ul>
        {q.porta && (
          <Link className="btn btn-ghost" to={q.porta.para}>
            {q.porta.texto}
          </Link>
        )}
      </div>
    </li>
  );
}

/** A galeria: um quadro por arco, cada um com a sua lâmpada, que acende quando alguém chega perto. */
export default function ArtesPage() {
  const corte = useSpoiler((s) => s.cutoff);
  const chegada = useNavigationType();
  const parede = useRef<HTMLOListElement>(null);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [perto, setPerto] = useState<QuadroArte | null>(null);

  useEffect(() => {
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = 'Galeria · Selderom';
  }, []);

  // quem volta de uma porta cai no quadro de onde saiu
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

  // a lâmpada de cada quadro acende uma vez, quando ele chega à tela; e só os que estão nela se mexem
  useEffect(() => {
    const pecas = [...parede.current!.querySelectorAll<HTMLElement>('.ar-peca')];
    const vistos = new Set<HTMLElement>();
    const lampada = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          lampada.unobserve(e.target);
          // só acende com a pintura inteira pronta: camada chegando depois da luz parece defeito
          const imgs = [...e.target.querySelectorAll<HTMLImageElement>('.qd img')];
          void Promise.allSettled(imgs.map((i) => ((i.loading = 'eager'), i.decode()))).then(() => {
            e.target.classList.add('is-acesa');
            sound.chime(0.22);
          });
        }
      },
      { threshold: 0.35 },
    );
    const tela = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.isIntersecting) vistos.add(e.target as HTMLElement);
        else vistos.delete(e.target as HTMLElement);
      }
    });
    for (const p of pecas) {
      lampada.observe(p);
      tela.observe(p);
    }
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = matchMedia('(hover: hover)').matches;
    const m = { x: innerWidth / 2, y: innerHeight / 2 };
    const andou = (e: PointerEvent) => {
      m.x = e.clientX;
      m.y = e.clientY;
    };
    const onde = new Map<HTMLElement, { x: number; y: number }>();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      for (const p of vistos) {
        const moldura = p.querySelector<HTMLElement>('[data-quadro]');
        const q = moldura && quadros.find((x) => x.id === moldura.dataset.quadro);
        if (!moldura || !q) continue;
        const r = p.getBoundingClientRect();
        const meio = r.left + moldura.offsetLeft + moldura.offsetWidth / 2;
        const altura = r.top + moldura.offsetTop + moldura.offsetHeight / 2;
        // sem mouse, é a rolagem que muda o ponto de vista
        const ax = mouse ? preso((m.x - meio) / innerWidth) : 0;
        const ay = mouse ? preso((m.y - altura) / innerHeight) : preso((innerHeight / 2 - altura) / innerHeight) * 1.6;
        const a = onde.get(moldura) ?? { x: ax, y: ay };
        a.x += (ax - a.x) * 0.07;
        a.y += (ay - a.y) * 0.07;
        onde.set(moldura, a);
        mover(moldura.firstElementChild as HTMLElement, q, a.x, a.y);
        if (mouse) moldura.style.transform = `perspective(1600px) rotateY(${(a.x * 4).toFixed(2)}deg) rotateX(${(-a.y * 3).toFixed(2)}deg)`;
      }
    };
    if (!parado) {
      addEventListener('pointermove', andou, { passive: true });
      loop();
    }
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', andou);
      lampada.disconnect();
      tela.disconnect();
    };
  }, [corte]);

  return (
    <div className="el-page ar-page">
      <div className="grain" aria-hidden />
      <Topo elenco galeria={false} />
      <main>
        <div className="el-cabeca">
          <h1>Os quadros</h1>
          <p className="el-sub">Um para cada arco, e mais um para quem deu carona.</p>
        </div>
        <ol className="ar-parede" ref={parede}>
          {quadros.map((q) => (
            <Peca key={q.id} q={q} index={index} corte={corte} onAbrir={setPerto} />
          ))}
          <li className="ar-peca is-vazia">
            <div className="ar-moldura">
              <div className="ar-tela" />
            </div>
            <div className="ar-placa">
              <p className="eyebrow">Arco III</p>
              <h2>Em branco</h2>
              <p>Ainda não foi pintado.</p>
            </div>
          </li>
        </ol>
      </main>
      {perto && <Lupa q={perto} onFechar={() => setPerto(null)} />}
    </div>
  );
}
