import { lazy, Suspense, useEffect, type ComponentType, type LazyExoticComponent } from 'react';
import { NavLink, Link, Navigate, useParams } from 'react-router-dom';
import { Topo } from '../elenco/Topo';
import { sound } from '../lib/audio';
import { allowed, useSpoiler } from '../lib/spoiler';
import { objetos, type Objeto } from './dados';
import '../elenco/elenco.css';
import './relicario.css';

type Peca = LazyExoticComponent<ComponentType<{ o: Objeto }>>;
/** cada objeto traz a própria cena e o próprio gesto */
const PECAS: Record<string, Peca> = {
  'luva-do-doutor': lazy(() => import('./luva/PecaLuva')),
  'orbe-verde': lazy(() => import('./orbe/PecaOrbe')),
  'pedra-negra': lazy(() => import('./pedra/PecaPedra')),
  'sinete-da-rainha': lazy(() => import('./sinete/PecaSinete')),
  'lampiao-das-almas': lazy(() => import('./lampiao/PecaLampiao')),
};

/** a fila de objetos: troca sem voltar para a vitrine */
function Fila({ corte }: { corte: number | null }) {
  return (
    <nav className="rl-fila" aria-label="Objetos do relicário">
      {objetos.map((x) => {
        const visto = allowed(x.sessao, corte);
        return (
          <NavLink key={x.id} to={`/relicario/${x.id}`} aria-label={visto ? x.nome : `Coberto até a sessão ${x.sessao}`}>
            {visto ? <img src={`/relicario/vitrine/${x.id}-p.webp`} alt="" width={64} height={64} /> : <i aria-hidden />}
            <span>{visto ? x.curto : 'Coberto'}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

/** A vitrine: os objetos apagados na prateleira. A luz vai com quem olha. */
function Vitrine({ corte }: { corte: number | null }) {
  return (
    <div className="rl-vitrine">
      <header>
        <p className="eyebrow">Relicário</p>
        <h1>O que passou de mão em mão</h1>
        <p>Um veio no braço do dono, um saiu de um bolso, outro de um cofre, dois do corpo de quem caiu. {allowed(58, corte) && 'Nenhum está com a mesa hoje. '}Aqui dá para pegar.</p>
      </header>
      <ul>
        {objetos.map((x) => {
          const visto = allowed(x.sessao, corte);
          return (
            <li key={x.id}>
              <Link to={`/relicario/${x.id}`} className={visto ? undefined : 'is-coberto'}>
                {visto ? <img src={`/relicario/vitrine/${x.id}.webp`} alt="" width={800} height={800} /> : <i aria-hidden />}
                <h2>{visto ? x.nome : 'Coberto'}</h2>
                <span>Sessão {x.sessao}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Os objetos da campanha na mão: cada um gira, chega perto e responde de um jeito. */
export default function RelicarioPage() {
  const { id } = useParams();
  const corte = useSpoiler((s) => s.cutoff);
  const o = objetos.find((x) => x.id === id);
  useEffect(() => {
    sound.scene('mapa');
    document.title = `${o?.nome ?? 'Relicário'} · Selderom`;
  }, [o]);
  if (id && !o) return <Navigate to="/relicario" replace />;
  const Peca = o && PECAS[o.id];
  return (
    <div className="rl-page">
      <div className="grain" aria-hidden />
      <Topo elenco relicario={!!o} />
      <main>
        {!o || !Peca ? (
          <Vitrine corte={corte} />
        ) : allowed(o.sessao, corte) ? (
          <Suspense fallback={<div className="rl-palco" />}>
            <Peca key={o.id} o={o} />
          </Suspense>
        ) : (
          <div className="rl-coberto">
            <p className="eyebrow">Relicário</p>
            <h1>Coberto</h1>
            <p>
              Este objeto aparece na sessão {o.sessao}, e você parou na {corte}. O pano sai quando você chegar lá.
            </p>
          </div>
        )}
        {o && <Fila corte={corte} />}
      </main>
    </div>
  );
}
