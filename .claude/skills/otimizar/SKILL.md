---
name: otimizar
description: Acha e corrige travadas, engasgos e queda de FPS no site do Selderom (rolagem da landing, passagem entre seções, mapa 3D, papiro, troca de cidade, abertura), indo direto aos pontos que já deram trabalho. Use quando o usuário disser que travou, pesou, "deu uma engasgada", caiu o FPS ou demorou a abrir, e antes de dar por pronta uma mudança em efeito WebGL, animação de rolagem, mapa ou imagem grande.
---

# Otimizar

Regra de ouro: **meça antes de mexer e meça igual depois.** Quase toda primeira hipótese neste projeto estava errada ou era só metade da causa.

## 1. Pergunte só o que faltar
Onde (seção ou página), se foi na primeira passagem ou sempre, e em que endereço: a 5173 (desenvolvimento) é mais lenta que a produção. O usuário pode abrir qualquer página com `?fps` e dizer a seção e o "pior".

## 2. Meça
```bash
npx vite build --outDir /tmp/selderom-dist --emptyOutDir
node scripts/dev/engasgo.mjs servir /tmp/selderom-dist 4180      # deixe em outro terminal
node scripts/dev/engasgo.mjs rolagem http://localhost:4180/ --secao jogadores --de -3.6 --ate 1.6 --rastro
node scripts/dev/engasgo.mjs mapa http://localhost:4180/
node scripts/dev/engasgo.mjs parado http://localhost:4180/mapa --seg 40
```
- `--rastro` diz a causa de cada quadro longo e quantos pedaços da tela são repintados por quadro. No mergulho das Filhas, 3 ou 4 entre -3.0 e -2.0 é o normal de hoje (reflexo em degraus); só acima disso é sinal de regressão.
- `--css "<regra>"` desliga uma peça sem mexer no código. É o jeito mais rápido de provar uma causa: `--css ".petalas{display:none}"`. Também serve para o contrário: recolocar um defeito e ver se a ferramenta acusa.
- `--espera 1500` é o visitante apressado, `--espera 14000` é tudo aquecido. Meça os dois. `--pausas` rola como gente.
- Repita cada caso duas vezes: a variação entre rodadas iguais passa de 15 ms.
- Comparar versões: dois builds em pastas diferentes, um em cada porta.

**O que falseia a medida**
- Outro navegador ou subagente usando a placa. `engasgo.mjs placa` mostra quem. Um Chrome escondido já derrubou o mapa de 60 para 45 FPS, e a culpa parecia do site.
- Medir sem o limite de quadros: a fila da placa enche e surgem pausas de 300 a 700 ms que ninguém vê. O script já mede no ritmo da tela.
- Medir só a segunda passagem. Shader, imagem e filtro travam na **primeira**.

## 3. Do sintoma à causa
| O que o rastreio ou o olho mostra | Causa que já foi | Conserto que funcionou |
|---|---|---|
| Uma parada de 300 ms ou mais, só na primeira vez; "compilando shader" | Efeitos dos jogadores compilando juntos no meio da rolagem | Preparar na tela de entrada; o resto espera `sossego()` (`src/lib/sossego.ts`, `PlayerFx.tsx`) |
| Vários quadros de 30 a 60 ms numa troca; "filtro ou máscara de CSS" | `filter: blur()` animado: um shader novo a cada raio | Só `opacity` e `transform` na transição |
| FPS baixo contínuo com muitos pedaços repintados por quadro | `clip-path`, ou `opacity` dentro de filtro SVG, mudando com a rolagem | Mover camadas com `transform`; o que mora dentro do filtro muda em degraus (`--reflexo`, em `Daughters.tsx`) |
| "recalculando estilo" em todo quadro | Variável CSS escrita na seção inteira | Escrever a variável no elemento que a usa |
| Camada de tela cheia custando metade do quadro | `filter: blur()` no contêiner das pétalas | Borrar cada peça no próprio desenho, uma vez |
| FPS cai de 60 para 48 quando a foto entra, sem quadro muito longo | `filter` (sombra, sépia, contorno) ou máscara numa foto que se move: a placa refaz o filtro a cada quadro, mesmo com ele parado. Embrulhar a foto num pai que se move não resolveu | Desenhar o efeito na imagem (`scripts/lib/assar.ts`, `src/lib/assado.ts`) e escurecer com uma camada preta por cima, só em `opacity` |
| Brilho que pulsa pesando no quadro | `drop-shadow` animado (nota da pauta das Filhas) | Halo em degradê, só com `opacity` |
| Trava na primeira vez de uma cena de CSS, sem WebGL | O navegador compila o shader de cada mistura no primeiro uso | Desenhar a cena quase invisível na tela de entrada (`Ensaio`, em `Daughters.tsx`). Efeito novo nas Filhas entra lá também |
| Trava numa seção que não tem culpa | Outra seção se preparando à distância: o papiro do mapa compilava em cima do Nico. Descubra de quem é o canvas antes de mexer no efeito da seção | Esperar pausa com limite por **distância**, não por tempo (`pausa`, em `Papiro.tsx`) |
| A espera por pausa solta o trabalho no meio da rolagem | Durante uma trava o relógio anda e a rolagem não: parecia pausa | `sossego()` só conta com quadro novo desenhado |
| FPS cai com a página **parada** | Trabalho de fundo que não acaba (preparo dos mapas vizinhos) ou outro programa | `engasgo.mjs parado`; ritmo da pintura em `assar.ts`; `Vigia` em `MapPage.tsx` |
| Troca de cidade ou abertura do mapa travada | Montar, compilar ou pintar na hora | `docs/MAPA.md`, seção "O que não pode voltar a acontecer" |
| O 3D só aparece quando a rolagem para | O R3F só mede o canvas depois de 50 ms sem rolar | `resize={{ scroll: false, debounce: 0 }}` no `<Canvas>` |
| Parada ao subir textura | Imagem de 4000 px indo inteira para a placa | Reduzir no worker (`imagem`, em `oficina.ts`) |
| Muitos programas novos ao montar algo | Mudou o número de luzes da cena | Clarão por uniforme, nunca `pointLight` a mais |
| Uma parada de 100 ms ou mais quando um texto com sombra aparece sobre o 3D | `opacity: 0`: o navegador deixa para desenhar as letras na hora | `opacity: 0.004` com `will-change` desde o começo (`.lg-pino`, em `lugar.css`) |
| Efeito invisível que ainda custa | Peso zero, mas `visible` ligado (o pó do hero) | `visible = false` quando o peso chega a zero |
| Pico a cada item que aparece na rolagem | `useState` no observador redesenha a lista inteira, e a camada nasce na hora | Classe direto no elemento e `will-change` desde o começo (`Costura.tsx`: de 50 para 60 FPS) |
| Camada de imagem que não aparece nunca, com o arquivo já baixado | `decoding="async"` em imagem grande dentro de camada com `will-change`: pintada vazia fora da tela, o Chrome não volta para completar | `decoding="sync"` (`src/artes/Quadro.tsx`). Custa um quadro de uns 50 ms na chegada |

## 4. Já tentado, não ajudou
- Pai que se move com a foto filtrada dentro: 139 contra 126 ms, nenhum ganho. O filtro tem de sair do CSS.
- Decodificar o retrato vizinho antes (`img.decode()`): não melhorou a chegada e disputou com ela.
- Compilar um material por vez **sem** esperar a pausa: some um dos engasgos, mas o maior shader sozinho ainda prende uns 200 ms.
- Mudar a ordem dos triângulos do mapa: nenhum ganho.
- Baixar a densidade de pixels na landing para resolver engasgo: o peso era do CSS, não do WebGL.

## 5. Números para comparar
GPU Intel integrada, produção, com o ritmo da tela. Pior quadro, primeira passagem:
| Trecho | Antes | Em 25/12/2026 |
|---|---|---|
| Primeira Filha | 220 ms, média de 48 | 26 a 30 ms, média de 17 |
| Demais Filhas | 77 ms | 31 a 34 ms |
| Mergulho das Filhas para os jogadores | 627 ms | 17 a 21 ms |
| Chegada do Mike | 107 a 127 ms | 35 a 51 ms |
| Troca Mike → Kael | 78 ms | 45 a 67 ms (**em aberto**) |
| Último jogador (o papiro se preparava ali) | 366 a 399 ms | 49 a 66 ms |
| Chegada do papiro, rolando sem parar | 138 ms | 133 ms (**em aberto**) |
| Quadro do grupo (landing), seção inteira | | 60 FPS; um quadro de 49 ms quando os trios entram |
| Chegada do papiro, rolando sem parar | 409 ms | 381 ms (**em aberto**) |
| Troca de cidade no mapa | 3 a 4 s parado | 17 a 29 ms, 1,5 s até abrir |
| Abertura do `/mapa` | | 1,7 s; um quadro de 57 a 209 ms (**em aberto**) |
| Mapa parado | 40 a 46 FPS | 59 a 60 FPS |

Meta: nenhum quadro acima de 60 ms em transição e 60 FPS no resto. Piorou em relação à tabela? É regressão da mudança atual até prova em contrário.

## 6. Antes de dizer que acabou
1. A mesma medição, antes e depois, nos dois `--espera`.
2. Capturas antes e depois no mesmo ponto (skill `validar-visual`): otimização **não muda a aparência**. Se mudar (o borrão dos retratos saiu), avise o usuário.
3. O resto não piorou: `rolagem`, `mapa` e console sem erro.
4. Não ajudou? Desfaça e anote na seção 4. Ajudou? Atualize a tabela da seção 5 e, se a causa for nova, a da seção 3.
5. Feche os servidores e navegadores de teste: eles pesam na máquina do usuário.
6. No relato, diga também o que **não** melhorou.
