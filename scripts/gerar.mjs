#!/usr/bin/env node
/**
 * Gera uma arte a partir de uma pasta do pers-wik ou do local-wik (GASTA CRÉDITO do OpenRouter a cada chamada).
 * Uso: node scripts/gerar.mjs <pasta> <bloco> [--estilo=<imagem>] [--qualidade=high] [--formato=2:3] [--nome=<bloco>] [--teto=5] [--modelo=<id>]
 * <bloco>: img_principal, img_sec, ou as paredes de um lugar (img_direita...). --estilo: uma arte já aprovada, só pelo traço.
 * Lê o bloco pedido do prompt.txt, anexa a imagem que o bloco manda anexar e salva <nome>.png na mesma pasta.
 * Nunca sobrescreve e nunca tenta de novo sozinho. Para antes de chamar se o gasto da chave já chegou ao --teto (US$).
 * Formato: 2:3 para personagem, 3:2 para lugar. Qualidade `high` custou US$ 0,05 com uma referência (25/12/2026).
 * O OpenRouter pode recusar sem custo antes de o crédito zerar: 403 é o limite da chave, 402 é o saldo da conta. Em 25/12/2026, com uns US$ 0,73 de saldo, recusou até o modelo de US$ 0,03: abaixo de US$ 1, conte como acabado.
 * A chave mora fora do repositório: ~/.config/selderom/imagens.env (OPENROUTER_API_KEY=...).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const [pasta, bloco] = args.filter((a) => !a.startsWith('--'));
const op = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const MODELO = op('modelo', 'openai/gpt-image-2.6-sunburst');
const sair = (m) => (console.error(m), process.exit(1));
if (!pasta || !/^img_\w+$/.test(bloco ?? '')) sair('uso: node scripts/gerar.mjs <pasta> <img_principal|img_sec|...> [--estilo=] [--qualidade=] [--formato=] [--nome=] [--teto=]');

const saida = path.join(pasta, `${op('nome', bloco)}.png`);
if (fs.existsSync(saida)) sair(`já existe: ${saida}`);

// o prompt.txt tem dois blocos: título entre linhas de "=", instruções em português, linha em branco e o texto a colar
const partes = fs.readFileSync(path.join(pasta, 'prompt.txt'), 'utf8').split(/^=+\n(img_\w+)\n=+\n/m);
const corpo = partes[partes.indexOf(bloco) + 1];
if (!partes.includes(bloco) || !corpo) sair(`sem o bloco ${bloco} em ${pasta}/prompt.txt`);
const [instrucoes, ...resto] = corpo.trim().split(/\n\n/);
let prompt = resto.join('\n\n').trim();
const anexos = [...instrucoes.matchAll(/\b[\w-]+\.(?:png|jpe?g|webp)\b/gi)].map((m) => m[0]).filter((n) => n !== `${bloco}.png`);
// "mesmo chat": aqui cada chamada é nova, então a imagem anterior vai junto
if (/MESMO chat da img_principal/.test(instrucoes)) {
  prompt += anexos.length
    ? `\n\nThe first attached image is "the image you just made". The second attached image is ${anexos[0].startsWith('ref') ? 'only the reference the text mentions' : 'the rough sketch'}.`
    : '\n\nThe attached image is "the image you just made": the wall in front of the viewer. Paint a different wall of the same room, not that wall again.';
  anexos.unshift('img_principal.png');
}
const estilo = op('estilo');
const lugar = op('formato', '2:3') === '3:2';
if (estilo)
  prompt += lugar
    ? `\n\nThe LAST attached image shows a different place and is only a reference for the painting: match its ink outline, flat muted watercolor wash, level of detail, camera height, lens and horizon line. Copy nothing else from it: no architecture, columns, ornament, objects, colors or light.`
    : `\n\nThe LAST attached image shows a different character and is only a style reference: match its bold ink outline, flat muted watercolor wash, neutral grey background and how large the figure is in the frame. Copy nothing else from it: no face, hair, clothes, objects, colors or pose.`;
for (const a of anexos) if (!fs.existsSync(path.join(pasta, a))) sair(`falta o anexo ${a}`);

const env = fs.readFileSync(path.join(os.homedir(), '.config/selderom/imagens.env'), 'utf8');
const chave = env.match(/^OPENROUTER_API_KEY=(.+)$/m)?.[1].trim();
if (!chave) sair('sem OPENROUTER_API_KEY em ~/.config/selderom/imagens.env');
const cabecalho = { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' };
const gasto = async () => (await (await fetch('https://openrouter.ai/api/v1/key', { headers: cabecalho })).json()).data?.usage;
const antes = await gasto();
if (antes === undefined) sair('a chave não respondeu: confira se ainda vale');
// o OpenRouter demora a somar o gasto: o registro daqui segura o teto num lote
const registro = path.join(os.homedir(), '.config/selderom/gastos.tsv');
const somado = fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8').trim().split('\n').reduce((t, l) => t + (Number(l.split('\t')[1]) || 0), 0) : 0;
const total = Math.max(antes, somado);
if (total + 0.06 > Number(op('teto', 5))) sair(`gasto até aqui: US$ ${total.toFixed(2)}. A próxima passaria do teto`);

const referencias = await Promise.all(
  [...anexos.map((a) => path.join(pasta, a)), ...(estilo ? [estilo] : [])].map(async (a) => {
    const b = await sharp(a).resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return { type: 'image_url', image_url: { url: `data:image/png;base64,${b.toString('base64')}` } };
  }),
);
const t0 = Date.now();
const r = await fetch('https://openrouter.ai/api/v1/images', {
  method: 'POST',
  headers: cabecalho,
  body: JSON.stringify({ model: MODELO, prompt, input_references: referencias, aspect_ratio: op('formato', '2:3'), ...(MODELO.startsWith('openai/') && { quality: op('qualidade', 'high') }), output_format: 'png', n: 1 }),
  signal: AbortSignal.timeout(280_000),
});
const j = await r.json().catch(() => ({}));
const b64 = j.data?.[0]?.b64_json;
if (!r.ok || !b64) sair(`falhou (${r.status}): ${JSON.stringify(j.error ?? j).slice(0, 500)}`);
fs.writeFileSync(saida, Buffer.from(b64, 'base64'));
fs.appendFileSync(registro, `${new Date().toISOString()}\t${j.usage?.cost ?? 0.06}\t${saida}\n`);
const m = await sharp(saida).metadata();
console.log(`${saida} · ${m.width}×${m.height} · ${Math.round((Date.now() - t0) / 1000)} s · US$ ${j.usage?.cost ?? '?'} · anexos: ${anexos.join(', ') || 'nenhum'}`);
