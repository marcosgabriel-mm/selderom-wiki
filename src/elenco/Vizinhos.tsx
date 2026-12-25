import { Link } from 'react-router-dom';
import { useSpoiler } from '../lib/spoiler';
import { destino, grupos, noCorte, todos, type Figurante } from './dados';

/** O pé das páginas de NPC: o grupo da pessoa e quem mais está nele. */
export function Vizinhos({ f }: { f: Figurante }) {
  const corte = useSpoiler((s) => s.cutoff);
  const grupo = grupos.find((g) => g.id === f.grupo)!;
  const gente = todos.flatMap((x) => (x.grupo === f.grupo && x.status !== 'oculto' ? (noCorte(x, corte) ?? []) : []));
  return (
    <nav className="np-grupo" aria-label={grupo.nome}>
      <Link to={`/personagens?grupo=${grupo.id}`}>{grupo.nome}</Link>
      <ul>
        {gente.map((x) => {
          const para = destino(x);
          return (
            <li key={x.id}>
              {para && x.id !== f.id ? <Link to={para}>{x.nome}</Link> : <span aria-current={x.id === f.id ? 'page' : undefined}>{x.nome}</span>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
