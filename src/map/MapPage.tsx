import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import mapaJson from '../../content/mapa.json';
import { sound } from '../lib/audio';
import type { SiteIndex } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { SoundToggle } from '../lib/SoundToggle';
import { allowed, useSpoiler } from '../lib/spoiler';
import { loadIndex, mediaFor } from '../landing/media';
import { detectTier, live } from '../landing/store';
import { MapScene, type Pin } from './MapScene';
import './map.css';

interface MapDef {
  id: string;
  nome: string;
  imagem: string;
  pinos: Pin[];
}
const MAPS = mapaJson.mapas as MapDef[];

export default function MapPage() {
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [fading, setFading] = useState(false);
  const [pick, setPick] = useState<{ x: number; y: number } | null>(null);
  const cutoff = useSpoiler((s) => s.cutoff);
  const editMode = useMemo(() => new URLSearchParams(location.search).has('editar'), []);

  useEffect(() => {
    live.tier = detectTier();
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = 'Mapa · Selderom';
    const onMove = (e: PointerEvent) => {
      live.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      live.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    };
    addEventListener('pointermove', onMove, { passive: true });
    return () => removeEventListener('pointermove', onMove);
  }, []);

  const map = MAPS.find((m) => m.id === mapId) ?? MAPS[0];
  const media = mediaFor(index, map.imagem);
  const metaByPath = useMemo(() => new Map(index?.notes.map((n) => [n.id, n]) ?? []), [index]);

  // pinos ligados a notas além do corte de spoiler somem
  const pins = useMemo(
    () =>
      map.pinos.filter((p) => {
        if (!p.nota) return true;
        const meta = metaByPath.get(noteIdFromPath(p.nota));
        return allowed(meta?.firstSession, cutoff);
      }),
    [map, metaByPath, cutoff],
  );
  const sel = pins.find((p) => p.id === selected) ?? null;
  const selMeta = sel?.nota ? metaByPath.get(noteIdFromPath(sel.nota)) : undefined;

  const goTo = (id: string) => {
    setFading(true);
    sound.chime(0.8);
    window.setTimeout(() => {
      setMapId(id);
      setSelected(null);
      window.setTimeout(() => setFading(false), 350);
    }, 450);
  };

  const onPick = (x: number, y: number) => {
    setPick({ x, y });
    void navigator.clipboard?.writeText(`"x": ${x}, "y": ${y}`).catch(() => undefined);
  };

  return (
    <div className="map-page">
      {media && (
        <Canvas
          className="map-canvas"
          camera={{ fov: 38, position: [0, 11, 7], near: 0.1, far: 80 }}
          dpr={[1, live.tier === 'high' ? 1.75 : 1.25]}
          gl={{ antialias: true }}
        >
          <Suspense fallback={null}>
            <MapScene
              key={map.id}
              src={media.src}
              aspect={media.w / media.h}
              pins={pins}
              selected={selected}
              hover={hover}
              onSelect={(id) => {
                setSelected(id);
                if (id) sound.chime(0.5);
              }}
              onHover={setHover}
              editMode={editMode}
              onPick={onPick}
            />
          </Suspense>
        </Canvas>
      )}
      <div className="map-vignette" aria-hidden />
      <div className={`map-fade ${fading || !media ? 'is-on' : ''}`} aria-hidden />
      <div className="grain" aria-hidden />

      <header className="map-top">
        <Link to="/" className="map-mark" aria-label="Voltar à página inicial">
          <img src="/favicon.svg" alt="" width={26} height={26} />
        </Link>
        <nav className="map-crumbs" aria-label="Mapas">
          <button type="button" className={mapId === 'selderom' ? 'is-on' : ''} onClick={() => mapId !== 'selderom' && goTo('selderom')}>
            Selderom
          </button>
          {mapId !== 'selderom' && (
            <>
              <span aria-hidden>/</span>
              <button type="button" className="is-on">
                {map.nome}
              </button>
            </>
          )}
        </nav>
        <nav className="map-nav">
          <Link to="/wiki">Wiki</Link>
          <Link to="/linha-do-tempo">Linha do tempo</Link>
          <SoundToggle />
        </nav>
      </header>

      <aside className={`map-card ${sel ? 'is-on' : ''}`} aria-live="polite">
        {sel && (
          <>
            <button type="button" className="map-card-close" onClick={() => setSelected(null)} aria-label="Fechar">
              ×
            </button>
            <p className="eyebrow">{map.nome}</p>
            <h2>{sel.nome}</h2>
            {sel.sub && <p className="map-card-sub">{sel.sub}</p>}
            {selMeta?.excerpt && <p className="map-card-text">{selMeta.excerpt}</p>}
            {!selMeta && !sel.mapa && <p className="map-card-text map-card-empty">Ninguém escreveu sobre este lugar ainda.</p>}
            <div className="map-card-actions">
              {sel.mapa && (
                <button type="button" className="btn" onClick={() => goTo(sel.mapa!)}>
                  Descer até a cidade
                </button>
              )}
              {selMeta && (
                <Link className={sel.mapa ? 'btn btn-ghost' : 'btn'} to={`/wiki/${selMeta.id}`}>
                  Ler a nota
                </Link>
              )}
            </div>
          </>
        )}
      </aside>

      <p className="map-hint">arraste para andar · role para aproximar · clique numa luz</p>

      {editMode && (
        <div className="map-edit">
          <strong>Modo edição</strong>
          <span>Clique no mapa para pegar a coordenada (copiada para a área de transferência).</span>
          {pick && (
            <code>
              "x": {pick.x}, "y": {pick.y}
            </code>
          )}
        </div>
      )}
    </div>
  );
}
