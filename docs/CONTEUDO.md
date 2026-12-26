# Conteúdo: como atualizar o site

## Depois de cada sessão
1. Atualize o vault no Obsidian, como sempre (`~/Downloads/seldrom`).
2. `npm run sync`: copia o vault para `vault/`, aplicando os filtros de `content/site.config.json` e tirando apelidos do Discord.
3. Rode a checagem de privacidade. O resultado precisa ser vazio:
   ```bash
   grep -rE 'Fuyuki|Pipopirito|Yakkuni|emanuelgondim|pedro H\.|Xícara de Leite|\*\*ID\*\*' vault/ public/data/ || echo ok
   ```
   Se entrou alguém novo na mesa, acrescente o apelido à lista acima e confira se o sanitizador o pega.
4. `npm run content`: gera `public/data/` e `public/media/` e mostra os links quebrados.
5. Ajustes à mão, se necessário:
   - **Filha revelada ou morta:** `content/antagonistas.json` (`revelado`, `morto`, `nome`, `nota`, `imagem`, `epigrafe`). Quem decide é o usuário.
   - **Jogador saiu, morreu ou entrou:** `content/personagens.json` (ver a skill `editar-personagem`).
   - **Novo arco ou novo palpite de progresso:** `content/progresso.json`. Sessão avulsa entre dois arcos (ex.: a 72, de praia, entre o II e o III) vai em `interludios` (`sessao`, `nome` curto, `depois` = id do arco anterior) e vira um traço sozinho no vão. O título da seção ("Setenta e duas noites...") é texto fixo em `Progress.tsx`: atualize ao contar uma sessão nova.
   - **Novo lugar no mapa:** `content/mapa.json` (`/mapa?editar` mostra as coordenadas ao clicar). Construção 3D, cidade nova ou relevo: `docs/MAPA.md`.
6. `npm run dev` e uma olhada rápida (skill `validar-visual`).
7. Faça o commit (`content: sessão N`) e o deploy (skill `deploy`).

## Linha do tempo (`/linha-do-tempo`)
Os acontecimentos ficam em `content/linha-do-tempo.json`, editado à mão (não passa pelo `npm run sync`). O contrato está em `src/lib/content-types.ts` (`LinhaDoTempo`).
- **Eras** (`eras`): a ordem do arquivo é a ordem na linha. `arco` liga a era a um arco de `progresso.json`; `aberta: true` é o fim da linha, o que ainda não foi jogado.
- **Acontecimentos** (`eventos`): a ordem dentro de cada era é a ordem na linha (por narrativa, não por data). `peso` é o impacto: 4 virada (muda o rumo da história, losango grande com anel), 3 marco (losango), 2 notável (ponto médio, aparece cedo no zoom), 1 detalhe (ponto pequeno, só de perto). Com peso 3 ou 4, ponha também `marco: true`.
- `sessoes: [de, até]` liga à mesa; sem `sessoes` é lore anterior à campanha. `revelado` é a sessão em que a mesa ficou sabendo (é o que o corte anti-spoiler usa). `paralelo`, `incerto` e `morte` mudam o desenho do ponto.
- **Lore que o mestre ainda não lançou:** escreva o acontecimento com `"publicado": false`. Ele fica fora do site até virar `true`.
- **Mídia** (`midia`): `{ "tipo": "imagem", "arquivo": "Lampião com almas.png" }` e `{ "tipo": "audio", "arquivo": "Meserath.wav" }` usam o nome do arquivo no vault (rode `npm run content` depois de pôr o arquivo lá). Vídeo do YouTube: `{ "tipo": "video", "url": "https://youtu.be/...", "legenda": "..." }`; o player só carrega quando alguém clica.
- Texto na voz do cronista (skill `escrever-texto`), sem apelido de jogador e sem "segundo o relato de".
- Sessão nova: acrescente os acontecimentos na era certa (ou crie a era do arco novo antes da `aberta`) e confira em `/linha-do-tempo`.

## Personagens (`/personagens`)
- **Alguém novo na grade:** `content/elenco.json` → `membros` (`grupo`, `papel` curto, `nota`, `imagem` do vault, `foco`, `desde` = sessão em que aparece). Imagem de fundo branco: `"mesclar": true`. Jogador e Filha entram sozinhos, pelos arquivos deles.
- **Página de NPC:** `content/npcs.json`. `abertura` de uma a três frases, sem nada revelado depois da sessão `desde` (ela não passa pelo corte de spoiler). `encontros`: de um a cinco, com `evento` da linha do tempo (sessão, título e corte vêm de lá), `texto` com o que o NPC fez ali e `com` só com quem o vault cita na cena. Se um nome entrega um segredo que só sai depois (Elise era Sonata), deixe fora do `com`. `cor` e `acento` são da paleta ou de um personagem ligado a ele; sem eles vale a cor do grupo.
- **Três tipos de página:** quem joga (`content/fichas/<id>.json`), NPC (`content/npcs.json`) e vilão (`content/viloes.json`). Cada pessoa fica em um arquivo só. Vilão hoje é quem está nos grupos `desconhecido` e `rosas`.
- **Vilão novo:** entrada em `elenco.json` e outra em `viloes.json` (modelo sem retrato: `struude`; com retrato: `resonance`). `lados` são o nome que a mesa usava e o nome que era. `linha`: cenas com `lado` `papel` (antes de saberem) ou `tinta` (depois), `evento` da linha do tempo, `com` só com quem o vault cita. `fim` é a última cena, com `morte: true` só se o usuário confirmou. `ficou` leva `sessao`. O sinal atrás da figura é um desenho em `SINAIS` ou `FRENTES` (`Cartaz.tsx`), tirado de um fato do vault; sem ele a página funciona igual.
- **Alguém com duas caras:** em `viloes.json`, troque `abertura` e `arte` por `duasCaras` (`papel` = o nome falso, `tinta` = o verdadeiro; modelo: `sonata`) e ponha `desde` na sessão em que a mesa descobriu. `rosto` é o ponto do rosto na arte, de 0 a 1: é por ele que a lâmina alinha as duas figuras. O nome falso entra em `dados.ts` como `elise` entrou (rosto sem carta na grade, com `paginaDesde` e `destino`), mais o desvio de rota em `PersonagemPage.tsx`.
- **Elise:** não tem carta na grade, mas aparece como `elise` nos `com`: o rosto dela só vira link a partir da sessão 18. Nenhum texto de NPC diz que ela e Sonata são a mesma pessoa.
- **Arte nova:** uma receita em `RECEITAS` (`scripts/nanquim.mjs`) e `node scripts/nanquim.mjs <id>` gera `public/recortes/<id>/figura.webp`; NPC ganha `recorte` em `content/npcs.json`. Depois, uma linha em `CARTAS` (`scripts/cartas.mjs`: rosto e largura) e `node scripts/cartas.mjs <id>`. Para quem está em `elenco.json`, aponte `busto` para `/recortes/cartas/<id>.webp`, deixe `imagem` vazia e tire `foco` e `mesclar` (o `mesclar` escurece o recorte novo).
- **Segunda arte de NPC:** `outra` em `content/npcs.json` (`src`, `altura`, `x`, como em `recorte`). Ela aparece pequena ao lado da figura, com a legenda "Quando ninguém olha"; no clique as duas trocam de lugar em três rasgos (`src/elenco/Troca.tsx`). Por isso `recorte` é a cena de ação e `outra` é a de descanso. Se o cartão da grade fica melhor com a arte de descanso, aponte `src` em `scripts/cartas.mjs` para `<id>/pose` (Rycard, Melissa).
- **Segunda arte de vilão:** `fecho` em `content/viloes.json`, uma ou duas figuras no papel que fecha a página, com a frase de `eco` no meio quando são duas (modelos: `resonance`, `sonata`).
- **Página própria de um jogador:** copie `content/fichas/mike.json` para `content/fichas/<id>.json`. `figura` enquadra o palco (altura em vh, x em vw, y em vh); `celular` faz o mesmo na tela estreita (tudo em vh, x a partir do meio). `marcas` são detalhes visíveis na arte (`foco` em % do recorte e `zoom`): o objeto tem de caber inteiro na lente. `passagens` usam ids da linha do tempo; todo texto com fato de sessão leva `sessao`. A figura aparece em tela cheia: refaça o recorte se sobrar fundo claro no cabelo ou na capa (`recortar.mjs ... --fino --vaos=`).
- `frase` com `fraseSessao` é fala registrada numa sessão. Com `fraseSessao: null` é frase de efeito, escrita para combinar com o personagem (hoje: Mike, Kael, Morgana, Annatar, Paimon, Corvo, Za'drak, Nico): o site mostra sem citar sessão. Nunca ponha sessão numa frase que não está no resumo.
- **Segunda foto, em pose:** `pose` na ficha. Com ela a lente abre na pose inteira e só aproxima quando alguém clica num detalhe; sem ela, abre no primeiro detalhe. Prompts e montagem em `docs/PROMPTS-PERSONAGENS.md`.
- **Conferir:** `node scripts/dev/ficha.mjs <id>` monta a página inteira em duas folhas (desktop e celular).

## Lugares (`/lugares/:id`)
`content/lugares.json`. Editar texto, ordem ou quem estava lá é só no JSON:
- `cenas[].evento` é o id em `linha-do-tempo.json`, e a sessão dele decide o corte de spoiler. `com` são ids de personagem. `depois` é a frase que só vale a partir de outra sessão.
- `clima` é uma das luzes do lugar (`climas`, em `src/lugares/<id>/index.tsx`); o som de cada uma fica em `LUGAR.<id>`, em `src/lib/audio.ts`.
- Nome que a mesa só ouviu depois não entra na cena anterior (o monstro da igreja não é chamado de Skrarag: Paimon só deixa escapar na S019).

- `paredes` dá nome ao que se vê de frente, à direita, atrás e à esquerda (aparece na faixa "olhar em volta").

**A sala é redonda** (o truque das casas de Ocarina of Time e da torre de Spirit Tracks): quatro pinturas em volta de quem olha, `cor.webp` e `parede-1` a `parede-3.webp`, cada uma com a sua malha. Um anel de oito pilares 3D (`palco/Ronda.tsx`) fica entre quem olha e as pinturas: ao girar, o pilar corre mais que a parede, e é isso que faz a curva. Cada par de pilares esconde a quina entre duas pinturas, então as bordas delas não precisam bater. O giro mora em `cena.giro` (`src/lugares/Volta.tsx`), e rolar para outra cena traz o olhar de volta à nave.
- As quatro pinturas da igreja são de 25/12/2026 (`igreja-de-solis-o-orgao`, `-o-vitral`, `-a-porta` e `-a-capela`, 1536×1024), todas com o mesmo ponto de fuga (768, 700). Vão inteiras para o site, sem filtro. O Skrarag também é pintura (`skrarag-de-pe-na-igreja`): o corpo dele abaixo do peito e o que há em cada parede são criação nossa, aceita pelo usuário, não fato do vault.
- Em `LUGARES.igreja` (`scripts/lugar.mjs`), cada parede diz `chao` (pares `[y da pintura, z]`, do pé da tela ao fundo), `fundo`, `pecas` que saltam e `longe` (o que se vê por uma abertura vai para trás e fica plano). `fixo: true` impede que uma parede reta entorte. Balaústre e pilar de escada saem de `frente(x, pé)`.
- O chão da igreja tem dois andares: `CHAO` embaixo (`palco/sala.ts`) e `NAVE` no alto da escada (`igreja/Figuras.tsx`). Figura no alto usa `NAVE`.
- `fim` é a última cena, com o gesto de cada casa: `titulo`, `texto`, `rotulo` (a palavra na fila de velas) e o que o componente dela pede. Na igreja a sala vira para o vitral e a chapa abre no clique; `queima` é o pedaço do `texto` que o sol queima, e a forma do vão está em `VAO` (`igreja/Chapa.tsx`), medida sobre a pintura: trocou a pintura, meça de novo.
- A luz do lampião, das velas e do sol cai em degraus, como em Wind Waker (`degrausGLSL`, em `palco/luz.ts`). O degrau é só na luz: cortar a pintura em tons vira camuflagem.

**Cada casa no seu arquivo.** O palco (`src/lugares/palco/`) não sabe em que lugar está. O que muda de um para outro é uma `Casa` (`src/lugares/casas.ts`): climas, velas, coluna que o pilar veste, até onde a mão alcança, o que há dentro (`Dentro`), a última cena (`Fim`) e o selo da porta.

**Taverna do Sol Nascente** (`src/lugares/taverna/`, 25/12/2026; pinturas `taverna-do-sol-nascente-a-janela`, `-o-balcao`, `-a-porta` e `-a-lareira`, ponto de fuga (768, 632)):
- Ela tem luz própria. `lampioes` na casa liga a máscara `luz-n.webp`, que `scripts/lugar.mjs` tira de `fogos` (chama, no vermelho) e `vidros` e `rua` (claridade de fora, no verde). De noite o vidro escurece e o fogo fica. Os sete lampiões do lustre acendem um por um (`uLustre`).
- Fim: sete cordas do lustre ao alaúde (`Cordas.tsx` desenha, `Alaude.tsx` escuta a mão, `cordas.ts` guarda o estado). Cada nota acende um lampião. Com os sete, o sol nasce e `cena.desvio` vira a sala para a janela, enquanto `cena.recuo` afasta a câmera.
- O corte de spoiler vale para as folhas do mural (S005) e para a frase das filhas no fim (`fim.depois`).
- Criação nossa, ainda sem o sim do usuário: o que há em cada parede, o palco e o alaúde, as folhas com a melodia no mural, o par de olhos na rua (S004), Rycard como o taverneiro da S004 e o sol que deu nome à casa. Na S004 a nota do vault diz que Annatar leva Mike, mas quem narra a sessão é Paimon: o site segue a sessão.

**O Cria-Trilhas** (`src/lugares/cria-trilhas/`, 25/12/2026; pinturas `cria-trilhas-a-janela`, `-a-maca`, `-o-corredor` e `-a-roda`):
- É uma sala que voa. `tinta.ts` é o shader só dela, ligado ao das paredes pelo campo `tinta` da `Casa`: o céu atrás dos vidros anda, a roda gira, as runas acendem e o tubo tem água e um corpo. Quem escreve os números por quadro é `Maquina.tsx`.
- A máscara `luz-n.webp` tem um terceiro canal, o azul, que é da casa: `ceu` (vidro), `runas` e `tubo` em `LUGARES`, no `scripts/lugar.mjs`.
- Uma cena pode ter `falas` (as frases que o lampião acha no ar, S023) e a última pode ter `fecho` e `assina`. `saida` no lugar é o texto do último botão, para quem entrou sem ser pelo mapa.
- Fim: a roda na mão de quem visita (`Leme.tsx` escuta a mão, `leme.ts` guarda o estado). Dezesseis runas acesas e o navio sobe até o céu com o leão e o morcego (`astros.ts`). "Pousar" devolve a noite. Dá para girar com o mouse, com o dedo e com o botão "Empurrar" pelo teclado.
- Dois pinos do mapa entram nela: o dirigível em Mirlana (S024) e o que está na beira da cratera (S022).
- Criação nossa, ainda sem o sim do usuário: o que há em cada parede, a sala do Weisel ser a mesma oficina, a roda e o gesto dela, o desenho das duas constelações, as falas soltas no ar, o vulto dentro do tubo e a subida até as estrelas. As falas e a frase do construtor são do vault, com a grafia de lá.

**Quartel de Serentia** (`src/lugares/quartel/`, 25/12/2026; pinturas `quartel-de-lys-o-patio`, `-os-alvos`, `-o-portao` e `-a-forja`):
- É um pátio a céu aberto, a primeira casa sem teto. `scripts/lib/quartel.mjs` prepara as pinturas antes da malha (`preparo` em `LUGARES`): nivela o horizonte das quatro em y=585, tira o céu para a máscara (verde), separa a grade do portão em `grade.webp`, guarda no azul a mancha da pancada e a rua atrás do portão, e no vermelho o fogo.
- `tinta.ts` pinta o que muda: céu de noite, a Lua Letárgica com a coroa da Marca da Letargia, luar no chão com a sombra das barras, brasa na mancha. `Brasas.tsx` faz as brasas e a coluna de fumaça.
- Fim: a grade caiu. `Portao.tsx` cuida do peso e da queda, `Grade.tsx` escuta a mão e o botão "Erguer", `grade.ts` guarda o estado. São dez dentes; ela para onde foi largada e só cai em "Soltar a grade". A lua sobe junto.
- O nome no site é o da nota do vault ("Quartel de Serentia"). Os arquivos de imagem ficaram com `quartel-de-lys`.
- Criação nossa, ainda sem o sim do usuário: o que há em cada lado do pátio, a mancha no chão, Mariah de pé no pátio (na S003 ela está no centro de operações), Mike nos alvos, Theo no telhado quando Kael acorda, a grade ter descido, os fogos na cidade e a forma da lua.

**Biblioteca de Serentia** (`src/lugares/biblioteca/`, 25/12/2026; pinturas `biblioteca-de-serentia-a-torre`, `-as-estrelas`, `-a-porta` e `-o-balcao`):
- `scripts/lib/biblioteca.mjs` prepara as pinturas: tira os ponteiros do relógio da torre, tira da carta o leão, o morcego, o Sol e a Lua (vão para `figuras.webp`, um por canal) e grava `lys.bin`, que diz para onde vai cada grão da tinta deles na planta da cidade (`public/mapas/serentia.json`). Mudou a planta de Lys, rode `node scripts/lugar.mjs biblioteca` de novo.
- `tinta.ts` pinta o que muda: a porta que fecha (as folhas são esticadas até o meio do vão), a fresta de luz com a sombra dos pés de quem espera, os ponteiros na hora do relógio de quem visita, o céu de noite na cúpula, os fios e as figuras.
- Fim: a carta perdeu as figuras. `carta.ts` guarda as estrelas e o estado, `Estrelas.tsx` escuta a mão (arrastar de uma estrela à outra, ou o botão "Ligar"), `Ceu.tsx` faz a tinta virar cidade. O leão traz o Sol, o morcego traz a Lua. As casas em que se entra aparecem como estrelas com link: saem sozinhas dos pinos de `content/mapa.json` que têm `lugar`. Casa nova em Lys pede uma olhada nos nomes, que são vizinhos (`.lg-pino.is-<id>` em `lugar.css`).
- A muralha de Lys no mapa da mesa é mesmo o desenho de um leão, o que casa com a S013 ("construída em forma de uma constelação"). O site só mostra.
- Criação nossa, ainda sem o sim do usuário: o que há em cada parede, a carta com as quatro figuras estar aqui (na S013 a conversa é na sala de Weisel), o tamanho da mesa de Wilhen, os pés na fresta da porta, "o velho" ser Wilhen (o texto diz "devia ser") e o morcego virar as ruas. A biblioteca da S023 ficou de fora: naquela sessão o grupo já está no ar.

**Palácio da Alvorada** (`src/lugares/palacio/`, 25/12/2026; pinturas `palacio-da-alvorada-o-trono`, `-a-varanda`, `-a-porta` e `-os-herois`):
- `scripts/lib/palacio.mjs` prepara as pinturas. O céu e a cidade que se veem da varanda saem num arquivo só deles, `fora.webp`, que fica longe de verdade: cada vão mostra o ponto para onde o olho aponta (`tinta.ts`). É o jeito certo quando o que se vê por uma abertura precisa correr diferente dela.
- Fim: um pedestal vazio no salão dos heróis. Quem visita escolhe alguém, tira o mármore com a mão ou com "Martelar" (`Escolha.tsx`, `heroi.ts`), e a estátua vai para o nicho. `herois` em `LUGARES` faz a estátua a partir da pose da página de cada jogador: a cor sai, o relevo do traço fica.
- **O pedestal é da Silver**, que venceu o torneio; Kael ficou em segundo (confirmado pelo usuário em 25/12/2026). `fim.campea` em `lugares.json` guarda isso: a partir da S021 o primeiro bloco é o dela, e quem esculpe outra pessoa lê de quem foi a vitória. Ela não tem imagem de referência, então a estátua está coberta por um pano (`veladas`, desenhada por código em `scripts/lib/velada.mjs`). Quando a arte dela existir, troque `veladas` por `herois`, rode `node scripts/lugar.mjs palacio` e tire do `fecho` a frase do pano.
- Criação nossa, ainda sem o sim do usuário: o que há em cada parede, a mesa do banquete no salão do trono, o salão dos heróis com o pedestal e o gesto, a estátua velada com a espada, o céu cor de vinho com fumaça, a hora da tarde, a Deusa aparecer só como luz e Mike e Ophilia na porta.

**Misturas de Melissa** (`src/lugares/misturas/`, 25/12/2026; pinturas `misturas-de-melissa-a-loja`, `-os-alambiques`, `-a-porta` e `-as-gavetas`, e o recorte `sapo-de-costas-e-o-lampiao`):
- As três cenas são da S003. No balcão, a bruma dos perfumes vira Elise quando a luz chega perto; na porta, a tarde escurece enquanto se olha, e ela some do telhado em brasas (`Ar.tsx`).
- `scripts/lib/misturas.mjs` completa o céu da rua em `ceu.webp` (atrás do sino e do arco) e põe na máscara azul o que tem luz própria. `recortes` em `LUGARES` corta objetos soltos de uma pintura só (sapo, pulo e lampião).
- Fim: abrir as três cores em qualquer ordem, beber e virar sapo. `pocao.ts` guarda o estado, `Receita.tsx` a tela, `Sapo.tsx` o corpo e o pulo. Como sapo dá para olhar em volta. "Pagar a volta" desfaz.
- A câmera desce ao chão por `cena.desce`. Para isso a casa liga `piso`, que estende o ladrilho até debaixo de quem olha.
- Criação nossa, ainda sem o sim do usuário: o que há em cada parede, Mike estar na loja, a bruma, as moedas que se empilham, as cores da poção, o sapo e "Pagar a volta". Que a poção existe é da nota da loja.

**Torre de Vesirion** (`src/lugares/torre/`, 26/12/2026; pinturas `torre-de-vesirion-a-porta`, `-o-corredor`, `-a-janela` e `-os-violinos`):
- Fatos: S054 (entram pelo esgoto; Paimon e Za'drak ficam embaixo), S055 (privada, banheiro, salão, corredor, biblioteca; Kael toca e nada; Morgana toca outra folha e a porta abre; Kael pega o que está no centro e acorda enxergando só do lado direito, com uma pedra enorme em cima) e S056 (do lado de fora, Morgana está com o rei). `fim.sessao` é 55, `depois` é 56, e a idade do reinado (`aberturaDepois`) só aparece a partir da 57.
- **Inventado, a confirmar com o usuário:** o que há em cada parede; a porta ser um violino de cinco cordas; o gesto do arco e a melodia (é o tema da Morgana no site); a cor e a forma da pedra; a câmara redonda e o pedestal; os violinos da vitrine tremerem quando Kael toca; Mirlana vista da janela.
- `scripts/lib/torre.mjs` faz as máscaras e o que a sala redesenha: `fora` (Mirlana sem os caixilhos), `folha` (a porta sem as cordas), `camara`, `pedestal`, `pedra` e `rocha`. A altura das notas e das cordas está em `arco.ts`, em px da pintura.

**O Rio Fluente** (`src/lugares/rio-fluente/`, 26/12/2026; pinturas `taverna-rio-fluente-o-balcao`, `-o-rio` e `-a-porta`):
- Fatos: S024 (Morgana indica a taverna), S025 (Theo está lá e não gosta de ver Kael; Paimon e Morgana pegaram um trem), S026 (do bar à estação e de volta; o velho bêbado; Mike ajuda os eletricistas com um poste) e S046 (Paimon chega pela pérola e só acha Mike; Corvo vem com cavalos e sem Kael). `fim.sessao` é 46 e `depois` é 48.
- **A parede da lareira é provisória.** Falta a quarta pintura (`img_esquerda` em `~/Documentos/local-wik/22-taverna-rio-fluente/prompt.txt`). Por enquanto, `lareira()` em `scripts/lib/rio.mjs` a monta com a parede da porta espelhada, o vão fechado com o reboco dela e a lareira da Taverna do Sol Nascente. Quando a pintura chegar: guarde em `Imagens/Geradas`, troque `lareira()` por ela em `scripts/lugar.mjs`, meça o relevo de novo e confira as chamas da parede 3 em `index.tsx`.
- **Inventado, a confirmar com o usuário:** o que há em cada parede; a lareira e o quadro em cima dela; qual poste Mike conserta, e ele aparecer pela porta; onde cada um está de pé; os quatro barcos com vela, e a do Kael não ir embora. Também é dedução que a "taverna de Mirlana" da S046 e o "bar" da S026 sejam o Rio Fluente.
- O rio e a rua são `rio.webp` e `rua.webp`, projetados pelo olhar atrás dos vãos. A conta está em dois lugares, `paisagem` em `tinta.ts` e `naPaisagem` em `cais.ts`: mudou uma, mude a outra, senão a vela cai fora da mão.

**Campos que só alguns lugares usam:** `cenas[].quando` troca a hora quando a do evento é outra; `fim.sessao` esconde a última cena de quem ainda não chegou naquela sessão (obrigatório quando o texto dela conta algo que aconteceu); `fim.segue` liga a outro lugar e aparece junto com `fim.depois`. No clima, `agacha` abaixa a câmera (Kael no chão); `emPe` (giro), `recua` (distância) e `baixa` (horizonte) só valem na tela em pé. `livre(c, emPe)` diz até onde vai a mão: se `recua` afasta a câmera, a mão precisa alcançar mais. Chama de tamanho negativo em `velas` ilumina a parede sem desenhar o halo (lampião atrás de pilar). Na coluna, `claro` levanta o pilar que saiu escuro demais, `lisa` tira o grão de pedra e `inteira` faz a coluna pintada caber de beira a beira no pilar, na cor dela (pedra clara).

**Lugar novo** (passo a passo e armadilhas na skill `criar-lugar`):
1. A arte precisa ser de dentro, de frente e com um ponto de fuga claro. Peça as quatro em 1536×1024, com o mesmo ponto de fuga.
2. Descreva a profundidade em `LUGARES` (`scripts/lugar.mjs`): ponto de fuga, paredes, chão, fundo e as peças que saltam. `node scripts/lugar.mjs <id> --debug /tmp/x.png` mostra o mapa de profundidade.
3. Crie `src/lugares/<id>/index.tsx` com a `Casa` dele e registre em `casas.ts`. A taverna é o modelo de sala com luz própria; a igreja, o de sala escura; o quartel, o de lugar aberto.
4. Cenas em `lugares.json` e `"lugar": "<id>"` no pino de `content/mapa.json` (é o que faz aparecer o "Entrar").

**Pasta `~/Documentos/local-wik` (25/12/2026):** 24 lugares, cada um com a referência do vault (quando existe) e um `prompt.txt` com dois blocos (a igreja tem cinco: as quatro paredes e o Skrarag). O usuário gera, salva na mesma pasta com o nome do bloco e avisa. As salas redondas 02 a 07 já têm as quatro paredes: todas estão montadas. A 15 (Torre de Vesirion) também está montada. A 22 (Rio Fluente) está montada com três pinturas e a parede da esquerda provisória. Nenhum outro lugar tem as quatro paredes prontas.
- `img_principal`: a sala vazia vista da porta, de frente. É a `arte` do lugar em `scripts/lugar.mjs`.
- `img_sec`: uma coisa só, em fundo liso, que o lampião acha lá dentro. Recorte com `scripts/recortar.mjs`.
- O que está em "Inventado por mim" no prompt não é fato do vault: confirme com o usuário antes de escrever no site.

## Quadros (`/artes`)
`content/artes.json`. O de id `sorvine` também é a foto do grupo na landing, depois dos jogadores.
- `sessao` é o corte de spoiler: antes dela o quadro fica debaixo de um pano, sem nome e sem baixar a imagem. `com` são os rostos ao lado, `porta` é para onde o botão leva e `descricao` é o que o leitor de tela diz.
- Cada quadro é uma pilha de pinturas de `vault/Imagens/Geradas` (`quadro-<id>-*.png`). `node scripts/quadro.mjs <id> --ver=/tmp/x.jpg` recorta, limpa o fio claro da borda, afunda os pés na sombra e grava `public/artes/<id>/` (versionado).
- Camada: `prof` é quanto ela anda com o mouse; `alto` e `largo` são `[largura, deslocamento do meio, topo]`, em % da largura do quadro em pé e em % da altura da tela deitada. Só o que vai para a landing precisa de `largo`.
- **Mudou quem está ativo?** O quadro da landing é pintura: ele não se corrige sozinho como o resto. O texto conta os ativos pelos dados, mas a figura de quem saiu continua lá. Peça ou gere outra pintura do trio e rode o script.
- Invenção nossa, dentro da liberdade dada pelo usuário: as poses, Sonata sobre o órgão com as cordas partidas e o céu rachado de Sorvine. Nico está no quadro do Arco II, mas entrou na sessão seguinte (S072): o texto diz isso.
- Os originais, os prompts e as referências estão em `~/Documentos/arte-wik`.

## O que nunca entra no site
- `Arquivos/`, PDFs e READMEs do vault.
- Os documentos privados de outros jogadores (lista em `exclude`).
- Apelidos de Discord e nomes reais.

## Imagens
- As imagens referenciadas por `content/*.json` usam o **nome do arquivo no vault** (ex.: `Mike reworked.png`). O pipeline converte para WebP.
- **Retratos (jogadores e Filhas):** PNG com **fundo transparente**, figura de corpo inteiro ou 3/4, cabeça no terço de cima, pelo menos 1600px de altura e todos no mesmo estilo e com a mesma luz (de cima e de trás). Coloque no vault (ex.: `Imagens/Personagens/Mike.png`) e aponte `imagem` para o nome do arquivo. O pipeline **detecta a transparência sozinho** (`MediaRef.alpha`) e usa o layout de recorte, com a figura saindo do arco e parallax pelo mouse. Não é preciso preencher `recorte`.
- Filhas desconhecidas: pode usar a imagem real. O site pinta tudo de preto até `revelado: true`.
- **Retratos prontos:** sombra, sépia dos mortos, contorno e reflexo das Filhas são desenhados na imagem por `npm run content` (`scripts/lib/assar.ts` → `public/media/assado/`, fora do git), porque em CSS derrubavam o FPS. Trocou um recorte, `status`, `revelado` ou `morto`? Rode `npm run content`, ou a landing mostra o retrato antigo.
- **Recorte de fundo liso:** `node scripts/recortar.mjs "vault/Imagens/Mesa/<arquivo>" public/recortes/<id>.webp` e depois `"recorte": "/recortes/<id>.webp"` no personagem. O recorte tem prioridade sobre `imagem` e faz a figura sair do arco. Só funciona com fundo liso (branco, cinza, gradiente suave).
- **Filhas do Maestro:** todas na mesma tela (1050×1400, figura no chão), em `public/recortes/filhas/<id>.webp`. As ainda não reveladas são silhuetas: `node scripts/filhas.mjs <pasta-com-as-imagens>` (a tabela `FILHAS` no topo liga arquivo → `id`). As que têm arte em nanquim (Sonata, Resonance) e a Elise saem de `vault/Imagens/Geradas` por `node scripts/nanquim.mjs [id]`, com a receita de recorte de cada uma; a Resonance ganha uma camada `-brilho` com o vermelho dos olhos, que pulsa. Depois aponte `recorte` (e `brilho`, se houver) na filha em `content/antagonistas.json`. Filha sem imagem vira um lugar tracejado no retrato.
