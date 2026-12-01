interface Props {
  phase: 'loading' | 'ready' | 'entered';
  progress: number;
  onEnter: (withSound: boolean) => void;
}

/** Sobreposição do carregamento. As letras em si são as partículas do WebGL. */
export function Loader({ phase, progress, onEnter }: Props) {
  const pct = Math.round(progress * 100);
  return (
    <div className={`loader loader-${phase}`} aria-live="polite">
      <div className="loader-count">
        <span>{String(pct).padStart(3, '0')}</span>
        <small>acendendo o lampião</small>
      </div>
      <div className="loader-enter" aria-hidden={phase !== 'ready'}>
        <button onClick={() => onEnter(true)} tabIndex={phase === 'ready' ? 0 : -1}>
          Entrar com som
        </button>
        <span className="loader-sep" />
        <button onClick={() => onEnter(false)} tabIndex={phase === 'ready' ? 0 : -1}>
          Entrar em silêncio
        </button>
      </div>
    </div>
  );
}
