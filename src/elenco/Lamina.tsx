import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { sound } from '../lib/audio';
import { noteIdFromPath } from '../lib/slug';
import type { Cara, Lado } from './viloes';

const MEIO = 50;
const ALCANCE = 25;
const BRASAS = Array.from({ length: 14 }, (_, i) => ({
  x: 24 + ((i * 37) % 53),
  t: 5.5 + ((i * 13) % 7) * 0.7,
  d: -((i * 29) % 90) / 10,
  s: 3 + ((i * 7) % 4),
  v: ((i * 17) % 11) - 5,
}));

/**
 * O topo de quem viveu com duas caras (hoje, só Elise e Sonata).
 * Um rosto, duas pessoas: as duas figuras ficam no mesmo lugar e uma lâmina inclinada decide quanto se vê de cada uma.
 * O lado para onde o mouse vai toma o quadro; no toque, a lâmina segue o dedo. Só `transform` e `opacity` mudam por quadro.
 */
export function Lamina({ caras }: { caras: Record<Lado, Cara> }) {
  const palco = useRef<HTMLElement>(null);
  const fora = useRef<HTMLDivElement>(null);
  const dentro = useRef<HTMLDivElement>(null);
  const olhos = useRef<HTMLDivElement>(null);
  const texto = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = palco.current!;
    let alvo = MEIO;
    let x = MEIO;
    let raf = 0;
    let visivel = true;
    let dona: Lado | null = null;
    const pintar = () => {
      const px = (x / 100) * el.clientWidth;
      fora.current!.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0) skewX(var(--lamina))`;
      dentro.current!.style.transform = `skewX(calc(var(--lamina) * -1)) translate3d(${(-px).toFixed(2)}px, 0, 0)`;
      // os olhos acendem quando só a cara de papel está no quadro
      if (olhos.current) olhos.current.style.opacity = Math.max(0, Math.min(1, (x - 60) / 13)).toFixed(3);
      // a lâmina cortaria as linhas dela ao meio: o texto sai antes, e fica só o nome
      texto.current!.style.opacity = Math.max(0, Math.min(1, (x - 33) / 7)).toFixed(3);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pintar();
      const olho = new ResizeObserver(pintar);
      olho.observe(el);
      return () => olho.disconnect();
    }

    const toque = !matchMedia('(hover: hover)').matches;
    let solto = performance.now() + 1500;
    const laco = (agora: number) => {
      // sem mouse, a lâmina respira sozinha até alguém pôr o dedo
      if (toque && agora > solto) alvo = MEIO + Math.sin((agora - solto) / 1900) * 13;
      x += (alvo - x) * 0.075;
      pintar();
      const agoraE: Lado | null = x > 62 ? 'papel' : x < 38 ? 'tinta' : dona;
      if (agoraE !== dona) {
        if (dona) sound.corda(agoraE === 'papel' ? 3 : 0, 0.7);
        dona = agoraE;
      }
      raf = visivel && (toque || Math.abs(alvo - x) > 0.02) ? requestAnimationFrame(laco) : 0;
    };
    const acordar = () => {
      if (!raf && visivel) raf = requestAnimationFrame(laco);
    };
    const mover = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const p = (e.clientX - r.left) / r.width;
      if (e.pointerType === 'mouse') alvo = MEIO + (0.5 - p) * 2 * ALCANCE;
      else {
        alvo = Math.max(12, Math.min(88, p * 100));
        solto = performance.now() + 2600;
      }
      acordar();
    };
    const sair = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      alvo = MEIO;
      acordar();
    };
    // primeiro só a cara de papel; depois a lâmina entra
    x = 104;
    alvo = 104;
    pintar();
    const entrada = window.setTimeout(() => {
      if (alvo === 104) alvo = MEIO;
      acordar();
    }, 700);
    const vista = new IntersectionObserver(([e]) => {
      visivel = e.isIntersecting;
      el.classList.toggle('is-longe', !visivel);
      acordar();
    });
    vista.observe(el);
    const olho = new ResizeObserver(pintar);
    olho.observe(el);
    el.addEventListener('pointermove', mover, { passive: true });
    el.addEventListener('pointerdown', mover, { passive: true });
    el.addEventListener('pointerleave', sair);
    return () => {
      clearTimeout(entrada);
      cancelAnimationFrame(raf);
      vista.disconnect();
      olho.disconnect();
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerdown', mover);
      el.removeEventListener('pointerleave', sair);
    };
  }, []);

  return (
    <section className="vl-palco" ref={palco}>
      <h1 className="sr-only">
        {caras.papel.nome} e {caras.tinta.nome}
      </h1>
      <div className="vl-lado is-papel">
        <Figura cara={caras.papel}>
          {caras.papel.olhos && (
            <div className="vl-olhos" ref={olhos} aria-hidden>
              {caras.papel.olhos.map(([ox, oy]) => (
                <i key={ox} style={{ left: `${ox * 100}%`, top: `${oy * 100}%` }} />
              ))}
            </div>
          )}
        </Figura>
        {caras.papel.brasas && (
          <div className="vl-brasas" aria-hidden>
            {BRASAS.map((b, i) => (
              <i key={i} style={{ left: `${b.x}%`, width: b.s, height: b.s, '--t': `${b.t}s`, '--d': `${b.d}s`, '--v': `${b.v}vw` } as CSSProperties} />
            ))}
          </div>
        )}
        <div className="vl-texto">
          <p className="vl-nome" aria-hidden>
            {caras.papel.nome}
          </p>
          <div ref={texto}>
            <Dito lado="papel" cara={caras.papel} />
          </div>
        </div>
      </div>
      <div className="vl-fora" ref={fora}>
        <div className="vl-lado is-tinta" ref={dentro}>
          <div className="vl-nevoa" aria-hidden />
          <Figura cara={caras.tinta} />
          <div className="vl-texto">
            <p className="vl-nome" aria-hidden>
              {caras.tinta.nome}
            </p>
            <Dito lado="tinta" cara={caras.tinta} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Figura({ cara: { arte }, children }: { cara: Cara; children?: ReactNode }) {
  const medidas = { '--alt': `${arte.altura}vh`, '--alt-cel': `${arte.alturaCel}vh`, '--ox': arte.rosto[0], '--oy': arte.rosto[1] } as CSSProperties;
  return (
    <div className="vl-figura" style={medidas}>
      <img src={arte.src} alt={arte.alt} draggable={false} />
      {children}
    </div>
  );
}

export function Dito({ lado, cara }: { lado: Lado; cara: Cara }) {
  return (
    <div className={`vl-dito is-${lado}`}>
      <p className="vl-funcao">{cara.papel}</p>
      <p>{cara.texto}</p>
      <Link className="np-link" to={`/wiki/${noteIdFromPath(cara.nota)}`}>
        A ficha de {cara.nome} <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
