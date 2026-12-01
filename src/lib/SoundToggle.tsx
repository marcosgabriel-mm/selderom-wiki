import { useEffect, useState } from 'react';
import { sound } from './audio';

/** Botão de som (equalizador animado). Mesmo motor em todas as páginas. */
export function SoundToggle({ className = '' }: { className?: string }) {
  const [on, setOn] = useState(sound.on);
  useEffect(() => sound.subscribe(setOn), []);
  return (
    <button
      type="button"
      className={`sound-toggle ${on ? 'is-on' : ''} ${className}`}
      onClick={() => sound.toggle()}
      aria-label={on ? 'Desligar som ambiente' : 'Ligar som ambiente'}
      aria-pressed={on}
      title={on ? 'Desligar som' : 'Ligar som'}
    >
      <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={i * 4.5}
            y={on ? 2 + ((i * 3) % 6) : 6}
            width="2"
            height={on ? 10 - ((i * 3) % 6) : 2}
            rx="1"
            fill="currentColor"
            className={on ? 'bar on' : 'bar'}
            style={{ animationDelay: `${i * 0.13}s` }}
          />
        ))}
      </svg>
    </button>
  );
}
