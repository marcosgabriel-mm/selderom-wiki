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
- **O quadro do grupo:** depois do último jogador, pôster e não retrato: a vilã do arco enorme por trás, quem está ativo em pirâmide e o nome do arco no pé, abaixo de todos os rostos. O nome é texto do site, nunca pintado na imagem. Entra de trás para a frente (céu, Resonance, trio de trás, trio da frente).
- **A noite da chegada:** a saída do quadro do grupo. A câmera recua e a pintura inteira encolhe até virar o traço da sessão em que esse personagem chegou na linha do tempo do Progresso. As noites de chegada ficam acesas na cor de cada um (um ponto por personagem acima do traço); as outras acendem uma a uma.
- **O mapa que vira grafo:** mapa e registros dividem um palco preso. O papiro chega enrolado e se abre; a terra sobe do papel e os nomes acendem a partir de Serentia. O papel apaga e os lugares se ligam por fios (cada um aos dois mais próximos, só desenho, não é rota da campanha). Depois a mesa tomba e apaga, e os pontos levantam voo puxando os fios até pousarem em nós do grafo: Serentia e Sorvine na própria nota, os outros em notas espalhadas pelo grafo (as mais distantes entre si, dentro do que cabe na tela). Só esses nós ficam acesos; as notas sem sessão aparecem em ondas a partir deles (vizinhas primeiro) e depois o contador corre as sessões até a última. Por fim entra "Nada aqui está sozinho".
- **A maquete:** mapa antigo que ganha relevo. Papel, nanquim e luz de lampião; nada de holograma. As curvas de nível em ciano só existem **enquanto a terra sobe**. Depois disso o azul é só do que está sob o mouse ou escolhido, entrando pela tinta, sem contorno. Clicar solta um pulso. Entre o mundo e uma cidade a câmera **desce** (ou sobe) pela névoa; o papiro só se abre na chegada. A cratera é relevo ao contrário, com vermelho no fundo. Detalhes em `docs/MAPA.md`.
- **A linha do tempo:** uma linha de osso no meio da tela, por ordem (não por data). Zoom semântico: viradas (peso 4, losango com anel) e marcos (peso 3, losango) sempre à vista; notáveis (peso 2) aparecem com um pouco de zoom; detalhes (peso 1), carimbos de sessão (`S014`) e datas só de perto. Os rótulos disputam espaço (acima ou abaixo, em duas alturas) e o que não cabe some. O ciano é só o ponto escolhido e o risco de quem tem mídia. A vitrine na landing (`Chronicle`) é a mesma linha, comprimida e estática, só com os marcos.
- **A carta inclinada:** elenco e página do personagem. Topo e base sobem para a direita, os lados ficam retos e a figura passa por cima da moldura; o texto nunca inclina. No mouse, a figura cresce, a camada solta (flechas, moedas) entra e a cor do personagem toma a sala. Mortos em sépia, ausentes desbotados, não reveladas em tinta contra parede clara. Sem retrato: a inicial em tinta com contorno de osso.
- **O tear:** página de NPC. Quem não joga só existe pelo que a mesa viu, então a página é a linha de vida dele com um fio na cor de cada pessoa que estava lá. Os fios são cordas de harpa: vibram e tocam quando puxados. Efeito WebGL, detalhe com zoom e frase grande são só de quem joga.
- **Papel e tinta:** a página dos vilões, a única clara do site. Papel é o que a mesa via, tinta é quem era; um fio de sangue costura. Figura, letra e sinal em tinta chapada, com contorno, nada com brilho de metal ou de luz. Um sinal por vilão, atrás ou na frente da figura, sem passar por cima do texto nem do menu. Na grade, vilão sem retrato tem a mesma parede de papel.
- **Os três rasgos que trocam:** na página do NPC, a segunda figura fica pequena ao lado da primeira, e o clique troca as duas em três cortes inclinados, os da marca. Só `transform`; com movimento reduzido a troca é seca. O vilão não troca: a segunda arte dele fecha a página em papel claro.
- **A lâmina:** só para quem viveu com duas caras (hoje, Elise e Sonata). Uma linha inclinada de 8 graus, da mesma família da moldura das cartas, corta entre o papel e a tinta. Vilão comum não tem lâmina. Laranja de brasa para uma e verde do orbe para a outra são cores daquela página; não use fora dela.
- **O lampião na mão:** dentro de um lugar, a noite é escura de verdade e quem visita leva a luz. Tudo sai da mesma luz de vela (`palco/luz.ts`): parede, figura e poeira. O verde do orbe e o ciano das almas só entram nas cenas deles.
- **A sala dá a volta:** dentro de um lugar, quem visita está no meio de uma roda de pilares e vira para os lados. Perto corre mais que longe. Virou, o texto sai e a sala fica sozinha; cada noite pode esconder algo atrás (na S016, os olhos na porta).
- **O último gesto:** a cena final de um lugar vira a sala para outra parede e deixa quem visita mexer em alguma coisa que muda a luz de tudo (na igreja, a chapa do vitral; na taverna, as sete cordas que acendem o lustre e trazem o sol). Continua dentro da sala, sem seção nova embaixo. No Cria-Trilhas é a roda de runas, que levanta o navio; no quartel, a grade do portão, que pesa na mão e traz a lua; na biblioteca, as estrelas que se ligam e viram a planta de Lys. Cada casa tem o seu: não repita o gesto de outra.
- **Luz da casa:** sala com fogo próprio (a taverna) não é breu: lampião, vela e forno ficam acesos à noite e o vidro é que escurece. O lampião da mão só completa. Contra a janela do amanhecer, a figura fica escura e a sombra dela vem para a frente.
- **Lugar aberto:** sem teto, o que faz a noite é o céu. O dia é ocre e seco; de noite só o luar, frio e sem azul saturado, e o fogo longe. O luar desenha no chão a sombra do que está na frente dele.
- **Tamanho de gente:** figura na sala pisa no chão, faz sombra e é pequena perto da arquitetura. Só monstro é grande.
- **Luz em degraus:** ali dentro a luz cai em anéis de borda limpa sobre a pintura inteira.
- **A lâmpada do quadro:** na galeria a parede é escura e cada quadro tem a sua lâmpada, em osso, que acende quando alguém chega. Moldura de duas linhas finas, sem dourado. O que ainda é spoiler fica debaixo de um pano; o que ainda não aconteceu é tela em branco.
- **O objeto na mão:** no relicário há uma coisa só, no escuro, com luz quente de um lado e fria na borda. Metal gasto brilha na quina e escurece na fresta. Nada explica o mecanismo: a própria luz mostra se o gesto deu certo. O verde do orbe e o violeta da pedra negra só existem nas páginas deles; o lampião e a luva usam `--soul` e a cera do sinete, `--blood`.
- **Uma vela por noite:** a navegação das cenas de um lugar. A que está acesa é a noite de agora; as que já passaram ficam mais curtas.
- **Arco de retrato:** a moldura dos jogadores. Mortos ganham sépia e luz de vela; ausentes ficam desbotados, como lembrança.
- **Granulação de filme** (`.grain`) por cima de tudo, bem sutil.

## Movimento
- Curvas: `--ease-out` (cubic-bezier .16,1,.3,1) para entradas e `--ease-io` para trocas.
- Uma ideia por scroll. Nada pisca sem motivo.
- `prefers-reduced-motion`: sem Lenis, sem rastro, transições quase instantâneas.
- Celular: a mesma narrativa, com menos partículas (`live.tier = 'low'`).

## Som (`src/lib/audio.ts`)
- Tudo procedural; não há arquivo de áudio. Começa desligado. "Entrar com som" liga, e a preferência fica salva.
- **Cenas:** `hero` (zumbido e vento), `filhas` (caixinha de música que cresce a cada filha; desconhecida soa abafada, morta soa rachada), `jogadores` (tema de cada um em `MOTIFS`), `fim`, `wiki` (mais baixo), `mapa`, `lugar` (órgão de dia, só vento e zumbido no escuro, o Dó rachado de Sonata, sinos com as almas; na taverna, um alaúde que anima a casa cheia, rareia de madrugada e se cala na última cena, até alguém tocar; no dirigível, casco, vento e runas; no quartel, uma marcha de treino que a pancada interrompe e quase silêncio depois; na biblioteca, o relógio e uma nota para cada estrela ligada: `LUGAR`).
- **Efeitos:** `portal()` ao atravessar o O; `mergulho()` ao atravessar o espelho d'água das Filhas (superfície rompendo, bolhas e tudo abafado por uns segundos); `fios()` quando a câmera recua dos jogadores para a linha do tempo (uma corda de harpa por personagem); `desenrola()` quando o papiro abre e `ergue()` quando a terra sobe; `varredura()` no pulso de um lugar escolhido; `descida()` ao entrar ou sair de uma cidade; `trovao()` na pousada de Mirlana; `constelacao()` quando os lugares se ligam; `fios()` de novo quando os pontos levantam voo; `chime()` quando eles pousam no grafo; `corda(n)` em cada fio do tear, uma nota por pessoa; `alaude(n)` em cada corda da taverna e `amanhece()` depois da sétima; `runa(n)` em cada runa do Cria-Trilhas e `levanta()` quando o navio sobe; `dente(n)`, `trecho(n)`, `orbeAbre()` e `orbeFecha()` no relicário (o dente do anel, a luz que passa, a abertura e o fechamento), mais `pedraResponde()`, `pedraCala()`, `pedraParte()` e `pedraJunta()` na pedra negra, `corrente()`, `dobradica()`, `almasSaem()` e `lampiaoFecha()` no lampião, `ceraCai()`, `ceraCede()` e `selo()` no sinete, `pedraDaLuva(n)`, `luvaErra()`, `luvaAcorda()`, `fioDaLuva(n)` e `luvaDorme()` na luva; `grupo()` quando os trios entram no quadro (uma nota de harpa por pessoa e, no fim, uma fora do tom); `chime()` para pontuar; `drop()` nas ondas do Mike; `fxSound(efeito)` é a assinatura curta de cada jogador quando o mouse faz um gesto (no máximo cerca de 2,5 por segundo, volume baixo). Efeito novo precisa de um `case` novo em `fxSound`.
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
