import { useEffect, type RefObject } from 'react';

/** O mouse desloca as camadas marcadas com data-prof (em px no extremo da tela). O laço para quando elas assentam. */
export function useProfundidade(caixa: RefObject<HTMLElement | null>, chave?: unknown) {
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const alvos = Array.from(caixa.current!.querySelectorAll<HTMLElement>('[data-prof]'));
    let x = 0;
    let y = 0;
    let ax = 0;
    let ay = 0;
    let raf = 0;
    const laco = () => {
      x += (ax - x) * 0.08;
      y += (ay - y) * 0.08;
      for (const a of alvos) {
        const k = Number(a.dataset.prof);
        a.style.transform = `translate3d(${(x * k).toFixed(2)}px, ${(y * k * 0.6).toFixed(2)}px, 0)`;
      }
      raf = Math.abs(ax - x) + Math.abs(ay - y) > 0.002 ? requestAnimationFrame(laco) : 0;
    };
    const mover = (e: PointerEvent) => {
      ax = (e.clientX / innerWidth) * 2 - 1;
      ay = (e.clientY / innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(laco);
    };
    addEventListener('pointermove', mover, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', mover);
    };
  }, [caixa, chave]);
}
