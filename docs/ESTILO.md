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
- **Pauta musical:** as Filhas do Maestro, uma nota para cada uma (Dó a Dó).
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
- **Efeitos:** `portal()` ao atravessar o O; `chime()` para pontuar; `drop()` nas ondas do Mike; `fxSound(efeito)` é a assinatura curta de cada jogador quando o mouse faz um gesto (no máximo cerca de 2,5 por segundo, volume baixo). Efeito novo precisa de um `case` novo em `fxSound`.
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
