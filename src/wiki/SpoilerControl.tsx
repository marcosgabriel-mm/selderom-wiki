import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';

/** "Estou até a sessão [slider 1..max | Tudo]" — corte anti-spoiler global */
export function SpoilerControl({ variant = 'bar' }: { variant?: 'bar' | 'full' }) {
  const { maxSession } = useIndexData();
  const cutoff = useSpoiler((s) => s.cutoff);
  const setCutoff = useSpoiler((s) => s.setCutoff);
  const value = cutoff === null ? maxSession + 1 : Math.min(cutoff, maxSession + 1);
  const label = cutoff === null ? 'Tudo' : `S${String(cutoff).padStart(3, '0')}`;
  const pct = ((value - 1) / maxSession) * 100;
  return (
    <div className={`spoiler-ctl spoiler-ctl--${variant}`} data-active={cutoff !== null}>
      <span className="spoiler-ctl__label">
        <Icon name={cutoff === null ? 'eye' : 'lock'} size={variant === 'full' ? 16 : 13} />
        {variant === 'full' ? 'Estou até a sessão' : 'Até a sessão'}
      </span>
      <input
        type="range"
        min={1}
        max={maxSession + 1}
        step={1}
        value={value}
        style={{ ['--pct' as string]: `${pct}%` }}
        aria-label="Estou até a sessão"
        aria-valuetext={cutoff === null ? 'Tudo' : `sessão ${cutoff}`}
        onChange={(e) => {
          const n = Number(e.target.value);
          setCutoff(n > maxSession ? null : n);
        }}
      />
      <output className="spoiler-ctl__value">{label}</output>
      {variant === 'full' && (
        <button type="button" className="chip-btn" disabled={cutoff === null} onClick={() => setCutoff(null)}>
          Mostrar tudo
        </button>
      )}
    </div>
  );
}
