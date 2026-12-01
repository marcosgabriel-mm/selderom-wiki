import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import mapaJson from '../../../content/mapa.json';
import type { SiteIndex } from '../../lib/content-types';
import { mediaFor } from '../media';
import { live } from '../store';

const world = mapaJson.mapas[0];

/** Prévia do mapa: pergaminho inclinado em 3D (CSS), com névoa e pinos de luz. */
export function World({ index }: { index: SiteIndex | null }) {
  const media = mediaFor(index, world.imagem);
  const plane = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const el = plane.current;
      if (el && !live.reducedMotion) {
        el.style.setProperty('--mx', live.mouse.x.toFixed(3));
        el.style.setProperty('--my', live.mouse.y.toFixed(3));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section id="mundo" className="mundo">
      <header className="sec-head">
        <p className="eyebrow">O mundo</p>
        <h2>O mapa termina onde a gente parou de andar.</h2>
      </header>
      <Link className="mundo-viewport" to="/mapa" aria-label="Abrir o mapa interativo">
        <div className="mundo-plane" ref={plane}>
          {media && <img src={media.src} alt="Mapa de Selderom" draggable={false} />}
          {world.pinos.map((p) => (
            <span
              key={p.id}
              className={`pin ${'destaque' in p && p.destaque ? 'pin-big' : ''} ${p.nome === '???' ? 'pin-mystery' : ''}`}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            >
              <i />
              <b>{p.nome}</b>
            </span>
          ))}
          <div className="mundo-fog" />
        </div>
        <span className="mundo-cta">Abrir o mapa</span>
      </Link>
    </section>
  );
}
