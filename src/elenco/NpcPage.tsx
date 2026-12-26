import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigationType } from 'react-router-dom';
import linhaJson from '../../content/linha-do-tempo.json';
import { loadIndex, mediaFor } from '../landing/media';
import { sound } from '../lib/audio';
import type { LinhaDoTempo, SiteIndex } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { allowed, useSpoiler } from '../lib/spoiler';
import { STATUS, figurante, grupos, inicialDe, noCorte, type FichaNpc, type Figurante } from './dados';
import { avisarChegada } from './passagem';
import { useProfundidade } from './profundidade';
import { Tear, type Encontro } from './Tear';
import { Topo } from './Topo';
import { Troca } from './Troca';
import { Vizinhos } from './Vizinhos';
import './elenco.css';
import './npc.css';

const eventos = new Map((linhaJson as unknown as LinhaDoTempo).eventos.filter((e) => e.publicado !== false).map((e) => [e.id, e]));

/** Página de quem não joga: uma tela só. De um lado o retrato, do outro o que a mesa viu da pessoa, ligado a quem estava lá. */
export function NpcPage({ ficha }: { ficha: FichaNpc }) {
  const corte = useSpoiler((s) => s.cutoff);
  const chegada = useNavigationType();
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const quem = figurante(ficha.id)!;
  const f = noCorte(quem, corte);
  const grupo = grupos.find((g) => g.id === quem.grupo)!;

  const encontros = useMemo<Encontro[]>(
    () =>
      ficha.encontros.flatMap(({ evento, texto, com }) => {
        const ev = eventos.get(evento);
        if (!ev || !allowed(ev.revelado ?? ev.sessoes?.[1], corte)) return [];
        const gente = com.flatMap((id) => {
          const x = figurante(id);
          const visto = x && noCorte(x, corte);
          return visto ? [visto] : [];
        });
        return [{ ev, texto, com: gente }];
      }),
    [ficha, corte],
  );

  useLayoutEffect(() => {
    if (chegada !== 'POP') scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = `${quem.nome} · Selderom`;
  }, [quem]);

  if (!f) return <Navigate to={`/personagens?grupo=${quem.grupo}`} replace />;

  const situacao = f.rotulo || STATUS[f.status];

  return (
    <div className={`np-page st-${f.status}`} style={{ '--pc': ficha.cor ?? grupo.cor, '--pa': ficha.acento ?? grupo.acento } as CSSProperties}>
      <div className="grain" aria-hidden />
      <Topo elenco />

      <main className="np-palco">
        <Retrato f={f} ficha={ficha} index={index} />
        <div className="np-lado">
          <header>
            <p className="np-papel">
              {f.papel}
              {situacao && <span>{situacao}</span>}
            </p>
            <h1>{f.nome}</h1>
            <p className="np-abertura">{ficha.abertura}</p>
            {f.nota && (
              <Link className="np-link" to={`/wiki/${noteIdFromPath(f.nota)}`}>
                Ler a ficha <span aria-hidden>→</span>
              </Link>
            )}
            {ficha.objeto && (
              <Link className="np-link" to={`/relicario/${ficha.objeto.id}`}>
                {ficha.objeto.texto} <span aria-hidden>→</span>
              </Link>
            )}
          </header>
          {encontros.length > 0 && <Tear encontros={encontros} index={index} morto={f.status === 'morto'} />}
        </div>
      </main>

      <Vizinhos f={f} />
    </div>
  );
}

/**
 * O retrato sangra pela borda da tela. Três casos: arte nova (a figura passa por cima da moldura),
 * arte antiga (a imagem enche a moldura) e nenhuma (a inicial em tinta, com ecos do contorno que se afastam com o mouse).
 */
function Retrato({ f, ficha, index }: { f: Figurante; ficha: FichaNpc; index: SiteIndex | null }) {
  const caixa = useRef<HTMLDivElement>(null);
  const antiga = ficha.recorte ? null : mediaFor(index, f.imagem ?? '');
  const src = ficha.recorte?.src ?? antiga?.src;
  const caso = ficha.recorte ? 'recorte' : f.imagem ? 'antiga' : 'vazia';
  const inicial = inicialDe(f);

  // a carta só vira esta figura quando há o que desenhar
  useLayoutEffect(() => {
    if (caso === 'vazia') return avisarChegada();
    if (!src) return;
    const img = new Image();
    img.src = src;
    img.decode().then(avisarChegada, avisarChegada);
  }, [caso, src]);

  useProfundidade(caixa, src);

  return (
    <div className={`np-retrato is-${caso}${f.mesclar ? ' is-mesclada' : ''}`} ref={caixa}>
      <div className="np-moldura" aria-hidden />
      <div className="np-janela">
        {caso === 'vazia' ? (
          <div className="np-inicial" role="img" aria-label={`${f.nome}, ainda sem retrato`}>
            {[34, 22, 12].map((k, i) => (
              <span key={k} className="is-eco" data-prof={k} style={{ '--e': 3 - i } as CSSProperties}>
                {inicial}
              </span>
            ))}
            <span data-prof="-6">{inicial}</span>
          </div>
        ) : ficha.recorte && ficha.outra ? (
          <Troca nome={f.nome} fotos={[ficha.recorte, ficha.outra]} />
        ) : (
          src && (
            <div className="np-figura" data-prof={ficha.recorte ? 12 : 8}>
              <img
                src={src}
                alt={f.nome}
                draggable={false}
                style={ficha.recorte ? ({ '--h': ficha.recorte.altura, '--x': ficha.recorte.x } as CSSProperties) : { objectPosition: f.foco }}
              />
            </div>
          )
        )}
      </div>
      {caso === 'vazia' && <p className="np-sem">Ainda sem retrato</p>}
    </div>
  );
}
