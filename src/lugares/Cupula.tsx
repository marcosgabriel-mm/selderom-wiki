import { useCallback, useEffect, useRef, useState } from 'react';
import { sound } from '../lib/audio';
import type { Lugar } from './dados';
import { cena } from './palco/estado';

/** A última cena: a sala vira para o vitral, e uma chapa cobre o vidro. Aberta, o sol desce até as palavras e queima o que é madeira. */
export function Cupula({ c, aqui, virado }: { c: NonNullable<Lugar['cupula']>; aqui: boolean; virado: boolean }) {
  const on = aqui && !virado;
  const [aberta, setAberta] = useState(false);
  const [queimou, setQueimou] = useState(false);
  const lenha = useRef<HTMLElement>(null);

  // o feixe acaba na palavra: guarda onde ela está na tela, de -1 a 1
  const medir = useCallback(() => {
    const [a, b] = [lenha.current!.closest('.lg-tela')!, lenha.current!].map((x) => x.getBoundingClientRect());
    Object.assign(cena.sol.lenha, { x: ((b.left + b.width / 2 - a.left) / a.width) * 2 - 1, y: 1 - ((b.top + b.height / 2 - a.top) / a.height) * 2, meia: (b.width * 0.56) / a.width });
  }, []);
  const mexer = useCallback(() => {
    const abre = !cena.sol.aberta;
    if (abre) medir();
    sound.chapa(!abre);
    cena.sol.aberta = abre;
    setAberta(abre);
    if (abre) setQueimou(true);
  }, [medir]);

  // ao sair da cena a chapa volta a fechar, mas quem só olha em volta vê a sala com o sol dentro. O que queimou continua queimado
  useEffect(() => {
    if (aqui) return;
    cena.sol.aberta = false;
    setAberta(false);
  }, [aqui]);
  useEffect(() => {
    if (!on) return;
    const tela = lenha.current!.closest<HTMLElement>('.lg-tela')!;
    const noVidro = (e: MouseEvent) => {
      const { x, y, alto } = cena.sol.vao;
      const [dx, dy] = [(e.clientX / innerWidth) * 2 - 1 - x, 1 - (e.clientY / innerHeight) * 2 - y];
      return !(e.target as Element).closest('a, button') && Math.abs(dy) < alto && Math.abs(dx * innerWidth) < alto * innerHeight * 0.37;
    };
    const clicar = (e: MouseEvent) => {
      if (!cena.arrastou && noVidro(e)) mexer();
    };
    const mover = (e: MouseEvent) => void (tela.style.cursor = noVidro(e) ? 'pointer' : '');
    tela.addEventListener('click', clicar);
    tela.addEventListener('pointermove', mover);
    addEventListener('resize', medir);
    return () => {
      tela.style.cursor = '';
      tela.removeEventListener('click', clicar);
      tela.removeEventListener('pointermove', mover);
      removeEventListener('resize', medir);
    };
  }, [on, mexer, medir]);

  const [antes, depois] = c.texto.split(c.queima);
  return (
    <article className={`lg-cena lg-cupula${on ? ' is-on' : ''}`} inert={!on}>
      <h2>{c.titulo}</h2>
      <p>
        {antes}
        <em className={`lg-lenha${queimou ? ' is-queimada' : ''}`} ref={lenha}>
          {c.queima}
        </em>
        {depois}
      </p>
      <button type="button" className="btn" onClick={mexer}>
        {aberta ? 'Fechar a chapa' : 'Abrir a chapa'}
      </button>
      <p className="lg-fecho">{c.fecho}</p>
    </article>
  );
}
