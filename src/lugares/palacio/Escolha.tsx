import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { figurante, nomeCurto, noCorte } from '../../elenco/dados';
import type { UltimaCena } from '../casas';
import { bloco, heroi, HEROIS, martelar, raspar } from './heroi';

/** A última cena: um pedestal vazio. Quem visita escolhe alguém da mesa e tira a pedra que está na frente. */
export function Escolha({ c, aqui, virado, corte, aoVirar }: UltimaCena) {
  const on = aqui && !virado;
  const [{ quem, feita, falta }, setPedra] = useState({ quem: heroi.quem, feita: false, falta: 100 });
  const caixa = useRef<HTMLElement>(null);
  const outro = useRef<HTMLButtonElement>(null);
  const gente = useMemo(
    () =>
      HEROIS.flatMap((id) => {
        const f = figurante(id);
        return f && noCorte(f, corte) ? [{ id, nome: nomeCurto(f) }] : [];
      }),
    [corte],
  );

  useEffect(() => {
    heroi.avisar = () => {
      const falta = Math.max(0, Math.ceil((1 - heroi.tirada / 0.86) * 20) * 5);
      setPedra((p) => (p.quem === heroi.quem && p.feita === heroi.feita && p.falta === falta ? p : { quem: heroi.quem, feita: heroi.feita, falta }));
    };
    return () => void (heroi.avisar = null);
  }, []);
  // o pedestal é de quem venceu, para quem já sabe quem foi
  const dona = c.campea && gente.some((g) => g.id === c.campea!.quem) ? c.campea : null;
  // cada bloco novo traz outra pessoa dentro da pedra
  const sortear = () => {
    const fora = gente.filter((g) => g.id !== heroi.nicho && g.id !== heroi.quem);
    const de = fora.length ? fora : gente;
    if (de.length) bloco(de[Math.floor(Math.random() * de.length)].id);
  };
  // o primeiro bloco é o da campeã, até ela estar no lugar dela
  useEffect(() => (dona && heroi.nicho !== dona.quem ? bloco(dona.quem) : sortear()), [gente]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => aoVirar(0), [aoVirar]);
  // quem sai com a estátua pronta acha um bloco novo na volta
  useEffect(() => {
    if (!aqui && heroi.feita) sortear();
  }, [aqui]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (feita && caixa.current!.contains(document.activeElement)) outro.current!.focus({ preventScroll: true });
  }, [feita]);

  const mao = (e: PointerEvent<HTMLElement>, comeca = false) => {
    const tela = e.currentTarget.closest('.lg-tela')!.getBoundingClientRect();
    raspar(e.clientX - tela.left, e.clientY - tela.top, comeca);
  };
  const pega = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    heroi.presa = true;
    mao(e, true);
  };
  const larga = () => void (heroi.presa = false);
  const nome = gente.find((g) => g.id === quem)?.nome ?? '';

  return (
    <>
      <div className="lg-pedra" data-gesto ref={(el) => void (heroi.no = el)} onPointerDown={pega} onPointerMove={(e) => void (heroi.presa && mao(e))} onPointerUp={larga} onPointerCancel={larga} aria-hidden />
      <article ref={caixa} className={`lg-cena lg-ultima${on ? ' is-on' : ''}`} inert={!on}>
        <h2>{c.titulo}</h2>
        <div className="lg-duas">
          <div className={feita ? '' : 'is-on'} inert={feita}>
            <p>
              {c.texto} {dona?.texto}
            </p>
            {c.dica && <p className="lg-dica">{c.dica}</p>}
            <div className="lg-nomes" role="group" aria-label="Quem está dentro da pedra">
              {gente.map((g) => (
                <button key={g.id} type="button" aria-pressed={g.id === quem} onClick={() => g.id !== heroi.quem && bloco(g.id)}>
                  {g.nome}
                </button>
              ))}
            </div>
            <div className="lg-empurra">
              <button type="button" className="btn" onClick={martelar}>
                Martelar
              </button>
              <p role="status">{feita ? '' : `Pedra: ${falta}%`}</p>
            </div>
          </div>
          <div className={`lg-aurora${feita ? ' is-on' : ''}`} inert={!feita}>
            <p className="lg-palavra" aria-live="polite">
              {feita && nome}
            </p>
            <p>{dona ? (quem === dona.quem ? dona.fecho : dona.outro) : c.fecho}</p>
            {/* o foco chega aqui assim que a pedra cai: um Enter a mais não pode desfazer a estátua */}
            <button type="button" className="btn" ref={outro} onClick={() => heroi.luz > 0.6 && sortear()}>
              Outro bloco
            </button>
          </div>
        </div>
      </article>
    </>
  );
}
