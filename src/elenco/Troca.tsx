import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { sound } from '../lib/audio';

interface Foto {
  src: string;
  altura: number;
  x: number;
}
const LEGENDAS = ['Quando é preciso', 'Quando ninguém olha'];
const medidas = (f: Foto) => ({ '--h': f.altura, '--x': f.x }) as CSSProperties;

/**
 * Duas imagens da mesma pessoa. Uma enche o retrato; a outra espera pequena na beira dele, e o clique troca as duas.
 * A troca são três rasgos em diagonal, como os da marca: em cada um, uma janela sobe com a imagem nova enquanto a
 * antiga sai por cima. A imagem anda no sentido contrário da janela e parece parada. Só `transform` muda.
 */
export function Troca({ nome, fotos }: { nome: string; fotos: [Foto, Foto] }) {
  const [qual, setQual] = useState(0);
  const [vem, setVem] = useState<number | null>(null);
  const figura = useRef<HTMLDivElement>(null);
  const [retrato, setRetrato] = useState<HTMLElement | null>(null);
  // a pequena fica fora da janela do retrato: ali a base se desfaz no escuro
  useEffect(() => setRetrato(figura.current!.closest<HTMLElement>('.np-retrato')), []);

  const espera = 1 - (vem ?? qual);
  const trocar = async () => {
    if (vem !== null) return;
    const img = new Image();
    img.src = fotos[espera].src;
    await img.decode().catch(() => {});
    sound.papel();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setQual(espera);
    else setVem(espera);
  };

  return (
    <>
      <div className="np-figura tem-outra" data-prof={12} ref={figura} onClick={trocar}>
        {vem === null ? (
          <img src={fotos[qual].src} alt={nome} draggable={false} style={medidas(fotos[qual])} />
        ) : (
          <div className="np-rasgos" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="np-rasgo"
                style={{ '--i': i } as CSSProperties}
                onAnimationEnd={(e) => {
                  if (i < 2 || e.animationName !== 'np-entra') return;
                  setQual(vem);
                  setVem(null);
                }}
              >
                {[qual, vem].map((n) => (
                  <div key={n} className={n === vem ? 'np-vao is-nova' : 'np-vao'}>
                    <div className="np-contra">
                      <div className="np-plano">
                        <img src={fotos[n].src} alt="" style={medidas(fotos[n])} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {retrato &&
        createPortal(
          <button type="button" className="np-outra" onClick={trocar} aria-label={`Ver ${nome}: ${LEGENDAS[espera].toLowerCase()}`}>
            <span>{LEGENDAS[espera]}</span>
            <img key={espera} src={fotos[espera].src} alt="" draggable={false} />
          </button>,
          retrato,
        )}
    </>
  );
}
