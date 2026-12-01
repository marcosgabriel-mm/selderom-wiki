import { useEffect, useRef, useState } from 'react';
import { live } from './store';

const ALVOS = 'a, button, [role="button"], input, label, summary';

/**
 * Cursor da landing: o lampião das almas. Um ponto de osso preso ao mouse e um anel de alma
 * que vem atrás, como chama. Cresce sobre o que se pode clicar e toma a cor de acento (--pa) do jogador da seção.
 * Só existe com mouse de verdade; no toque e fora da landing fica o cursor do sistema.
 */
export function Cursor() {
  const [ativo] = useState(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ativo) return;
    const root = document.documentElement;
    root.classList.add('cursor-custom');
    const d = dot.current!;
    const r = ring.current!;
    const els = [d, r];
    const set = (attr: string, on: boolean) => els.forEach((el) => el.toggleAttribute(attr, on));

    // de onde vem a cor: a seção dos jogadores guarda o jogador ativo (os cartões ficam empilhados,
    // então o de baixo do mouse pode ser outro); fora dela, o elemento mais próximo com --pa inline
    let fonte: HTMLElement | null = null;
    let corAtual = '';
    const onOver = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      set('data-alvo', !!t?.closest(ALVOS));
      fonte = (t?.closest('#jogadores') ?? t?.closest('[style*="--pa"]')) as HTMLElement | null;
    };
    const onDown = () => set('data-press', true);
    const onUp = () => set('data-press', false);
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) set('data-fora', true);
    };
    const onIn = () => set('data-fora', false);
    addEventListener('pointerover', onOver, { passive: true });
    addEventListener('pointerdown', onDown, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseout', onOut);
    document.addEventListener('mouseover', onIn);

    // o anel persegue o ponto; lerp independente da taxa de quadros
    let rx = live.mouse.px;
    let ry = live.mouse.py;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { px, py, moved } = live.mouse;
      const k = live.reducedMotion ? 1 : 1 - Math.pow(1 - 0.18, dt * 60);
      rx += (px - rx) * k;
      ry += (py - ry) * k;
      if (moved && !d.hasAttribute('data-vivo')) {
        rx = px;
        ry = py;
        set('data-vivo', true);
      }
      // lê o estilo inline (barato) a cada frame: o jogador ativo muda com o scroll, sem pointerover
      const cor = fonte?.style.getPropertyValue('--pa').trim() ?? '';
      if (cor !== corAtual) {
        corAtual = cor;
        if (cor) r.style.setProperty('--cur', cor);
        else r.style.removeProperty('--cur');
      }
      d.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      r.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove('cursor-custom');
      removeEventListener('pointerover', onOver);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseout', onOut);
      document.removeEventListener('mouseover', onIn);
    };
  }, [ativo]);

  if (!ativo) return null;
  return (
    <>
      <div className="cursor-ring" ref={ring} aria-hidden>
        <i />
      </div>
      <div className="cursor-dot" ref={dot} aria-hidden>
        <i />
      </div>
    </>
  );
}
