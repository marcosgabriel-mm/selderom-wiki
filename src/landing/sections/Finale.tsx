import { Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';

const GraphTeaser = lazy(() => import('../../graph/GraphTeaser'));

/** Fechamento: o vault inteiro como grafo 3D e a porta para o wiki. */
export function Finale() {
  return (
    <section id="final" className="final">
      <div className="final-graph">
        <Suspense fallback={null}>
          <GraphTeaser />
        </Suspense>
      </div>
      <div className="final-copy">
        <p className="eyebrow">Os registros</p>
        <h2>Nada aqui está sozinho.</h2>
        <p>
          Cada ponto é uma nota; cada fio, algo que ainda é verdade. Puxe um nome e ele traz outro junto. Se
          se perder, pergunte à IA, que só sabe o que está escrito aqui.
        </p>
        <div className="final-actions">
          <Link className="btn" to="/wiki">
            Explorar os arquivos
          </Link>
          <Link className="btn btn-ghost" to="/wiki/grafo">
            Abrir o grafo
          </Link>
        </div>
      </div>
      <footer className="final-foot">
        <span>Selderom · registros da mesa</span>
        <span>Escrito por quem estava lá.</span>
      </footer>
    </section>
  );
}
