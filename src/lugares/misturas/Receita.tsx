import { useEffect, useRef, useState } from 'react';
import type { UltimaCena } from '../casas';
import { cena } from '../palco/estado';
import { abrir, beber, CORES, lavar, pagar, pocao, pular } from './pocao';

const FALTA = ['Pronta', 'Falta uma cor', 'Faltam duas cores', 'Faltam três cores'];

/** A última cena: três cores, um balão e a pergunta que a nota da loja já respondeu. */
export function Receita({ c, aqui, virado, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [{ abertas, pronta, bebeu, sapo, pisca }, setEstado] = useState({ abertas: [] as number[], pronta: false, bebeu: false, sapo: false, pisca: 0 });
  const caixa = useRef<HTMLElement>(null);
  const pulo = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    pocao.avisar = () =>
      setEstado((e) => {
        const sapo = pocao.sapo > 0.5;
        return { abertas: [...pocao.ordem], pronta: pocao.pronta, bebeu: pocao.bebeu, sapo, pisca: e.pisca + (sapo !== e.sapo ? 1 : 0) };
      });
    return () => {
      pocao.avisar = null;
      lavar();
    };
  }, []);
  useEffect(() => aoVirar(0), [aoVirar]);
  // quem sai da cena sai com duas pernas
  useEffect(() => {
    if (!aqui && pocao.ordem.length) lavar();
  }, [aqui]);
  useEffect(() => {
    if (sapo && caixa.current!.contains(document.activeElement)) pulo.current!.focus({ preventScroll: true });
  }, [sapo]);
  // depois de bebido, a sala inteira é botão de pular
  useEffect(() => {
    if (!sapo || !aqui) return;
    const tela = caixa.current!.closest('.lg-tela')!;
    const salta = (e: Event) => void (!cena.arrastou && !(e.target as Element).closest('a, button') && pular());
    tela.addEventListener('click', salta);
    return () => tela.removeEventListener('click', salta);
  }, [sapo, aqui]);

  return (
    <>
      {[...CORES.map((x) => x.id), 'balao'].map((id, i) => (
        <div key={id} className="lg-alvo" data-gesto ref={(el) => void (pocao.alvos[i] = el)} onClick={() => (i < 3 ? abrir(i) : beber())} aria-hidden />
      ))}
      {pisca > 0 && <div key={pisca} className="lg-palpebra" aria-hidden />}
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={sapo ? '' : 'is-on'} inert={sapo}>
            <p>{c.texto}</p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-nomes lg-cores" role="group" aria-label="As três cores">
              {CORES.map((x, i) => (
                <button key={x.id} type="button" aria-pressed={abertas.includes(i)} onClick={() => abrir(i)}>
                  {x.nome}
                </button>
              ))}
            </div>
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={beber} aria-disabled={!pronta || bebeu}>
                Beber
              </button>
              <p role="status">{bebeu ? '' : pronta ? FALTA[0] : FALTA[3 - abertas.length] === FALTA[0] ? 'Misturando' : FALTA[3 - abertas.length]}</p>
            </div>
          </div>
          <div className={`lg-aurora${sapo ? ' is-on' : ''}`} inert={!sapo}>
            <p className="lg-palavra" aria-live="polite">
              {sapo && 'Croac.'}
            </p>
            <p>{c.fecho}</p>
            <div className="lg-empurra">
              <button type="button" className="btn" ref={pulo} onClick={pular}>
                Pular
              </button>
              <button type="button" className="lg-paga" onClick={pagar}>
                Pagar a volta
              </button>
            </div>
          </div>
        </div>
      </article>
    </>
  );
}
