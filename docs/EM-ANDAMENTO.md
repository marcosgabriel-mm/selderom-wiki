# Em andamento

Anotação de passagem: o que está no meio do caminho, para retomar sem a conversa. Atualize ao avançar; apague o item quando ele for para a `main`.

Última atualização: 25/12/2026. Ramo `feat/lugares`. Tudo o que está marcado abaixo já foi para a `main`.

## 1. O Cria-Trilhas por dentro (`/lugares/cria-trilhas`)
Pedido: "sobe o que temos e começa outra, pode ser qualquer uma".
- [x] Sala, seis cenas, roda de runas, céu, som, textos, ícone e porta. Código em `src/lugares/cria-trilhas/`.
- [x] Roda testada com mouse, dedo e teclado (16 de 16 runas), sem erro no console.
- [ ] Conferir de novo as cenas depois dos últimos ajustes, paredes viradas, 1366×640, 2560×1080, movimento reduzido, corte de spoiler (4, 5, 13, 22).
- [ ] FPS (skill `otimizar`) e comparação da igreja e da taverna: `palco/Nave.tsx` e `palco/Gente.tsx` mudaram para os três.
- [ ] Docs: `CONTEUDO.md`, `SPEC.md`, `ESTILO.md`, `AGENTS.md`, skill `criar-lugar`.
- Inventado, a confirmar com o usuário: o que há em cada parede, a sala do Weisel ser a mesma oficina, a roda e o gesto, o desenho das constelações, o vulto no tubo, a subida até o céu estrelado.

## 2. Quadro do grupo na landing (depois dos jogadores)
Pedido: uma foto do grupo todo, **só com os ativos**, a **Resonance** enorme por trás e o nome do arco, no espírito de pôster de anime (as referências eram Kill la Kill e um elenco em pirâmide), sem o nome do RPG na imagem. Fica **depois das fotos dos jogadores**.
- Ativos: Mike, Kael, Morgana (frente); Corvo, Paimon, Nico (trás).
- [x] Artes em `~/Documentos/arte-wik/01-arco-2-sorvine/`: `img_fundo`, `img_resonance`, `img_tras-cinco-dedos`, `img_frente-cinco-dedos` (as sem sufixo têm uma mão com quatro dedos: não usar). Prompts em `prompt.txt`.
- [x] No vault, em camadas em `public/artes/sorvine/` (`node scripts/quadro.mjs sorvine`), seção em `src/landing/sections/Grupo.tsx`. No fim o quadro encolhe até a noite da chegada do Nico, no Progresso.
- [x] Visto em 1440×900, 390×844, 1366×640, 2560×1080 e movimento reduzido. Sem erro no console.
- [x] FPS (produção): 60 na seção inteira; um quadro de 49 ms na primeira entrada dos trios. A parada de uns 400 ms na chegada do papiro já existia (409 ms antes, 381 agora).
- [ ] Docs.
- O nome do arco é texto do site: "Arco II, Sorvine". Nico entrou na S072, logo depois do arco: o texto precisa dizer isso.

## 3. Galeria (`/artes`)
Pedido: uma página com artes de "quadro": a do primeiro arco com a **Sonata**, a do segundo com a **Resonance**. Pode ter NPCs e outras artes, à minha escolha.
- [x] Artes do Arco I, Lys, em `~/Documentos/arte-wik/02-arco-1-lys` (Sonata por trás; Mike, Kael, Bhalin, Annatar, Paimon e Ophilia).
- [x] Artes dos Exploradores com o Cria-Trilhas em `~/Documentos/arte-wik/03-os-exploradores` (Weisel, Mia, Eddie, Mathew e T-2).
- [x] Página em `src/artes/` (dados em `content/artes.json`): lâmpada que acende, paralaxe, lupa em `<dialog>`, pano quando o corte de spoiler esconde, tela em branco do Arco III. Link nos menus e no quadro da landing.
- [x] As camadas usam `decoding="sync"`: com `async`, o Chrome às vezes deixava a camada vazia para sempre.
- [ ] FPS da galeria, 1366×640, movimento reduzido, portas (igreja, linha do tempo, dirigível) e volta ao mesmo ponto. Links "Galeria" no mapa e na linha do tempo. Docs.

## Combinado com o usuário em 25/12/2026
Saiu e pediu para seguir sem parar, escolhendo sempre o mais recomendado; pode gerar imagem se precisar (o saldo atual não cobre a reserva do OpenRouter). Ele autorizou subir o que for ficando pronto, mesmo com algo quebrado, para ver de fora de casa: a cada passo, build, checagem de apelidos, commit, ramo e `main`.
Ordem: terminar a galeria, validar o Cria-Trilhas, `npm run build` e checagem de apelidos, docs e skills, relato final.

## Dinheiro das imagens
O usuário autorizou gastar ("pode gastar"). Limite da chave: US$ 6. Cada imagem sai por uns US$ 0,05 a 0,06. O OpenRouter reserva US$ 0,72 por chamada, então com menos que isso de saldo ele recusa: sobram poucas. Gerar uma por vez com `scripts/gerar.mjs <pasta> <bloco> --formato=3:2 --teto=6`. Conte os dedos em zoom antes de montar.
