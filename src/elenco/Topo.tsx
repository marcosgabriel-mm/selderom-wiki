import { Link } from 'react-router-dom';
import { Voltar } from '../lib/rota';
import { SoundToggle } from '../lib/SoundToggle';

/** Cabeçalho das páginas do elenco (o mesmo do mapa e da linha do tempo). */
export function Topo({ elenco = false }: { elenco?: boolean }) {
  return (
    <header className="el-top">
      <Link to="/" className="el-mark" aria-label="Voltar à página inicial">
        <img src="/favicon.svg" alt="" width={26} height={26} />
      </Link>
      <Voltar />
      <nav className="el-nav">
        {elenco && <Link to="/personagens">Personagens</Link>}
        <Link to="/wiki">Wiki</Link>
        <Link to="/linha-do-tempo">Linha do tempo</Link>
        <Link to="/mapa">Mapa</Link>
        <SoundToggle />
      </nav>
    </header>
  );
}
