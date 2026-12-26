import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { WebGLRenderer } from 'three';
import tempoJson from '../../content/linha-do-tempo.json';
import mapaJson from '../../content/mapa.json';
import { sound } from '../lib/audio';
import { Voltar } from '../lib/rota';
import type { LinhaDoTempo, SiteIndex, TempoEvento } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { SoundToggle } from '../lib/SoundToggle';
import { allowed, useSpoiler } from '../lib/spoiler';
import { loadIndex, mediaFor } from '../landing/media';
import { detectTier, live } from '../landing/store';
import { Cena, type Entrada, type Pino, type Saida } from './Cena';
import { acervoDe } from './maquete/acervo';
import { carregarPlanta, type PlantaViva } from './planta';
import './map.css';

interface MapaDef {
  id: string;
  nome: string;
  /** só o mapa-múndi: a arte vem do vault */
  imagem?: string;
  /** só existe para quem já passou desta sessão */
  sessao?: number;
  pinos: Pino[];
}
const MAPAS = mapaJson.mapas as MapaDef[];
const MUNDO = MAPAS[0];
const EVENTOS = (tempoJson as unknown as LinhaDoTempo).eventos.filter((e) => e.publicado !== false);
const POR_ID = new Map(EVENTOS.map((e) => [e.id, e]));

/** o que a mesa viveu num lugar: a lista do pino ou, no mapa-múndi, o que a linha do tempo situa ali */
function eventosDe(p: Pino, mundo: boolean): TempoEvento[] {
  if (p.eventos) return p.eventos.map((id) => POR_ID.get(id)).filter((e) => e !== undefined);
  if (!mundo) return [];
  return EVENTOS.filter((e) => e.onde?.split(/,| e /).some((o) => o.trim() === p.nome || o.trim().endsWith(` de ${p.nome}`)))
    .sort((a, b) => (b.peso ?? 1) - (a.peso ?? 1))
    .slice(0, 5);
}
/** da mais nítida à mais leve, a partir do que a tela tem de verdade. No fim da escada a sombra do lampião também sai */
const DPRS = (() => {
  const tela = Math.min(Math.max(devicePixelRatio || 1, 1), detectTier() === 'high' ? 1.5 : 1.25);
  return [tela, ...[1.25, 1, 0.8].filter((d) => d < tela - 0.05)];
})();
const sessaoDe = (e: TempoEvento) => e.sessoes?.[0] ?? e.revelado;

/** Pinta e monta, em silêncio e aos poucos, os mapas que estão a um clique: quem desce não espera. */
function Preparo({ mapas }: { mapas: { id: string; arte?: string }[] }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      for (const m of mapas) {
        const p = await carregarPlanta(m.id, m.arte).catch(() => null);
        if (!vivo) return;
        if (p) await acervoDe(gl, p).assado.pronto;
        if (!vivo) return;
      }
    })();
    return () => {
      vivo = false;
    };
  }, [gl, mapas]);
  return null;
}

/**
 * Vigia o FPS e ajusta a nitidez: desce um degrau depois de 5 s ruins e volta depois de 15 s bons, porque
 * muitas vezes quem pesou foi outro programa. Se a volta não se sustenta, espera o dobro para tentar de novo.
 */
function Vigia({ nivel, mudar }: { nivel: number; mudar: (n: number) => void }) {
  const v = useRef({ desde: 0, quadros: 0, ruins: 0, boas: 0, espera: 6, subiu: 0 }).current;
  useFrame(() => {
    const t = performance.now();
    const ms = t - v.desde;
    v.quadros++;
    if (ms < 2500) return;
    const fps = (v.quadros * 1000) / ms;
    v.desde = t;
    v.quadros = 0;
    // a primeira janela e a volta de uma aba escondida não contam
    if (ms > 4000) return;
    v.ruins = fps < 50 ? v.ruins + 1 : 0;
    v.boas = fps > 57 ? v.boas + 1 : 0;
    if (v.ruins >= 2 && nivel < DPRS.length) {
      if (t - v.subiu < 20000) v.espera = Math.min(96, v.espera * 2);
      v.ruins = 0;
      mudar(nivel + 1);
    } else if (v.boas >= v.espera && nivel > 0) {
      v.boas = 0;
      v.subiu = t;
      mudar(nivel - 1);
    }
  });
  return null;
}

export default function MapPage() {
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [mapaId, setMapaId] = useState(() => {
    const pedido = new URLSearchParams(location.search).get('cidade');
    return MAPAS.some((m) => m.id === pedido) ? pedido! : MUNDO.id;
  });
  const [planta, setPlanta] = useState<PlantaViva | null>(null);
  const [erro, setErro] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  /** cobre a troca de mapa: tinta na chegada, névoa quando se desce ou sobe */
  const [veu, setVeu] = useState<'tinta' | 'nevoa' | null>('tinta');
  const [entrada, setEntrada] = useState<Entrada>({ tipo: 'papiro' });
  const [saida, setSaida] = useState<Saida>(null);
  const [ponto, setPonto] = useState<{ x: number; y: number } | null>(null);
  const [nivel, setNivel] = useState(0);
  const rotulos = useRef<HTMLDivElement>(null);
  const gl = useRef<WebGLRenderer | null>(null);
  /** a abertura (ou a descida) acabou: hora de adiantar os vizinhos e de vigiar o FPS */
  const [calmo, setCalmo] = useState(false);
  const corte = useSpoiler((s) => s.cutoff);
  const editar = useMemo(() => new URLSearchParams(location.search).has('editar'), []);

  useEffect(() => {
    live.tier = detectTier();
    live.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = 'Mapa · Selderom';
    const mover = (e: PointerEvent) => {
      live.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      live.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    };
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setEscolhido(null);
    addEventListener('pointermove', mover, { passive: true });
    addEventListener('keydown', tecla);
    return () => {
      removeEventListener('pointermove', mover);
      removeEventListener('keydown', tecla);
      document.body.style.cursor = '';
    };
  }, []);

  const mapa = MAPAS.find((m) => m.id === mapaId) ?? MUNDO;
  const mundo = mapa.id === MUNDO.id;
  const arteMundo = MUNDO.imagem ? mediaFor(index, MUNDO.imagem)?.src : undefined;
  const arte = mundo ? arteMundo : undefined;

  useEffect(() => {
    if (mundo && !arte) return; // espera o índice de mídia
    let vivo = true;
    setErro(false);
    carregarPlanta(mapa.id, arte)
      .then((p) => {
        if (!vivo) return;
        setPlanta(p);
      })
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [mapa.id, mundo, arte]);

  const notas = useMemo(() => new Map(index?.notes.map((n) => [n.id, n]) ?? []), [index]);

  // lugares que só apareceram depois do corte de spoiler somem
  const pinos = useMemo(
    () =>
      mapa.pinos.flatMap((p): Pino[] => {
        // antes da explosão, a cratera é só uma mancha no mapa
        if (p.misterio && !allowed(p.sessao, corte)) return mundo ? [{ ...p, nome: '???', sub: 'uma mancha que cresce', mapa: undefined, texto: undefined, eventos: [] }] : [];
        if (p.movel || p.misterio) return allowed(p.sessao, corte) ? [p] : [];
        if (!p.nota || p.mapa || p.texto) return [p];
        return allowed(notas.get(noteIdFromPath(p.nota))?.firstSession, corte) ? [p] : [];
      }),
    [mapa, mundo, notas, corte],
  );
  const sel = pinos.find((p) => p.id === escolhido) ?? null;
  const notaCrua = sel?.nota ? notas.get(noteIdFromPath(sel.nota)) : undefined;
  const nota = notaCrua && allowed(notaCrua.firstSession, corte) ? notaCrua : undefined;
  const texto = sel?.texto && allowed(sel.sessao, corte) ? sel.texto : null;
  const eventos = sel ? eventosDe(sel, mundo).filter((e) => allowed(sessaoDe(e), corte)) : [];

  const relogio = useRef(0);
  const aoAprontar = useCallback(() => {
    setVeu(null);
    window.clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => setCalmo(true), 4800);
  }, []);
  useEffect(() => () => window.clearTimeout(relogio.current), []);
  const vizinhos = useMemo(
    () => MAPAS.filter((m) => m.id !== mapaId && (m.id !== MUNDO.id || arteMundo)).map((m) => ({ id: m.id, arte: m.id === MUNDO.id ? arteMundo : undefined })),
    [mapaId, arteMundo],
  );

  const irPara = (id: string) => {
    if (id === mapaId || saida) return;
    const semVoo = live.reducedMotion;
    setEscolhido(null);
    setSobre(null);
    setSaida(mundo ? { tipo: 'desce', para: id } : { tipo: 'sobe' });
    sound.descida(!mundo);
    window.clearTimeout(relogio.current);
    setCalmo(false);
    // se ainda não estava pronto, o destino passa na frente da fila enquanto a câmera voa
    carregarPlanta(id, id === MUNDO.id ? arteMundo : undefined)
      .then((p) => gl.current && acervoDe(gl.current, p).assado.apressa())
      .catch(() => undefined);
    window.setTimeout(() => setVeu(semVoo ? 'tinta' : 'nevoa'), semVoo ? 0 : 700);
    window.setTimeout(
      () => {
        setEntrada(id === MUNDO.id ? { tipo: 'subida', de: mapaId } : { tipo: 'descida' });
        setPlanta(null);
        setSaida(null);
        setMapaId(id);
        const q = new URLSearchParams(location.search);
        if (id === MUNDO.id) q.delete('cidade');
        else q.set('cidade', id);
        const s = q.toString();
        history.replaceState(history.state, '', location.pathname + (s ? `?${s}` : ''));
      },
      semVoo ? 480 : 1420,
    );
  };
  const navigate = useNavigate();
  const entrar = (p: Pino) => {
    if (saida) return;
    const semVoo = live.reducedMotion;
    setSaida({ tipo: 'entra', pino: p.id });
    setEscolhido(null);
    setSobre(null);
    sound.descida();
    window.clearTimeout(relogio.current);
    setCalmo(false);
    window.setTimeout(() => setVeu('tinta'), semVoo ? 0 : 800);
    window.setTimeout(() => navigate(`/lugares/${p.lugar}`), semVoo ? 480 : 1500);
  };
  const escolher = (id: string | null) => {
    setEscolhido(id);
    if (id) sound.chime(0.4);
  };

  const cidades = MAPAS.slice(1).filter((m) => allowed(m.sessao, corte));

  return (
    <div className="map-page">
      <Canvas
        className="map-canvas"
        camera={{ fov: 38, position: [0, 12, 2], near: 0.1, far: 80 }}
        dpr={DPRS[Math.min(nivel, DPRS.length - 1)]}
        gl={{ antialias: true }}
        shadows={detectTier() === 'high' ? 'percentage' : false}
        onCreated={(s) => void (gl.current = s.gl)}
      >
        <color attach="background" args={['#050506']} />
        {/* só mede com a cena parada: o engasgo de quem está carregando não pode custar nitidez */}
        {calmo && <Vigia nivel={nivel} mudar={setNivel} />}
        {calmo && <Preparo mapas={vizinhos} />}
        {planta && planta.id === mapa.id && (
          <Cena
            key={planta.id}
            planta={planta}
            cidade={!mundo}
            pinos={pinos}
            escolhido={escolhido}
            sobre={sobre}
            onEscolher={escolher}
            onSobre={setSobre}
            rotulos={rotulos}
            sombra={nivel < DPRS.length}
            entrada={entrada}
            saida={saida}
            onPronta={aoAprontar}
            editar={editar}
            onPonto={(x, y) => {
              setPonto({ x, y });
              void navigator.clipboard?.writeText(`"x": ${x}, "y": ${y}`).catch(() => undefined);
            }}
          />
        )}
      </Canvas>
      <div className={`map-rotulos ${saida || veu ? 'is-saindo' : ''}`} ref={rotulos}>
        {planta?.id === mapa.id &&
          pinos.map((p) => (
            <button
              key={`${mapa.id}-${p.id}`}
              type="button"
              data-id={p.id}
              className={`map-label is-off ${p.destaque ? 'is-big' : ''} ${p.id === escolhido || p.id === sobre ? 'is-active' : ''} ${p.misterio ? 'is-mystery' : ''}`}
              onClick={() => escolher(p.id)}
              onPointerEnter={() => setSobre(p.id)}
              onPointerLeave={() => setSobre(null)}
            >
              <b>{p.nome}</b>
              {p.sub && <small>{p.sub}</small>}
            </button>
          ))}
      </div>
      <div className="map-vignette" aria-hidden />
      <div className={`map-fade ${veu === 'tinta' ? 'is-on' : ''}`} aria-hidden />
      <div className={`map-nevoa ${veu === 'nevoa' ? 'is-on' : ''}`} aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="grain" aria-hidden />

      <header className="map-top">
        <Link to="/" className="map-mark" aria-label="Voltar à página inicial">
          <img src="/favicon.svg" alt="" width={26} height={26} />
        </Link>
        {mundo ? <Voltar /> : <Voltar onClick={() => irPara(MUNDO.id)} dica="Voltar para o mapa-múndi" />}
        <nav className="map-crumbs" aria-label="Mapas">
          <button type="button" className={mundo ? 'is-on' : ''} onClick={() => irPara(MUNDO.id)}>
            {MUNDO.nome}
          </button>
          <span aria-hidden>/</span>
          {cidades.map((c) => (
            <button key={c.id} type="button" className={c.id === mapa.id ? 'is-on' : ''} onClick={() => irPara(c.id)}>
              {c.nome.replace('Cidade de ', '')}
            </button>
          ))}
        </nav>
        <nav className="map-nav">
          <Link to="/personagens">Personagens</Link>
          <Link to="/artes">Galeria</Link>
          <Link to="/wiki">Wiki</Link>
          <Link to="/linha-do-tempo">Linha do tempo</Link>
          <SoundToggle />
        </nav>
      </header>

      <aside className={`map-card ${sel ? 'is-on' : ''}`} aria-live="polite">
        {sel && (
          <>
            <button type="button" className="map-card-close" onClick={() => setEscolhido(null)} aria-label="Fechar">
              ×
            </button>
            <p className="eyebrow">{mapa.nome}</p>
            <h2>{sel.nome}</h2>
            {sel.sub && <p className="map-card-sub">{sel.sub}</p>}
            {texto ? <p className="map-card-text">{texto}</p> : nota?.excerpt && !sel.mapa && <p className="map-card-text">{nota.excerpt}</p>}
            {!texto && !nota && !sel.mapa && !eventos.length && <p className="map-card-text map-card-empty">Ninguém escreveu sobre este lugar ainda.</p>}
            {eventos.length > 0 && (
              <div className="map-card-feitos">
                <p className="eyebrow">O que houve aqui</p>
                <ul>
                  {eventos.map((e) => (
                    <li key={e.id}>
                      <Link to={`/linha-do-tempo#${e.id}`}>
                        <span>{e.sessoes ? `S${String(e.sessoes[0]).padStart(3, '0')}` : 'antes'}</span>
                        {e.titulo}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(sel.mapa || sel.lugar || nota) && (
              <div className="map-card-actions">
                {sel.mapa && (
                  <button type="button" className="btn" onClick={() => irPara(sel.mapa!)}>
                    {sel.misterio ? 'Descer até a cratera' : 'Descer até a cidade'}
                  </button>
                )}
                {sel.lugar && (
                  <button type="button" className="btn" onClick={() => entrar(sel)}>
                    Entrar
                  </button>
                )}
                {nota && (
                  <Link className={sel.mapa || sel.lugar ? 'btn btn-ghost' : 'btn'} to={`/wiki/${nota.id}`}>
                    Ler a nota
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </aside>

      {erro && <p className="map-erro">O mapa não abriu. Recarregue a página.</p>}
      <p className="map-hint">arraste para andar · role para aproximar · botão direito gira · clique num lugar</p>

      {editar && (
        <div className="map-edit">
          <strong>Modo edição</strong>
          <span>Clique no mapa para pegar a coordenada (copiada para a área de transferência).</span>
          {ponto && (
            <code>
              "x": {ponto.x}, "y": {ponto.y}
            </code>
          )}
        </div>
      )}
    </div>
  );
}
