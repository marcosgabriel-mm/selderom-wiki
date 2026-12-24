import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getIndex, type VaultIndex } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { sound } from '../lib/audio';
import { useVoltar } from '../lib/rota';
import { SoundToggle } from '../lib/SoundToggle';
import { CanvasView } from './CanvasView';
import { IndexCtx, useIndexData } from './ctx';
import { GraphView } from './GraphView';
import { Home } from './Home';
import { Icon, type IconName } from './icons';
import { useNav } from './nav';
import { NoteView } from './NoteView';
import { Lightbox, PagePreview } from './Overlays';
import { RightPanel } from './RightPanel';
import { QuickSwitcher, SearchPane } from './Search';
import { SpoilerControl } from './SpoilerControl';
import { keyFromPath, noteKey, useWiki, type LeftPanel } from './store';
import { Explorer } from './Tree';
import './wiki.css';

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

function tabLabel(key: string, index: VaultIndex): { title: string; icon: IconName } {
  if (key === 'home') return { title: 'Início', icon: 'home' };
  if (key === 'grafo') return { title: 'Grafo', icon: 'graph' };
  if (key.startsWith('canvas:')) return { title: index.metaById.get(key.slice(7))?.title ?? 'Canvas', icon: 'canvas' };
  const id = key.slice(5);
  return { title: index.metaById.get(id)?.title ?? id.split('/').pop() ?? id, icon: 'file' };
}

function Resizer({ side }: { side: 'left' | 'right' }) {
  const setLeftW = useWiki((s) => s.setLeftW);
  const setRightW = useWiki((s) => s.setRightW);
  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const root = el.closest('.wiki') as HTMLElement;
    const move = (ev: PointerEvent) => {
      const r = root.getBoundingClientRect();
      if (side === 'left') setLeftW(ev.clientX - r.left - 44);
      else setRightW(r.right - ev.clientX);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      document.body.classList.remove('wiki-resizing');
    };
    document.body.classList.add('wiki-resizing');
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };
  const nudge = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
    if (!d) return;
    if (side === 'left') setLeftW(useWiki.getState().leftW + d);
    else setRightW(useWiki.getState().rightW - d);
  };
  return <div className={`resizer resizer--${side}`} role="separator" aria-orientation="vertical" tabIndex={0} onPointerDown={start} onKeyDown={nudge} />;
}

export default function WikiApp() {
  const [index, setIndex] = useState<VaultIndex | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getIndex().then(setIndex, () => setFailed(true));
  }, []);

  if (failed)
    return (
      <div className="wiki wiki--boot">
        <div className="empty-state">
          <h2>Não foi possível carregar os registros.</h2>
          <p>Os dados do wiki (<code>/data/index.json</code>) não responderam. Gere o conteúdo com <code>npm run content</code> e recarregue.</p>
          <button type="button" className="btn" onClick={() => location.reload()}>Tentar de novo</button>
        </div>
      </div>
    );
  if (!index)
    return (
      <div className="wiki wiki--boot">
        <div className="gv-loading"><span className="spinner" /> Abrindo os registros…</div>
      </div>
    );
  return (
    <IndexCtx.Provider value={index}>
      <Shell index={index} />
    </IndexCtx.Provider>
  );
}

function Shell({ index }: { index: VaultIndex }) {
  const { pathname } = useLocation();
  const { openKey, closeTab } = useNav();
  const voltar = useVoltar();
  const key = keyFromPath(pathname);
  const tabs = useWiki((s) => s.tabs);
  const setTabs = useWiki((s) => s.setTabs);
  const leftOpen = useWiki((s) => s.leftOpen);
  const rightOpen = useWiki((s) => s.rightOpen);
  const leftPanel = useWiki((s) => s.leftPanel);
  const rightTab = useWiki((s) => s.rightTab);
  const leftW = useWiki((s) => s.leftW);
  const rightW = useWiki((s) => s.rightW);
  const setLeft = useWiki((s) => s.setLeft);
  const setRight = useWiki((s) => s.setRight);
  const cutoff = useSpoiler((s) => s.cutoff);
  const mobile = useMedia('(max-width: 859px)');
  const [switcher, setSwitcher] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [drawer, setDrawer] = useState<'left' | 'right' | null>(null);
  const [visited, setVisited] = useState<Set<string>>(() => new Set());

  // chave da rota sempre tem uma aba
  useEffect(() => {
    const t = useWiki.getState().tabs;
    if (!t.includes(key)) setTabs([...t, key]);
    setVisited((v) => (v.has(key) ? v : new Set(v).add(key)));
  }, [key, setTabs]);

  // fecha gavetas ao navegar
  useEffect(() => setDrawer(null), [pathname]);

  // som ambiente continua (mais baixo); ?ia=1 abre o painel da IA (volta do login OpenRouter)
  useEffect(() => {
    sound.scene('wiki');
    if (new URLSearchParams(location.search).get('ia') === '1') {
      setRight(true, 'ai');
      if (window.matchMedia('(max-width: 859px)').matches) setDrawer('right');
      history.replaceState(history.state, '', location.pathname);
    }
  }, [setRight]);

  const noteId = key.startsWith('note:') ? key.slice(5) : null;
  const canvasId = key.startsWith('canvas:') ? key.slice(7) : null;
  const meta = noteId ? index.metaById.get(noteId) : canvasId ? index.metaById.get(canvasId) : undefined;

  useEffect(() => {
    const base = key === 'home' ? 'Registros' : key === 'grafo' ? 'Grafo' : (meta?.title ?? 'Nota não encontrada');
    document.title = `${base} · Selderom`;
  }, [key, meta]);

  /* atalhos globais */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const lower = e.key.toLowerCase();
      if (lower === 'k' || lower === 'o') {
        e.preventDefault();
        setSwitcher(true);
      } else if (lower === 'g' && !e.shiftKey) {
        e.preventDefault();
        openKey('grafo');
      } else if (lower === 'w' && !e.altKey) {
        e.preventDefault();
        closeTab(keyFromPath(window.location.pathname));
      }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [openKey, closeTab]);

  /* cliques delegados: wikilinks e imagens */
  useEffect(() => {
    const targetKey = (id: string) => (index.metaById.get(id)?.kind === 'canvas' ? `canvas:${id}` : noteKey(id));
    const click = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      const a = t?.closest?.<HTMLAnchorElement>('a.wl[data-note]');
      if (a && a.closest('.wiki')) {
        if (e.button !== 0) return;
        e.preventDefault();
        const href = a.getAttribute('href') ?? '';
        const hash = href.includes('#') ? href.slice(href.indexOf('#')) : '';
        openKey(targetKey(a.dataset.note!), { newTab: e.ctrlKey || e.metaKey, hash });
        return;
      }
      const img = t?.closest?.<HTMLImageElement>('.wiki img.embed');
      if (img) {
        e.preventDefault();
        setLightbox({ src: img.currentSrc || img.src, alt: img.alt });
      }
    };
    const aux = (e: MouseEvent) => {
      if (e.button !== 1) return;
      const a = (e.target as HTMLElement | null)?.closest?.<HTMLAnchorElement>('a.wl[data-note]');
      if (a && a.closest('.wiki')) {
        e.preventDefault();
        const href = a.getAttribute('href') ?? '';
        openKey(targetKey(a.dataset.note!), { newTab: true, hash: href.includes('#') ? href.slice(href.indexOf('#')) : '' });
      }
    };
    document.addEventListener('click', click);
    document.addEventListener('auxclick', aux);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('auxclick', aux);
    };
  }, [openKey, index]);

  const ribbon = (panel: LeftPanel) => {
    if (mobile) {
      setLeft(true, panel);
      setDrawer('left');
    } else if (leftOpen && leftPanel === panel) setLeft(false);
    else setLeft(true, panel);
  };

  const visibleTabs = useMemo(() => (tabs.includes(key) ? tabs : [...tabs, key]), [tabs, key]);
  const curLabel = tabLabel(key, index);
  const leftShown = mobile ? drawer === 'left' : leftOpen;
  const rightShown = mobile ? drawer === 'right' : rightOpen;
  const scrollPane = key !== 'grafo' && !canvasId;

  const tabRefs = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => {
    tabRefs.current[key]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [key, tabs.length]);

  const wikiStyle = {
    ['--left-w' as string]: `${leftW}px`,
    ['--right-w' as string]: `${rightW}px`,
  };

  const onTabKey = useCallback(
    (e: React.KeyboardEvent, i: number) => {
      const n = visibleTabs.length;
      let to = -1;
      if (e.key === 'ArrowRight') to = (i + 1) % n;
      else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n;
      else if (e.key === 'Delete') closeTab(visibleTabs[i]);
      if (to >= 0) {
        e.preventDefault();
        openKey(visibleTabs[to]);
        tabRefs.current[visibleTabs[to]]?.focus();
      }
    },
    [visibleTabs, openKey, closeTab],
  );

  return (
    <div
      className={`wiki${leftShown && !mobile ? ' has-left' : ''}${rightShown && !mobile ? ' has-right' : ''}${mobile ? ' is-mobile' : ''}`}
      style={wikiStyle}
    >
      <div className="grain wiki-grain" aria-hidden />
      {/* fita de ícones */}
      <nav className="ribbon" aria-label="Navegação do wiki">
        <Link to="/" className="ribbon-mark" aria-label="Voltar à página inicial" title="Voltar à página inicial">
          <img src="/favicon.svg" alt="" width={24} height={24} />
        </Link>
        <button type="button" className="ribbon-btn" aria-label="Voltar" title="Voltar para a página anterior" onClick={voltar}>
          <Icon name="back" size={20} />
        </button>
        <RibbonBtn icon="home" label="Início" active={key === 'home'} onClick={() => openKey('home')} />
        <RibbonBtn icon="files" label="Arquivos" active={leftShown && leftPanel === 'files'} onClick={() => ribbon('files')} />
        <RibbonBtn icon="search" label="Buscar (Ctrl+K)" active={leftShown && leftPanel === 'search'} onClick={() => ribbon('search')} />
        <RibbonBtn icon="graph" label="Grafo (Ctrl+G)" active={key === 'grafo'} onClick={() => openKey('grafo')} />
        <RibbonBtn icon="canvas" label="Canvas" active={leftShown && leftPanel === 'canvas'} onClick={() => ribbon('canvas')} />
        <div className="ribbon-grow" />
        <RibbonBtn
          icon="ai"
          label="IA"
          active={rightShown && rightTab === 'ai'}
          onClick={() => {
            if (mobile) {
              setRight(true, 'ai');
              setDrawer('right');
            } else if (rightOpen && rightTab === 'ai') setRight(false);
            else setRight(true, 'ai');
          }}
        />
        <SoundToggle className="ribbon-sound" />
      </nav>

      {/* barra lateral esquerda */}
      <aside className={`side side--left${leftShown ? ' is-open' : ''}`} aria-label="Barra lateral" aria-hidden={!leftShown}>
        {leftPanel === 'files' && <Explorer onNavigate={() => mobile && setDrawer(null)} />}
        {leftPanel === 'search' && leftShown && <SearchPane onNavigate={() => mobile && setDrawer(null)} />}
        {leftPanel === 'canvas' && <CanvasList onNavigate={() => mobile && setDrawer(null)} />}
        {!mobile && leftShown && <Resizer side="left" />}
      </aside>

      {/* centro */}
      <div className="wiki-center">
        {mobile ? (
          <div className="titlebar">
            <button type="button" className="icon-btn" aria-label="Abrir arquivos" onClick={() => ((setLeft(true), setDrawer('left')))}>
              <Icon name="menu" size={20} />
            </button>
            <div className="titlebar-title"><Icon name={curLabel.icon} size={14} /><span>{curLabel.title}</span></div>
            <button type="button" className="icon-btn" aria-label="Buscar" onClick={() => setSwitcher(true)}><Icon name="search" size={19} /></button>
            <button type="button" className="icon-btn" aria-label="Painel de links" onClick={() => ((setRight(true), setDrawer('right')))}>
              <Icon name="panelRight" size={19} />
            </button>
          </div>
        ) : (
          <div className="tabbar">
            <button type="button" className="icon-btn" aria-label={leftOpen ? 'Recolher barra lateral' : 'Abrir barra lateral'} onClick={() => setLeft(!leftOpen)}>
              <Icon name="panelLeft" size={17} />
            </button>
            <div className="tabs" role="tablist" aria-label="Abas abertas">
              {visibleTabs.map((t, i) => {
                const l = tabLabel(t, index);
                const on = t === key;
                return (
                  <div
                    key={t}
                    className={`tab${on ? ' is-active' : ''}`}
                    onAuxClick={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        closeTab(t);
                      }
                    }}
                    onMouseDown={(e) => e.button === 1 && e.preventDefault()}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={on}
                      tabIndex={on ? 0 : -1}
                      ref={(el) => {
                        tabRefs.current[t] = el;
                      }}
                      className="tab-main"
                      title={l.title}
                      onClick={() => openKey(t)}
                      onKeyDown={(e) => onTabKey(e, i)}
                    >
                      <Icon name={l.icon} size={13} />
                      <span>{l.title}</span>
                    </button>
                    <button type="button" className="tab-x" aria-label={`Fechar ${l.title}`} onClick={() => closeTab(t)}>
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                );
              })}
              <button type="button" className="tab-new" aria-label="Nova aba (início)" title="Nova aba" onClick={() => openKey('home', { newTab: true })}>
                <Icon name="plus" size={14} />
              </button>
            </div>
            <button type="button" className="icon-btn" aria-label={rightOpen ? 'Recolher painel direito' : 'Abrir painel direito'} onClick={() => setRight(!rightOpen)}>
              <Icon name="panelRight" size={17} />
            </button>
          </div>
        )}

        <main className={`wiki-main${scrollPane ? ' pane-scroll' : ''}`} id="wiki-main" tabIndex={-1}>
          {key === 'home' && <Home />}
          {noteId && <NoteView id={noteId} />}
          {canvasId && <CanvasView key={canvasId} id={canvasId} />}
          {/* o grafo fica montado depois da 1ª visita (preserva câmera) */}
          {visited.has('grafo') && (
            <div className="graph-host" hidden={key !== 'grafo'}>
              <GraphView active={key === 'grafo'} />
            </div>
          )}
        </main>

        <footer className="statusbar">
          <StatusInfo meta={meta} />
          <span className="status-grow" />
          <SpoilerControl variant="bar" />
          {cutoff !== null && <span className="status-flag"><Icon name="lock" size={11} /> anti-spoiler</span>}
        </footer>
      </div>

      {/* barra lateral direita */}
      <aside className={`side side--right${rightShown ? ' is-open' : ''}`} aria-label="Painel direito" aria-hidden={!rightShown}>
        {!mobile && rightShown && <Resizer side="right" />}
        <RightPanel noteId={noteId && index.metaById.has(noteId) ? noteId : null} />
      </aside>

      {mobile && drawer && <div className="scrim" onClick={() => setDrawer(null)} />}
      {switcher && <QuickSwitcher onClose={() => setSwitcher(false)} />}
      <PagePreview />
      <Lightbox img={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}

function RibbonBtn({ icon, label, active, onClick }: { icon: IconName; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`ribbon-btn${active ? ' is-active' : ''}`} aria-label={label} title={label} aria-pressed={active} onClick={onClick}>
      <Icon name={icon} size={20} />
    </button>
  );
}

function StatusInfo({ meta }: { meta?: { words: number; firstSession: number | null; lastSession: number | null; kind: string } }) {
  if (!meta || meta.kind === 'canvas') return <span className="status-item">Selderom · wiki</span>;
  const s = (n: number) => `S${String(n).padStart(3, '0')}`;
  return (
    <>
      <span className="status-item">{meta.words.toLocaleString('pt-BR')} palavras</span>
      {meta.firstSession != null && (
        <span className="status-item" title="Sessões em que a nota aparece">
          <Icon name="clock" size={11} /> {meta.lastSession != null && meta.lastSession !== meta.firstSession ? `${s(meta.firstSession)} – ${s(meta.lastSession)}` : s(meta.firstSession)}
        </span>
      )}
    </>
  );
}

function CanvasList({ onNavigate }: { onNavigate?: () => void }) {
  const index = useIndexData();
  const { openKey } = useNav();
  const { pathname } = useLocation();
  const cur = keyFromPath(pathname);
  const list = index.notes.filter((n) => n.kind === 'canvas');
  return (
    <div className="side-panel">
      <div className="side-head">
        <span className="side-title">Canvas</span>
        <span className="side-sub">{list.length}</span>
      </div>
      <div className="tree">
        {list.length === 0 && <p className="empty-note">Nenhum canvas no vault.</p>}
        <ul className="tree-list">
          {list.map((c) => (
            <li key={c.id}>
              <a
                href={`/wiki/canvas/${c.id}`}
                className={`tree-row tree-file${cur === `canvas:${c.id}` ? ' is-active' : ''}`}
                style={{ paddingLeft: 12 }}
                onClick={(e) => {
                  e.preventDefault();
                  openKey(`canvas:${c.id}`, { newTab: e.ctrlKey || e.metaKey });
                  onNavigate?.();
                }}
              >
                <Icon name="canvas" size={13} className="tree-ico" />
                <span className="tree-name">{c.title}</span>
                <span className="tree-count">{c.folder}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
