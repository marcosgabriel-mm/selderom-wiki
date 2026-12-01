/* Preview dev do painel (http://localhost:5173/src/ai/__dev__/preview.html?mode=setup|chat). Não faz parte do app. */
import { createRoot } from 'react-dom/client';
import '../../styles/global.css';
import AiPanel from '../AiPanel';

const mode = new URLSearchParams(location.search).get('mode') ?? 'setup';
const real = window.fetch.bind(window);

if (mode === 'chat') {
  sessionStorage.setItem('selderom:ai:conn', JSON.stringify({ provider: 'anthropic', key: 'sk-ant-fake-key-abcd', model: 'claude-sonnet-5-5' }));
  const enc = new TextEncoder();
  const sse = (evs: unknown[]) =>
    new Response(new ReadableStream({ async start(c) { for (const e of evs) { c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); await new Promise((r) => setTimeout(r, 120)); } c.close(); } }));
  let n = 0;
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('api.anthropic.com/v1/models'))
      return new Response(JSON.stringify({ data: [{ id: 'claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5', created_at: '2026-09-01T00:00:00Z' }, { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-10-01T00:00:00Z' }] }));
    if (url.includes('api.anthropic.com/v1/messages')) {
      n++;
      if (n % 2 === 1)
        return sse([
          { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `t${n}`, name: 'buscar_notas', input: {} } },
          { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"consulta":"Sonata"}' } },
          { type: 'content_block_stop', index: 0 },
        ]);
      const words = '**Sonata** é a Elise disfarçada, uma das [[personagens/arautos-do-desconhecido/sonata|Sonata]] das Filhas do Maestro.\n\n- ✅ É: morta, derrotada na S018 por [[personagens/perseguidores/theo|Theo]]\n- 🟡 Provável: ligada ao [[Aldebaran]]\n- ❓ Aberto: <b>não</b> sei mais.\n\nVeja também [[nota/que-nao-existe|Fantasma]].'.split(/(?<= )/);
      return sse(words.map((w) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: w } })));
    }
    return real(input, init);
  }) as typeof fetch;
}

createRoot(document.getElementById('root')!).render(
  <div style={{ display: 'flex', height: '100vh', background: '#050506' }}>
    <div style={{ flex: 1 }} />
    <div style={{ width: new URLSearchParams(location.search).get('w') ?? '380px', borderLeft: '1px solid #222' }}>
      <AiPanel currentNoteId="personagens/arautos-do-desconhecido/sonata" onOpenNote={(id) => console.log('open', id)} onHighlight={(ids) => console.log('highlight', ids.join(','))} />
    </div>
  </div>,
);
