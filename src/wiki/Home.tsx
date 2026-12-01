import { useMemo } from 'react';
import type { NoteMeta } from '../lib/content-types';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { SpoilerControl } from './SpoilerControl';
import { useWiki } from './store';

function Card({ meta, kind }: { meta: NoteMeta; kind?: 'big' | 'session' }) {
  const { openNote } = useNav();
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => s.revealed);
  const locked = cutoff !== null && meta.firstSession !== null && meta.firstSession > cutoff && !revealed[meta.id];
  return (
    <a
      href={`/wiki/${meta.id}`}
      className={`card${kind ? ` card--${kind}` : ''}${locked ? ' is-locked' : ''}`}
      onClick={(e) => {
        e.preventDefault();
        openNote(meta.id, { newTab: e.ctrlKey || e.metaKey });
      }}
    >
      {meta.cover && !kind && (
        <span className="card-img" style={{ backgroundImage: `url(${meta.cover.thumb})` }} />
      )}
      <span className="card-body">
        <span className="card-kicker">
          {kind === 'session' ? `Sessão ${meta.sessionNumber}` : meta.tipo ?? meta.folder}
          {locked && <Icon name="lock" size={11} />}
        </span>
        <span className="card-title">{meta.title}</span>
        {!locked && kind !== 'session' && <span className="card-excerpt">{meta.excerpt}</span>}
        {kind === 'session' && !locked && <span className="card-excerpt">{meta.excerpt}</span>}
        {locked && <span className="card-excerpt card-excerpt--lock">Aparece na sessão {meta.firstSession}</span>}
      </span>
    </a>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="home-sec">
      <header>
        <h2>{title}</h2>
        {hint && <span>{hint}</span>}
      </header>
      <div className="card-grid">{children}</div>
    </section>
  );
}

export function Home() {
  const index = useIndexData();
  const { openNote, openKey } = useNav();
  const groups = useMemo(() => {
    const notes = index.notes.filter((n) => n.kind === 'note');
    return {
      sessions: notes.filter((n) => n.sessionNumber != null).sort((a, b) => b.sessionNumber! - a.sessionNumber!).slice(0, 6),
      players: notes.filter((n) => n.group === 'jogador'),
      places: notes.filter((n) => n.group === 'local'),
      gods: notes.filter((n) => n.group === 'entidade'),
      canvases: index.notes.filter((n) => n.kind === 'canvas'),
    };
  }, [index]);
  const estado = index.metaById.get('teorias/estado-atual');

  return (
    <div className="home">
      <header className="home-hero">
        <p className="home-kicker">Selderom · wiki da mesa</p>
        <h1 className="home-title">Registros de Selderom</h1>
        <p className="home-lead">
          {index.noteCount} notas ligadas entre si — personagens, lugares, deuses, resumos de sessão e as teorias da mesa. Navegue pelas pastas, siga os links ou
          abra o grafo.
        </p>
        <div className="home-actions">
          <button type="button" className="btn" onClick={() => openKey('grafo')}>
            <Icon name="graph" size={16} /> Abrir o grafo
          </button>
          <span className="kbd-hint">
            <kbd>Ctrl</kbd>+<kbd>K</kbd> para buscar em tudo
          </span>
        </div>
      </header>

      <div className="home-spoiler">
        <div>
          <strong>Anti-spoiler</strong>
          <span>Diga até onde você jogou. Notas e trechos de sessões à frente ficam borrados.</span>
        </div>
        <SpoilerControl variant="full" />
      </div>

      {estado && (
        <a
          href={`/wiki/${estado.id}`}
          className="feature"
          onClick={(e) => {
            e.preventDefault();
            openNote(estado.id, { newTab: e.ctrlKey || e.metaKey });
          }}
        >
          <span className="feature-kicker">Comece por aqui</span>
          <span className="feature-title">Estado atual da mesa</span>
          <span className="feature-text">O que é confirmado, o que é teoria e o que ainda está em aberto no fim do arco 2.</span>
          <span className="feature-go">Abrir <Icon name="chevron" size={14} /></span>
        </a>
      )}

      <Section title="Últimas sessões" hint="resumos mais recentes">
        {groups.sessions.map((m) => <Card key={m.id} meta={m} kind="session" />)}
      </Section>
      <Section title="Jogadores" hint={`${groups.players.length} personagens`}>
        {groups.players.map((m) => <Card key={m.id} meta={m} />)}
      </Section>
      <Section title="Lugares" hint={`${groups.places.length}`}>
        {groups.places.map((m) => <Card key={m.id} meta={m} />)}
      </Section>
      <Section title="Deuses e entidades" hint={`${groups.gods.length}`}>
        {groups.gods.map((m) => <Card key={m.id} meta={m} />)}
      </Section>
      {groups.canvases.length > 0 && (
        <Section title="Canvas" hint="quadros de teorias">
          {groups.canvases.map((m) => (
            <a key={m.id} href={`/wiki/canvas/${m.id}`} className="card card--canvas" onClick={(e) => (e.preventDefault(), openKey(`canvas:${m.id}`, { newTab: e.ctrlKey || e.metaKey }))}>
              <span className="card-body">
                <span className="card-kicker"><Icon name="canvas" size={12} /> Canvas</span>
                <span className="card-title">{m.title}</span>
              </span>
            </a>
          ))}
        </Section>
      )}
    </div>
  );
}
