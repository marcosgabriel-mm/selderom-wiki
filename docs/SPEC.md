# Selderom — especificação

Site da mesa de RPG **Selderom**: landing em scroll, parcialmente 3D, e um wiki parecido com o Obsidian, com grafo 3D e uma IA que só lê as notas. O público é a mesa. O site fica aberto, mas com `noindex`. Tudo em PT-BR.

## Stack
- Vite, React 19 e TypeScript. Rotas com `react-router-dom`.
- 3D com three, `@react-three/fiber`, drei e postprocessing. Shaders próprios em GLSL.
- Scroll com GSAP e ScrollTrigger, mais Lenis para a rolagem suave.
- Estado com zustand. Busca com MiniSearch. Grafo com `r3f-forcegraph` / `three-forcegraph`.
- Fontes self-hosted: Cormorant Garamond (display), Manrope (UI) e JetBrains Mono (metadados).
- Deploy estático na Vercel (`vercel.json` com rewrite de SPA e `X-Robots-Tag: noindex`).

## Conteúdo (pipeline)
```
~/Downloads/seldrom (vault, só leitura)
   └─ npm run sync  → vault/            (cópia filtrada e higienizada, versionada no git privado)
        └─ npm run content → public/data/*.json + public/media/*   (gerado, gitignored)
```
- Os filtros e a higienização ficam em `content/site.config.json`. Os apelidos de Discord nunca entram no repositório.
- O contrato de dados está em `src/lib/content-types.ts`.
- Anti-spoiler: cada nota tem `firstSession`. Os blocos do HTML têm `data-s` com a maior sessão citada. O cliente esconde o que passa do corte escolhido pelo visitante.

## Dados editáveis à mão (`content/`)
- `personagens.json`: jogadores, com ordem, cor de fundo, efeito, frase, status (`ativo | ausente | morto`) e imagem.
- `antagonistas.json`: as Filhas do Maestro, com `revelado` (o usuário decide), `morto` e imagem. Se não for revelada, aparece como silhueta preta com "???".
- `mapa.json`: os mapas (mundo, cidades e cratera) e seus pinos (x e y normalizados de 0 a 1, nota, texto, acontecimentos, sessão).
- `progresso.json`: arcos e o palpite da IA sobre o progresso da história.

## Landing (`/`)
1. **Loader/abertura:** as letras de SELDEROM se formam uma a uma, a partir de pó preto, enquanto os assets carregam. O loader vira o hero, sem corte.
2. **Hero:** o nome em partículas. O mouse arrasta e desfaz as letras em pó preto, como a marca sombria, e elas se recompõem. O scroll faz a câmera entrar pelo "O".
3. **Filhas do Maestro:** fundo preto total, num **retrato de família**. A cada scroll uma filha entra e fica: duas fileiras preenchidas do centro para fora, com uma pauta musical embaixo (uma nota para cada filha). Não revelada: silhueta e "???". Morta: a foto queima (dissolução em cinzas, que fica parada a meio caminho). Com o retrato completo, um flash de câmera e a legenda "Retrato incompleto".
4. **Jogadores:** um por scroll, alternando esquerda e direita. Cada um tem cor de fundo e efeito próprios que reagem ao mouse. Ausentes e mortos ganham um filtro de memória, diferente do usado nos antagonistas.
5. **Progresso da história:** linha do tempo por arco, sessões clicáveis e o palpite da IA.
6. **Mundo:** um papiro que se desenrola com o scroll e ganha relevo, com nomes, rede de fios e voo até o grafo. A versão completa fica em `/mapa`.
7. **Final:** grafo 3D do vault, com o convite "Explore os arquivos" levando a `/wiki`.

Som procedural (WebAudio, `src/lib/audio.ts`): começa desligado, e a escolha "Entrar com som" fica salva. A página compõe uma trilha com o scroll: zumbido e vento no hero, o som de atravessar a marca ao entrar no O, a caixinha de música das Filhas (uma nota por filha; desconhecida soa abafada, morta soa rachada) e o tema de cada jogador. O som **continua** no wiki e no mapa, mais baixo, porque a navegação interna é SPA. Respeita `prefers-reduced-motion`. No celular a experiência é a mesma, com menos partículas.

Voz dos textos: cronista, narrativa, sem cara de IA (`docs/ESTILO.md`).

## Mapa (`/mapa`)
- O mapa-múndi em 3D sobre um papiro, com descida para Lys, Mirlana e a Cratera (`?cidade=<id>` abre direto). Cada lugar tem ficha, texto do cronista e o que houve ali, ligado à linha do tempo.
- O lampião segue o mouse. A qualidade desce sozinha se o FPS cair. Respeita o corte de spoiler: a Cratera é só "???" antes da S022.
- Estrutura, scripts e regras de desempenho em `docs/MAPA.md`.

## Wiki (`/wiki/*`)
- Visual do Obsidian, com acento ciano `#37f8fb`: barra lateral, explorador de pastas, abas, painel direito (backlinks, outline, grafo local), busca com Ctrl+K, callouts, tags, canvas e grafo 3D global com controle de sessão.
- Corte de spoiler global ("estou até a sessão N"), salvo em `localStorage`.

## IA (painel no wiki)
- Só leitura, assistente neutro e em PT-BR. Cita as notas com links e destaca os nós no grafo.
- Usa a chave do próprio visitante (Anthropic, OpenAI, Gemini) ou o login com OpenRouter (OAuth PKCE). A chave fica só no navegador.
- Ferramentas, executadas no cliente: `buscar_notas`, `ler_nota`, `backlinks`, `listar_pasta`. Respeitam o corte de spoiler.
