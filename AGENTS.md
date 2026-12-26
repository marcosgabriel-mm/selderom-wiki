# Selderom: regras do projeto

Site da mesa de RPG **Selderom**. É uma landing parcialmente 3D com scroll narrativo, um wiki no estilo Obsidian sobre o vault da campanha e uma IA que só lê, usando a chave do próprio visitante. O público é a mesa: o site fica aberto, mas com `noindex`. Tudo em **PT-BR**.

> Leia este arquivo antes de mudar qualquer coisa. Depois leia o guia do assunto em `docs/`. Em dúvida sobre conteúdo da campanha (quem foi revelado, quem morreu), **pergunte ao usuário**: quem decide é ele, não o vault.

## Mapa

| Caminho | O que é | Quem edita |
|---|---|---|
| `~/Downloads/seldrom` | Vault original do Obsidian | **Só leitura.** Nunca escreva lá. |
| `vault/` | Cópia filtrada e higienizada do vault, versionada | Só pelo `npm run sync` |
| `public/data/`, `public/media/` | JSON e mídia gerados | Só pelo `npm run content` (ficam no gitignore) |
| `content/*.json` | Dados editáveis à mão: personagens, antagonistas, mapa, progresso, linha do tempo, regras do sync | Humano ou agente |
| `content/mapas/`, `public/mapas/` | Arte das cidades e plantas 3D geradas por `scripts/{cidade,relevo,cratera}.mjs` (versionadas) | Só pelos scripts |
| `scripts/` | Pipeline (`sync-vault.ts`, `build-content.ts`, `lib/`), retratos prontos da landing (`lib/assar.ts`), recortes (`recortar.mjs`, `filhas.mjs` para as silhuetas, `nanquim.mjs` com a receita de cada arte em nanquim, `cartas.mjs`), geração paga de arte pela API (`gerar.mjs`, chave fora do repositório; só com o ok do usuário e com `--teto`) e ferramentas de dev (`dev/shot.mjs`, `dev/sheet.mjs`, `dev/engasgo.mjs`) | Agente |
| `src/lib/` | Código compartilhado: contrato de dados (`content-types.ts`), som (`audio.ts`), anti-spoiler (`spoiler.ts`), medidas dos retratos prontos (`assado.ts`), slug, cliente do vault | Agente |
| `src/landing/` | A landing: cenas WebGL em `scene/`, efeitos dos jogadores em `scene/fx/`, seções em `sections/` | Agente |
| `src/wiki/` | O wiki (abas, árvore, notas, grafo, canvas, busca) | Agente |
| `src/ai/` | Painel de IA com chave do visitante (provedores em `providers/`) | Agente |
| `src/graph/` | Grafo 3D compartilhado entre a landing e o wiki | Agente |
| `src/map/` | Mapa 3D (`/mapa`) e o papiro da landing (`Papiro.tsx`). Leia `docs/MAPA.md` antes de mexer | Agente |
| `src/timeline/` | Linha do tempo interativa (`/linha-do-tempo`), dados em `content/linha-do-tempo.json`, e o layout que a vitrine da landing (`sections/Chronicle.tsx`) reaproveita | Agente |
| `src/elenco/` | Elenco (`/personagens`, grade de cartas) e página de cada personagem (`/personagens/:id`). Dados em `content/elenco.json`, `content/fichas/<id>.json` (quem joga), `content/npcs.json` (página curta dos NPCs; a segunda arte troca em `Troca.tsx`) e `content/viloes.json` (página de papel e tinta dos vilões) | Agente |
| `src/lugares/` | Lugares em que se entra (`/lugares/:id`: Igreja de Solis, Taverna do Sol Nascente, O Cria-Trilhas, Quartel de Serentia, Biblioteca de Serentia, Palácio da Alvorada, Misturas de Melissa, Torre de Vesirion e O Rio Fluente): a sala 3D em `palco/` (redonda: quatro pinturas e um anel de pilares, igual para todos), o giro (`Volta.tsx`), as portas e uma pasta por lugar (`igreja/`, `taverna/`, `cria-trilhas/`, `quartel/`, `biblioteca/`, `palacio/`, `misturas/`, `torre/`, `rio-fluente/`) com climas, figuras e a última cena, registrada em `casas.ts`. Dados em `content/lugares.json`, arte em `public/lugares/<id>/` gerada por `scripts/lugar.mjs` (versionada) | Agente |
| `src/artes/` | Galeria (`/artes`) e o quadro em camadas (`Quadro.tsx`) que a landing reaproveita em `sections/Grupo.tsx`. Dados em `content/artes.json`, arte em `public/artes/<id>/` gerada por `scripts/quadro.mjs` (versionada) | Agente |
| `src/relicario/` | Relicário (`/relicario` é a vitrine, `/relicario/:id` o objeto): objetos da campanha em 3D, que giram na mão, chegam perto e se abrem. O que é de todos fica em `comum/`; uma pasta por objeto (`orbe/`, `pedra/`, `lampiao/`, `sinete/`, `luva/`), dados em `content/relicario.json`. O modelo é feito por código no Blender (`scripts/relicario/`) e convertido por `scripts/relicario.mjs` para `public/relicario/<id>/` (versionado). Leia `docs/RELICARIO.md` antes de mexer | Agente |
| `docs/` | Especificação e guias | Agente, sempre atualizado |

## Comandos
```bash
npm run sync        # vault original -> vault/ (filtra e remove apelidos do Discord)
npm run content     # vault/ -> public/data + public/media (cache de mídia)
npm run dev         # content + vite (http://localhost:5173)
npm run build       # content + typecheck + build de produção
npx tsc -p tsconfig.json --noEmit         # typecheck do app
npx tsc -p tsconfig.node.json --noEmit    # typecheck dos scripts
node scripts/dev/shot.mjs <url> /tmp/x --size 1440x900 --steps "wait:5500;enter;scrollpx:1500;wait:1200;shot"
node scripts/relevo.mjs    # planta do mapa-múndi; cidades: node scripts/cidade.mjs <id>; cratera: node scripts/cratera.mjs
node scripts/lugar.mjs <id>   # sala 3D de um lugar, a partir das quatro pinturas no vault (ex.: taverna)
node scripts/quadro.mjs <id>  # camadas de um quadro da galeria, a partir das pinturas no vault (ex.: sorvine)
blender -b --factory-startup -P scripts/relicario/orbe.py -- /tmp/orbe && node scripts/relicario.mjs orbe-verde /tmp/orbe   # objeto 3D do relicário
node scripts/gerar.mjs <pasta do pers-wik|local-wik|arte-wik> <bloco> --teto=<US$>   # GASTA crédito do usuário: pergunte antes
node scripts/dev/shot.mjs <url> /tmp/x --gpu --vsync --steps "..."   # com a placa de vídeo (WebGL pesado, engasgos)
node scripts/dev/engasgo.mjs rolagem <url> --rastro   # onde e por que a rolagem trava (skill otimizar)
node scripts/dev/ficha.mjs <id>   # página de um personagem inteira, em folhas de desktop e celular
node scripts/dev/sheet.mjs /tmp/folha.jpg /tmp/x-01.png /tmp/x-02.png   # folha de contatos
```

## Regras invioláveis
1. **Vault original é só leitura.** Conteúdo novo entra pelo `npm run sync`. Nunca edite `vault/` nem `public/data/` à mão.
2. **Privacidade:** nenhum apelido de Discord nem nome real de jogador no site; só nomes de personagem. Documentos privados de outros jogadores ficam fora (`content/site.config.json` → `exclude`). Depois de qualquer sync, rode a checagem de apelidos (ver `docs/CONTEUDO.md`).
3. **Spoiler:** quem decide o que foi "revelado" (Filhas do Maestro, mortes) é o usuário, em `content/antagonistas.json`. Nunca revele com base em teoria do vault.
4. **Contrato de dados:** `src/lib/content-types.ts` é a fronteira entre o pipeline e o site. Mudou um, mude o outro na mesma tarefa.
5. **Chaves de IA** nunca saem do navegador do visitante, exceto para o próprio provedor. Sem backend, sem log de chave.
6. **Não confirme sem ver.** Toda mudança visual precisa de captura com `scripts/dev/shot.mjs` em desktop (1440×900) e mobile (390×844), olhando as imagens, e sem erro novo no console. O MCP do Playwright não funciona aqui (sem display); use o script.
7. **Commits** pequenos, em português, no formato `tipo: descrição` (`feat`, `fix`, `style`, `docs`, `chore`, `content`). Nunca faça commit de `.env`, chaves ou `public/data`.

## Padrões de código
- React 19 com TypeScript estrito; sem `any` novo, sem dependência nova sem motivo explicado no commit.
- Estado de frame (scroll, mouse, progresso) vive em objetos mutáveis (`src/landing/store.ts` → `live`), nunca em `useState` atualizado por frame.
- WebGL: um canvas fixo e transparente na landing (`scene/Scene.tsx`). Os efeitos dos jogadores ficam num `Hud` com câmera própria (`scene/fx/`). Shaders em GLSL inline, ruído em `scene/glsl.ts`.
- Respeite `live.tier` (`high` ou `low`) e `prefers-reduced-motion`. Orçamento de referência: 70 mil partículas no hero (high) ou 26 mil (low). Nada de pós-processamento pesado.
- Na rolagem, só `transform` e `opacity` mudam por quadro, e a variável vai no elemento que a usa, nunca na seção (recalcula o estilo de tudo dentro). Foto na landing não leva `filter` nem máscara de CSS, nem parada: a placa refaz tudo a cada quadro. Sombra, sépia, contorno e reflexo já vêm desenhados na imagem (`public/media/assado/`, feita por `npm run content`); trocou recorte, `status`, `revelado` ou `morto`, rode de novo. Não anime `filter: blur()`, `clip-path` nem nada dentro de um filtro SVG: cada um já travou a passagem das Filhas para os jogadores. Trabalho que prende a placa (compilar, primeiro desenho) acontece na tela de entrada (`Ensaio`, em `Daughters.tsx`) ou espera a rolagem parar (`src/lib/sossego.ts`).
- CSS por área (`landing.css`, `wiki/wiki.css`, `ai/ai.css`) usando os tokens de `src/styles/global.css`. Não invente cor fora da paleta.
- Links internos com `<Link>` do react-router: navegar sem recarregar mantém o som tocando.
- Página fora da landing tem ícone e botão de voltar (`Voltar`, em `src/lib/rota.tsx`). A landing guarda onde a pessoa estava (`src/landing/lugar.ts`) e devolve ao mesmo ponto. Ao trocar a URL à mão, use `history.replaceState(history.state, ...)`: com `null`, o botão perde o caminho.
- Comentários e nomes de UI em português; nomes de código podem ser em inglês.

## Identidade (resumo, detalhes em `docs/ESTILO.md`)
- **Paleta:** tinta `--ink #050506`, osso `--bone #ece7dc`, névoa `--fog`/`--ash`, alma `--soul #37f8fb` (só em detalhes: foco, sessão, progresso, pinos), sangue `--blood`.
- **Tipografia:** Cormorant Garamond para títulos, Manrope para texto, JetBrains Mono em caixa alta e espaçada para rótulos.
- **Motivos:** a marca sombria (três rasgos pretos com contorno de osso), o lampião das almas, a pauta musical das Filhas, os arcos de retrato e a granulação de filme.
- **Voz:** cronista. É narrativa, um pouco filosófica, concreta e curta. Nada de tom de assistente nem de clichê de IA (ver a lista em `docs/ESTILO.md`).
- **Som:** procedural (`src/lib/audio.ts`). Começa desligado, persiste entre as rotas e cada seção tem a sua cena.

## Roteamento de modelos (este repositório)
Siga as regras globais do usuário em `~/.claude/CLAUDE.md`. Na prática:
- Implementação delimitada, de risco baixo ou médio (um efeito, uma seção, uma tela do wiki): Codex `gpt-6-luna` primeiro. Se o Codex estiver sem cota, use Sonnet (`claude-sonnet-5-5`) por subagente do Compozy (`compozy__subagent_delegate`, agente `code_implementer`).
- Direção visual, shaders do hero, decisões de arquitetura ou de privacidade: o agente principal decide e revisa.
- Delegou? Dê arquivos disjuntos a cada agente (veja a coluna "Quem edita") e um brief com critério de aceite que inclua captura de tela.

## Skills deste projeto (`.claude/skills/`)
| Skill | Quando usar |
|---|---|
| `atualizar-conteudo` | Depois de uma sessão nova: sync, content, checagens, progresso e deploy |
| `editar-personagem` | Criar ou alterar um jogador ou uma Filha do Maestro (dados, imagem, efeito, tema musical, texto) |
| `criar-lugar` | Criar ou ajustar um lugar em que se entra (`/lugares/:id`): sala redonda, cenas, luz, figuras e prompts das quatro paredes |
| `criar-efeito` | Criar um efeito WebGL de jogador ou ajustar um existente |
| `gerar-arte` | Prompts e montagem de artes no estilo nanquim (jogadores em camadas, cenários), recorte e vault |
| `validar-visual` | Capturas e revisão visual de landing, wiki e mapa antes de dar algo por pronto |
| `otimizar` | Travada, engasgo ou queda de FPS; e antes de fechar mudança em efeito, rolagem, mapa ou imagem grande |
| `escrever-texto` | Escrever ou revisar qualquer texto do site na voz do cronista |
| `deploy` | Publicar na Vercel |
