import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { sound } from '../lib/audio';
import type { Ficha, Marca } from './dados';

const sessao = (n: number) => `S${String(n).padStart(3, '0')}`;

interface Props {
  titulo: string;
  marcas: Marca[];
  arte: string;
  pose?: Ficha['pose'];
}

/** Os detalhes do personagem. Com segunda arte, a pose aparece inteira; abrir um detalhe aproxima o retrato até ele. */
export function Marcas({ titulo, marcas, arte, pose }: Props) {
  const [aberta, setAberta] = useState(pose ? -1 : 0);
  // fechada a pose, a lente lembra o último detalhe: a volta não passa por um salto
  const [vista, setVista] = useState(0);
  const m = marcas[Math.min(vista, marcas.length - 1)];

  const abrir = (n: number) => {
    const fecha = n === aberta;
    if (fecha && !pose) return;
    setAberta(fecha ? -1 : n);
    if (!fecha) setVista(n);
    sound.chime(0.25);
  };
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const botoes = Array.from(e.currentTarget.querySelectorAll('button'));
    const daqui = botoes.indexOf(document.activeElement as HTMLButtonElement);
    botoes[(daqui + passo + botoes.length) % botoes.length]?.focus();
  };

  return (
    <section className="pp-marcas" aria-labelledby="pp-marcas-t">
      <div className="pp-marcas-lista">
        <h2 id="pp-marcas-t">{titulo}</h2>
        <div onKeyDown={teclas}>
          {marcas.map((x, n) => (
            <div key={x.id} className={`pp-marca${n === aberta ? ' is-on' : ''}`}>
              <button type="button" id={`marca-${x.id}`} aria-expanded={n === aberta} aria-controls={`painel-${x.id}`} onClick={() => abrir(n)}>
                <span>{x.nome}</span>
                {x.sessao !== null && <small>{sessao(x.sessao)}</small>}
              </button>
              <div className="pp-marca-texto" role="region" id={`painel-${x.id}`} aria-labelledby={`marca-${x.id}`} aria-hidden={n !== aberta}>
                <p>{x.texto}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div
        className={`pp-lente${pose ? ' tem-pose' : ''}${pose && aberta < 0 ? ' is-pose' : ''}`}
        style={pose && ({ '--pose-h': pose.altura ?? 116, '--eixo': pose.eixo ?? 50 } as CSSProperties)}
        aria-hidden
      >
        <div className="pp-lente-vidro">
          <div className="pp-lente-arte" style={{ '--fx': m.foco[0], '--fy': m.foco[1], '--z': m.zoom } as CSSProperties}>
            <img src={arte} alt="" draggable={false} />
            {aberta >= 0 && <i key={m.id} className="pp-mira" />}
          </div>
        </div>
        {pose && (
          <div className="pp-pose">
            <img src={pose.src} alt="" loading="lazy" draggable={false} />
          </div>
        )}
      </div>
    </section>
  );
}
