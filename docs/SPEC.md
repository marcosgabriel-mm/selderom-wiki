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
- `elenco.json`: grupos da página de personagens e quem não é jogador nem Filha.
- `npcs.json`: página curta de cada NPC (abertura, cor, recorte e encontros com quem estava lá).
- `viloes.json`: página dos vilões (O Desconhecido e os Rosas Negras): abertura, cenas em papel ou em tinta, o que ficou, frase final e, para quem viveu com dois nomes, as duas caras.
- `artes.json`: os quadros da galeria, com as camadas de cada pintura, o texto, quem está nela e a sessão do corte de spoiler.
- `relicario.json`: os objetos em 3D: nome, textos de cada momento, sessão e a porta de saída.
- `lugares.json`: os lugares em que dá para entrar: abertura e, por cena, o acontecimento, o clima da sala, o texto e quem estava lá.
- `fichas/<id>.json`: a página própria de um personagem. Existir o arquivo já liga a página.
- `progresso.json`: arcos e o palpite da IA sobre o progresso da história.

## Landing (`/`)
1. **Loader/abertura:** as letras de SELDEROM se formam uma a uma, a partir de pó preto, enquanto os assets carregam. O loader vira o hero, sem corte.
2. **Hero:** o nome em partículas. O mouse arrasta e desfaz as letras em pó preto, como a marca sombria, e elas se recompõem. O scroll faz a câmera entrar pelo "O".
3. **Filhas do Maestro:** fundo preto total, num **retrato de família**. A cada scroll uma filha entra e fica: duas fileiras preenchidas do centro para fora, com uma pauta musical embaixo (uma nota para cada filha). Não revelada: silhueta e "???". Morta: a foto queima (dissolução em cinzas, que fica parada a meio caminho). Com o retrato completo, um flash de câmera e a legenda "Retrato incompleto".
4. **Jogadores:** um por scroll, alternando esquerda e direita. Cada um tem cor de fundo e efeito próprios que reagem ao mouse. Ausentes e mortos ganham um filtro de memória, diferente do usado nos antagonistas.
5. **O grupo:** a cor do último jogador vira noite e um quadro se monta por camadas: o céu de Sorvine, Resonance, os dois trios de quem está ativo e o nome do arco. No fim o quadro inteiro encolhe até virar a noite em que o último jogador chegou, na linha do tempo. Leva a `/artes`.
6. **Progresso da história:** linha do tempo por arco, sessões clicáveis e o palpite da IA.
7. **Mundo:** um papiro que se desenrola com o scroll e ganha relevo, com nomes, rede de fios e voo até o grafo. A versão completa fica em `/mapa`.
8. **Final:** grafo 3D do vault, com o convite "Explore os arquivos" levando a `/wiki`.

Som procedural (WebAudio, `src/lib/audio.ts`): começa desligado, e a escolha "Entrar com som" fica salva. A página compõe uma trilha com o scroll: zumbido e vento no hero, o som de atravessar a marca ao entrar no O, a caixinha de música das Filhas (uma nota por filha; desconhecida soa abafada, morta soa rachada) e o tema de cada jogador. O som **continua** no wiki e no mapa, mais baixo, porque a navegação interna é SPA. Respeita `prefers-reduced-motion`. No celular a experiência é a mesma, com menos partículas.

Voz dos textos: cronista, narrativa, sem cara de IA (`docs/ESTILO.md`).

## Mapa (`/mapa`)
- O mapa-múndi em 3D sobre um papiro, com descida para Lys, Mirlana e a Cratera (`?cidade=<id>` abre direto). Cada lugar tem ficha, texto do cronista e o que houve ali, ligado à linha do tempo.
- O lampião segue o mouse. A qualidade desce sozinha se o FPS cair. Respeita o corte de spoiler: a Cratera é só "???" antes da S022.
- Estrutura, scripts e regras de desempenho em `docs/MAPA.md`.

## Lugares (`/lugares/:id`)
- Entrar num lugar, a partir do botão "Entrar" na ficha do pino do mapa: a câmera desce até a porta, a tela escurece, as portas abrem e a sala está lá. Hoje existem a **Igreja de Solis**, a **Taverna do Sol Nascente**, o dirigível **O Cria-Trilhas**, o **Quartel de Serentia**, a **Biblioteca de Serentia**, o **Palácio da Alvorada**, as **Misturas de Melissa**, a **Torre de Vesirion** e a taverna **O Rio Fluente**.
- A sala é a própria pintura do vault em relevo: uma malha de profundidade medida à mão, com a câmera andando por dentro. A rolagem passa pelas noites que o lugar viveu (dia, escuro, luta, a pedra, a queda, as almas), e cada uma tem luz, figuras, texto, rostos de quem estava lá e som próprios.
- De noite, o mouse (ou o dedo) é o lampião: a coisa de pé só aparece onde a luz bate, e os olhos do lado de fora fogem dela. Sem mouse por 7 s, a luz passeia sozinha.
- A sala é redonda: arrastar, as setas ou os botões viram para o vitral, a porta e a capela (`Volta.tsx`).
- Cada lugar acaba num gesto de quem visita. Na igreja, a **Cúpula do Sol**: a sala vira sozinha para o vitral e uma chapa de metal em íris fecha sobre ele. O botão, ou um clique no vidro, abre a chapa: o sol entra pela sala inteira e o feixe queima as palavras "madeira seca" do texto. O que queimou não volta.
- Na taverna, o **alaúde**: a casa está vazia e escura, com sete cordas do lustre ao palco. Passar o mouse ou o dedo por elas toca (os sete nomes das notas são botões, para o teclado), cada nota acende um lampião, e a sétima traz o sol. "Tocar outra" devolve a noite. A taverna tem quatro cenas: a escada e a manhã (S001), as panquecas (S004) e a mesa de Weisel (S005).
- No Cria-Trilhas, a **roda**: girar acende as dezesseis runas, uma nota cada, e o navio sobe das nuvens até as estrelas, com as duas constelações da S013 na janela. "Pousar" desce. São seis cenas, da S005 à S029, e duas delas se passam em voo.
- No quartel, a **grade**: o pátio esvaziou e o portão fechou. Puxar para cima (ou o botão "Erguer") levanta a grade dente por dente, dez ao todo, e a Lua Letárgica sobe por trás do templo. "Soltar a grade" derruba tudo de novo, e daqui dá para seguir até a igreja. São quatro cenas, da S003 e da S014.
- Na biblioteca, a **carta das estrelas**: a mão liga nove estrelas e aparece o leão, com o Sol; liga mais sete e aparece o morcego, com a Lua. A tinta dos quatro se solta e vira a planta de Lys, com as casas em que se entra. "Apagar o céu" recomeça. O relógio da torre marca a hora de quem visita. São três cenas, da S005 e da S013.
- No palácio, o **próximo herói**: um bloco de mármore e um pedestal vazio. Escolhe-se alguém, tira-se a pedra com a mão ou com "Martelar", e a estátua vai para o nicho. O pedestal é da Silver, que aparece coberta por um pano. São três cenas, da S013 à S021.
- Na loja de Melissa, a **poção**: abrir as três cores e beber. Quem visita vira sapo, a câmera desce ao chão, e dá para pular e olhar em volta até "Pagar a volta". São três cenas, todas da S003.
- Na torre de Vesirion, a **porta-violino**: a partitura está escrita nas cinco cordas, e quem visita passa o arco de um lado ao outro na altura da nota acesa (mouse, dedo ou o botão). Na oitava nota as cordas soltam, as folhas abrem e a câmera chega à soleira. "Pegar a pedra" apaga tudo, e o olho abre só do lado direito. São três cenas, da S054 e da S055.
- No Rio Fluente, as **velas**: quatro barcos de papel, um para cada pessoa que o grupo espera. Quem visita leva a vela até a água com o mouse ou o dedo, ou usa "Soltar uma vela". A corrente leva três; a do Kael fica parada no meio do rio. São três cenas, da S025, da S026 e da S046.
- O corte de spoiler tira as cenas que ainda não aconteceram, e a última também, quando ela conta uma sessão (`fim.sessao`). Código em `src/lugares/`; como criar outro lugar em `docs/CONTEUDO.md`.

## Galeria (`/artes`)
- Um quadro por arco (Lys com Sonata, Sorvine com Resonance), um para os Exploradores e uma tela em branco para o Arco III.
- Parede escura. A lâmpada de cada quadro acende quando ele chega à tela, e só depois que a pintura inteira carregou. As camadas andam com o mouse; no celular, com a rolagem.
- Clicar abre a pintura de perto, para passear com a rolagem ou com o dedo. Esc, o botão ou outro clique fecha.
- O corte de spoiler cobre o quadro com um pano. Código em `src/artes/`; como criar outro em `docs/CONTEUDO.md`.

## Relicário (`/relicario` e `/relicario/:id`)
- Os objetos importantes da campanha em 3D, no espírito dos jogos The Room: quase tudo escuro, um foco de luz e uma coisa só, que se pega, se gira e se abre. `/relicario` é uma grade de três por duas, com o título na primeira casa e as cinco peças nas outras, cada uma solta no escuro e com o nome embaixo; dentro de cada um, uma fila de miniaturas leva aos outros.
- **Luva do doutor:** as três pedras tocam quatro notas; quem visita repete tocando nas pedras (ou nos botões). A luva fecha o punho, abre a mão, a mão que falta aparece em luz e dos cinco dedos saem as cinco linhas de uma pauta que contorna a luva. Atravessar uma linha com o mouse ou o dedo a faz vibrar e soar; as teclas de 1 a 5 também. Errou, ela encolhe e toca de novo.
- **Orbe verde:** de longe, arrastar gira o orbe nas garras do suporte. Clicar no medalhão (ou "Mexer no medalhão") leva a câmera até ele.
- De perto, os três anéis giram com o mouse, o dedo ou os botões (setas no teclado). A luz sai da pedra do meio e só passa de um anel para o outro quando os canais se encontram. Com os três no lugar, ela corre pelos circuitos, o orbe vira o medalhão para cima e se abre em seis pétalas, com o mecanismo dentro. "Fechar o orbe" desfaz tudo.
- **Pedra negra:** segurar a pedra por uns três segundos acende as rachaduras até ela se partir em lascas suspensas. No vão, duas luzes seguem o ponteiro. Soltar antes da hora apaga tudo.
- **Lampião das almas:** balança na corrente com a mão e projeta os recortes na mesa. Puxar a portinhola solta as almas; uma fica.
- **Sinete da rainha:** a cera cai na carta, arrastar o anel para baixo crava o selo, e a marca é a da face do próprio anel, espelhada.
- O corte de spoiler cobre cada objeto antes da sessão dele e troca o texto final quando o desfecho vem depois. Como o modelo é feito e como criar outro: `docs/RELICARIO.md`.

## Personagens (`/personagens` e `/personagens/:id`)
- **Elenco:** todos os personagens em cartas inclinadas, por grupo, com filtro (`?grupo=<id>`) e setas do teclado. Três artes: busto novo (`public/recortes/cartas/`), imagem antiga do vault, ou só a inicial. Filha não revelada é um arquivo de tinta pura: a arte real não vai para a carta.
- Página de NPC (`NpcPage.tsx`, `Tear.tsx`): uma tela. Retrato de um lado (arte nova, antiga ou a inicial), do outro a linha de vida: cada encontro é um nó, e de cada nó sai um fio até o rosto de quem estava lá. Mouse no fio, no rosto ou no encontro puxa a corda (vibra e toca). Quem morreu tem a linha cortada no último nó. Se o NPC ainda não apareceu no corte de spoiler, a página volta para a grade do grupo.
- Página de vilão (`VilaoPage.tsx`, `vilao.css`): a única clara do site. No topo, o cartaz (`Cartaz.tsx`): parede de papel, nome grande, a figura em tinta (ou a inicial, sem retrato) e um sinal próprio (espiral e corvos do Struude, pauta de sete notas do Maestro, 033 do Mordaem, sabres do Oros...). Embaixo, as cenas (`Costura.tsx`): no papel, antes de a mesa saber quem era; na tinta, depois. Um fio de sangue costura as duas metades e acaba num nó vermelho se a pessoa morreu, cor de osso se não. Com o corte de spoiler antes da última cena, o título vira "Até aqui" e a frase final some.
- Duas caras (`Lamina.tsx`, hoje só Elise e Sonata): no lugar do cartaz, as duas figuras com o rosto no mesmo ponto e uma lâmina inclinada dividindo a tela; o lado para onde o mouse vai toma o quadro (no toque, a lâmina segue o dedo). A página só abre a partir da sessão em que se soube (`desde` em `viloes.json`: 18), e `/personagens/elise` leva para `/personagens/sonata`.
- A carta leva à página do personagem; sem página, à nota do wiki; sem nota, a lugar nenhum. A figura da carta vira a da página (View Transitions, `src/elenco/passagem.ts`).
- **Página:** palco com a figura, o nome atrás e o efeito WebGL do jogador; detalhes de perto na própria arte; a fala na única sala clara; passagens ligadas à linha do tempo; laços; a mesa no pé.
- O corte de spoiler esconde quem ainda não apareceu, a morte que ainda não aconteceu e cada detalhe, passagem ou laço com sessão maior que o corte.

## Wiki (`/wiki/*`)
- Visual do Obsidian, com acento ciano `#37f8fb`: barra lateral, explorador de pastas, abas, painel direito (backlinks, outline, grafo local), busca com Ctrl+K, callouts, tags, canvas e grafo 3D global com controle de sessão.
- Corte de spoiler global ("estou até a sessão N"), salvo em `localStorage`.

## IA (painel no wiki)
- Só leitura, assistente neutro e em PT-BR. Cita as notas com links e destaca os nós no grafo.
- Usa a chave do próprio visitante (Anthropic, OpenAI, Gemini) ou o login com OpenRouter (OAuth PKCE). A chave fica só no navegador.
- Ferramentas, executadas no cliente: `buscar_notas`, `ler_nota`, `backlinks`, `listar_pasta`. Respeitam o corte de spoiler.
