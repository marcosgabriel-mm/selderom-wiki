import { useEffect, useRef, useState } from 'react';
import { allowed } from '../../lib/spoiler';
import type { UltimaCena } from '../casas';
import { calar, cordas, NOTAS, passar, perto, pousar, tocar } from './cordas';

/** A última cena: a casa escura e sete cordas entre o lustre e o alaúde. A mão que passa por elas toca, e cada nota acende um lampião. */
export function Alaude({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [acesas, setAcesas] = useState<boolean[]>(cordas.acesa);
  const [amanheceu, setAmanheceu] = useState(false);
  const caixa = useRef<HTMLElement>(null);
  const outra = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cordas.avisar = (a, sol) => {
      setAcesas(a);
      setAmanheceu(sol);
    };
    calar();
    return () => void (cordas.avisar = null);
  }, []);
  // ao sair da cena a casa volta a escurecer: quem voltar toca de novo
  useEffect(() => {
    if (!aqui) calar();
  }, [aqui]);

  useEffect(() => {
    if (!on || amanheceu) return;
    const tela = caixa.current!.closest<HTMLElement>('.lg-tela')!;
    // já se sabe onde a mão está
    let presente = false;
    let dedilha = false;
    const onde = (e: PointerEvent): [number, number] => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    const proxima = (x: number, y: number) => {
      const d = NOTAS.map((_, i) => perto(i, x, y, innerWidth / innerHeight));
      const i = d.indexOf(Math.min(...d));
      return [i, d[i]] as const;
    };
    // em cima das cordas o toque dedilha em vez de virar a sala. O dedo começa antes da primeira: a faixa dele é larga
    const desce = (e: PointerEvent) => {
      if (e.button || (e.target as Element).closest('a, button')) return;
      const p = onde(e);
      const [i, d] = proxima(...p);
      if (d > (e.pointerType === 'mouse' ? 0.03 : 0.42)) return;
      e.stopPropagation();
      dedilha = presente = true;
      pousar(...p);
      if (d < 0.08) tocar(i);
    };
    const move = (e: PointerEvent) => {
      const p = onde(e);
      // com o botão apertado fora das cordas, quem se mexe é a sala
      if (presente && (dedilha || (e.pointerType === 'mouse' && !e.buttons))) passar(...p);
      else pousar(...p);
      presente = true;
      if (e.pointerType === 'mouse' && !e.buttons) tela.style.cursor = proxima(...p)[1] < 0.03 ? 'pointer' : '';
    };
    const solta = () => {
      dedilha = presente = false;
    };
    tela.addEventListener('pointerdown', desce, true);
    tela.addEventListener('pointermove', move);
    addEventListener('pointerup', solta);
    addEventListener('pointercancel', solta);
    return () => {
      tela.style.cursor = '';
      tela.removeEventListener('pointerdown', desce, true);
      tela.removeEventListener('pointermove', move);
      removeEventListener('pointerup', solta);
      removeEventListener('pointercancel', solta);
    };
  }, [on, amanheceu]);
  useEffect(() => {
    aoVirar(amanheceu ? 1 : 0);
    // quem tocou pelo teclado continua de onde estava
    if (amanheceu && caixa.current!.contains(document.activeElement)) outra.current!.focus({ preventScroll: true });
  }, [amanheceu, aoVirar]);

  const depois = c.depois && allowed(c.depois.sessao, corte) ? ` ${c.depois.texto}` : '';
  return (
    <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
      <h2>{c.titulo}</h2>
      <div className="lg-duas">
        <div className={amanheceu ? '' : 'is-on'} inert={amanheceu}>
          <p>{c.texto}</p>
          {c.dica && <p className="lg-dica">{c.dica}</p>}
          <div className="lg-notas" role="group" aria-label="As sete cordas">
            {NOTAS.map((n, i) => (
              <button key={n} type="button" className={acesas[i] ? 'is-acesa' : ''} aria-pressed={acesas[i]} onClick={() => tocar(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className={`lg-aurora${amanheceu ? ' is-on' : ''}`} inert={!amanheceu}>
          <p aria-live="polite">{amanheceu && c.fecho + depois}</p>
          <button type="button" className="btn" ref={outra} onClick={calar}>
            Tocar outra
          </button>
        </div>
      </div>
    </article>
  );
}
