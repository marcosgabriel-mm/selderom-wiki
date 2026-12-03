# Estilo: visual, som e voz

## Paleta (tokens em `src/styles/global.css`)
| Token | Cor | Uso |
|---|---|---|
| `--ink`, `--ink-2`, `--ink-3` | #050506 → #131518 | Fundos. A escuridão é o padrão. |
| `--bone`, `--bone-dim` | #ece7dc, #b9b3a6 | Texto, botões primários, contornos |
| `--fog`, `--ash` | cinzas quentes | Névoa do hero e fundos claros pontuais |
| `--soul` | #37f8fb | Ciano das almas do lampião. **Só em detalhe:** anel de foco, controles de sessão, progresso, pinos do mapa, hover de link |
| `--blood` | #a3242c | Morte, perigo, a nota rachada da Sonata |
| `personagens.json → cor/corAcento` | por personagem | Fundo e acento da seção de cada jogador |

Proibido: inventar cor fora dessa tabela, usar ciano em texto grande ou em fundo grande, usar gradiente arco-íris ou glassmorphism genérico.

## Tipografia
- **Títulos:** Cormorant Garamond, peso 500, entrelinha apertada (0.92–1.05), itálico para morte e memória.
- **Texto:** Manrope, 15–17px, entrelinha 1.6–1.7, largura máxima de cerca de 70 caracteres.
- **Rótulos (eyebrows):** JetBrains Mono, caixa alta, `letter-spacing` de 0.18em a 0.32em, 0.62–0.76rem, cor `--bone-dim`.
- **Botões:** osso de fundo, tinta no texto, mono em caixa alta (`.btn`). Hover vira `--soul`.

## Motivos visuais
- **Marca sombria:** tinta preta com contorno de osso (o nome em partículas, o favicon, os "???").
- **Lampião das almas:** o ciano, sempre como luz pequena.
- **Pauta musical:** as Filhas do Maestro, uma nota para cada uma (Dó a Si).
- **Espelho d'água:** as Filhas ficam de pé sobre ele, com reflexo ondulado e pétalas cor de sangue. No fim da seção a câmera mergulha nele e a água assume a cor do primeiro jogador, que é a ponte para os jogadores. O título do fundo é contado dos dados ("Nove nomes. Cinco ainda respondem.") e muda sozinho quando alguém muda de status.
- **A noite da chegada:** a saída dos jogadores. O último retrato se apaga, fica só a cor, e a câmera recua: a tela inteira encolhe até virar o traço da sessão em que esse personagem chegou na linha do tempo do Progresso. As noites de chegada ficam acesas na cor de cada um (um ponto por personagem acima do traço); as outras acendem uma a uma.
- **O mapa que vira grafo:** mapa e registros dividem um palco preso. O pergaminho chega quase de pé e se deita na mesa; as luzes dos lugares acendem a partir de Serentia. O papel apaga e os lugares se ligam por fios (cada um aos dois mais próximos, só desenho, não é rota da campanha). Depois a mesa tomba e apaga, e os pontos levantam voo puxando os fios até pousarem em nós do grafo: Serentia e Sorvine na própria nota, os outros em notas espalhadas pelo grafo (as mais distantes entre si, dentro do que cabe na tela). Só esses nós ficam acesos; as notas sem sessão aparecem em ondas a partir deles (vizinhas primeiro) e depois o contador corre as sessões até a última. Por fim entra "Nada aqui está sozinho".
- **A linha do tempo:** uma linha de osso no meio da tela, por ordem (não por data). Zoom semântico: viradas (peso 4, losango com anel) e marcos (peso 3, losango) sempre à vista; notáveis (peso 2) aparecem com um pouco de zoom; detalhes (peso 1), carimbos de sessão (`S014`) e datas só de perto. Os rótulos disputam espaço (acima ou abaixo, em duas alturas) e o que não cabe some. O ciano é só o ponto escolhido e o risco de quem tem mídia. A vitrine na landing (`Chronicle`) é a mesma linha, comprimida e estática, só com os marcos.
- **Arco de retrato:** a moldura dos jogadores. Mortos ganham sépia e luz de vela; ausentes ficam desbotados, como lembrança.
- **Granulação de filme** (`.grain`) por cima de tudo, bem sutil.

## Movimento
- Curvas: `--ease-out` (cubic-bezier .16,1,.3,1) para entradas e `--ease-io` para trocas.
- Uma ideia por scroll. Nada pisca sem motivo.
- `prefers-reduced-motion`: sem Lenis, sem rastro, transições quase instantâneas.
- Celular: a mesma narrativa, com menos partículas (`live.tier = 'low'`).

## Som (`src/lib/audio.ts`)
- Tudo procedural; não há arquivo de áudio. Começa desligado. "Entrar com som" liga, e a preferência fica salva.
- **Cenas:** `hero` (zumbido e vento), `filhas` (caixinha de música que cresce a cada filha; desconhecida soa abafada, morta soa rachada), `jogadores` (tema de cada um em `MOTIFS`), `fim`, `wiki` (mais baixo), `mapa`.
- **Efeitos:** `portal()` ao atravessar o O; `mergulho()` ao atravessar o espelho d'água das Filhas (superfície rompendo, bolhas e tudo abafado por uns segundos); `fios()` quando a câmera recua dos jogadores para a linha do tempo (uma corda de harpa por personagem); `papel()` quando o mapa se deita; `constelacao()` quando os lugares se ligam; `fios()` de novo quando os pontos levantam voo; `chime()` quando eles pousam no grafo; `chime()` para pontuar; `drop()` nas ondas do Mike; `fxSound(efeito)` é a assinatura curta de cada jogador quando o mouse faz um gesto (no máximo cerca de 2,5 por segundo, volume baixo). Efeito novo precisa de um `case` novo em `fxSound`.
- Novo jogador precisa de um tema novo em `MOTIFS`: 8 colcheias, timbre (`Voice`) e tônica.

## Voz do texto: o cronista
Escrevemos como quem estava lá e anotou. É narrativo, um pouco filosófico, concreto e curto.

**Faça:**
- Frases curtas, com fatos concretos ("Quem cavou a cova foi o Mike.").
- Uma imagem por frase, no máximo. Termine forte e simples.
- Fatos do vault com a sessão quando couber; teoria tratada como teoria ("talvez", "provavelmente").
- Números por extenso quando dão peso ("setenta e uma noites").

**Evite (cara de IA):**
- Travessão encadeando ideias; "não é X, é Y"; listas de três adjetivos.
- "Mergulhe", "explore", "descubra", "jornada", "tapeçaria", "épico", "rico universo".
- Tom de assistente ("Aqui você encontra…", "Fique à vontade para…").
- Exclamação, emoji em texto corrido, frase motivacional.

**Exemplos:**
- Antes: "Pessoas somem sem deixar rastro." → Depois: "Em Lys, as pessoas somem e não deixam nada para trás."
- Antes: "Tudo o que a mesa anotou, ligado." → Depois: "Nada aqui está sozinho."
