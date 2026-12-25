import { forwardRef, type CSSProperties } from 'react';
import type { QuadroArte } from './dados';
import './quadro.css';

const vars = (p: string, l?: number[]) => (l ? { [`--${p}l`]: l[0], [`--${p}x`]: l[1], [`--${p}y`]: l[2] } : {});

/** Um quadro em camadas. Quem mexe nelas é `mover`, a cada quadro; parado, já é a pintura inteira. */
export const Quadro = forwardRef<HTMLDivElement, { q: QuadroArte; enfeite?: boolean }>(function Quadro({ q, enfeite }, ref) {
  return (
    <div className={`qd qd-${q.id}`} ref={ref} role={enfeite ? undefined : 'img'} aria-label={enfeite ? undefined : q.descricao} aria-hidden={enfeite}>
      {q.camadas.map((c) => (
        <div key={c.arq} className={`qd-camada${c.alto ? '' : ' is-fundo'}`} style={{ ...vars('a', c.alto), ...vars('d', c.largo ?? c.alto) } as CSSProperties}>
          {/* sync: com async, o Chrome às vezes pinta a camada vazia fora da tela e nunca volta para completar */}
          <img src={`/artes/${q.id}/${c.arq}.webp`} alt="" decoding="sync" loading="lazy" draggable={false} />
        </div>
      ))}
      <i className="qd-pe" />
    </div>
  );
});

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** na chegada do grupo, em que trecho da rolagem cada camada entra e de quão baixo ela vem (% da própria altura) */
const ENTRADA: [number, number, number][] = [
  [0.02, 0.2, 0],
  [0.08, 0.42, 9],
  [0.3, 0.6, 46],
  [0.44, 0.76, 70],
];
/** Põe as camadas no lugar: x e y de -1 a 1 (o mouse), e a chegada de 0 a 1. Só transform e opacity. */
export function mover(el: HTMLElement, q: QuadroArte, x: number, y: number, chegada = 1) {
  const u = el.clientWidth / 100;
  q.camadas.forEach((c, i) => {
    const no = el.children[i] as HTMLElement;
    const [a, b, baixo] = ENTRADA[i];
    const t = chegada >= 1 ? 1 : suave(a, b, chegada);
    const vem = (1 - t) * baixo;
    no.style.transform = `translate3d(calc(${c.alto ? '-50% + ' : ''}${(-x * c.prof * u).toFixed(2)}px),calc(${vem.toFixed(2)}% + ${(y * c.prof * 0.5 * u).toFixed(2)}px),0)${i === 1 && baixo ? ` scale(${(1 + (1 - t) * 0.12).toFixed(4)})` : ''}`;
    no.style.opacity = i < 2 ? t.toFixed(3) : suave(0, 0.35, t).toFixed(3);
  });
}
