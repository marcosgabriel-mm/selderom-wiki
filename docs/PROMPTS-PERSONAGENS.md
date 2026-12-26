# Retratos dos jogadores: série em nanquim

Como fazer: skill `gerar-arte` (`.claude/skills/gerar-arte/SKILL.md`). Ela tem o modelo de prompt adaptado (redesenhar a partir da imagem atual), recorte, montagem e vault.

## Andamento
| Jogador | Status | Arquivos |
|---|---|---|
| Mike | feito | `public/recortes/mike/` (figura, flechas) |
| Kael'Tharis | feito | `public/recortes/kael/` (figura, corrente; `escala` 1.45) |
| Bhalin | feito | `public/recortes/bhalin/` (figura, brasas `--suave`) |
| Annatar | feito | `public/recortes/annatar/` (figura, vento `--suave`) |
| Paimon | feito | `public/recortes/paimon/` (figura e fumaça espelhadas com `.flop()`; fumaça `--suave`) |
| Ophilia | feito | `public/recortes/ophilia/` (figura; Tito com `--claro` tol 20) |
| Morgana | feito | `public/recortes/morgana/` (figura, moedas `--suave`; moedas 3D do efeito `gold` desligadas) |
| Corvo | feito (figura trocada em 24/12/2026, a pedido de quem joga; original `corvo-braco-de-engrenagens-e-caderno.png`) | `public/recortes/corvo/` (figura `44 --ilhas=0.00002 --fino --vaos=420:893,972:1109,963:1125,913:1077,907:327,493:205` e `.trim()`, engrenagens `--suave` espelhadas; engrenagens 3D do efeito `gears` desligadas) |
| Za'drak | feito | `public/recortes/zadrak/` (figura, chamas `--suave`; asas e olhos do efeito `demonflame` desligados) |

**Tom igualado (24/12/2026).** Alguns retratos vieram da geração com o preto acinzentado e pouca cor. A correção foi feita uma vez sobre o recorte, com `scripts/tom.mjs` (refez o recorte? aplique de novo):

| Jogador | Dose |
|---|---|
| Kael | `--preto=0.06 --branco=0.82 --cor=1.5` |
| Morgana | `--preto=0.09 --branco=0.95 --cor=1.35` |
| Nico | `--preto=0.08 --branco=0.95 --cor=1.05` |
| Mike | `--preto=0.03 --branco=0.95 --cor=1.15` |
| Paimon | `--preto=0.03 --branco=0.92 --cor=1.05` |

**Vãos limpos (24/12/2026).** A página do personagem mostra a figura em tela cheia, e sobrava fundo claro entre os cachos e na capa. `node scripts/vaos.mjs <original> <recorte> <saida>` sobre o recorte pronto (refez o recorte? rode depois do tom; use `--ver` antes para conferir em magenta):

| Jogador | Opções |
|---|---|
| Kael | `--desvio=16,13 --tol=20 --min=12` |
| Bhalin | `--tol=26 --min=16 --fora="205,120,60,70"` |
| Morgana | `--tol=16 --min=30` |
| Za'drak | `--tol=20 --min=20 --fora="670,300,120,80"` (os dentes) |
| Ophilia | `--tol=14 --min=40` |
| Nico | `--tol=16 --min=25` |
| Annatar | `--tol=14 --min=40 --fora="690,440,110,110;240,1100,110,110;540,1060,180,80;820,400,80,70"`; o furo antigo na barra branca foi preenchido com a original |

O Corvo não precisou. Mortos e ausentes ficam como estão: o desbotado deles é de propósito.

As originais ficam em `~/Downloads/seldrom/Imagens/Geradas/` (`<id>-*.png`).

> Os blocos abaixo são o rascunho antigo, de antes de usar a imagem atual como referência. Use o modelo da skill e aproveite daqui só a descrição de cada personagem.

## Bloco fixo (cole no início de todo prompt)
```
dark fantasy character illustration, ink linework with muted watercolor wash, desaturated palette,
```
## Bloco fixo da figura (cole no fim da camada 1)
```
three-quarter view, dynamic pose, low camera angle, figure fills 85% of frame height, full figure with generous margin,
light from above and to the side, half of the face in shadow,
plain flat light grey background, no scenery, no text, no frame, no watermark
```
## Bloco fixo da frente (cole no fim da camada 2)
```
nothing else in the frame, no character, plain flat light grey background, no text
```

---

## Mike Bluefin: feito
Figura e flechas em `public/recortes/mike/`.
Recorte refeito em 24/12/2026 para aguentar a página do personagem (figura em tela cheia), sem fundo preso no cabelo: `node scripts/recortar.mjs <img> <saida> 44 --fino --vaos=248:173,258:196,252:237,602:226,198:726,39:1012,70:1355,260:300,340:60,560:120,600:190,300:107`, e depois o tom da tabela.

## Kael'Tharis (efeito: sombras, acento violeta #9b7bff)
**Figura:**
```
a tall dark elf, 250 years old, ash-grey skin, sharp gaunt face mostly hidden under a deep black hood, faint red eyes in the shadow,
layered black cloak with torn hem, dark wrapped leather bracers, brown cloth sash,
two short sickles held low in reverse grip, a long iron chain wound around one forearm and trailing on the ground,
crouched forward as if about to lunge, cloak spreading like smoke,
single accent color: violet #9b7bff faint glow on the sickle edges,
```
**Frente:**
```
an iron chain with a small sickle at its end whipping toward the viewer in a wide arc, extreme foreshortening,
wisps of black smoke trailing from the links, violet #9b7bff glint on the blade,
```

## Bhalin (efeito: brasas, acento âmbar #ffb15c), ausente
**Figura:**
```
a stout dwarf cook, 1.35 m tall, broad nose, thick dark brown beard with long braids, braided hair, small blue gem pendant,
green wool tunic under a stained canvas apron, leather belt full of kitchen knives and pouches, heavy boots,
holding a cleaver in one hand and a smoking iron skillet in the other, warm proud half smile,
single accent color: amber #ffb15c glow of embers under the skillet,
```
**Frente:**
```
a burst of glowing embers and sparks flying toward the viewer, a few tumbling herbs and a spinning kitchen knife, shallow depth,
amber #ffb15c accent,
```

## Annatar Erendil (efeito: vento, acento dourado-claro #e8d49a), morto
**Figura:**
```
a high elf archer, 100 years old, long straight ash-blond hair moving in the wind, pointed ears, calm severe face,
white embroidered elven tunic under a brown leather coat with silver filigree, leather bracers,
a tall elegant longbow, quiver of brown-fletched arrows, drawing an arrow while wind pulls his coat and hair sideways,
single accent color: pale gold #e8d49a on the bow's silver inlay,
```
**Frente:**
```
long curving gusts of wind drawn as ink strokes sweeping across the frame toward the viewer, carrying fallen leaves and one loose arrow feather,
pale gold #e8d49a accent on a few leaves,
```

## Paimon (efeito: fumaça infernal, acento vermelho #ff4d4d)
**Figura:**
```
a large broad tiefling, 511 years old, 1.90 m tall, deep crimson skin, short dark hair swept back, two curved dark horns, pointed ears, amber eyes,
an unsettling wide smile, impeccable burgundy pinstripe three-piece suit, red tie, black gloves, an amber gemstone brooch with a gold chain,
long thin tail, one hand in his pocket, the other raised palm up with a small flame,
single accent color: red #ff4d4d on the flame and the eyes,
```
**Frente:**
```
thick coils of dark hellish smoke with glowing red embers rolling toward the viewer, a playing card burning at one edge,
red #ff4d4d accent,
```

## Ophilia (efeito: espectral, acento verde-água #a8fff0), ausente
**Figura:**
```
a small young healer girl with white rabbit ears, soft wavy white hair fading to pale mint at the tips, heterochromia: one red eye and one teal eye,
cream frilled blouse with puffy sleeves, sage green vest, quiet sleepy expression,
holding a translucent ghostly bow shaped like a long-eared rabbit, one hand open with a faint healing light,
single accent color: pale aqua #a8fff0 on the spectral bow and the healing light,
```
**Frente:**
```
a translucent spectral rabbit leaping toward the viewer, made of pale light and ink wash, followed by drifting motes of light,
pale aqua #a8fff0 accent,
```

## Morgana Castellano (efeito: ouro, acento dourado #e9c46a)
**Figura:**
```
a 33-year-old noblewoman, long silver-white hair, cold green eyes, sharp proud face,
fitted black double-breasted coat with gold buttons, deep red sleeves, a black fur-trimmed cape over one shoulder,
her right forearm is a golden metal prosthetic with clawed fingers, a slim rapier in her other hand,
flipping a gold coin with her golden hand,
single accent color: gold #e9c46a on the prosthetic arm and the coin,
```
**Frente:**
```
a spray of gold coins spinning toward the viewer, one large coin very close and slightly blurred, fine gold dust,
gold #e9c46a accent,
```

## Corvo (efeito: engrenagens, acento cobre #d9a35b)
**Figura:**
```
a towering steel-born construct, 752 kg, wrapped in a dark hooded robe with a torn hem, a white bone-like mask with two curved horns, mismatched eyes (one violet, one amber),
heavy armored gloves, a long staff with a hooked scythe blade and brass clockwork near the head with a red tassel,
a worn notebook hanging from his belt, one metal arm showing exposed gears where it regrew,
single accent color: copper #d9a35b on the clockwork,
```
**Frente:**
```
brass and copper gears and small cogs flying apart toward the viewer, a few loose torn notebook pages among them,
copper #d9a35b accent,
```

## Za'drak (efeito: chama demoníaca, acento lilás #d58bff), ausente
**Figura:**
```
a young sorian, looks like a lean teenager, 1.65 m tall, dusky violet-grey skin, messy curly brown hair, small dark curved horns, pointed ears,
glowing white eyes, a fanged grin, large leathery bat-like wings spread open behind him,
black shirt under a worn brown hooded jacket, mid-leap as if about to take off,
single accent color: lilac #d58bff flames licking around his hands,
```
**Frente:**
```
lilac demonic flames and a few torn dark wing membranes flaring toward the viewer, ink and watercolor,
lilac #d58bff accent,
```

---

# Segunda foto: em pose (página do personagem)

Aparece inteira na seção dos detalhes de `/personagens/<id>`, com a cabeça para fora da moldura. A primeira foto é ação; esta é **atitude**: parado, à vontade, do jeito de cada um. A seção tem o texto à esquerda, então o corpo ou o olhar puxa para a **esquerda**.

**Como gerar:** chat novo por personagem, anexando **só o retrato novo dele** (`vault/Imagens/Geradas/<id>-*.png`, o da figura). Ele já traz traço e roupa.
**Como montar:** recorte em `public/recortes/<id>/pose.webp` (`recortar.mjs <img> <saida> 44 --fino --vaos=...`, sem `--ilhas` se houver osso, pano claro ou fumaça), tom com `tom.mjs`, e `"pose": { "src": "/recortes/<id>/pose.webp", "altura": 116 }` em `content/fichas/<id>.json` (`altura` em % da lente; `eixo` = onde passa o meio do corpo na imagem, em % da largura, padrão 50: é ele que fica no centro da moldura). Confira com `node scripts/dev/ficha.mjs <id>`.

| Personagem | Status |
|---|---|
| Corvo | feito com `corvo-construto-em-golpe-de-foice.png`: `44 --fino --vaos=440:452,522:558,92:225,256:223,77:1188,297:500,343:589,124:470`, tom `--preto=0.06 --branco=0.92 --cor=1.5` |
| Mike | feito com `mike-em-pose-com-uma-flecha-so.png` (o arco veio com erro da geração e foi corrigido: lado esquerdo refeito com o direito espelhado, corda passando por trás do pescoço): `44 --fino --luz=60 --ilhas=0.00002`, `vaos.mjs --tol=36 --min=6 --fora="440,90,105,125;605,25,75,400;780,50,240,215;20,315,330,100;20,250,160,60;565,590,50,80;415,585,65,60;620,330,130,150;240,225,100,110;655,225,60,50;130,300,55,60"`, tom `--preto=0.02 --branco=0.88 --cor=1.2` |
| Kael | feito com `kael-em-pose-com-a-foice-no-ombro.png`: `44 --fino --luz=60 --ilhas=0.00002`, `vaos.mjs --tol=30 --min=8 --fora="120,190,220,120;285,505,100,175;590,570,130,130;640,790,110,390;330,20,370,200;540,1010,260,280"`, tom `--preto=0.02 --branco=0.86 --cor=1.18` |
| Bhalin | feito com `bhalin-em-pose-com-a-frigideira-no-ombro.png`: `44 --fino --ilhas=0.00002`, `vaos.mjs --tol=62 --min=3 --fora="505,70,122,135;615,495,200,350;610,300,60,85;665,165,290,95;150,100,235,215;160,280,190,150;520,390,65,50;755,445,45,50;470,535,70,60;170,1250,240,120;715,1250,290,120;435,340,315,560;390,600,45,300;490,840,320,240" --fios="370,20,130,300;500,20,125,60;625,20,60,330;680,265,90,90;770,480,100,120"`, tom `--preto=0.04 --branco=0.94 --cor=1`, `.trim()` |
| Annatar | feito com `annatar-em-pose-com-o-arco-e-as-folhas.png` (segunda tentativa, de frente): `28 --fino --ilhas=0.00004`, tom `--preto=0.07 --branco=0.95 --cor=1.2`, farelos com menos de 14 px apagados, cortado rente |
| Paimon, Ophilia, Morgana, Za'drak, Nico | feitos em 25/12/2026 com as `img_sec` do `pers-wik`; receitas `<id>-pose` em `scripts/nanquim.mjs` |

**Não peça corpo de costas com a cabeça virada:** a primeira do Annatar saiu deformada assim (roupa de frente com aljava de costas, tronco comprido, braço curto). Peito visível, de frente em três quartos. Arco, descreva inteiro: peça única, corda de ponta a ponta. Se sair deformado, gere em chat novo; no mesmo chat ele repete o erro.

## Modelo (troque os três trechos entre colchetes)
```
Draw the same character from the attached image in a new illustration, in exactly the same art style: ink linework with muted watercolor wash, desaturated palette, painterly torn cloth edges, dark fantasy character concept art.
Keep the face, hair, outfit and props design from the attached image. Change only the pose. [CHANGES]

Pose: a confident character portrait, standing still and full of attitude, like a hero card in a fighting game. [POSE]
Body turned slightly toward the LEFT side of the frame, [LOOK].
Natural anatomy: realistic proportions, broad shoulders, head, shoulders and hips facing the same direction, both arms the same length.
Slightly low camera angle, vertical portrait format, full figure from head to boots, both boots visible, generous empty margin on every side, nothing cropped by the frame.
Light from above and to the side, half of the face in shadow, deep blacks.
Single accent color: [ACCENT]. Everything else muted.

Plain flat light grey background, no scenery, no floor, no cast shadow, no text, no frame, no watermark.
```

| Quem | [CHANGES] | [POSE] | [LOOK] | [ACCENT] |
|---|---|---|---|---|
| Mike | Remove the lantern from his belt: he no longer carries it. Keep the hourglass in the leather pouch. | His bow rests across one shoulder, his wrist hanging lazily over it. With the other hand he holds up ONE single arrow between two fingers, at face height, as if saying one is enough. The quiver on his back is empty. Weight on one leg, cloak settling around him. | looking straight at the viewer with one eyebrow raised and a restrained half smile | blue #7fb4ff on the arrow fletching |
| Kael | Keep the face hidden in the hood. | Leaning back with crossed ankles as if against an invisible wall, one sickle resting on his shoulder, the other hanging from its chain and swinging near his boots, the chain wrapped around his forearm. Out of patience. | head tilted, one faint red eye staring at the viewer from inside the hood | violet #9b7bff on the blades |
| Bhalin | | The iron skillet resting on his shoulder like a war hammer, the other hand holding a wooden spoon he has just tasted from. Chest out, boots planted wide. | looking at the viewer sideways, chewing, with a proud knowing smirk | amber #ffb15c embers in the skillet |
| Annatar | | Standing tall and relaxed, seen from the FRONT in a three-quarter view, chest visible, weight on one leg. One hand holds the longbow upright beside him like a staff, its lower tip resting near his boot and its upper tip above his head. The bow is one continuous piece with two symmetrical limbs and a single straight bowstring tied from tip to tip, fully visible. The other hand is raised at chest height, palm up, letting a dry leaf go in the wind. Long hair and coat drifting to one side. | face toward the viewer, chin slightly raised, calm and severe | pale gold #e8d49a on the bow inlay |
| Paimon | | Straightening his red tie with one gloved hand, the other holding a burning playing card between two fingers. Tail curling behind his legs. Perfectly at ease. | chin raised, looking down at the viewer with a wide closed-mouth smile | red #ff4d4d on the burning card and the eyes |
| Ophilia | | Standing with her feet turned slightly inward, hugging a translucent spectral rabbit with very long ears against her chest, its ears falling over her arm. The rabbit is awake, she is almost asleep. | head tilted against the rabbit, eyes half closed toward the viewer | pale aqua #a8fff0 on the spectral rabbit |
| Morgana | | Leaning on her rapier like a walking cane, its tip down, hip to one side, a gold coin rolling across the knuckles of her golden prosthetic hand. Fur cape over one shoulder. | chin up, looking down at the viewer, unimpressed | gold #e9c46a on the prosthetic hand and the coin |
| Za'drak | | Floating just above the ground, legs loosely crossed in the air, wings half folded around him, chin resting on one fist, a small lilac flame dancing on the fingertip of the other hand. | grinning with fangs at the viewer, like a kid about to do something stupid | lilac #d58bff on the flame and the eyes |
| Nico | | Playing his mandolin standing, body leaning back with the music, one foot tapping, two or three small jade spirits floating close to listen. | eyes almost closed, a content smile | jade #5fd69a on the spirits |

---

# Seraphina Bluefin (mãe do Mike, NPC)

**Feito (24/12/2026).** O vault não descreve a aparência dela: roupa, cabelo e gesto são criação para a arte, liberada por quem joga com o Mike. Não viram fato em texto do site. O que é fato: 40 anos, vila de pescadores, ia a Lys vender o pescado da família, sumiu, e a alma dela falou com o filho por um instante (S019).

**Como foi montada:** original em `vault/Imagens/Geradas/seraphina-na-despedida-de-cinco-dedos.png`, gerada em chat novo só com o retrato do Mike anexado (e com um dedo a mais apagado à mão).
1. `recortar.mjs <original> <a> 44 --ilhas=0.00002 --fino`
2. `vaos.mjs <original> <a> <b> --tol=36 --min=6 --fora="560,310,225,275;520,580,130,195;680,610,60,70;300,1010,560,270"` (manga e mão, faca, fivela, barra com sal)
3. `tom.mjs <b> public/recortes/seraphina/figura.webp --preto=0.03 --branco=0.95 --cor=1.35`
4. linha `seraphina` em `scripts/cartas.mjs` e `"busto"` em `content/elenco.json`

Serve de receita para dar arte nova a outro NPC.

```
Create a NEW character: the mother of the man in the attached image. Use the attached image for two things only.
1. The art style: ink linework with muted watercolor wash, desaturated palette, painterly torn cloth edges, dark fantasy character concept art.
2. The family resemblance: same brown hair, same eyes and brow, same stubborn look. Anyone should see at a glance that he is her son.
Do not copy his beard, bow, quiver, armor, lantern or pose.

Character: a woman of 40 from a small fishing village, who travelled alone to the big city to sell her family's catch and never came back. Weathered, sun-touched skin, strong working hands, tired and kind eyes. Wavy dark brown hair, half tied with a strip of blue cloth, a few grey strands pulled loose by the sea wind.
Outfit: a faded wool shawl in the same blue as his cloak, linen blouse with rolled sleeves, worn leather belt with a small fish knife, long heavy skirt with a salt-stained hem, sturdy boots. An empty wicker fish basket on her hip, a piece of old fishing net over one shoulder.

Pose: already walking away, she turns back over her shoulder toward someone who called her. One hand reaches out to him, held below chin height so the face stays clear. Lips slightly parted, about to say one last thing, with no time left. The fingertips of that hand and the trailing ends of the shawl come apart into thin threads of soul light.
Mood: tenderness and urgency, not horror. She is alive and solid, not a transparent ghost.

Three-quarter view, body turned to the RIGHT, slightly low camera angle, vertical portrait format, full figure from head to boots, face large and readable in the upper third, generous empty margin on every side, nothing cropped.
Light from above and to the side, half of the face in shadow, deep blacks.
Single accent color: soul cyan #37f8fb, only on the threads of light. Everything else muted.

Plain flat light grey background, no scenery, no floor, no cast shadow, no text, no frame, no watermark.
```

---

# Pasta `~/Documentos/pers-wik` (24/12/2026)

O que falta gerar, uma pasta por personagem (`01-paimon` a `35-resonance`), cada uma com a referência e um `prompt.txt` de dois blocos: `img_principal` e `img_sec`. O usuário salva o resultado na mesma pasta com esses nomes (`img_principal.png`, `img_sec.png`) e avisa. A lista está no `LEIA-ME.txt` de lá.

**Quando ele passar a pasta:** monte o que existir e deixe o resto.
- Jogador (`img_sec`): `pose.webp` e `pose` na ficha, como na tabela acima.
- NPC (`img_principal`): copie a arte para o vault, escreva a receita em `scripts/nanquim.mjs`, ponha `recorte` em `content/npcs.json`, busto em `scripts/cartas.mjs` e `busto` em `content/elenco.json` (modelos: `mia`, simples; `theo`, cabelo branco e sombra no chão; `weisel`, fumaça; `t-2`, metal da cor do fundo). Confira o recorte sobre um azul vivo: buraco em rosto, cabelo claro e metal não aparece sobre fundo escuro. **Feitos:** Seraphina; em 25/12/2026, Theo, Weisel, Mia, T-2, Mathew, Eddie, Mariah, Edgar, Lucien, Karl, Marcus, Rycard, Luca, Melissa e Wilhen. Rycard e Melissa usam a `img_sec`, porque os braços da `img_principal` saíram errados.
- Vilão (`img_principal`: Struude, Maestro, Eris, Mordaem, Oros, Kromo): recorte em `public/recortes/<id>/figura.webp`, `arte` em `content/viloes.json` (`src`, `alt`, `altura` em vh, `x` em vw), que toma o lugar da inicial, e busto na carta como nos NPCs. A figura fica à direita, sobre papel claro, e age para a esquerda.
- NPC (`img_sec`): receita `<id>-pose` em `scripts/nanquim.mjs` (sai em `public/recortes/<id>/pose.webp`) e `outra` em `content/npcs.json`. Vilão: a mesma receita e `fecho` em `content/viloes.json`. **Feitos em 25/12/2026:** 06 a 22, 34 e 35 (em Rycard e Melissa, a cena de ação é a `img_acao`, porque a `img_principal` saiu com os braços errados).
- Elise (`img_principal`): **feita em 25/12/2026**, receita em `scripts/nanquim.mjs`. Troca `public/recortes/elise/figura.webp`. Realinhe o rosto em `content/viloes.json` (`duasCaras.papel.arte`: `altura`, `alturaCel`, `rosto`, e os `olhos`).
- Sonata (`img_principal`): **feita em 25/12/2026**, receita em `scripts/nanquim.mjs`. Troca `public/recortes/filhas/sonata.webp`, usado em quatro lugares: família das Filhas na landing, lâmina (`duasCaras.tinta.arte` em `content/viloes.json`, com o `rosto` realinhado ao da Elise), Igreja de Solis (`src/lugares/palco/Figuras.tsx`) e busto (`scripts/cartas.mjs`). Mantenha a tela de 1050×1400 com a figura apoiada no chão. Na lâmina, Elise é a metade esquerda e Sonata a direita: as duas precisam olhar de frente.
- Resonance (`img_principal`): **feita em 25/12/2026**, receita em `scripts/nanquim.mjs`. Troca `public/recortes/filhas/resonance.webp` (mesma tela) e pede a camada dos olhos refeita (`resonance-brilho.webp`, só o vermelho). Realinhe `arte` em `content/viloes.json` e o busto.
- Quem não tem imagem no vault (23 a 33) está **parado**: o usuário pediu as referências ao Mestre. Não gere pela aparência inventada no prompt.

## Gerar pela API (`scripts/gerar.mjs`)
Usa o crédito do usuário no OpenRouter: US$ 0,045 a 0,068 por imagem, uns 45 segundos. Só com o ok dele e com `--teto`. A chave e o registro de gastos moram em `~/.config/selderom/`.

**Confira antes de montar, com zoom em cada mão.** O usuário achou estes erros a olho:
- cintura virada para dois lados ao mesmo tempo (Mariah). Todo prompt já leva a linha de anatomia: peito, cintura e quadril num bloco só;
- mão aberta com quatro dedos (Weisel) ou com palma e dorso misturados (Melissa);
- corpo torcido com as pernas cruzadas (a primeira pose do Tivran). Peça as duas botas inteiras no chão, na largura do ombro, com cabeça, peito, quadril e joelhos no mesmo ângulo: "no twist at the waist or neck";
- braço sem cotovelo, saindo da cintura (Rycard com três canecas numa mão só). Peça uma coisa por mão.

**Consertar uma mão sem refazer a arte** (Weisel e Melissa): recorte a região ampliada, ponha duas ou três na mesma folha 3:2, peça "return the same sheet, change only the fingers described" e cole de volta só a mão, com máscara de borda macia. Uma chamada conserta a folha toda e o resto do desenho não muda.

**Fundo destas artes é bem liso:** na receita, `ilhas: true` abre os vãos já no recorte, `fora` protege cabelo claro e metal, `abre` limpa pontos exatos e `some` desfaz a beira direita (a corda do Eddie).
