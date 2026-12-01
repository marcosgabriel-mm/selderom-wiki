import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { keyFromPath, noteKey, pathFromKey, useWiki, type TabKey } from './store';

export interface OpenOpts {
  newTab?: boolean;
  hash?: string;
}

/** Navegação por abas: substitui a aba de nota atual (como o Obsidian) ou abre outra. */
export function useNav() {
  const navigate = useNavigate();
  const loc = useLocation();

  const openKey = useCallback(
    (key: TabKey, opts: OpenOpts = {}) => {
      const { tabs, setTabs } = useWiki.getState();
      const cur = keyFromPath(window.location.pathname);
      if (!tabs.includes(key)) {
        const replaceable = !opts.newTab && tabs.includes(cur) && cur.startsWith('note:');
        setTabs(replaceable ? tabs.map((t) => (t === cur ? key : t)) : [...tabs, key]);
      }
      const hash = opts.hash ? (opts.hash.startsWith('#') ? opts.hash : `#${opts.hash}`) : '';
      navigate(pathFromKey(key) + hash);
    },
    [navigate],
  );

  const openNote = useCallback((id: string, opts?: OpenOpts) => openKey(noteKey(id), opts), [openKey]);

  const closeTab = useCallback(
    (key: TabKey) => {
      const { tabs, setTabs } = useWiki.getState();
      const i = tabs.indexOf(key);
      if (i < 0) return;
      const next = tabs.filter((t) => t !== key);
      setTabs(next);
      if (keyFromPath(window.location.pathname) === key) {
        const target = next[i] ?? next[i - 1];
        navigate(target ? pathFromKey(target) : '/wiki');
      }
    },
    [navigate],
  );

  return { openKey, openNote, closeTab, location: loc, navigate };
}
