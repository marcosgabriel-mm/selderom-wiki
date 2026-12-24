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
