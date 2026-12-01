import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModelInfo } from './types';

interface Props {
  models: ModelInfo[];
  value: string | null;
  onChange: (id: string) => void;
}

/** Select pesquisável (a lista do OpenRouter passa de 200 modelos). */
export default function ModelPicker({ models, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const current = models.find((m) => m.id === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle
      ? models.filter((m) => m.id.toLowerCase().includes(needle) || m.name.toLowerCase().includes(needle))
      : models;
    return list.slice(0, 120);
  }, [models, q]);

  return (
    <div className="ai-picker" ref={root}>
      <button
        type="button"
        className="ai-picker-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="ai-picker-cur">{current?.name ?? value ?? 'Escolher modelo'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="ai-picker-pop">
          <input
            autoFocus
            className="ai-input"
            placeholder="Buscar modelo…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Buscar modelo"
          />
          <ul role="listbox" aria-label="Modelos">
            {shown.map((m) => (
              <li
                key={m.id}
                role="option"
                aria-selected={m.id === value}
                className={m.id === value ? 'on' : ''}
                onClick={() => {
                  onChange(m.id);
                  setOpen(false);
                  setQ('');
                }}
              >
                <span>{m.name}</span>
                {m.name !== m.id && <small>{m.id}</small>}
              </li>
            ))}
            {!shown.length && <li className="empty">Nenhum modelo encontrado.</li>}
            {models.length > shown.length && !q && <li className="empty">Refine a busca para ver mais…</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
