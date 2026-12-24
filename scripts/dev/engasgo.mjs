#!/usr/bin/env node
/**
 * Acha engasgo: mede quadro a quadro, no ritmo da tela e com a placa de vídeo, e diz onde e por quê.
 * Uso (roteiro e leitura dos números na skill `otimizar`):
 *   node scripts/dev/engasgo.mjs rolagem <url> [--secao jogadores] [--de -3.6] [--ate 1.6]   atravessa a landing
 *        posições em telas, contadas do topo da seção. Desce, sobe e desce de novo (a 1ª passagem é a que mais trava)
 *        --css "<regras>"  injeta CSS para desligar uma peça e comparar · --pausas  rola como gente, parando a cada tela
 *        --espera <ms>     tempo entre entrar e rolar (1500 = visitante apressado; 14000 = tudo aquecido)
 *        --rastro          grava o trace do Chrome e lista a causa dos quadros longos · --ida  só a primeira descida
 *   node scripts/dev/engasgo.mjs mapa <url>                 abertura do /mapa e trocas de cidade
 *   node scripts/dev/engasgo.mjs parado <url> [--seg 40]    fps de uma página quieta e quem usa a placa
 *   node scripts/dev/engasgo.mjs placa                      quem está usando a placa agora
 *   node scripts/dev/engasgo.mjs servir <pasta> <porta>     serve um build (para ter duas versões lado a lado)
 * Comum: --size 1440x900 · --som (entra com som)
 * Roda uma medição por vez (flock): duas juntas disputam a placa e os números mentem.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [modo, alvo, extra] = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !/^--(secao|de|ate|css|espera|seg|size)$/.test(l[i - 1] ?? ''));
const tem = (n) => process.argv.includes(`--${n}`);
const op = (n, d) => (tem(n) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const ms = (x) => Math.round(x);

/** tempo de placa por processo (Intel: drm-engine-render em /proc/<pid>/fdinfo) */
function foto() {
  const m = new Map();
  for (const pid of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    const vistos = new Set();
    let ns = 0;
    try {
      for (const fd of fs.readdirSync(`/proc/${pid}/fdinfo`)) {
        const t = fs.readFileSync(`/proc/${pid}/fdinfo/${fd}`, 'utf8');
        const id = t.match(/drm-client-id:\s*(\d+)/)?.[1];
        if (!id || vistos.has(id)) continue;
        vistos.add(id);
        ns += Number(t.match(/drm-engine-render:\s*(\d+)/)?.[1] ?? 0);
      }
      if (!ns) continue;
      const c = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
      m.set(pid, { ns, teste: /playwright/.test(c), nome: /playwright/.test(c) ? 'navegador de teste' : c.split(' ')[0].split('/').pop() });
    } catch {
      // processo de outro usuário ou que acabou de sair
    }
  }
  return { t: process.hrtime.bigint(), m };
}
function uso(a, b) {
  const dt = Number(b.t - a.t);
  return [...b.m].map(([pid, x]) => ({ ...x, pid, pct: ((x.ns - (a.m.get(pid)?.ns ?? x.ns)) / dt) * 100 })).filter((x) => x.pct > 1).sort((x, y) => y.pct - x.pct);
}
const lista = (u) => u.map((x) => `${x.pct.toFixed(0)}% ${x.nome} (${x.pid})`).join('  ') || 'ninguém';
const dorme = (t) => new Promise((ok) => setTimeout(ok, t));

if (modo === 'placa') {
  let a = foto();
  for (let i = 0; i < 4; i++) {
    await dorme(1500);
    const b = foto();
    console.log(lista(uso(a, b)));
    a = b;
  }
  process.exit(0);
}
if (modo === 'servir') {
  const raiz = path.resolve(alvo);
  const tipo = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  http
    .createServer((q, r) => {
      let f = path.join(raiz, decodeURIComponent(new URL(q.url, 'http://x').pathname));
      if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(raiz, 'index.html');
      r.writeHead(200, { 'content-type': tipo[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
      fs.createReadStream(f).pipe(r);
    })
    .listen(Number(extra), '127.0.0.1', () => console.log(`no ar em http://localhost:${extra}`));
} else if (!['rolagem', 'mapa', 'parado'].includes(modo) || !alvo) {
  console.error('uso: node scripts/dev/engasgo.mjs rolagem|mapa|parado|placa|servir ... (veja o cabeçalho do arquivo)');
  process.exit(1);
} else if (!process.env.SELDEROM_PLACA) {
  // espera a vez e roda de novo com a trava na mão
  const r = spawnSync('flock', ['-w', '300', '/tmp/selderom-gpu.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SELDEROM_PLACA: '1' } });
  process.exit(r.status ?? 1);
} else {
  await medir();
}

async function medir() {
  const { chromium } = await import('playwright-core');
  const antes = foto();
  await dorme(700);
  const outros = uso(antes, foto()).filter((x) => x.pct > 12);
  if (outros.length) console.log(`ATENÇÃO: a placa já está ocupada, os números vão sair piores: ${lista(outros)}`);

  const [width, height] = op('size', '1440x900').split('x').map(Number);
  const exe = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
  const nav = await chromium.launch({ headless: true, executablePath: exe, args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await nav.newPage({ viewport: { width, height } });
  const erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text().slice(0, 200)));
  await p.addInitScript(() => {
    window.__q = [];
    let a = performance.now();
    const f = () => {
      const t = performance.now();
      window.__q.push([t, t - a]);
      a = t;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  try {
    await { rolagem, mapa, parado }[modo](nav, p);
  } finally {
    console.log(erros.length ? `ERROS no console (${erros.length}): ${erros.slice(0, 3).join(' | ')}` : 'console sem erro');
    await nav.close();
  }
}

function resumo(d) {
  const o = [...d].sort((a, b) => a - b);
  return `${o.length} quadros, média ${(o.reduce((a, b) => a + b, 0) / o.length).toFixed(1)}, p95 ${ms(o[Math.floor(o.length * 0.95)])}, pior ${ms(o.at(-1))} ms, ${o.filter((x) => x > 50).length} acima de 50`;
}

async function rolagem(nav, p) {
  const [secao, de, ate] = [op('secao', 'jogadores'), Number(op('de', -3.6)), Number(op('ate', 1.6))];
  await p.goto(alvo, { waitUntil: 'commit' });
  const botao = p.getByText(tem('som') ? 'Entrar com som' : 'Entrar em silêncio');
  await botao.click({ timeout: 30000 });
  if (tem('css')) await p.addStyleTag({ content: op('css', '') });
  await p.waitForTimeout(Number(op('espera', 1500)));
  const arq = '/tmp/engasgo.trace.json';
  if (tem('rastro')) await nav.startTracing(p, { path: arq, categories: ['devtools.timeline', 'gpu', 'viz', 'cc', 'blink.user_timing'] });
  const r = await p.evaluate(
    async ({ secao, de, ate, pausas, ida }) => {
      const vh = innerHeight;
      const topo = document.getElementById(secao).getBoundingClientRect().top + scrollY;
      const dorme = (t) => new Promise((ok) => setTimeout(ok, t));
      const passadas = [];
      const ir = async (nome, a, b) => {
        const q = [];
        performance.mark(`engasgo:${nome}`);
        const n = pausas ? Math.ceil(Math.abs(b - a)) : 1;
        let ant = performance.now();
        for (let i = 0; i < n; i++) {
          const [x, y] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
          const dur = Math.abs(y - x) * (pausas ? 600 : 1000);
          const t0 = performance.now();
          for (let k = 0; k < 1; ) {
            await new Promise(requestAnimationFrame);
            const t = performance.now();
            q.push([t - ant, (scrollY - topo) / vh, t]);
            ant = t;
            k = Math.min(1, (t - t0) / dur);
            scrollTo(0, topo + (x + (y - x) * k) * vh);
          }
          if (pausas) {
            await dorme(650);
            ant = performance.now();
          }
        }
        passadas.push([nome, q.slice(2)]);
      };
      scrollTo(0, topo + de * vh);
      await dorme(1500);
      await ir('desce', de, ate);
      if (!ida) {
        await dorme(600);
        await ir('sobe', ate, de);
        await ir('desce de novo', de, ate);
      }
      return passadas;
    },
    { secao, de, ate, pausas: tem('pausas'), ida: tem('ida') },
  );
  if (tem('rastro')) await nav.stopTracing();
  console.log(`posição = telas contadas do topo de #${secao}; em cada faixa, média/pior em ms`);
  for (const [nome, q] of r) {
    const faixas = new Map();
    for (const [d, y] of q) {
      const k = (Math.floor(y * 2) / 2).toFixed(1);
      faixas.set(k, [...(faixas.get(k) ?? []), d]);
    }
    console.log(`${nome}: ${resumo(q.map((x) => x[0]))}`);
    console.log('   ' + [...faixas].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}: ${ms(v.reduce((a, b) => a + b, 0) / v.length)}/${ms(Math.max(...v))}`).join('  '));
  }
  if (tem('rastro')) causas(arq, r);
}

/** traduz o trace: o que prendeu cada trecho, e quanto a tela foi repintada */
function causas(arq, passadas) {
  const ev = JSON.parse(fs.readFileSync(arq, 'utf8')).traceEvents;
  const nomes = {
    'GLES2DecoderPassthroughImpl::DoLinkProgram': 'compilando shader do WebGL',
    'SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass': 'filtro ou máscara de CSS na composição (blur, drop-shadow)',
    'RasterDecoderImpl::DoEndRasterCHROMIUM::Flush': 'repintura de pedaço da página',
    'Decode Image': 'decodificando imagem (fora da página, mas segura a chegada dela)',
    UpdateLayoutTree: 'recalculando estilo',
    Layout: 'recalculando posição',
    FunctionCall: 'JavaScript',
  };
  const inicio = (nome) => ev.find((e) => e.name === `engasgo:${nome}`)?.ts;
  for (const [nome, q] of passadas) {
    const t0 = inicio(nome);
    if (!t0) continue;
    const base = q[0][2];
    const onde = (ts) => q.reduce((m, x) => (Math.abs(x[2] - base - (ts - t0) / 1000) < Math.abs(m[2] - base - (ts - t0) / 1000) ? x : m))[1];
    const fim = t0 + (q.at(-1)[2] - base) * 1000;
    const dentro = ev.filter((e) => e.ph === 'X' && e.ts >= t0 && e.ts <= fim && nomes[e.name]);
    const longos = dentro.filter((e) => e.dur > 12000).sort((a, b) => a.ts - b.ts);
    console.log(`causas (${nome}), só o que passou de 12 ms:`);
    for (const e of longos.slice(0, 24)) console.log(`   ${onde(e.ts).toFixed(2).padStart(6)}  ${String(ms(e.dur / 1000)).padStart(4)} ms  ${nomes[e.name]}`);
    if (!longos.length) console.log('   nada');
    const faixa = new Map();
    for (const e of ev) {
      if (e.name !== 'RasterTask' || e.ts < t0 || e.ts > fim) continue;
      const k = (Math.floor(onde(e.ts) * 2) / 2).toFixed(1);
      faixa.set(k, (faixa.get(k) ?? 0) + 1);
    }
    const quadros = (k) => q.filter((x) => (Math.floor(x[1] * 2) / 2).toFixed(1) === k).length || 1;
    const muito = [...faixa].map(([k, n]) => [k, n / quadros(k)]).filter((x) => x[1] >= 2).sort((a, b) => a[0] - b[0]);
    console.log(`   pedaços repintados por quadro (2 ou mais é sinal de algo mudando sem ser transform/opacity): ${muito.map(([k, n]) => `${k}: ${n.toFixed(0)}`).join('  ') || 'ok'}`);
  }
}

async function mapa(_, p) {
  await p.goto(new URL('/mapa?medir', alvo).href, { waitUntil: 'commit' });
  const aberto = () =>
    p.waitForFunction(() => document.querySelector('.map-rotulos')?.children.length && !document.querySelector('.map-fade.is-on,.map-nevoa.is-on,.map-rotulos.is-saindo'), null, { timeout: 25000, polling: 30 });
  const agora = () => p.evaluate(() => performance.now());
  const desde = async (t) => resumo((await p.evaluate((t) => window.__q.filter((x) => x[0] > t), t)).map((x) => x[1]));
  await aberto();
  const t = await agora();
  await p.waitForTimeout(5500);
  console.log(`abre em ${ms(t)} ms; depois de aberto: ${await desde(t)}`);
  await p.waitForTimeout(2000);
  for (const c of ['Mirlana', 'Selderom', 'Lys', 'Selderom', 'Mirlana']) {
    const t0 = await agora();
    await p.evaluate((c) => [...document.querySelectorAll('.map-crumbs button')].find((b) => b.textContent.includes(c)).click(), c);
    await p.waitForTimeout(900);
    await aberto();
    const t1 = await agora();
    await p.waitForTimeout(1300);
    console.log(`   ${c}: ${ms(t1 - t0)} ms até abrir; ${await desde(t0)}`);
  }
}

async function parado(_, p) {
  await p.goto(alvo, { waitUntil: 'commit' });
  await p.mouse.move(700, 450);
  let a = foto();
  for (let s = 5; s <= Number(op('seg', 40)); s += 5) {
    await p.waitForTimeout(5000);
    const q = (await p.evaluate(() => window.__q.splice(0))).map((x) => x[1]);
    const b = foto();
    console.log(`${String(s).padStart(3)} s  ${ms((q.length / q.reduce((x, y) => x + y, 0)) * 1000)} fps, pior ${ms(Math.max(...q))} ms | placa: ${lista(uso(a, b))}`);
    a = b;
  }
}
