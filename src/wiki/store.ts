import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LeftPanel = 'files' | 'search' | 'canvas';
export type RightTab = 'links' | 'outline' | 'local' | 'ai';

/** chave de aba: "home" | "grafo" | "note:<id>" | "canvas:<id>" */
export type TabKey = string;

interface WikiState {
  tabs: TabKey[];
  openFolders: Record<string, boolean>;
  leftOpen: boolean;
  rightOpen: boolean;
  leftPanel: LeftPanel;
  rightTab: RightTab;
  leftW: number;
  rightW: number;
  localDepth: 1 | 2;
  /** ids destacados no grafo (vindos da IA) — não persistido */
  highlight: string[];
  /** notas reveladas "mesmo assim" nesta sessão — não persistido */
  revealed: Record<string, true>;
  recent: string[];

  setTabs: (t: TabKey[]) => void;
  toggleFolder: (path: string, open?: boolean) => void;
  setLeft: (open: boolean, panel?: LeftPanel) => void;
  setRight: (open: boolean, tab?: RightTab) => void;
  setLeftW: (w: number) => void;
  setRightW: (w: number) => void;
  setLocalDepth: (d: 1 | 2) => void;
  setHighlight: (ids: string[]) => void;
  reveal: (id: string) => void;
  pushRecent: (id: string) => void;
}

export const useWiki = create<WikiState>()(
  persist(
    (set) => ({
      tabs: [],
      openFolders: {},
      leftOpen: true,
      rightOpen: true,
      leftPanel: 'files',
      rightTab: 'links',
      leftW: 280,
      rightW: 320,
      localDepth: 1,
      highlight: [],
      revealed: {},
      recent: [],

      setTabs: (tabs) => set({ tabs }),
      toggleFolder: (path, open) =>
        set((s) => ({ openFolders: { ...s.openFolders, [path]: open ?? !s.openFolders[path] } })),
      setLeft: (leftOpen, panel) => set((s) => ({ leftOpen, leftPanel: panel ?? s.leftPanel })),
      setRight: (rightOpen, tab) => set((s) => ({ rightOpen, rightTab: tab ?? s.rightTab })),
      setLeftW: (leftW) => set({ leftW: Math.max(200, Math.min(520, leftW)) }),
      setRightW: (rightW) => set({ rightW: Math.max(240, Math.min(560, rightW)) }),
      setLocalDepth: (localDepth) => set({ localDepth }),
      setHighlight: (highlight) => set({ highlight }),
      reveal: (id) => set((s) => ({ revealed: { ...s.revealed, [id]: true } })),
      pushRecent: (id) => set((s) => ({ recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 12) })),
    }),
    {
      name: 'selderom:wiki',
      partialize: (s) => ({
        tabs: s.tabs,
        openFolders: s.openFolders,
        leftOpen: s.leftOpen,
        rightOpen: s.rightOpen,
        leftPanel: s.leftPanel,
        rightTab: s.rightTab,
        leftW: s.leftW,
        rightW: s.rightW,
        localDepth: s.localDepth,
        recent: s.recent,
      }),
    },
  ),
);

/* ---- rotas <-> chaves de aba ---- */

export function keyFromPath(pathname: string): TabKey {
  let rest = pathname.replace(/^\/wiki\/?/, '');
  try {
    rest = decodeURIComponent(rest);
  } catch {
    /* mantém cru */
  }
  rest = rest.replace(/\/+$/, '');
  if (!rest) return 'home';
  if (rest === 'grafo') return 'grafo';
  if (rest.startsWith('canvas/')) return `canvas:${rest.slice(7)}`;
  return `note:${rest}`;
}

export function pathFromKey(key: TabKey): string {
  if (key === 'home') return '/wiki';
  if (key === 'grafo') return '/wiki/grafo';
  if (key.startsWith('canvas:')) return `/wiki/canvas/${key.slice(7)}`;
  return `/wiki/${key.slice(5)}`;
}

export const noteKey = (id: string): TabKey => `note:${id}`;
