---
name: editar-personagem
description: Cria ou altera um personagem da landing do Selderom — jogador (seção alternada esquerda/direita com cor, efeito WebGL e tema musical) ou Filha do Maestro (retrato de família, revelado/morto). Use para "adiciona o personagem X", "o fulano morreu/saiu", "troca a imagem/cor/efeito de", "revelaram a filha X".
---

# Editar personagem

## Jogador (`content/personagens.json`)
Campos: `id`, `nome`, `nota` (caminho no vault), `imagem` (nome do arquivo no vault), `cor` (fundo da seção, escuro), `corAcento`, `efeito` (`water|arrows|shadows|embers|spectral|wind|gold|hellsmoke|demonflame|gears`), `status` (`ativo|ausente|morto`), `rotulo` (opcional: "Ainda dorme"), `info` (pares curtos), `descricao` (voz do cronista, 2–3 frases, fatos com sessão no vault), `frase` + `fraseSessao` (fala **real** do vault, nunca inventada), `primeiraSessao`, `recorte` (PNG/WebP transparente em `public/recortes/`, gerado com `node scripts/recortar.mjs <img> public/recortes/<id>.webp` quando o fundo é liso; a figura sai do arco).

Trocou `recorte`, `status`, `revelado` ou `morto`? Rode `npm run content`: sombra, sépia, contorno e reflexo são desenhados na imagem (`public/media/assado/`), não em CSS.

Checklist:
1. Fatos: confira em `vault/Resumos/` (grep pelo nome e apelidos). Cite só o que está escrito.
2. Ordem do array = ordem de exibição (entrada na campanha; Mike primeiro).
3. Efeito: se o tipo não existe no registro (`src/landing/scene/fx/PlayerFx.tsx`), use a skill `criar-efeito`.
4. Tema musical: adicione/ajuste `MOTIFS[id]` em `src/lib/audio.ts` (8 colcheias MIDI ou null, `voice`, `bpm`, `root`, `gain`).
5. Texto: skill `escrever-texto`.
6. Valide: `node scripts/dev/shot.mjs http://localhost:5173/ /tmp/p --steps "wait:5500;enter;scrollpx:<y>;wait:1800;shot"` — a seção de jogadores começa depois do hero e das Filhas; calcule `y` com `document.getElementById('jogadores').offsetTop + i*innerHeight*1.1 + 300`.

## Página própria e carta do elenco
Carta em `/personagens` e página em `/personagens/<id>`: passos em `docs/CONTEUDO.md` → "Personagens". Modelo de quem joga: `content/fichas/mike.json`. NPC tem a página curta, em `content/npcs.json` (modelos: `seraphina` com arte nova, `theo` com arte antiga, `silver` sem arte). Vilão (O Desconhecido e Rosas Negras) tem a página de papel e tinta, em `content/viloes.json` (modelos: `resonance` com arte, `struude` sem arte, `sonata` para quem viveu com duas caras).

## Filha do Maestro (`content/antagonistas.json`)
`revelado` e `morto` **só com confirmação do usuário**. `imagem` pode ser a real mesmo se não revelada (o site pinta de preto). `recorte` (prioridade sobre `imagem`) e `brilho` vêm de `node scripts/filhas.mjs <pasta>` (silhueta de quem não foi revelada: acrescente na tabela `FILHAS`) ou de `node scripts/nanquim.mjs <id>` (arte própria em nanquim: acrescente a receita em `RECEITAS`). O retrato fica de pé sobre um espelho d'água com reflexo; a morta dissolve em cinza, mas o reflexo dela continua inteiro. `epigrafe` = uma frase do cronista. A ordem define a nota da escala (Dó, Ré, Mi…) e a posição no retrato.
