import { Canvas } from '@react-three/fiber';
import { Suspense, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { allowed, useSpoiler } from '../../lib/spoiler';
import type { Objeto } from '../dados';

/** longe: olha e gira · perto: a mão encosta · aberto: vale desde que começa a acontecer */
export type Fase = 'longe' | 'perto' | 'aberto';

interface Props {
  o: Objeto;
  palco: RefObject<HTMLDivElement | null>;
  leve: boolean;
  fase: Fase;
  pronto: boolean;
  falhou: boolean;
  /** a cena acabou de abrir: entra o texto do fim */
  completo: boolean;
  onPerto: () => void;
  onLonge: () => void;
  onFecha: () => void;
  /** os botões do gesto, para teclado e para quem não arrasta */
  controles: ReactNode;
  /** o que mudou, dito para leitor de tela */
  aviso: string;
  /** o que fica entre a cena e o texto */
  sobre?: ReactNode;
  /** a cena, ou nada enquanto os dados não chegam */
  children: ReactNode;
}

/** A moldura de todo objeto do relicário: o canvas, os três textos e os botões. */
export function Palco({ o, palco, leve, fase, pronto, falhou, completo, onPerto, onLonge, onFecha, controles, aviso, sobre, children }: Props) {
  const corte = useSpoiler((s) => s.cutoff);
  const fim = allowed(o.aberto.sessao, corte) ? o.aberto : (o.aberto.antes ?? o.aberto);
  return (
    <div className={`rl-palco is-${fase} ${pronto ? 'is-pronto' : ''} ${completo ? 'is-completo' : ''}`} ref={palco} data-peca={o.id}>
      <div className="rl-canvas webgl" role="img" aria-label={o.descricao}>
        {children && (
          <Canvas shadows dpr={leve ? [1, 1.5] : [1, 1.75]} camera={{ fov: 30, near: 0.1, far: 60, position: [0, 0.4, 8] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
            <color attach="background" args={['#050506']} />
            <Suspense fallback={null}>{children}</Suspense>
          </Canvas>
        )}
      </div>
      <div className="rl-vinheta" aria-hidden />
      {sobre}

      {!pronto && <p className="rl-chega">{falhou ? 'O objeto não chegou. Recarregue a página.' : 'Acendendo o lampião'}</p>}

      <div className="rl-texto" inert={fase !== 'longe'}>
        <p className="eyebrow">Relicário, sessão {o.sessao}</p>
        <h1>{o.nome}</h1>
        <p>{o.fechado}</p>
        <button type="button" className="btn" disabled={!pronto} onClick={onPerto}>
          {o.chega}
        </button>
      </div>

      <div className="rl-gesto" inert={fase !== 'perto'}>
        <p>{o.gesto}</p>
        {controles}
        <button type="button" className="rl-sai" onClick={onLonge}>
          Afastar
        </button>
        <p className="sr-only" role="status">
          {aviso}
        </p>
      </div>

      <div className="rl-texto rl-fim" inert={!completo}>
        <h2>{fim.titulo}</h2>
        <p>{fim.texto}</p>
        <div className="rl-botoes">
          <button type="button" className="btn" onClick={onFecha}>
            {o.fecha}
          </button>
          {o.porta && allowed(o.porta.sessao, corte) && (
            <Link className="btn btn-ghost" to={o.porta.para}>
              {o.porta.texto}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
