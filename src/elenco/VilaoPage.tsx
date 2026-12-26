import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigationType } from 'react-router-dom';
import { antagonistas } from '../landing/data';
import { loadIndex } from '../landing/media';
import { sound } from '../lib/audio';
import type { SiteIndex } from '../lib/content-types';
import { allowed, useSpoiler } from '../lib/spoiler';
import { Cartaz } from './Cartaz';
import { Costura, cena } from './Costura';
import { figurante, noCorte } from './dados';
import { Dito, Lamina } from './Lamina';
import { avisarChegada } from './passagem';
import { Rosto } from './Tear';
import { Topo } from './Topo';
import type { FichaVilao } from './viloes';
import { Vizinhos } from './Vizinhos';
import './elenco.css';
import './npc.css';
import './vilao.css';

/** pontas do fio cortado, soltas: uma para cada coisa que a pessoa deixou */
const PONTAS = ['M20 0C20 26 8 34 14 56S26 74 20 90', 'M20 0C20 20 30 34 24 52S12 72 20 90', 'M20 0C20 30 10 40 18 60S28 78 20 90'];

/**
 * A página de quem está do outro lado: em vez do escuro do resto do site, papel claro com a figura em tinta.
 * Quem viveu com duas caras abre com a lâmina; os outros, com o cartaz.
 */
export function VilaoPage({ v }: { v: FichaVilao }) {
  const corte = useSpoiler((s) => s.cutoff);
  const chegada = useNavigationType();
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const quem = figurante(v.id)!;
  const f = noCorte(quem, corte);
  const caras = v.duasCaras;

  useLayoutEffect(() => {
    if (chegada !== 'POP') scrollTo(0, 0);
    const artes = caras ? [caras.papel.arte.src, caras.tinta.arte.src] : v.arte ? [v.arte.src] : [];
    Promise.all(
      artes.map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode();
      }),
    ).then(avisarChegada, avisarChegada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    loadIndex().then(setIndex);
    document.title = `${caras ? `${caras.papel.nome} e ${caras.tinta.nome}` : quem.nome} · Selderom`;
    if (v.nota === undefined) {
      sound.scene('mapa');
      return;
    }
    sound.scene('filhas');
    sound.daughters(v.nota, antagonistas.filhas);
    return () => sound.daughters(-1, []);
  }, [v, caras, quem]);

  if (!f || f.fechada) return <Navigate to={`/personagens?grupo=${quem.grupo}`} replace />;

  const ficou = v.ficou.flatMap((x) => {
    if (!allowed(x.sessao, corte)) return [];
    const alguem = figurante(x.id ?? '');
    return [{ ...x, f: alguem && noCorte(alguem, corte) }];
  });

  return (
    <div className={`vl-page st-${f.status}${caras ? ' tem-lamina' : ''}`} style={{ '--pa': v.acento } as CSSProperties}>
      <div className="grain" aria-hidden />
      <Topo elenco />
      <main>
        {caras ? (
          <>
            <Lamina caras={caras} />
            <section className="vl-ditos">
              <Dito lado="papel" cara={caras.papel} />
              <Dito lado="tinta" cara={caras.tinta} />
            </section>
          </>
        ) : (
          <Cartaz v={v} f={f} corte={corte} />
        )}
        <Costura v={v} index={index} corte={corte} />
        {ficou.length > 0 && (
          <section className="vl-ficou" aria-labelledby="vl-ficou">
            <h2 id="vl-ficou">{v.tituloFicou ?? 'O que ficou'}</h2>
            <ul style={{ '--n': ficou.length } as CSSProperties}>
              {ficou.map((x, i) => (
                <li key={x.nome}>
                  <svg viewBox="0 0 40 90" width={40} height={90} aria-hidden>
                    <path d={PONTAS[i % PONTAS.length]} />
                  </svg>
                  <h3>{x.objeto ? <Link to={`/relicario/${x.objeto}`}>{x.nome}</Link> : x.nome}</h3>
                  <p>{x.texto}</p>
                  {x.f && <Rosto f={x.f} index={index} />}
                </li>
              ))}
            </ul>
          </section>
        )}
        {(v.eco || v.fecho) && cena(v.fim.evento, corte) && (
          <section className={`vl-eco${v.fecho ? ` tem-fecho de-${v.fecho.length}` : ''}`}>
            {v.eco && (
              <blockquote>
                <p>{v.eco.frase}</p>
                <cite>{v.eco.de}</cite>
              </blockquote>
            )}
            {v.fecho?.map((x) => <img key={x.src} src={x.src} alt={x.alt} width={1024} height={1536} loading="lazy" draggable={false} />)}
          </section>
        )}
      </main>
      <Vizinhos f={f} />
    </div>
  );
}
