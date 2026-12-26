# Em andamento

Anotação de passagem: o que está no meio do caminho, para retomar sem a conversa. Atualize ao avançar; apague o item quando ele for para a `main`.

Última atualização: 26/12/2026. Ramo `feat/lugares`. Tudo o que está marcado abaixo já foi para a `main`.

## 1. O Cria-Trilhas por dentro (`/lugares/cria-trilhas`)
Pedido: "sobe o que temos e começa outra, pode ser qualquer uma".
- [x] Sala, seis cenas, roda de runas, céu, som, textos, ícone e porta. Código em `src/lugares/cria-trilhas/`.
- [x] Roda testada com mouse, dedo e teclado (16 de 16 runas), sem erro no console.
- [x] Conferido em 1440×900, 390×844, 1366×640, 2560×1080, movimento reduzido, paredes viradas, cortes 4, 5, 13, 22 e 71 e pelos dois pinos do mapa. Câmera do voo recuada.
- [x] 60 FPS parado, girando, rolando e na última cena. Igreja e taverna idênticas às de antes.
- [x] Docs.
- Inventado, a confirmar com o usuário: o que há em cada parede, a sala do Weisel ser a mesma oficina, a roda e o gesto, o desenho das constelações, o vulto no tubo, a subida até o céu estrelado.

## 2. Quadro do grupo na landing (depois dos jogadores)
Pedido: uma foto do grupo todo, **só com os ativos**, a **Resonance** enorme por trás e o nome do arco, no espírito de pôster de anime (as referências eram Kill la Kill e um elenco em pirâmide), sem o nome do RPG na imagem. Fica **depois das fotos dos jogadores**.
- Ativos: Mike, Kael, Morgana (frente); Corvo, Paimon, Nico (trás).
- [x] Artes em `~/Documentos/arte-wik/01-arco-2-sorvine/`: `img_fundo`, `img_resonance`, `img_tras-cinco-dedos`, `img_frente-cinco-dedos` (as sem sufixo têm uma mão com quatro dedos: não usar). Prompts em `prompt.txt`.
- [x] No vault, em camadas em `public/artes/sorvine/` (`node scripts/quadro.mjs sorvine`), seção em `src/landing/sections/Grupo.tsx`. No fim o quadro encolhe até a noite da chegada do Nico, no Progresso.
- [x] Visto em 1440×900, 390×844, 1366×640, 2560×1080 e movimento reduzido. Sem erro no console.
- [x] FPS (produção): 60 na seção inteira; um quadro de 49 ms na primeira entrada dos trios. A parada de uns 400 ms na chegada do papiro já existia (409 ms antes, 381 agora).
- [x] Docs.
- O nome do arco é texto do site: "Arco II, Sorvine". Nico entrou na S072, logo depois do arco: o texto precisa dizer isso.

## 3. Galeria (`/artes`)
Pedido: uma página com artes de "quadro": a do primeiro arco com a **Sonata**, a do segundo com a **Resonance**. Pode ter NPCs e outras artes, à minha escolha.
- [x] Artes do Arco I, Lys, em `~/Documentos/arte-wik/02-arco-1-lys` (Sonata por trás; Mike, Kael, Bhalin, Annatar, Paimon e Ophilia).
- [x] Artes dos Exploradores com o Cria-Trilhas em `~/Documentos/arte-wik/03-os-exploradores` (Weisel, Mia, Eddie, Mathew e T-2).
- [x] Página em `src/artes/` (dados em `content/artes.json`): lâmpada que acende, paralaxe, lupa em `<dialog>`, pano quando o corte de spoiler esconde, tela em branco do Arco III. Link nos menus e no quadro da landing.
- [x] As camadas usam `decoding="sync"`: com `async`, o Chrome às vezes deixava a camada vazia para sempre.
- [x] FPS (60), 1366×640, 2560×1080, movimento reduzido, as três portas e a volta ao mesmo ponto. Link no mapa e na linha do tempo. Docs.

## 4. O Quartel de Serentia por dentro (`/lugares/quartel`)
Escolhido por mim depois do Cria-Trilhas ("pode ser qualquer uma").
- [x] Pátio, quatro cenas (S003 e S014), a grade do portão, lua, fumaça, som, textos, ícone, porta e pino no mapa. Código em `src/lugares/quartel/`, preparo das pinturas em `scripts/lib/quartel.mjs`.
- [x] Grade testada com mouse, dedo e teclado: sobe, para onde foi largada, cai de novo.
- [x] Conferido em 1440×900, 390×844, 1366×640, 2560×1080, movimento reduzido, paredes viradas, cortes 2, 3, 13, 14 e 15 e pelo pino do mapa.
- [x] 60 FPS parado, girando, rolando e na última cena, sem quadro acima de 25 ms. As outras três salas ficaram idênticas.
- [x] Docs.
- Inventado, a confirmar com o usuário: a lista está em `docs/CONTEUDO.md`.

## 5. A Biblioteca de Serentia por dentro (`/lugares/biblioteca`)
Escolhida por mim depois do quartel.
- [x] Salão, três cenas (S005 e S013), a carta das estrelas, som, textos, ícone, porta e pino no mapa. Código em `src/lugares/biblioteca/`, preparo das pinturas em `scripts/lib/biblioteca.mjs`.
- [x] Gesto testado com mouse, dedo e teclado, com Enter a mais e saindo e voltando.
- [x] Conferido em 1440×900, 390×844, 1366×640, 2560×1080, com e sem movimento, paredes viradas, cortes 4, 5, 12 e 13 e pelo pino do mapa.
- [x] 60 FPS parado, girando, rolando e no gesto; no pior caso, um quadro de 33 ms. As outras quatro salas ficaram idênticas.
- [x] Docs.
- Inventado, a confirmar com o usuário: a lista está em `docs/CONTEUDO.md`.

## 6. O Palácio da Alvorada por dentro (`/lugares/palacio`)
- [x] Três cenas (S013, S019 e S021) e o pedestal dos heróis. Testado com mouse, dedo e teclado, nos tamanhos de sempre.
- [x] Correção do usuário: quem venceu o torneio foi a **Silver**, não o Kael. O pedestal é dela.
- [ ] Imagem da Silver: não há crédito. O prompt está pronto em `~/Documentos/pers-wik/30-silver`. Até lá, estátua coberta por um pano.

## 7. Misturas de Melissa por dentro (`/lugares/misturas`)
- [x] Três cenas (S003), a poção e o sapo. Mouse, dedo, teclado e movimento reduzido; 1440×900, 390×844, 820×1180, 1366×640 e 2560×1080; corte 2; pino do mapa.
- [x] 60 FPS parado, rolando, girando e no gesto inteiro, sem quadro acima de 25 ms.
- [ ] O som foi escrito, mas ninguém ouviu ainda.

## 8. Personagens novos
- [x] Elric, Arlena, Arvelt e Tivran no catálogo, com as duas fotos. Tivran foi refeito (a pose saiu torta).

## 9. Torre de Vesirion por dentro (`/lugares/torre`)
- [x] Três cenas (S054 e S055), a porta-violino, a pedra, o escuro e o olho direito. Mouse, dedo e botão, com e sem movimento; 1440×900, 390×844, 1366×640 e 2560×1080; paredes viradas; cortes 53 a 56; pino do mapa.
- [x] 60 FPS parado, rolando, girando e no gesto inteiro, sem quadro acima de 25 ms.
- [ ] O som (arco, corda que solta, escuro) foi escrito, mas ninguém ouviu ainda.
- Inventado, a confirmar com o usuário: a lista está em `docs/CONTEUDO.md`.

## 10. O Rio Fluente por dentro (`/lugares/rio-fluente`)
- [x] Três cenas (S025, S026 e S046) e as quatro velas na água. Mouse, dedo e teclado, com e sem movimento; 1440×900, 390×844, 1366×640 e 2560×1080; paredes viradas; cortes 24, 25, 45 e 47; pino do mapa.
- [x] 60 FPS parado, rolando, girando e soltando as velas, sem quadro acima de 25 ms.
- [x] A pintura da lareira, que o usuário mandou depois, no lugar da parede provisória.
- [ ] O som (rio, fogo, vela na água) foi escrito, mas ninguém ouviu ainda.
- Inventado, a confirmar com o usuário: a lista está em `docs/CONTEUDO.md`.

## 11. Próxima sala
Nenhum outro lugar tem as quatro paredes em `~/Documentos/local-wik`, e não há crédito para gerar. A série para aqui até o usuário gerar mais.

## 12. O relicário (`/relicario`)
Pedido: itens importantes em 3D mais detalhado, no caminho dos jogos The Room, começando pelo orbe. Parar no primeiro objeto.
- [x] Orbe verde modelado e assado no Blender, com os circuitos copiados da imagem da mesa; página, gesto dos anéis, abertura, textos, sons e portas (menu e página da Sonata).
- [x] Mouse, dedo, botões e movimento reduzido; 1440×900, 390×844 e 1366×640; corte 5. 60 FPS parado, de perto, abrindo e aberto. Baixa 9 MB no computador e 5 MB no celular.
- [ ] Ninguém ouviu os sons ainda.
- [x] Orbe aprovado por ele em 26/12/2026 ("Ficou incrível"), com pedido de seguir com os outros.
- [x] Pedra negra, lampião das almas, sinete da rainha e a vitrine. 60 FPS em todas as fases, pior quadro de 33 ms (medido só no computador).
- [x] Ele confirmou em 26/12/2026: "cristal" é a pedra negra e as invenções não contradizem a mesa.
- [x] Luva do doutor Weisel, a pedido do Mestre. Ele disse que é o último objeto.
- [ ] Medir num celular de verdade.

## Combinado com o usuário em 25/12/2026
Saiu e pediu para seguir sem parar, escolhendo sempre o mais recomendado; pode gerar imagem se precisar (o saldo atual não cobre a reserva do OpenRouter). Ele autorizou subir o que for ficando pronto, mesmo com algo quebrado, para ver de fora de casa: a cada passo, build, checagem de apelidos, commit, ramo e `main`.
Ordem: terminar a galeria, validar o Cria-Trilhas, `npm run build` e checagem de apelidos, docs e skills, relato final.

## Dinheiro das imagens
**Acabou.** O usuário pôs o último dólar em 25/12/2026 ("Esse é o ultimo") e o OpenRouter passou a recusar tudo com 402, mesmo com uns US$ 0,73 no extrato: ele reserva mais do que isso por chamada. Tentativa recusada não custa nada, mas não adianta insistir. Imagem nova só se o usuário gerar ou puser crédito.
