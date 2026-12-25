import { useCallback, useEffect, useMemo, useState, type PointerEvent as PonteiroReact } from 'react';
import { cena, volta } from './palco/estado';
import { QUARTO } from './palco/sala';

const ladoDe = (a: number) => ((Math.round(a / QUARTO) % 4) + 4) % 4;

/** Virar no meio da sala: arrastar, setas do teclado ou os botões. O ângulo mora em cena.giro; o React só sabe para que parede se olha. */
export function useVolta(ativo: boolean) {
  const [lado, setLado] = useState(0);
  const [virado, setVirado] = useState(false);
  const [pegou, setPegou] = useState(false);

  const mirar = useCallback((a: number) => {
    cena.giro = a;
    cena.virouEm = cena.alvo;
    setLado(ladoDe(a));
    setVirado(Math.abs(volta(a)) > 0.3);
  }, []);
  /** um quarto de volta: para a direita (1) ou para a esquerda (-1) */
  const virar = useCallback((s: 1 | -1) => mirar((Math.round(cena.giro / QUARTO) + s) * QUARTO), [mirar]);
  /** de volta para a nave, pelo caminho mais curto */
  const frente = useCallback(() => mirar(cena.giro - volta(cena.giro)), [mirar]);

  useEffect(() => {
    if (!ativo) return;
    const teclas = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      virar(e.key === 'ArrowRight' ? 1 : -1);
    };
    // rolar para outra noite traz o olhar de volta: a história acontece na nave
    const rolar = () => {
      if (Math.abs(volta(cena.giro)) > 0.01 && Math.abs(cena.alvo - cena.virouEm) > 0.3) frente();
    };
    addEventListener('keydown', teclas);
    addEventListener('scroll', rolar, { passive: true });
    return () => {
      removeEventListener('keydown', teclas);
      removeEventListener('scroll', rolar);
    };
  }, [ativo, virar, frente]);
  useEffect(
    () => () => {
      cena.giro = 0;
    },
    [],
  );

  const mao = useMemo(() => {
    let x0 = 0;
    let g0 = 0;
    let vel = 0;
    let antes = 0;
    let estado: 'solta' | 'talvez' | 'arrasta' = 'solta';
    const solta = () => {
      if (estado === 'arrasta') {
        // o embalo continua um pouco; perto da nave, encaixa nela
        const fim = cena.giro + Math.max(-0.7, Math.min(0.7, vel * 7));
        mirar(Math.abs(volta(fim)) < 0.24 ? fim - volta(fim) : fim);
        setPegou(false);
      }
      estado = 'solta';
    };
    return {
      onPointerDown: (e: PonteiroReact<HTMLElement>) => {
        if (e.button || (e.target as Element).closest('a, button, [data-gesto]')) return;
        [x0, g0, vel, antes, estado] = [e.clientX, cena.giro, 0, e.clientX, 'talvez'];
        cena.arrastou = false;
      },
      onPointerMove: (e: PonteiroReact<HTMLElement>) => {
        if (estado === 'solta') return;
        if (estado === 'talvez') {
          if (Math.abs(e.clientX - x0) < 8) return;
          estado = 'arrasta';
          cena.arrastou = true;
          x0 = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
          setPegou(true);
        }
        // a sala anda junto com o dedo; no celular um arrasto rende quase um quarto de volta
        const passo = 1.45 / Math.min(innerWidth, innerHeight);
        vel = vel * 0.6 + (antes - e.clientX) * passo * 0.4;
        antes = e.clientX;
        mirar(g0 + (x0 - e.clientX) * passo);
      },
      onPointerUp: solta,
      onPointerCancel: solta,
    };
  }, [mirar]);

  return { lado, virado, pegou, virar, frente, mao };
}

/** A faixa das quatro paredes, desenrolada: mostra para onde se olha e vira a sala. */
export function Volta({ paredes, lado, virar }: { paredes: string[]; lado: number; virar: (s: 1 | -1) => void }) {
  const seta = (s: 1 | -1) => (
    <button type="button" onClick={() => virar(s)} aria-label={`Virar para a ${s > 0 ? 'direita' : 'esquerda'}: ${paredes[(lado + s + 4) % 4]}`}>
      <svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="currentColor" aria-hidden>
        <path d={s > 0 ? 'M0 6H24M18.5 1L24.5 6L18.5 11' : 'M26 6H2M7.5 1L1.5 6L7.5 11'} />
      </svg>
    </button>
  );
  return (
    <div className="lg-volta" role="group" aria-label="Olhar em volta">
      {seta(-1)}
      <p aria-live="polite">
        {paredes.map((p, i) => (
          <span key={p} className={i === lado ? 'is-on' : ''} aria-hidden={i !== lado}>
            {p}
          </span>
        ))}
      </p>
      {seta(1)}
      <i aria-hidden>
        {paredes.map((p, i) => (
          <b key={p} className={i === lado ? 'is-on' : ''} />
        ))}
      </i>
    </div>
  );
}
