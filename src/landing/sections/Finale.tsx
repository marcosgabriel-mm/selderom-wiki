import { Link } from 'react-router-dom';

/**
 * O texto dos registros. Fica no palco do mapa (World.tsx), por cima do grafo em que o mapa se transforma.
 */
export function Registros() {
  return (
    <div className="final-copy">
      <p className="eyebrow">Os registros</p>
      <h2>Nada aqui está sozinho.</h2>
      <p>
        Cada ponto é uma nota; cada fio, algo que ainda é verdade. Puxe um nome e outro vem junto. Se perder o fio,
        pergunte à IA: ela só sabe o que está escrito aqui.
      </p>
      <div className="final-actions">
        <Link className="btn" to="/wiki">
          Abrir os arquivos
        </Link>
        <Link className="btn btn-ghost" to="/wiki/grafo">
          Abrir o grafo
        </Link>
      </div>
    </div>
  );
}

/** Fechamento: o rodapé, logo depois do grafo. */
export function Finale() {
  return (
    <section id="final" className="final">
      <footer className="final-foot">
        <span>Selderom · registros da mesa</span>
        <span>Escrito por quem estava lá.</span>
      </footer>
    </section>
  );
}
