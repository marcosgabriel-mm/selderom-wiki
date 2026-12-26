---
name: criar-lugar
description: Cria ou ajusta um lugar em que se entra (/lugares/:id) no padrão da Igreja de Solis - sala redonda com quatro pinturas e roda de pilares, cenas pela rolagem, lampião na mão, luz em degraus e uma última cena em que a sala vira sozinha e quem visita mexe em algo. Use para "faz a taverna por dentro", "mandei as imagens do lugar X", "novo lugar", "a cena Y da igreja está estranha", "o personagem está grande demais na sala".
---

# Criar um lugar

O padrão foi aprovado pelo usuário na Igreja de Solis (dezembro de 2026). A Taverna do Sol Nascente é a segunda casa, e o modelo de sala com luz própria. Leia antes `docs/CONTEUDO.md` (seção Lugares) e `docs/ESTILO.md` (de "O lampião na mão" a "Uma vela por noite"). Texto do site: skill `escrever-texto`.

## O padrão, em sete regras
1. **Quatro pinturas, uma por parede.** `cor.webp` é a de frente; `parede-1`, `-2` e `-3` são direita, atrás e esquerda. Cada uma é uma malha com relevo (1/z medido à mão), com o horizonte na mesma altura.
2. **Roda de oito pilares** (`palco/Ronda.tsx`) entre a câmera e as pinturas. O pilar corre mais que a parede quando a sala gira, e é isso que faz a curva. Cada par esconde a quina: as bordas das pinturas não precisam bater. O pilar veste uma coluna da própria pintura; textura procedural ficou com cara de plástico.
3. **A luz cai em degraus, a pintura não** (`degrausGLSL`). Cortar a arte em tons vira camuflagem. Em parede lisa e grande o degrau vira faixa reta: tire a luz de cima daquela cena.
4. **De noite é escuro de verdade.** O lampião é o mouse ou o dedo. Uma cor de brilho por cena, no máximo.
5. **Figura tem tamanho de gente.** Pés em `CHAO`, sombra no chão, altura pensada contra a escada e o órgão (Sonata: 0,32 no alto da escada; o Skrarag, que é um monstro, 1,08, e 70% disso na tela em pé). Figura grande demais flutua e estraga o tamanho da sala. Para ela crescer na tela, chegue a câmera (`passo`), não aumente a escala.
6. **Virou, o texto sai.** Rolar traz o olhar de volta. Cada cena pode esconder algo atrás de quem olha.
7. **A última cena vira sozinha para outra parede** (`vira` no clima) e dá um gesto a quem visita. Na igreja é a chapa do vitral (`igreja/Chapa.tsx` + `Cupula.tsx`): fecha durante o giro, o clique abre, o sol entra em degraus pela sala inteira e queima uma palavra do texto. Na taverna são sete cordas (`taverna/Cordas.tsx` + `Alaude.tsx`): cada nota acende um lampião e a sétima traz o sol. Lugar novo, gesto novo. Fica tudo na mesma sala: nada de seção nova embaixo.

## Fatos primeiro
- Levante no vault o que houve ali e em que sessão. Cena = um evento de `content/linha-do-tempo.json`.
- O vault quase nunca diz o que há em cada parede. O que você inventar, diga ao usuário e espere o sim.
- Nome que a mesa só ouviu depois não entra na cena anterior.

## Pedir as imagens
O usuário gera; você entrega os prompts em `~/Documentos/local-wik/<nn-lugar>/prompt.txt`. O modelo completo está em `01-igreja-de-solis/prompt.txt`: copie a estrutura.
- As quatro paredes no **mesmo chat**, uma depois da outra, com a referência anexada.
- Em todas: `standing on the exact center of the round room, strict one-point perspective, vanishing point in the middle of the width, horizon two thirds of the way down, 90 degree view`; o quinto de fora de cada lado só com pedra e coluna; luz do mesmo horário; sem gente e sem texto; 3:2.
- Da segunda em diante: `same temple, same spot, same lens, same hour, same painting style. Now the camera turned 90 degrees to the right`.
- Confira a altura do horizonte nas quatro antes de montar.
- Com o ok do usuário para gastar, `scripts/gerar.mjs <pasta> img_direita --formato=3:2 --teto=<US$>` gera cada parede (a da frente primeiro; ela vai anexada nas outras).
- Falta uma parede só: monte uma provisória com as pinturas da própria sala (modelo: `lareira()` em `git show 55f40e1:scripts/lib/rio.mjs`) e avise o usuário. Sem cota de imagem nenhuma: a igreja viveu semanas com paredes provisórias, dobradas da arte do vault. O script está no git (`git show 0509412:scripts/lib/paredes.mjs`).

## Montar
1. `LUGARES` em `scripts/lugar.mjs`: ponto de fuga, meia largura e teto do lugar; em cada parede, `chao` (pares `[y, z]`), `fundo`, `pecas` que saltam, `longe` (o que se vê pela porta ou janela) e `fixo` para parede reta que entortou. `node scripts/lugar.mjs <id> --debug /tmp/x.jpg` mostra a profundidade ao lado de cada pintura.
2. `src/lugares/<id>/index.tsx` com a `Casa` (`casas.ts`): `climas`, `velas`, `coluna` (a que o pilar veste; `quadrada` para poste, `inteira` para pedra clara: sem ela a beira da pintura estica pelo pilar), `livre`, `Dentro`, `Fim`, `icone` e `selo`. Registre em `casas`. Nada do lugar entra em `palco/`.
3. Climas partem de `NADA` (tudo número, a rolagem mistura), som de cada um em `LUGAR.<id>` (`src/lib/audio.ts`). Sala com fogo próprio: `fogos`, `vidros` e `rua` em `LUGARES` geram a máscara, e `lampioes` na casa a liga.
4. A pintura precisa se mexer (céu que anda, roda que gira, água)? É o campo `tinta` da `Casa`: um GLSL só dela dentro do shader das paredes, com `mover`, `apagar` e `acender`, e o canal azul de `luz-n.webp` como máscara. O modelo é `cria-trilhas/tinta.ts`; as contas por quadro ficam num componente que só escreve uniformes (`Maquina.tsx`).
   Lugar aberto: o modelo é `quartel/` (céu na máscara verde, `CORTE` no shader para a beira das paredes, domo de céu atrás). Pinturas com horizontes diferentes, ou com uma peça que precisa sair do lugar (a grade), passam por um `preparo` antes da malha (`scripts/lib/quartel.mjs`).
5. Gente na sala é `palco/Gente.tsx`: diga parede, x, distância, altura em metros e em que clima aparece.
6. Textos, `paredes` e quem estava lá em `content/lugares.json`. `"lugar": "<id>"` no pino de `content/mapa.json` faz aparecer o "Entrar".

## Regras que evitam retrabalho
- Mesa e cadeira vistas de perto: um plano só, com o chão entre os pés. Se a peça segue o chão, os pés derretem. Confira a gente contra a mobília daquela pintura, não só contra o metro.
- Objeto pendurado rente à beira de uma peça perto (o lampião ao lado da estante) entra no polígono da peça. Entre a peça perto e a parede longe sempre estica alguma coisa: que seja parede lisa, nunca a ponta de um móvel.
- Texto que aparece no meio de uma animação nasce com `opacity: 0.004`, não zero: com zero, o navegador só desenha as letras e a sombra na hora (133 ms na biblioteca).
- O estado de quadro mora em `cena` (`palco/estado.ts`) e é escrito pelo `Regente`. React só sabe da cena ativa, da parede e da chapa.
- Tudo é desenhado uma vez atrás da porta fechada (`cena.aquecendo`). Peça nova que nasce invisível precisa entrar nessa conta e levar `frustumCulled={false}`: fora do quadro o three.js não a desenha, e o shader compila na chegada (a chapa parava 130 ms).
- Halo e feixe não testam profundidade (`depthTest: false`), senão uma coluna os corta com linha reta.
- Coisa perto (lampião do poste) ao lado de parede longe rasga quando a câmera entra. Emende numa rampa que caiba numa peça de madeira ou pedra (`beira`, em `scripts/lugar.mjs`) e segure o `passo` em torno de 0,4 na parede que tiver isso; `recua` negativo devolve a distância no celular.
- Borrão comprido na cortina ou na cama da frente: a câmera entrou demais e a lateral da peça esticou. Baixe o `passo` para uns 0,2 e devolva a distância no celular com `recua` negativo. Olhe a cena em 2560×1080 também, que mostra mais das beiradas.
- A última cena conta algo que aconteceu? Ponha `fim.sessao`: sem ele, quem está atrás na história lê o spoiler. Teste com o corte antes e depois da sessão.
- Pilar pintado na beira da parede precisa ficar na profundidade da parede e presa ao chão (`ateOChao`): perto da câmera ele estica quando ela entra.
- Cena de noite com a câmera perto: `dia` acima de 0 ainda joga faixas retas na parede do fundo. Ponha `tampa: 1` e acenda só o que importa com uma luz redonda na `tinta` (`uFoco`, na torre). Mesa que passa rente à câmera estica: escureça-a no `apagar`.
- Botão que muda de sentido depois do gesto ("Empurrar" vira "Pousar"): espere a animação antes de aceitar o segundo toque, senão um Enter a mais desfaz tudo.
- O que pende na frente de um vão (`longe`) precisa de peça própria no plano do vão, senão entorta no giro.
- Gesto de passar a mão: a sala balança com o mouse, então guarde de que lado da coisa a mão está, em vez de cruzar só o trajeto. Teste com dedo de verdade (`Input.dispatchTouchEvent`), não só com o mouse.
- `Array.map` com o mesmo objeto repetido divide o estado entre todos: as sete cordas já tiveram a mesma ponta.
- O que se vê por um vão (céu, rua, cidade) e passa por trás de sino, arco ou coluna: complete num arquivo só dele e projete pelo olhar (`fora.webp` no palácio, `ceu.webp` em Melissa). Na malha da parede ele estica na beira.
- Coisa que só aparece com a luz perto (a bruma de Elise): teste com a luz em cima dela **também na tela em pé**. Lá a câmera recua (`recua`) e a mão pode não alcançar; `livre(c, emPe)` resolve.
- Na tela em pé, confira se todo mundo que está em `com` aparece no quadro. `emPe` gira a cena para eles.
- Nada clicável debaixo da faixa "olhar em volta" no celular: abaixe a cena com `baixa`.
- Câmera no chão: `cena.desce` e `piso: true` na casa.
- Crase dentro de comentário de GLSL fecha o texto do shader e derruba a página inteira.
- Pedaço de parede vizinha atravessando pilar: ajuste o `discard` de `Nave.tsx`.
- Texto sobre arte clara leva sombra própria.
- Na tela em pé o texto fica embaixo e a faixa das paredes em cima: figura e brilho moram entre os dois.

## Validar
Uma cena a cada 1,25 tela de rolagem (cena `n` em 900 px de altura: `scrollpx:n*1125`).
```bash
node scripts/dev/shot.mjs http://localhost:5173/lugares/igreja /tmp/x --gpu --vsync --size 1440x900 --steps "wait:6000;scrollpx:4500;move:1050,480;wait:2200;shot;key:ArrowRight;wait:1300;shot"
```
- Cada cena de frente, cada parede em pelo menos duas luzes, o meio do giro (é onde a quina aparece) e a última cena antes e depois do gesto. Em 1440×900 e 390×844, olhando as imagens.
- Também: 1366×640, 2560×1080, movimento reduzido, corte de spoiler baixo (`localStorage` `selderom:spoiler` = `{"state":{"cutoff":4},"version":0}`), toque, teclado e arrasto por cima do que é clicável.
- FPS com a skill `otimizar`, uma medição por vez: parado, girando, rolando tudo. A referência das duas casas é 60, com no máximo dois quadros acima de 25 ms na rolagem inteira.

## Ao terminar
Atualize `docs/CONTEUDO.md` e `docs/SPEC.md`, diga o que é provisório e o que foi inventado, com o caminho das capturas.
