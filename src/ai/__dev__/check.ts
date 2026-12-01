/* Verificação dev (não importada pelo app). Roda no Chrome headless: ver run-check.mjs */
import { runAgent } from '../agent';
import { renderMarkdown } from '../markdown';
import { challengeFor } from '../oauth';
import { PROVIDERS } from '../providers';
import { toolkit } from '../tools';
import { useSpoiler } from '../../lib/spoiler';
import type { Turn } from '../types';

const results: { name: string; ok: boolean; detail?: string }[] = [];
const check = (name: string, ok: boolean, detail?: string) => results.push({ name, ok, detail: ok ? undefined : detail });
const run = (name: string, args: Record<string, unknown>) => toolkit.execute(name, args);

export async function main() {
  const setCut = (n: number | null) => useSpoiler.getState().setCutoff(n);
  const idx = await toolkit.loadIndex();

  /* ---------- buscar_notas ---------- */
  setCut(null);
  const s1 = JSON.parse(await run('buscar_notas', { consulta: 'Sonata' }));
  check('buscar Sonata acha a nota', s1.resultados[0]?.id === 'personagens/arautos-do-desconhecido/sonata', JSON.stringify(s1.resultados.slice(0, 3)));
  const s1b = JSON.parse(await run('buscar_notas', { consulta: 'sonatá' }));
  check('busca sem acento/ com acento', s1b.resultados[0]?.id === s1.resultados[0].id);
  const s1c = JSON.parse(await run('buscar_notas', { consulta: 'Aldebar' }));
  check('prefixo', s1c.resultados.some((r: any) => /aldebaran/.test(r.id)));
  check('limite', JSON.parse(await run('buscar_notas', { consulta: 'sessão', limite: 3 })).resultados.length === 3);

  const late = idx.notes.filter((n) => n.firstSession != null && n.firstSession > 10 && n.words > 50);
  const target = late[0];
  setCut(null);
  const all = JSON.parse(await run('buscar_notas', { consulta: target.title, limite: 20 }));
  check('sem corte acha nota tardia', all.resultados.some((r: any) => r.id === target.id), target.id);
  setCut(10);
  const cut = JSON.parse(await run('buscar_notas', { consulta: target.title, limite: 20 }));
  check('corte 10 exclui nota firstSession>10', !(cut.resultados ?? []).some((r: any) => r.id === target.id), target.id);
  const wide = JSON.parse(await run('buscar_notas', { consulta: 'Sonata morta derrotada', limite: 20 }));
  const leak = wide.resultados.filter((r: any) => {
    const m = idx.notes.find((n) => n.id === r.id)!;
    return m.firstSession != null && m.firstSession > 10;
  });
  check('corte 10: nenhum resultado >10', leak.length === 0, JSON.stringify(leak));
  const withSnippetBeyond = wide.resultados.filter((r: any) => {
    const m = idx.notes.find((n) => n.id === r.id)!;
    return m.lastSession != null && m.lastSession > 10 && !r.trecho.startsWith('(use ler_nota');
  });
  check('corte 10: sem trecho quando nota cita sessão >10', withSnippetBeyond.length === 0, JSON.stringify(withSnippetBeyond));

  /* ---------- ler_nota ---------- */
  setCut(null);
  const full = await run('ler_nota', { id: 'teorias/estado-atual' });
  check('ler_nota sem corte contém bloco S71', /Kael Mordaem/.test(full) && /S071/.test(full), full.slice(0, 300));
  setCut(10);
  const pruned = await run('ler_nota', { id: 'teorias/estado-atual' });
  check('ler_nota corte 10 remove blocos data-s>10', !/S071/.test(pruned) && pruned.length < full.length, `${pruned.length} vs ${full.length}`);
  check('ler_nota tem cabeçalho/meta', /^# .* \(id: teorias\/estado-atual\)/.test(pruned));
  check('ler_nota estrutura (títulos/listas)', /\n## /.test(pruned) && /\n- /.test(pruned), pruned.slice(0, 400));
  const lateNote = await run('ler_nota', { id: target.id });
  check('ler_nota nota tardia bloqueada', lateNote === 'bloqueada por spoiler', lateNote.slice(0, 80));
  const byTitle = await run('ler_nota', { id: 'Sonata' });
  check('ler_nota aceita título', /# Sonata/.test(byTitle));
  check('ler_nota id inexistente', /^Erro/.test(await run('ler_nota', { id: 'nao/existe' })));
  setCut(null);
  const sonata = await run('ler_nota', { id: 'personagens/arautos-do-desconhecido/sonata' });
  check('ler_nota meta de personagem', /situação: morto/.test(sonata) && /afiliação:/.test(sonata) && /Notas citadas/.test(sonata), sonata.slice(0, 400));
  check('ler_nota truncado <= ~12k', sonata.length < 13500);
  // canvas
  const cv = idx.notes.find((n) => n.kind === 'canvas')!;
  const cvText = await run('ler_nota', { id: cv.id });
  check('ler_nota canvas', cvText.startsWith('# ') && cvText.length > 50, cvText.slice(0, 200));

  /* ---------- backlinks ---------- */
  setCut(null);
  const bl = JSON.parse(await run('backlinks', { id: 'personagens/arautos-do-desconhecido/sonata' }));
  check('backlinks sem corte', bl.citada_por.length === 17 && bl.citada_por[0].titulo, JSON.stringify(bl).slice(0, 200));
  setCut(10);
  const bl10 = JSON.parse(await run('backlinks', { id: 'personagens/arautos-do-desconhecido/sonata' }));
  check(
    'backlinks corte 10 filtra',
    bl10.citada_por.length < 17 && bl10.citada_por.every((b: any) => {
      const f = idx.notes.find((n) => n.id === b.id)!.firstSession;
      return f == null || f <= 10;
    }),
    JSON.stringify(bl10).slice(0, 300),
  );

  /* ---------- listar_pasta ---------- */
  setCut(null);
  const root = JSON.parse(await run('listar_pasta', { caminho: '' }));
  check('listar raiz', root.itens.some((i: any) => i.nome === 'Personagens'), JSON.stringify(root).slice(0, 200));
  const pers = JSON.parse(await run('listar_pasta', { caminho: 'personagens/serentia' }));
  check('listar subpasta (sem acento/caixa)', pers.itens.length > 0 && pers.itens.every((i: any) => i.tipo === 'nota'), JSON.stringify(pers).slice(0, 200));
  const res = JSON.parse(await run('listar_pasta', { caminho: 'Resumos' }));
  setCut(10);
  const res10 = JSON.parse(await run('listar_pasta', { caminho: 'Resumos' }));
  check('listar Resumos corte 10 só 1..10', res10.itens.length === 10 && res.itens.length > 60, `${res10.itens.length} / ${res.itens.length}`);
  check('listar pasta inexistente', /^Erro/.test(await run('listar_pasta', { caminho: 'Xyz' })));
  setCut(null);

  /* ---------- resolveNoteId / describeCall ---------- */
  check('resolve id exato', toolkit.resolveNoteId('personagens/arautos-do-desconhecido/sonata') !== null);
  check('resolve /wiki/ e .md', toolkit.resolveNoteId('/wiki/teorias/estado-atual.md') === 'teorias/estado-atual');
  check('resolve por título', toolkit.resolveNoteId('sonata') === 'personagens/arautos-do-desconhecido/sonata');
  check('resolve desconhecido', toolkit.resolveNoteId('zzz') === null);
  check(
    'describeCall',
    toolkit.describeCall({ id: '1', name: 'buscar_notas', args: { consulta: 'Sonata' } }, false) === 'buscando “Sonata”…' &&
      toolkit.describeCall({ id: '1', name: 'ler_nota', args: { id: 'personagens/arautos-do-desconhecido/sonata' } }, false) === 'lendo Sonata…',
  );

  /* ---------- markdown ---------- */
  const resolve = (raw: string) => {
    const id = toolkit.resolveNoteId(raw);
    return id ? { id, title: toolkit.noteMeta(id)!.title } : null;
  };
  const md = renderMarkdown(
    '# Título\n\nOlá **negrito** e *itálico* <img src=x onerror=alert(1)> [[personagens/arautos-do-desconhecido/sonata|Sonata]] e [[Fantasma]]\n\n- a\n- b\n\n1. x\n2. y\n\n`<b>` \n\n```\n<script>1</script>\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n',
    { resolveNote: resolve },
  );
  check('md escapa HTML cru', !/<img|<script|<b>/.test(md) && /&lt;img/.test(md), md);
  check('md chip válido', /<a class="ai-chip"[^>]*data-note="personagens\/arautos-do-desconhecido\/sonata"[^>]*>Sonata<\/a>/.test(md), md);
  check('md id desconhecido vira texto', /Fantasma/.test(md) && !/data-note="Fantasma"/.test(md));
  check('md estrutura', /<h3>Título<\/h3>/.test(md) && /<strong>negrito<\/strong>/.test(md) && /<em>itálico<\/em>/.test(md) && /<ul><li>a<\/li><li>b<\/li><\/ul>/.test(md) && /<ol><li>x<\/li>/.test(md) && /<table>/.test(md), md);
  check('md javascript: não vira link', !/href="javascript/.test(renderMarkdown('[x](javascript:alert(1)) [[javascript:alert(1)|x]]', { resolveNote: resolve })));

  /* ---------- PKCE ---------- */
  check(
    'PKCE S256 (vetor RFC 7636)',
    (await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')) === 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  );

  /* ---------- provedores com fetch simulado ---------- */
  const realFetch = window.fetch.bind(window);
  const sse = (events: [string | null, unknown][]) => {
    const enc = new TextEncoder();
    const chunks = events.map(([e, d]) => `${e ? `event: ${e}\n` : ''}data: ${typeof d === 'string' ? d : JSON.stringify(d)}\n\n`).join('');
    // fatia em pedaços que quebram linhas no meio
    const parts: string[] = [];
    for (let i = 0; i < chunks.length; i += 37) parts.push(chunks.slice(i, i + 37));
    return new Response(
      new ReadableStream({
        start(c) {
          parts.forEach((p) => c.enqueue(enc.encode(p)));
          c.close();
        },
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    );
  };
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

  const calls: { url: string; init?: RequestInit; body?: any }[] = [];
  let handler: (url: string, body: any) => Response | null = () => null;
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (/^https:\/\/(api\.anthropic|api\.openai|generativelanguage|openrouter)/.test(url)) {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, init, body });
      const r = handler(url, body);
      if (r) return r;
      throw new TypeError('Failed to fetch');
    }
    return realFetch(input, init);
  }) as typeof fetch;

  const userTurn = (text: string): Turn[] => [{ role: 'user', text, context: 'Nota aberta: Sonata (personagens/arautos-do-desconhecido/sonata)' }];
  setCut(10);

  // --- Anthropic: rodada 1 tool_use (buscar), rodada 2 texto com chip
  let round = 0;
  handler = (url) => {
    if (url.endsWith('/messages')) {
      round++;
      if (round === 1) {
        return sse([
          ['message_start', { type: 'message_start' }],
          ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
          ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Vou buscar.' } }],
          ['content_block_stop', { type: 'content_block_stop', index: 0 }],
          ['content_block_start', { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'buscar_notas', input: {} } }],
          ['content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"consulta"' } }],
          ['content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: ': "Sonata"}' } }],
          ['content_block_stop', { type: 'content_block_stop', index: 1 }],
          ['message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use' } }],
          ['message_stop', { type: 'message_stop' }],
        ]);
      }
      return sse([
        ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
        ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A [[personagens/arautos-do-desconhecido/sonata|Sonata]] ' } }],
        ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'é uma arauta.' } }],
        ['content_block_stop', { type: 'content_block_stop', index: 0 }],
        ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' } }],
      ]);
    }
    return null;
  };
  let seen: Turn[] = [];
  const ra = await runAgent({ provider: PROVIDERS.anthropic, key: 'sk-ant-test', model: 'claude-x', toolkit, turns: userTurn('Quem é a Sonata?'), signal: new AbortController().signal, onTurns: (t) => (seen = t) });
  check('anthropic: sem erro', !ra.error, String(ra.error));
  const aMsgs = calls.filter((c) => c.url.endsWith('/messages'));
  check('anthropic: 2 chamadas', aMsgs.length === 2, String(aMsgs.length));
  const h = aMsgs[0].init?.headers as Record<string, string>;
  check('anthropic: headers', h['x-api-key'] === 'sk-ant-test' && h['anthropic-version'] === '2023-06-01' && h['anthropic-dangerous-direct-browser-access'] === 'true');
  check('anthropic: chave fora da URL', !aMsgs[0].url.includes('sk-ant'));
  check('anthropic: system tem corte', /sessão 10/.test(aMsgs[0].body.system), aMsgs[0].body.system.slice(0, 100));
  check('anthropic: contexto da nota aberta', String(aMsgs[0].body.messages[0].content).startsWith('Nota aberta: Sonata'));
  check('anthropic: tools no formato input_schema', aMsgs[0].body.tools.length === 4 && aMsgs[0].body.tools[0].input_schema?.type === 'object' && aMsgs[0].body.stream === true);
  const m2 = aMsgs[1].body.messages;
  check(
    'anthropic: tool_result na 2ª chamada',
    m2[1].role === 'assistant' && m2[1].content.some((b: any) => b.type === 'tool_use' && b.input.consulta === 'Sonata') &&
      m2[2].role === 'user' && m2[2].content[0].type === 'tool_result' && m2[2].content[0].tool_use_id === 'toolu_1' && /Sonata/.test(m2[2].content[0].content),
    JSON.stringify(m2).slice(0, 400),
  );
  const finalA = seen[seen.length - 1];
  check('anthropic: texto final streamado', finalA.role === 'assistant' && finalA.text === 'A [[personagens/arautos-do-desconhecido/sonata|Sonata]] é uma arauta.' && finalA.toolCalls.length === 0);

  // --- OpenAI: tool_calls em deltas
  calls.length = 0;
  round = 0;
  handler = (url) => {
    if (url.endsWith('/chat/completions')) {
      round++;
      if (round === 1) {
        return sse([
          [null, { choices: [{ delta: { role: 'assistant', tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'ler_nota', arguments: '' } }] } }] }],
          [null, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"id":"perso' } }] } }] }],
          [null, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'nagens/arautos-do-desconhecido/sonata"}' } }] } }] }],
          [null, { choices: [{ delta: {}, finish_reason: 'tool_calls' }] }],
          [null, '[DONE]'],
        ]);
      }
      return sse([
        [null, { choices: [{ delta: { content: 'Resposta ' } }] }],
        [null, { choices: [{ delta: { content: 'final.' }, finish_reason: 'stop' }] }],
        [null, '[DONE]'],
      ]);
    }
    return null;
  };
  seen = [];
  for (const id of ['openai', 'openrouter'] as const) {
    calls.length = 0;
    round = 0;
    const rb = await runAgent({ provider: PROVIDERS[id], key: 'sk-test-1234', model: 'm', toolkit, turns: userTurn('oi'), signal: new AbortController().signal, onTurns: (t) => (seen = t) });
    check(`${id}: sem erro e 2 chamadas`, !rb.error && calls.length === 2, String(rb.error) + calls.length);
    const c0 = calls[0];
    check(`${id}: auth Bearer e URL`, (c0.init!.headers as any).Authorization === 'Bearer sk-test-1234' && !c0.url.includes('sk-test'));
    check(`${id}: tools formato function`, c0.body.tools[0].type === 'function' && c0.body.tools[0].function.parameters.type === 'object' && c0.body.stream === true);
    if (id === 'openrouter') check('openrouter: headers Referer/Title', (c0.init!.headers as any)['X-Title'] === 'Selderom' && !!(c0.init!.headers as any)['HTTP-Referer']);
    if (id === 'openai') check('openai: max_completion_tokens', c0.body.max_completion_tokens > 0 && c0.body.max_tokens === undefined);
    const mm = calls[1].body.messages;
    check(
      `${id}: mensagens tool_calls/tool`,
      mm[0].role === 'system' && mm[2].tool_calls?.[0].function.name === 'ler_nota' && JSON.parse(mm[2].tool_calls[0].function.arguments).id.endsWith('sonata') &&
        mm[3].role === 'tool' && mm[3].tool_call_id === 'call_a' && /# Sonata/.test(mm[3].content),
      JSON.stringify(mm).slice(0, 500),
    );
    const last = seen[seen.length - 1];
    check(`${id}: texto final`, last.role === 'assistant' && last.text === 'Resposta final.');
  }

  // --- Gemini (não streaming)
  calls.length = 0;
  round = 0;
  handler = (url) => {
    if (url.includes(':generateContent')) {
      round++;
      if (round === 1) return json({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'listar_pasta', args: { caminho: 'Resumos' } }, thoughtSignature: 'sig123' }] }, finishReason: 'STOP' }] });
      return json({ candidates: [{ content: { role: 'model', parts: [{ text: 'Há resumos.' }] }, finishReason: 'STOP' }] });
    }
    return null;
  };
  const rg = await runAgent({ provider: PROVIDERS.gemini, key: 'AIza-test', model: 'gemini-x', toolkit, turns: userTurn('oi'), signal: new AbortController().signal, onTurns: (t) => (seen = t) });
  check('gemini: sem erro e 2 chamadas', !rg.error && calls.length === 2, String(rg.error));
  const g1 = calls[1].body.contents;
  check(
    'gemini: functionCall (com thoughtSignature) + functionResponse',
    g1[1].role === 'model' && g1[1].parts[0].functionCall.name === 'listar_pasta' && g1[1].parts[0].thoughtSignature === 'sig123' &&
      g1[2].role === 'user' && g1[2].parts[0].functionResponse.name === 'listar_pasta',
    JSON.stringify(g1).slice(0, 400),
  );
  check('gemini: systemInstruction + functionDeclarations', !!calls[0].body.systemInstruction.parts[0].text && calls[0].body.tools[0].functionDeclarations.length === 4);
  check('gemini: chave só no header', !calls[0].url.includes('AIza') && (calls[0].init!.headers as any)['x-goog-api-key'] === 'AIza-test');

  // --- limite de rodadas: modelo que sempre pede ferramenta
  calls.length = 0;
  handler = (url, body) => {
    if (url.endsWith('/chat/completions')) {
      if (body.tool_choice === 'none') return sse([[null, { choices: [{ delta: { content: 'Fechando.' }, finish_reason: 'stop' }] }], [null, '[DONE]']]);
      return sse([[null, { choices: [{ delta: { tool_calls: [{ index: 0, id: `c${calls.length}`, function: { name: 'buscar_notas', arguments: '{"consulta":"x"}' } }] } }] }], [null, '[DONE]']]);
    }
    return null;
  };
  const rl = await runAgent({ provider: PROVIDERS.openai, key: 'k12345678', model: 'm', toolkit, turns: userTurn('loop'), signal: new AbortController().signal, onTurns: (t) => (seen = t) });
  check('limite: 8 rodadas de ferramenta + 1 final sem ferramentas', !rl.error && calls.length === 9 && calls[8].body.tool_choice === 'none', `${calls.length}`);
  check('limite: termina com texto', (rl.turns[rl.turns.length - 1] as any).text === 'Fechando.');

  // --- aborto
  const ac = new AbortController();
  handler = () => {
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"par"}}]}\n\n')); ac.abort(); setTimeout(() => c.error(new DOMException('aborted', 'AbortError')), 5); } }));
  };
  const rab = await runAgent({ provider: PROVIDERS.openai, key: 'k12345678', model: 'm', toolkit, turns: userTurn('abort'), signal: ac.signal, onTurns: () => {} });
  check('aborto: sem erro, mantém texto parcial', !rab.error, String(rab.error));

  // --- erros amigáveis
  const errCase = async (status: number, body: unknown) => {
    handler = () => json(body, status);
    try {
      await PROVIDERS.anthropic.listModels('sk-ant-x');
      return 'ok';
    } catch (e: any) {
      return `${e.kind}|${e.message}`;
    }
  };
  check('erro 401 -> auth', (await errCase(401, { error: { message: 'invalid x-api-key' } })).startsWith('auth|'));
  check('erro 429 -> rate', (await errCase(429, { error: { message: 'rate' } })).startsWith('rate|'));
  handler = () => null;
  const net = await PROVIDERS.openai.listModels('sk-x').then(() => 'ok', (e: any) => `${e.kind}|${e.message}`);
  check('erro de rede/CORS -> network', net.startsWith('network|') && /CORS/.test(net), net);

  // --- listModels + defaults
  handler = (url) => {
    if (url.includes('api.anthropic.com/v1/models')) return json({ data: [{ id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-10-01T00:00:00Z' }, { id: 'claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5', created_at: '2026-09-01T00:00:00Z' }, { id: 'claude-sonnet-4-5', created_at: '2025-09-01T00:00:00Z' }] });
    if (url.includes('api.openai.com/v1/models')) return json({ data: ['gpt-5', 'gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-audio-preview', 'text-embedding-3', 'o3', 'dall-e-3', 'gpt-5-mini-2025-08-07'].map((id) => ({ id })) });
    if (url.includes('generativelanguage.googleapis.com/v1beta/models')) return json({ models: [{ name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-3-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }, { name: 'models/gemini-3-flash-lite', supportedGenerationMethods: ['generateContent'] }] });
    if (url.includes('openrouter.ai/api/v1/auth/key')) return json({ data: { label: 'x' } });
    if (url.includes('openrouter.ai/api/v1/models')) return json({ data: [{ id: 'openai/gpt-x', name: 'GPT X', created: 5, supported_parameters: ['tools'] }, { id: 'anthropic/claude-sonnet-4.5', name: 'Claude Sonnet 4.5', created: 10, supported_parameters: ['tools'] }, { id: 'anthropic/claude-sonnet-5', name: 'Claude Sonnet 5', created: 20, supported_parameters: ['tools'] }, { id: 'meta/no-tools', name: 'NT', created: 30, supported_parameters: ['temperature'] }] });
    return null;
  };
  const la = await PROVIDERS.anthropic.listModels('k');
  check('anthropic default = sonnet mais novo', PROVIDERS.anthropic.pickDefaultModel(la) === 'claude-sonnet-5-5');
  const lo = await PROVIDERS.openai.listModels('k');
  check('openai filtra chat e default mini', !lo.some((m) => /audio|embedding|dall/.test(m.id)) && PROVIDERS.openai.pickDefaultModel(lo) === 'gpt-5-mini', JSON.stringify(lo.map((m) => m.id)) + PROVIDERS.openai.pickDefaultModel(lo));
  const lg = await PROVIDERS.gemini.listModels('k');
  check('gemini filtra generateContent e default flash novo', lg.length === 4 && PROVIDERS.gemini.pickDefaultModel(lg) === 'gemini-3-flash', JSON.stringify(lg.map((m) => m.id)));
  const lr = await PROVIDERS.openrouter.listModels('k');
  check('openrouter filtra tools e default sonnet mais novo', lr.length === 3 && PROVIDERS.openrouter.pickDefaultModel(lr) === 'anthropic/claude-sonnet-5');

  window.fetch = realFetch;
  setCut(null);
  return results;
}
