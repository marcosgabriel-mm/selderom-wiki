#!/usr/bin/env node
/**
 * Transforma as pinturas de um lugar (vault) numa sala em 3D onde a câmera entra: /lugares/<id>.
 * Uso: node scripts/lugar.mjs <id> [--debug <jpg>]     (--debug: a profundidade medida ao lado de cada pintura)
 *
 * Saída em public/lugares/<id>/:
 *  - cor.webp e parede-1 a 3   as quatro pinturas: de frente, à direita, atrás e à esquerda. Já nascem em nanquim (scripts/gerar.mjs).
 *  - malha.bin e malha-1 a 3   a profundidade de cada uma, medida à mão em LUGARES: o ponto de fuga, as paredes, o chão com a
 *                              escada, o teto e as peças que saltam (o órgão, a balaustrada). Por vértice, 1/z em Uint16.
 *  - luz-0 a 3.webp            (casa com lampiões) o que é chama e o que é claridade de fora, para a noite.
 *  - <quem>.webp              a gente do lugar, dos recortes das páginas de personagem.
 *  - vulto.webp e os objetos da cena (recortes de outras artes do vault), quando o lugar tem.
 *
 * A sala vale para quem olha do ponto de vista do pintor. z = 1 é onde a parede do lado cruza `parede` px a partir do meio.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as biblioteca from './lib/biblioteca.mjs';
import * as misturas from './lib/misturas.mjs';
import { velada } from './lib/velada.mjs';
import * as palacio from './lib/palacio.mjs';
import * as quartel from './lib/quartel.mjs';
import * as rio from './lib/rio.mjs';
import * as torre from './lib/torre.mjs';

const MESA = 'vault/Imagens/Mesa/';
const GERADAS = 'vault/Imagens/Geradas/';
/** a balaustrada, o pilarete com o sol e a mureta que fecham a frente dos dois lados. `x`: onde o pilarete começa; `pe`: onde ele acaba */
const frente = (x, pe) =>
  [(v) => v, (v) => 1536 - v].flatMap((m) => [
    { z: 1.12, fixo: true, borda: 8, pontos: [[236, 830], [x, 830], [x - 60, 945], [236, 945]].map(([a, b]) => [m(a), b]) },
    { z: 1.2, borda: 6, pontos: [[x, 762], [x + 52, 762], [x + 52, pe], [x, pe]].map(([a, b]) => [m(a), b]) },
  ]);

/** Taverna: o olho está a 1,5 m do chão (0,36 no mundo), e a profundidade de cada ponto do chão sai disso */
const T = { fuga: [768, 632], chao: 0.36 };
const noChao = (y) => (T.chao * 920) / (y - T.fuga[1]);
/** o poste e o arco que fecham a frente de cada parede, dos dois lados */
const arco = [(v) => v, (v) => 1536 - v].map((m) => ({ z: 1, fixo: true, borda: 10, pontos: [[-20, -20], [330, -20], [232, 60], [197, 172], [197, 660], [212, 700], [212, 972], [-20, 972]].map(([a, b]) => [m(a), b]) }));
/** o lampião fica reto, na distância do poste; dali ao segundo arco a madeira vai se afastando numa rampa, para nada rasgar quando a câmera entra */
const beira = (pontos, ate = 0.565) => [(v) => v, (v) => 1536 - v].map((m) => ({ z: (x) => 1 / (0.98 + (ate - 0.98) * clamp((m(x) - 265) / 46)), borda: 5, pontos: pontos.map(([a, b]) => [m(a), b]) }));
const BEIRA = beira([[190, 150], [318, 210], [318, 640], [212, 700], [190, 700]]);
/** na parede da janela a escada e o vidro começam logo depois do segundo poste: a rampa cabe nele e termina na distância da parede */
const BEIRA_CURTA = beira([[190, 172], [225, 62], [292, -20], [314, -20], [314, 430], [264, 498], [200, 588], [190, 588]], 0.35);
/** o vão da porta: reto embaixo e redondo em cima */
const VAO = [[663, 744], ...Array.from({ length: 19 }, (_, i) => [768 - 105 * Math.cos((i / 18) * Math.PI), 500 - 104 * Math.sin((i / 18) * Math.PI)]), [873, 744]];
const LUSTRE = [[640, 105, 896, 246]];
const NOS_POSTES = [[205, 345, 262, 432], [1275, 345, 1332, 432]]; // os dois lampiões dos postes
const mesa = (m, z = 1.02) => ({ z, borda: 10, pontos: [[118, 752], [190, 742], [215, 700], [300, 700], [300, 748], [410, 752], [410, 805], [432, 820], [432, 975], [118, 985]].map(([a, b]) => [m(a), b]) });

/** Cria-Trilhas: o casco é uma abóbada redonda (`teto` igual a `parede`), com o ponto de fuga em 620 */
const NAVIO = 620;
const noPiso = (y) => (T.chao * 920) / (y - NAVIO);
/** a mesma peça dos dois lados da pintura; `z` recebe o x do lado esquerdo */
const dois = (z, pontos, borda = 8, extra = {}) => [(v) => v, (v) => 1536 - v].map((m) => ({ z: typeof z === 'function' ? (x, y) => z(m(x), y) : z, borda, ...extra, pontos: pontos.map(([a, b]) => [m(a), b]) }));
/** o que está encostado na parede do lado foge para o fundo junto com ela: `meia` é a distância até o meio, em px a z = 1 */
const encostado = (meia, perto) => (x) => Math.max(perto, meia / (768 - x));
/** o arco de madeira que fecha a frente */
const COSTELA = dois(1, [[-20, -20], [215, -20], [204, 10], [168, 90], [146, 170], [130, 300], [124, 500], [118, 964], [-20, 964]], 8, { fixo: true });
const CORTINA = dois(1.07, [[118, 964], [190, 915], [206, 830], [183, 660], [168, 500], [200, 400], [262, 220], [335, -20], [205, -20], [165, 90], [130, 250], [120, 500]], 7);
/** os lampiões pendem na frente da abóbada: [distância do meio, y, z, meia largura] */
const pendente = ([d, y, z, l]) => dois(z, [[768 - d - l, y - l * 2.6], [768 - d + l, y - l * 2.6], [768 - d + l, y + l * 1.7], [768 - d - l, y + l * 1.7]], 9);
const roda = (cx, cy, r, n = 28) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
/** as runas do painel do teto: a estrela e o ziguezague */
const RUNAS_DO_TETO = [[722, 14, 814, 110], [752, 124, 784, 264]];
const vidrosDe = (lista) => lista.flatMap(([d, y, l, a]) => [[768 - d - l, y - a, 768 - d + l, y + a], [768 + d - l, y - a, 768 + d + l, y + a]]);

/** Quartel: pátio aberto, com o olho a 1,5 m. Até 3,15 o chão é o de verdade; dali em diante o pintor alongou o pátio, e aqui ele encurta */
const PATIO = 585;
const areia = (y) => (y > 690 ? (y - PATIO) / 331 : 0.317 + (y - 690) * 0.001708); // 1/z
const naAreia = (y) => 1 / areia(y);
const CHAO_DO_PATIO = [[1024, naAreia(1024)], [690, naAreia(690)], [PATIO + 1, naAreia(PATIO + 1)]];
/** um plano em pé que foge para o fundo: 1/z em dois pontos [x, y do pé dele] do lado esquerdo */
const fuga = ([x0, y0], [x1, y1]) => (x) => 1 / (areia(y0) + ((areia(y1) - areia(y0)) * (x - x0)) / (x1 - x0));
/** o mesmo, com a distância já dita: [x, z] em dois pontos do lado esquerdo */
const fuga2 = ([x0, z0], [x1, z1]) => (x) => 1 / Math.max(1 / 6, 1 / z0 + ((1 / z1 - 1 / z0) * Math.max(0, x - x0)) / (x1 - x0));
/** água de telhado: o beiral perto e a cumeeira longe */
const agua = (y0, z0, y1, z1) => (_, y) => 1 / (1 / z0 + (1 / z1 - 1 / z0) * clamp((y - y0) / (y1 - y0)));
/** O que está em pé na beira desce até o chão junto com ele: com o pé solto do chão, a dobra entre os dois esticava quando a câmera avança */
const ateOChao = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x) : z, y > PATIO + 40 ? naAreia(y) : Infinity);
/** O pilar pintado na beira fica no fundo, na distância do muro de que sai: perto, ele esticava a parede inteira quando a câmera avança. A roda de pilares passa na frente dele. */
const beiraDePedra = (z) => dois(ateOChao(z), [[-20, -20], [195, -20], [195, 110], [168, 160], [168, 750], [146, 1000], [-20, 1040]], 6, { fixo: true });
const arcada = (cx, l, topo, pe) => [[cx - l, pe], ...Array.from({ length: 13 }, (_, i) => [cx - l * Math.cos((i / 12) * Math.PI), topo + 96 - 96 * Math.sin((i / 12) * Math.PI)]), [cx + l, pe]];

/** Biblioteca: um salão redondo com cúpula de vidro. O olho está a 1,5 m, e o ponto de fuga em 670 */
const SALAO = 670;
const noMarmore = (y) => (T.chao * 920) / (y - SALAO);
/** a estante que foge para o fundo: 1/z em linha reta entre dois pontos [x, z] do lado esquerdo */
const estante = ([x0, z0], [x1, z1]) => (x) => 1 / Math.max(0.1, 1 / z0 + ((1 / z1 - 1 / z0) * (x - x0)) / (x1 - x0));
/** o que está em pé na beira pisa no chão: embaixo dele, a distância é a do mármore */
const pisa = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x, y) : z, y > SALAO + 30 ? noMarmore(y) : Infinity);

/** Palácio: o ponto de fuga em 655, e as naves dos lados fogem para o fundo */
const SALAO_DO_SOL = 655;
const noOuro = (y) => 331 / (y - SALAO_DO_SOL);
/** o que está em pé no salão pisa nele */
const deOuro = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x, y) : z, y > SALAO_DO_SOL + 45 ? noOuro(y) : Infinity);
const mix = (a, b, t) => a + (b - a) * t;
/** a coluna e a estátua da beira, que os pilares da roda tapam quase sempre. O pé está onde pisa, e o alto se encosta na parede: menos degrau atrás dela, menos pintura esticada */
const beiraDoSol = dois(deOuro((x, y) => mix(2.3, 1.72, smooth(560, 700, y))), [[-20, -20], [214, -20], [206, 70], [190, 130], [190, 340], [222, 372], [222, 452], [206, 490], [206, 660], [218, 690], [228, 862], [-20, 862]], 6);
/** as mesas do banquete, a meio caminho entre onde estão e a parede de trás; o que está em cima delas sobe até encostar nela. Inteiras na distância certa, a pintura entre a mesa e a parede esticava */
const banquete = (x, y) => {
  const parede = Math.abs(x - 768) / 1560;
  return 1 / mix(mix(Math.min(0.5, 0.5 - 0.00105 * (x - 380)), parede, 0.6), parede, smooth(20, 130, 736 - 0.065 * (x - 240) - y));
};

/** Misturas de Melissa: o ponto de fuga em 545. As estantes dos lados fogem para o fundo, e os balcões ficam na frente delas */
const LOJA = 545;
const naLoja = (y) => 331 / (y - LOJA);
const deMadeira = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x, y) : z, y > LOJA + 45 ? naLoja(y) : Infinity);
const prateleira = estante([205, 1.12], [432, 1.82]);
/** o balcão: a frente foge junto com ele; o tampo, e o que está em cima, recua até encostar na prateleira */
const balcao = (frente, beira) => (x, y) => (y > beira(x) ? Math.min(frente(x), naLoja(y)) : Math.max(frente(x), Math.min(prateleira(x), 92 / Math.max(1, y - LOJA))));
const PEDRA_DA_LOJA = (z) => dois(deMadeira(z), [[-20, -20], [205, -20], [205, 985], [-20, 1010]], 6, { fixo: true });
const ESTANTES = dois(deMadeira((x) => prateleira(x)), [[205, -20], [434, -20], [434, 700], [205, 960]], 6, { fixo: true });
/** o poste com o vaso, a hera e a lanterna, na ponta de cada estante */
const POSTES_DA_LOJA = dois(1.95, [[425, 60], [500, 60], [500, 640], [436, 640], [436, 330], [405, 300], [405, 140]], 7);
/** a porta da rua: o arco até a folha aberta. O degrau de profundidade cai dentro do céu, que a sala redesenha (ceu.webp) */
const DA_RUA = [[672, 706], [672, 456], [700, 416], [722, 388], [744, 371], [768, 365], [798, 370], [814, 384], [826, 396], [839, 416], [841, 446], [841, 706]];

/** Torre de Vesirion: o ponto de fuga em 691. As estantes são a própria parede do lado, a 1,04 do meio */
const TORRE = 691;
const naTorre = (y) => 331 / (y - TORRE);
const deTorre = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x, y) : z, y > TORRE + 22 ? naTorre(y) : Infinity);
const PEDRA_DA_TORRE = dois(deTorre(1.48), [[-20, -20], [200, -20], [200, 684], [217, 700], [217, 912], [-20, 940]], 6, { fixo: true });
const ESTANTE_DA_TORRE = (fim, topo) => dois(deTorre((x) => 957 / Math.max(150, 768 - x)), [[200, -20], [342, -20], [342, 90], [416, topo], [470, topo + 130], [fim, topo + 200], [fim, 790], [400, 826], [245, 892], [200, 912]], 6, { fixo: true });

/** Rio Fluente: o ponto de fuga em 610. O salão é largo: os lados são postes e mesas, e a parede de verdade fica lá atrás */
const CAIS = 610;
const naLaje = (y) => 331 / (y - CAIS);
const deLaje = (z) => (x, y) => Math.min(typeof z === 'function' ? z(x, y) : z, y > CAIS + 40 ? naLaje(y) : Infinity);
/** o poste de perto e a mão-francesa dele; a mesa redonda com os três bancos */
const POSTE_DO_CAIS = dois(1.55, [[-20, -20], [176, -20], [176, 190], [300, 88], [430, 52], [440, 92], [330, 160], [236, 262], [196, 380], [192, 700], [-20, 700]], 7, { fixo: true });
const MESA_DO_CAIS = dois(deLaje(1.12), [[-20, 660], [50, 650], [60, 640], [190, 622], [192, 692], [300, 700], [338, 722], [338, 764], [398, 774], [400, 948], [292, 1012], [-20, 1040]], 7, { fixo: true });
const LAMPIAO_DO_CAIS = dois(1.6, [[166, 308], [256, 304], [274, 350], [262, 436], [218, 436], [208, 352], [166, 404]], 5);

const LUGARES = {
  'rio-fluente': {
    preparar: rio.preparar,
    fuga: [768, CAIS],
    parede: 2500,
    teto: 1050,
    paredes: [
      {
        arte: 'taverna-rio-fluente-o-balcao.png',
        preparo: ['balcao'],
        fundo: 6,
        chao: [[1024, naLaje(1024)], [668, naLaje(668)]],
        pecas: [
          ...POSTE_DO_CAIS, ...MESA_DO_CAIS, ...LAMPIAO_DO_CAIS,
          ...dois(deLaje(2.96), [[320, 330], [394, 330], [394, 426], [424, 430], [424, 498], [394, 498], [396, 726], [320, 726]], 5),
          { z: 4.75, borda: 10, pontos: [[470, 340], [560, 306], [768, 288], [976, 306], [1068, 340], [1060, 470], [980, 500], [768, 492], [556, 500], [476, 470]] },
          { z: deLaje(4.6), borda: 6, pontos: [[500, 588], [1036, 588], [1032, 664], [900, 684], [636, 684], [506, 664]] },
        ],
      },
      {
        arte: 'taverna-rio-fluente-o-rio.png',
        preparo: ['rio'],
        fundo: 6,
        chao: [[1024, naLaje(1024)], [665, 6]],
        longe: { z: 6, borda: 10, pontos: [[440, 660], [440, 390], [1096, 390], [1096, 660]] },
        pecas: [
          ...POSTE_DO_CAIS, ...MESA_DO_CAIS, ...LAMPIAO_DO_CAIS,
          ...dois(deLaje(2.96), [[320, 330], [394, 330], [396, 726], [320, 726]], 5),
          // o tampo foge até a parede: o que está em cima dele fica junto dela, e a câmera chega perto sem esticar lampião
          { z: deLaje((x, y) => 1 / mix(1 / 5.9, 1 / 4.4, smooth(621, 642, y))), borda: 5, pontos: [[516, 604], [1020, 604], [1020, 690], [516, 690]] },
        ],
      },
      {
        arte: 'taverna-rio-fluente-a-porta.png',
        preparo: ['porta'],
        fundo: 3.5,
        // a rua é outra pintura, lá longe (rua.webp): aqui o vão fica no plano da parede, para o arco não rasgar
        chao: [[1024, naLaje(1024)], [704, naLaje(704)]],
        longe: { z: 3.6, borda: 6, pontos: [[600, 700], [600, 380], [936, 380], [936, 700]] },
        pecas: [
          ...POSTE_DO_CAIS, ...MESA_DO_CAIS,
          ...dois(deLaje((x) => 1 / (1 / 3.15 + ((1 / 3.6 - 1 / 3.15) * (x - 552)) / 90)), [[552, 402], [600, 420], [642, 462], [642, 700], [556, 718]], 5),
          ...dois(deLaje(3.1), [[332, 594], [424, 594], [432, 616], [498, 618], [498, 712], [424, 720], [334, 712]], 5),
        ],
      },
      {
        arte: 'taverna-rio-fluente-a-lareira.png',
        preparo: ['lareira'],
        fundo: 6,
        teto: 1700,
        chao: [[1024, naLaje(1024)], [665, 6]],
        pecas: [
          // o poste e a mesa são os das outras paredes, desenhados um pouco mais para fora; à direita a mão-francesa é mais comprida
          { z: 1.55, borda: 7, fixo: true, pontos: [[-20, -20], [176, -20], [176, 86], [252, 46], [266, 72], [204, 138], [176, 220], [176, 700], [-20, 700]] },
          { z: 1.55, borda: 7, fixo: true, pontos: [[1556, -20], [1130, -20], [1090, 48], [1096, 72], [1200, 142], [1300, 224], [1360, 300], [1360, 700], [1556, 700]] },
          ...dois(1.6, [[160, 268], [240, 268], [258, 326], [250, 398], [206, 398], [192, 330], [176, 372], [160, 372]], 5),
          ...dois(deLaje(1.12), [[-20, 640], [64, 640], [86, 614], [112, 614], [128, 692], [200, 698], [260, 720], [260, 766], [306, 776], [306, 956], [236, 1000], [232, 1020], [-20, 1040]], 7, { fixo: true }),
          { z: deLaje(5.4), borda: 6, pontos: [[262, 300], [286, 300], [566, 506], [586, 500], [608, 512], [610, 668], [568, 668], [262, 424]] },
          { z: 5.6, borda: 6, pontos: [[718, 306], [820, 306], [854, 492], [902, 498], [902, 528], [892, 532], [892, 654], [642, 654], [646, 530], [646, 498], [686, 492]] },
          // a mesa, a cadeira e o lampião ao lado ficam num plano só, com o chão entre os pés delas: seguindo a laje, os pés derretiam
          { z: 5.25, borda: 5, pontos: [[804, 590], [872, 588], [876, 562], [898, 562], [902, 586], [908, 566], [908, 502], [950, 502], [956, 536], [1004, 536], [1004, 688], [902, 688], [826, 680], [804, 612]] },
          { z: deLaje(4.75), borda: 5, pontos: [[1178, 342], [1244, 342], [1242, 684], [1176, 684]] },
        ],
      },
    ],
    gente: ['kael', 'ophilia', 'mike', 'annatar', 'theo', 'paimon', 'corvo'],
  },
  torre: {
    preparar: torre.preparar,
    fuga: [768, TORRE],
    parede: 1100,
    teto: 3200,
    abobada: true,
    paredes: [
      {
        arte: 'torre-de-vesirion-a-porta.png',
        preparo: ['porta'],
        fundo: 7,
        chao: [[1024, naTorre(1024)], [738, naTorre(738)]],
        // a porta é uma parede reta: é nela que as cordas tremem e as folhas abrem
        longe: { z: 6.9, borda: 8, pontos: [[630, 742], [630, 440], [690, 350], [846, 350], [906, 440], [906, 742]] },
        pecas: [
          ...PEDRA_DA_TORRE, ...ESTANTE_DA_TORRE(522, 180),
          ...dois(deTorre((x) => (x < 540 ? 2.67 : 1 / (1 / 2.67 + ((1 / 4.3 - 1 / 2.67) * (x - 540)) / 90))), [[416, 706], [438, 596], [486, 596], [500, 662], [552, 668], [554, 620], [590, 620], [592, 686], [632, 694], [630, 770], [606, 808], [540, 818], [415, 818]], 5),
          { z: 1.5, borda: 6, pontos: [[1026, 716], [1056, 624], [1110, 604], [1172, 620], [1158, 726], [1112, 732], [1110, 846], [1162, 904], [1098, 928], [1026, 908], [1080, 846], [1082, 732]] },
        ],
      },
      {
        arte: 'torre-de-vesirion-o-corredor.png',
        preparo: ['corredor'],
        fundo: 4.2,
        chao: [[1024, naTorre(1024)], [770, 4.19]],
        pecas: [
          ...PEDRA_DA_TORRE, ...ESTANTE_DA_TORRE(522, 180),
          // o corredor: chão, colunas e abóbada fogem até o salão
          { z: (x, y) => Math.min(10, 828 / Math.max(20, Math.abs(x - 768)), y > TORRE + 20 ? naTorre(y) : Infinity, y < TORRE - 60 ? 1642 / (TORRE - y) : Infinity), fixo: true, borda: 5, pontos: [[628, 772], [628, 400], [650, 350], [700, 312], [768, 298], [836, 312], [886, 350], [908, 400], [908, 772]] },
          { z: 2.4, borda: 6, pontos: [[966, 714], [1002, 700], [1002, 640], [1036, 594], [1070, 640], [1070, 700], [1112, 714], [1060, 742], [1052, 780], [1090, 822], [1036, 838], [988, 822], [1022, 780], [1018, 742]] },
        ],
      },
      {
        arte: 'torre-de-vesirion-a-janela.png',
        preparo: ['janela'],
        fundo: 4.8,
        chao: [[1024, naTorre(1024)], [760, 4.79]],
        longe: { z: 4.8, borda: 8, pontos: [[508, 680], [508, 230], [560, 130], [650, 60], [768, 20], [886, 60], [976, 130], [1028, 230], [1028, 680]] },
        pecas: [
          ...dois(deTorre(1.6), [[-20, -20], [248, -20], [240, 60], [240, 676], [260, 700], [264, 886], [-20, 930]], 6, { fixo: true }),
          ...dois(deTorre((x) => 1 / (0.48 - (0.263 * (x - 270)) / 215)), [[240, 266], [330, 312], [410, 346], [426, 400], [428, 536], [460, 540], [464, 662], [488, 676], [488, 764], [264, 860], [240, 860]], 6, { fixo: true }),
          { z: 4.55, fixo: true, borda: 5, pontos: [[480, 680], [1056, 680], [1056, 762], [480, 762]] },
        ],
      },
      {
        arte: 'torre-de-vesirion-os-violinos.png',
        preparo: ['violinos'],
        fundo: 6.5,
        // o fim do chão o pintor alongou: aqui ele encurta
        chao: [[1024, naTorre(1024)], [770, 4.19], [716, 6.2]],
        longe: { z: 6.2, borda: 8, pontos: [[614, 718], [614, 440], [690, 400], [768, 348], [846, 400], [922, 440], [922, 718]] },
        pecas: [
          ...PEDRA_DA_TORRE, ...ESTANTE_DA_TORRE(472, 180),
          ...dois(4.7, [[476, 244], [524, 244], [524, 764], [476, 764]], 5),
          ...dois(deTorre((x) => (x < 350 ? 1.96 : 1 / (1 / 1.96 + ((1 / 3.04 - 1 / 1.96) * (x - 350)) / 125))), [[240, 690], [258, 612], [304, 620], [312, 658], [398, 654], [398, 576], [450, 576], [450, 676], [478, 682], [478, 800], [350, 866], [243, 864]], 5),
          ...dois(5.9, [[560, 518], [606, 518], [610, 718], [558, 718]], 5),
          { z: 4.1, borda: 5, pontos: [[697, 624], [738, 612], [775, 660], [746, 674], [746, 740], [774, 772], [738, 778], [702, 772], [730, 740], [730, 674], [706, 670]] },
          { z: 4.15, borda: 5, pontos: [[780, 698], [848, 698], [848, 772], [780, 772]] },
        ],
      },
    ],
    gente: ['kael', 'mike', 'morgana'],
    depois: torre.pedra,
  },
  misturas: {
    preparar: misturas.preparar,
    fuga: [768, LOJA],
    parede: 760,
    teto: 900,
    abobada: true,
    paredes: [
      {
        arte: 'misturas-de-melissa-a-loja.png',
        preparo: ['frente'],
        fundo: 2.55,
        chao: [[1024, naLoja(1024)], [675, 2.55]],
        pecas: [
          ...PEDRA_DA_LOJA(1.12), ...ESTANTES, ...POSTES_DA_LOJA,
          // o que está em cima do balcão e passa da estante: o destilador e os frascos da ponta
          { z: 2.05, borda: 7, pontos: [[436, 460], [500, 450], [546, 480], [560, 520], [596, 540], [596, 604], [436, 612]] },
          { z: balcao(fuga2([320, 1], [632, 2.02]), (x) => (x < 320 ? 655 : 655 - (58 * (x - 320)) / 312)), fixo: true, borda: 5, pontos: [[205, 614], [300, 604], [560, 592], [636, 590], [638, 704], [320, 962], [205, 968]] },
          { z: deMadeira(1.7), borda: 7, pontos: [[974, 616], [990, 552], [1070, 540], [1090, 503], [1122, 503], [1118, 545], [1146, 556], [1150, 606], [1112, 650], [1112, 772], [972, 772]] },
          { z: deMadeira(1.72), borda: 6, pontos: [[936, 650], [1000, 650], [1000, 754], [936, 754]] },
          { z: deMadeira(1.36), borda: 6, pontos: [[1094, 660], [1150, 612], [1204, 640], [1206, 700], [1250, 710], [1250, 848], [1142, 848], [1140, 815], [1094, 808]] },
        ],
      },
      {
        arte: 'misturas-de-melissa-os-alambiques.png',
        preparo: ['alambiques'],
        fundo: 2.5,
        chao: [[1024, naLoja(1024)], [677, 2.5]],
        // o nicho dos alambiques é uma parede reta: é nela que o vidro corre
        longe: { z: 2.72, borda: 9, pontos: [[528, 586], [528, 500], [545, 420], [590, 345], [660, 290], [768, 268], [876, 290], [946, 345], [991, 420], [1008, 500], [1008, 586]] },
        pecas: [
          ...PEDRA_DA_LOJA(1.12), ...ESTANTES, ...POSTES_DA_LOJA,
          ...dois(balcao(fuga2([290, 1], [478, 1.68]), (x) => (x < 290 ? 632 : 632 - (34 * (x - 290)) / 188)), [[205, 612], [300, 604], [484, 588], [484, 740], [290, 962], [205, 968]], 5, { fixo: true }),
          { z: 2.42, borda: 5, pontos: [[520, 586], [712, 586], [712, 604], [826, 604], [826, 586], [1016, 586], [1016, 676], [520, 676]] },
        ],
      },
      {
        arte: 'misturas-de-melissa-a-porta.png',
        preparo: ['porta'],
        fundo: 1.87,
        chao: [[1024, naLoja(1024)], [722, 1.87]],
        pecas: [
          ...PEDRA_DA_LOJA(1.4),
          // as duas vitrines são redondas: o meio delas vem para a sala
          ...dois(deMadeira((x) => 1.87 - 0.36 * Math.sqrt(clamp(1 - ((x - 396) / 180) ** 2))), [[218, 160], [300, 148], [470, 158], [552, 200], [552, 590], [576, 610], [562, 736], [398, 772], [220, 768]], 7),
          // a rua: calçada, casas e, no fim, a casa alta
          { z: (x, y) => Math.min(7.2, 187 / Math.max(20, Math.abs(x - 768)), y > LOJA + 20 ? naLoja(y) : Infinity), fixo: true, borda: 5, pontos: DA_RUA },
          { z: 1.85, borda: 4, pontos: [[732, 316], [804, 316], [806, 396], [730, 396]] },
          { z: (x, y) => Math.min(1.9 - (0.26 * (x - 842)) / 76, y > LOJA + 60 ? naLoja(y) : Infinity), fixo: true, borda: 4, pontos: [[842, 722], [842, 408], [866, 352], [902, 324], [918, 330], [918, 746]] },
        ],
      },
      {
        arte: 'misturas-de-melissa-as-gavetas.png',
        preparo: ['gavetas'],
        fundo: 1.78,
        chao: [[1024, naLoja(1024)], [786, 1.373]],
        longe: { z: 1.9, borda: 7, pontos: [[624, 520], [624, 330], [660, 268], [768, 240], [876, 268], [912, 330], [912, 520]] },
        pecas: [
          ...PEDRA_DA_LOJA(1.4),
          { z: deMadeira(1.42), fixo: true, borda: 4, pontos: [[207, 612], [1329, 612], [1329, 779], [207, 779]] },
          { z: deMadeira(1.373), fixo: true, borda: 4, pontos: [[346, 610], [1192, 610], [1192, 788], [346, 788]] },
        ],
      },
    ],
    gente: ['melissa', 'melissa:figura', 'kael', 'mike', 'elise'],
    recortes: [
      { id: 'sapo', arte: 'sapo-de-costas-e-o-lampiao.png', caixa: [50, 450, 420, 420], altura: 380 },
      { id: 'pulo', arte: 'sapo-de-costas-e-o-lampiao.png', caixa: [570, 90, 380, 800], altura: 720 },
      { id: 'lampiao', arte: 'sapo-de-costas-e-o-lampiao.png', caixa: [1090, 90, 370, 790], altura: 640 },
    ],
  },
  palacio: {
    preparar: palacio.preparar,
    fuga: [768, SALAO_DO_SOL],
    parede: 1560,
    teto: 2000,
    abobada: true,
    paredes: [
      {
        arte: 'palacio-da-alvorada-o-trono.png',
        preparo: ['trono'],
        fundo: 5.6,
        chao: [[1024, noOuro(1024)], [733, noOuro(733)], [666, 4.95]],
        pecas: [
          { z: 4.75, borda: 6, pontos: [[620, 668], [620, 530], [690, 470], [768, 402], [846, 470], [916, 530], [916, 668]] },
          ...dois(3.9, [[400, 482], [424, 488], [430, 506], [438, 488], [450, 492], [446, 520], [442, 545], [438, 565], [442, 590], [443, 622], [440, 636], [448, 652], [444, 700], [378, 700], [380, 636], [384, 600], [382, 560], [391, 530], [385, 502], [390, 488]], 4),
          ...dois(deOuro(banquete), [[226, 600], [628, 600], [630, 736], [395, 824], [246, 824]], 5),
          ...beiraDoSol,
        ],
      },
      {
        arte: 'palacio-da-alvorada-a-varanda.png',
        preparo: ['varanda'],
        fundo: 4.3,
        chao: [[1024, noOuro(1024)], [776, noOuro(776)], [716, 4.3]],
        pecas: [
          // o céu e a cidade não estão nesta malha: a parede tem três vãos, e o que se vê por eles é fora.webp (scripts/lib/palacio.mjs)
          ...beiraDoSol,
        ],
      },
      {
        arte: 'palacio-da-alvorada-a-porta.png',
        preparo: ['porta'],
        fundo: 2.75,
        chao: [[1024, noOuro(1024)], [776, 2.75]],
        pecas: [
          // o corredor: chão, colunas e abóbada fogem até o jardim
          { z: (x, y) => Math.min(8, 591 / Math.max(20, Math.abs(x - 768)), y > SALAO_DO_SOL + 20 ? noOuro(y) : Infinity, y < SALAO_DO_SOL - 60 ? 1085 / (SALAO_DO_SOL - y) : Infinity), fixo: true, borda: 5, pontos: [[602, 752], [602, 352], [650, 322], [768, 304], [886, 322], [934, 352], [934, 752]] },
          // o chão entre as folhas segue liso até o corredor, sem o arredondado do rodapé: é nele que a sombra de quem chega se deita
          { z: (_, y) => noOuro(y), fixo: true, borda: 5, pontos: [[604, 744], [932, 744], [1040, 784], [1190, 860], [1190, 1040], [346, 1040], [346, 860], [496, 784]] },
          // as folhas abertas da porta
          ...dois((x) => 1 / Math.max(0.281, 0.368 - 0.000713 * (x - 480)), [[464, 778], [464, 204], [492, 204], [552, 244], [603, 350], [603, 750], [490, 778]], 5, { fixo: true }),
          ...dois(deOuro(2.42), [[240, 362], [262, 354], [284, 360], [289, 384], [300, 372], [312, 360], [330, 372], [345, 414], [338, 436], [322, 446], [316, 480], [302, 486], [314, 545], [310, 600], [314, 645], [320, 668], [332, 676], [328, 700], [328, 794], [341, 808], [341, 834], [276, 850], [204, 850], [202, 672], [206, 655], [212, 600], [224, 530], [236, 470], [230, 440], [232, 380]], 5),
          ...dois(deOuro(1.72), [[-20, -20], [214, -20], [206, 70], [186, 130], [186, 660], [198, 690], [206, 860], [-20, 862]], 8),
        ],
      },
      {
        arte: 'palacio-da-alvorada-os-herois.png',
        preparo: ['herois'],
        fundo: 5.1,
        chao: [[1024, noOuro(1024)], [724, 4.6], [694, 4.95]],
        pecas: [
          { z: 4.8, borda: 6, pontos: [[648, 722], [654, 424], [700, 440], [768, 378], [836, 440], [882, 424], [888, 722]] },
          { z: 5.35, fixo: true, borda: 5, pontos: [[712, 694], [712, 540], [736, 504], [768, 484], [800, 504], [824, 540], [824, 694]] },
          { z: 5.05, fixo: true, borda: 4, pontos: [[732, 696], [732, 638], [804, 638], [804, 696]] },
          // os heróis, em duas filas que correm até o nicho
          ...dois(deOuro((x) => Math.max(1.6, 1 / Math.max(0.217, 0.571 - 0.000805 * (x - 200)))), [[-20, -20], [206, -20], [230, 70], [430, 140], [560, 236], [640, 330], [654, 480], [654, 724], [500, 772], [310, 838], [196, 850], [-20, 862]], 9, { fixo: true }),
        ],
      },
    ],
    gente: ['mike', 'ophilia', 'paimon', 'kael'],
    herois: ['mike', 'kael', 'bhalin', 'annatar', 'paimon', 'ophilia', 'morgana', 'corvo', 'zadrak', 'nico'],
    veladas: ['silver'],
  },
  biblioteca: {
    preparar: biblioteca.preparar,
    fuga: [768, SALAO],
    parede: 2400,
    teto: 2400,
    abobada: true,
    paredes: [
      {
        arte: 'biblioteca-de-serentia-a-torre.png',
        preparo: ['torre'],
        fundo: 5.1,
        chao: [[1024, noMarmore(1024)], [787, noMarmore(787)], [674, 3.75]],
        pecas: [
          // a torre é redonda: o meio dela é o que está mais perto
          { z: (x) => 4.6 - 0.75 * Math.sqrt(clamp(1 - ((x - 768) / 194) ** 2)), borda: 8, pontos: [[577, 668], [577, 606], [600, 590], [600, 335], [582, 300], [594, 170], [646, 138], [650, 70], [768, 4], [886, 70], [890, 138], [942, 170], [954, 300], [936, 335], [936, 590], [960, 606], [960, 668]] },
          ...dois(1.84, [[338, 600], [365, 566], [405, 574], [421, 640], [416, 728], [437, 745], [437, 852], [298, 852], [298, 735], [320, 720], [338, 640]], 7),
          ...dois(pisa((x) => 1.02 + 0.28 * clamp(x / 345)), [[-20, 740], [30, 738], [84, 668], [168, 684], [240, 768], [310, 775], [345, 800], [345, 932], [300, 978], [150, 1004], [-20, 1004]], 8),
        ],
      },
      {
        arte: 'biblioteca-de-serentia-as-estrelas.png',
        preparo: ['estrelas'],
        fundo: 4.3,
        chao: [[1024, noMarmore(1024)], [765, noMarmore(765)], [735, 3.9]],
        // a carta é uma parede reta: é nela que se desenha
        longe: { z: 3.9, borda: 10, pontos: [[480, 700], [480, 300], [540, 222], [768, 196], [996, 222], [1056, 300], [1056, 700]] },
        pecas: [
          { z: 3.5, borda: 6, pontos: [[522, 702], [560, 662], [716, 654], [722, 598], [745, 562], [768, 552], [791, 562], [814, 598], [820, 654], [976, 662], [1014, 702], [1014, 766], [522, 766]] },
          // o lampião de baixo pende rente à estante e vem com ela: entre os dois só cabem dois pixels, e o que estica tem de ser parede lisa
          ...dois(pisa(estante([268, 1.16], [490, 2.6])), [[185, 168], [245, 170], [268, 200], [412, 300], [478, 402], [500, 412], [514, 424], [514, 588], [496, 598], [496, 808], [268, 960], [185, 960]], 7, { fixo: true }),
        ],
      },
      {
        arte: 'biblioteca-de-serentia-a-porta.png',
        preparo: ['porta'],
        fundo: 4.24,
        chao: [[1024, noMarmore(1024)], [748, noMarmore(748)]],
        longe: { z: 4.9, borda: 5, pontos: [[722, 326], [816, 326], [816, 746], [722, 746]] },
        pecas: [
          ...dois(3.1, [[256, 652], [300, 690], [480, 690], [494, 652], [532, 690], [532, 770], [320, 794], [256, 720]], 7),
          ...dois(pisa((x) => 1.02 + 0.12 * clamp(x / 225)), [[-20, 740], [40, 726], [170, 722], [228, 772], [228, 960], [130, 1000], [-20, 1000]], 8),
          ...dois(1.2, [[230, 724], [284, 730], [284, 945], [222, 945], [222, 780]], 6),
        ],
      },
      {
        arte: 'biblioteca-de-serentia-o-balcao.png',
        preparo: ['balcao'],
        fundo: 4.9,
        chao: [[1024, noMarmore(1024)], [785, noMarmore(785)], [682, 3.42]],
        pecas: [
          { z: 4.3, fixo: true, borda: 6, pontos: [[552, 362], [700, 356], [768, 312], [836, 356], [985, 362], [985, 600], [552, 600]] },
          { z: 3.85, borda: 5, pontos: [[727, 516], [768, 498], [811, 516], [812, 590], [726, 590]] },
          // o balcão, com o que há em cima dele: quem atende fica entre ele e a cadeira
          { z: 3.45, fixo: true, borda: 4, pontos: [[495, 580], [534, 562], [538, 530], [602, 528], [622, 574], [634, 570], [632, 522], [672, 522], [674, 570], [684, 552], [720, 552], [724, 574], [746, 574], [750, 558], [836, 558], [842, 574], [856, 540], [878, 542], [884, 560], [900, 546], [934, 546], [934, 500], [908, 480], [908, 516], [848, 516], [862, 490], [890, 464], [930, 470], [946, 500], [944, 560], [958, 530], [1014, 532], [1024, 562], [1042, 582], [1042, 684], [495, 684]] },
        ],
      },
    ],
    gente: ['wilhen', 'wilhen:figura', 'mike'],
  },
  quartel: {
    preparar: quartel.preparar,
    fuga: [768, PATIO],
    // a céu aberto: nem parede nem teto fecham sozinhos, tudo é peça
    parede: 9000,
    teto: 9000,
    paredes: [
      {
        arte: 'quartel-de-lys-o-patio.png',
        preparo: ['patio', 25],
        fundo: 7,
        chao: CHAO_DO_PATIO,
        longe: { z: 5.9, borda: 6, pontos: [[708, 440], [832, 440], [832, 588], [708, 588]] },
        pecas: [
          ...beiraDePedra(fuga([225, 668], [480, 625])),
          // a muralha da cidade e a torre
          { z: 6.4, borda: 6, pontos: [[290, 90], [380, 90], [380, 236], [700, 172], [1016, 166], [1370, 194], [1370, 300], [240, 300], [290, 230]] },
          // o alojamento: a parede, o telhado e o frontão
          { z: 4.85, fixo: true, borda: 6, pontos: [[470, 350], [1066, 350], [1066, 622], [832, 622], [832, 438], [708, 438], [708, 622], [470, 622]] },
          { z: agua(362, 4.7, 257, 5.5), fixo: true, borda: 6, pontos: [[376, 248], [1160, 248], [1200, 364], [336, 364]] },
          { z: 4.6, borda: 6, pontos: [[768, 268], [894, 355], [862, 372], [862, 436], [674, 436], [674, 372], [642, 355]] },
          ...dois(4.5, [[626, 385], [664, 385], [664, 612], [626, 612]], 5),
          // os muros dos lados
          ...dois(fuga([225, 668], [480, 625]), [[150, 200], [196, 222], [262, 224], [266, 276], [312, 304], [371, 304], [374, 350], [398, 363], [438, 363], [441, 384], [455, 392], [455, 400], [484, 400], [484, 626], [225, 670], [150, 684]], 6, { fixo: true }),
          // os bonecos ficam no muro e no chão, sem peça própria: soltos, deixavam rastro na parede de trás
          ...dois(ateOChao(2.9), [[104, 470], [196, 490], [216, 620], [262, 872], [150, 940], [96, 640]], 7),
        ],
      },
      {
        arte: 'quartel-de-lys-os-alvos.png',
        preparo: ['alvos', -13],
        fundo: 7,
        chao: CHAO_DO_PATIO,
        pecas: [
          ...beiraDePedra(fuga([403, 684], [594, 630])),
          { z: 6, borda: 6, pontos: [[165, 178], [1371, 178], [1371, 326], [165, 326]] },
          { z: 5.25, fixo: true, borda: 6, pontos: [[590, 390], [946, 390], [946, 616], [590, 616]] },
          { z: agua(402, 5, 324, 5.9), fixo: true, borda: 6, pontos: [[330, 323], [1206, 323], [1100, 404], [436, 404]] },
          { z: 5, borda: 5, pontos: [[460, 402], [1076, 402], [1076, 432], [460, 432]] },
          ...dois(fuga([403, 684], [594, 630]), [[150, 205], [180, 222], [350, 326], [607, 497], [607, 636], [403, 688], [150, 740]], 6, { fixo: true }),
          ...dois(ateOChao(2.1), [[222, 620], [240, 600], [300, 600], [306, 670], [312, 740], [300, 826], [240, 826]], 7),
          ...dois(ateOChao(2), [[96, 470], [180, 470], [212, 600], [264, 846], [150, 905], [96, 620]], 7),
        ],
      },
      {
        arte: 'quartel-de-lys-o-portao.png',
        preparo: ['portao', -25],
        fundo: 7,
        chao: CHAO_DO_PATIO,
        pecas: [
          ...beiraDePedra(3.5),
          { z: 3.6, fixo: true, borda: 6, pontos: [[150, 160], [262, 160], [262, 134], [322, 134], [322, 160], [488, 160], [488, 44], [1048, 44], [1048, 160], [1214, 160], [1214, 134], [1274, 134], [1274, 160], [1386, 160], [1386, 674], [150, 674]] },
          ...dois(3.4, [[486, 44], [586, 44], [586, 200], [566, 672], [500, 672]], 6),
          // o que se vê pelo vão: a rua entre as casas, subindo até o templo. Menor que o arco, para a dobra cair no céu e não na pedra
          { z: (x, y) => 1 / Math.max(0.138, y > PATIO ? areia(y) : 0, 0.138 + 0.072 * clamp((Math.abs(x - 768) - 23) / 120)), fixo: true, borda: 5, pontos: [[628, 662], ...Array.from({ length: 25 }, (_, i) => [768 - 137 * Math.cos((i / 24) * Math.PI), 367 - 109 * Math.sin((i / 24) * Math.PI)]), [908, 662]] },
          // as folhas da porta, abertas para dentro
          ...dois((x) => 3.3 + 0.28 * clamp((x - 541) / 74), [[540, 320], [616, 362], [616, 660], [540, 676]], 5),
          ...dois(3.15, [[316, 500], [415, 446], [514, 500], [496, 676], [342, 676]], 6),
          ...dois(3.2, [[165, 470], [215, 484], [290, 410], [326, 410], [326, 600], [264, 680], [165, 676]], 7),
        ],
      },
      {
        arte: 'quartel-de-lys-a-forja.png',
        preparo: ['forja', 25],
        fundo: 7,
        chao: CHAO_DO_PATIO,
        pecas: [
          ...beiraDePedra(3.25),
          { z: 6.4, borda: 6, pontos: [[290, 90], [380, 90], [380, 236], [700, 172], [1016, 166], [1370, 194], [1370, 300], [240, 300], [290, 230]] },
          { z: 3.35, fixo: true, borda: 6, pontos: [[150, 270], [240, 240], [240, 340], [1300, 340], [1300, 240], [1386, 270], [1386, 684], [150, 684]] },
          { z: agua(346, 3.2, 268, 4), fixo: true, borda: 6, pontos: [[240, 266], [1300, 266], [1340, 346], [198, 346]] },
          ...[[319, 84], [540, 86], [768, 94], [996, 86], [1218, 84]].map(([cx, l]) => ({ z: (_, y) => 1 / Math.max(1 / 4.1, y > 640 ? areia(y) : 0), fixo: true, borda: 6, pontos: arcada(cx, l, 396, 684) })),
          // o poço, redondo
          { z: (x) => 2.62 - 0.32 * Math.sqrt(clamp(1 - ((x - 768) / 92) ** 2)), borda: 6, pontos: [[678, 628], [858, 628], [858, 700], [912, 716], [860, 732], [676, 732], [626, 716], [678, 700]] },
          { z: 2.5, borda: 6, pontos: [[768, 448], [870, 516], [838, 526], [838, 632], [820, 632], [820, 530], [716, 530], [716, 632], [698, 632], [698, 526], [666, 516]] },
        ],
      },
    ],
    gente: ['kael', 'mike', 'mariah', 'elise', 'theo:figura', 'theo', 'weisel', 'mathew', 't-2'],
  },
  'cria-trilhas': {
    fuga: [768, NAVIO],
    parede: 950,
    teto: 950,
    abobada: true,
    paredes: [
      {
        arte: 'cria-trilhas-a-janela.png',
        fundo: 4.3,
        chao: [[1024, noPiso(1024)], [800, noPiso(800)], [697, 4.3]],
        pecas: [
          // as camas, uma atrás da outra, e a cortina de cada uma
          ...dois(3.6, [[545, 650], [650, 650], [650, 714], [545, 714]]),
          ...dois(3.1, [[506, 520], [600, 545], [600, 700], [506, 700]]),
          ...dois(2.76, [[466, 634], [614, 634], [614, 746], [466, 746]]),
          ...dois(2.35, [[394, 478], [470, 478], [470, 772], [394, 772]]),
          ...dois(1.98, [[300, 455], [400, 480], [400, 640], [300, 640]]),
          ...dois(1.87, [[300, 636], [553, 676], [553, 802], [300, 802]]),
          ...dois(1.6, [[186, 372], [306, 395], [306, 700], [332, 704], [330, 836], [186, 836]]),
          ...pendente([358, 343, 1.62, 32]), ...pendente([213, 461, 2.75, 19]),
          ...CORTINA, ...COSTELA,
        ],
        fogos: vidrosDe([[358, 343, 24, 34], [213, 461, 13, 22], [148, 505, 9, 15]]),
        ceu: [[768.3, 546.7, 101, 1024]],
        runas: RUNAS_DO_TETO,
        raios: [[690, 697], [846, 697], [930, 1024], [606, 1024]],
      },
      {
        arte: 'cria-trilhas-a-maca.png',
        fundo: 3,
        chao: [[1024, noPiso(1024)], [800, noPiso(800)], [742, 2.75]],
        pecas: [
          ...dois(2.75, [[462, 512], [516, 512], [516, 745], [462, 745]]),
          ...dois(2.25, [[392, 480], [460, 486], [454, 770], [394, 770]]),
          ...dois(encostado(815, 1.5), [[196, 372], [300, 405], [392, 500], [398, 680], [398, 772], [262, 840], [196, 834]]),
          // a maca é um corpo só: reta, para o vidro não entortar
          { z: 2.58, fixo: true, borda: 7, pontos: [[508, 590], [560, 556], [738, 556], [738, 530], [798, 530], [798, 556], [976, 556], [1028, 590], [1028, 746], [508, 746]] },
          { z: 2.33, borda: 6, pontos: [[1002, 636], [1086, 636], [1086, 764], [1002, 764]] },
          ...pendente([380, 340, 1.62, 32]), ...pendente([223, 472, 2.5, 19]),
          ...dois(1.07, [[133, 392], [192, 396], [192, 640], [208, 830], [192, 900], [135, 942]], 7), ...COSTELA,
        ],
        fogos: vidrosDe([[380, 340, 25, 36], [223, 472, 14, 22]]),
        runas: RUNAS_DO_TETO,
        tubo: [[584, 584], [600, 578], [938, 578], [954, 592], [956, 650], [930, 662], [606, 662], [582, 650]],
      },
      {
        arte: 'cria-trilhas-o-corredor.png',
        fundo: 1.93,
        chao: [[1024, noPiso(1024)], [797, 1.9]],
        pecas: [
          // o corredor: parede, chão e teto dele correm até o convés
          {
            z: (x, y) => 1 / Math.max(1 / 5.2, Math.abs(x - 768) / 292, y > NAVIO ? (y - NAVIO) / 331 : (NAVIO - y) / 480),
            fixo: true, borda: 6, pontos: [[642, 784], [642, 470], [672, 425], [716, 398], [768, 388], [820, 398], [864, 425], [894, 470], [894, 784]],
          },
          ...dois((x) => 1.84 + 0.23 * clamp((x - 557) / 83), [[555, 396], [600, 410], [641, 470], [641, 784], [555, 802]], 5),
          ...dois(1.45, [[138, 668], [330, 668], [366, 728], [386, 832], [240, 862], [138, 854]]),
          ...pendente([358, 343, 1.62, 32]), ...COSTELA,
        ],
        fogos: [...vidrosDe([[358, 343, 24, 34]]), [752, 425, 784, 468], [754, 482, 782, 512], [757, 524, 779, 552], ...vidrosDe([[114, 535, 9, 14], [95, 556, 8, 12], [82, 570, 14, 14]])],
        ceu: [[768, 616, 74, 684], [611, 548, 22, 1024], [927, 548, 22, 1024]],
        runas: RUNAS_DO_TETO,
        raios: [[720, 697], [816, 697], [880, 1024], [656, 1024]],
      },
      {
        arte: 'cria-trilhas-a-roda.png',
        fundo: 3.62,
        chao: [[1024, noPiso(1024)], [800, noPiso(800)], [712, 3.6]],
        pecas: [
          ...dois(3.35, [[558, 570], [612, 570], [636, 640], [636, 716], [558, 716]]),
          ...dois(encostado(700, 1.47), [[190, 595], [290, 580], [410, 566], [520, 590], [560, 645], [562, 724], [275, 850], [190, 842]]),
          // a roda gira dentro da pintura: precisa de uma parede reta
          { z: 3.55, fixo: true, borda: 8, pontos: roda(768, 540, 170) },
          { z: 3.55, fixo: true, borda: 6, pontos: [[622, 676], [914, 676], [914, 716], [622, 716]] },
          ...pendente([358, 343, 1.62, 32]), ...pendente([213, 461, 2.75, 19]),
          ...CORTINA, ...COSTELA,
        ],
        fogos: [...vidrosDe([[358, 343, 24, 34], [213, 461, 13, 22]]), [386, 568, 409, 632], [1132, 568, 1155, 632]],
        runas: RUNAS_DO_TETO,
        anel: [768.8, 540, 84, 114],
      },
    ],
    gente: ['eddie', 'mathew', 't-2', 'mia', 'ophilia', 'weisel', 'mike', 'kael'],
  },
  taverna: {
    fuga: T.fuga,
    parede: 1334,
    teto: 1250,
    paredes: [
      {
        arte: 'taverna-do-sol-nascente-a-janela.png',
        fundo: 4.1,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [712, 4.14]],
        pecas: [
          // a escada sobe para o fundo; o corrimão da direita é o que está mais perto
          { z: (x, y) => 1.9 + 1.2 * clamp((808 - y) / 380), borda: 12, pontos: [[190, 598], [380, 345], [505, 345], [505, 430], [430, 575], [430, 808], [190, 808]] },
          // o balcão faz a curva: a ponta de lá está longe
          { z: (x) => 1.85 + 0.95 * clamp((1100 - x) / 165) ** 1.6, borda: 8, pontos: [[930, 655], [1345, 655], [1345, 816], [1000, 812], [985, 772], [944, 700]] },
          // a galeria
          { z: 3.5, borda: 10, pontos: [[500, 362], [1062, 362], [1062, 455], [500, 455]] },
          ...BEIRA_CURTA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        fogos: [...LUSTRE, ...NOS_POSTES, [1018, 555, 1042, 592], [1046, 512, 1077, 558], [1106, 486, 1141, 538], [1224, 465, 1260, 525]],
        vidros: [[680, 457, 858, 668], [710, 282, 827, 372], [478, 545, 502, 652], [556, 555, 596, 655], [940, 553, 981, 655], [308, 185, 385, 342], [1150, 185, 1228, 292]],
        raios: [[600, 712], [900, 712], [1110, 1024], [440, 1024]],
      },
      {
        arte: 'taverna-do-sol-nascente-o-balcao.png',
        fundo: 2.75,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [790, 2.1]],
        longe: { z: 3.7, borda: 12, pontos: [[655, 668], [655, 560], [690, 500], [768, 468], [846, 500], [880, 560], [880, 668]] },
        pecas: [
          { z: 2.08, fixo: true, borda: 8, pontos: [[190, 672], [1345, 672], [1345, 800], [190, 800]] },
          { z: 2.35, borda: 10, pontos: [[190, 362], [1345, 362], [1345, 455], [190, 455]] },
          ...BEIRA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        fogos: [...LUSTRE, [326, 495, 366, 552], [555, 494, 596, 552], [748, 482, 788, 540], [941, 494, 981, 552], [1170, 494, 1210, 552], [745, 592, 800, 652]],
        vidros: [[333, 248, 407, 358], [460, 248, 533, 358], [708, 262, 828, 362], [1003, 248, 1077, 358], [1132, 248, 1206, 358]],
      },
      {
        arte: 'taverna-do-sol-nascente-a-porta.png',
        fundo: 2.49,
        chao: [[1024, noChao(1024)], [765, 2.49]],
        longe: { z: 4.6, borda: 10, pontos: VAO },
        pecas: [
          { z: 2.25, borda: 8, pontos: [[552, 385], [660, 470], [660, 748], [552, 768]] },
          { z: 2.25, borda: 8, pontos: [[984, 385], [876, 470], [876, 748], [984, 768]] },
          // o lampião da entrada fica no plano da porta, e não na rua
          { z: 2.49, borda: 6, pontos: [[736, 372], [800, 372], [800, 442], [768, 456], [736, 442]] },
          ...BEIRA, ...arco, mesa((v) => v), mesa((v) => 1540 - v),
        ],
        // o sol já nasce na janela da frente: aqui ele some e fica só a claridade da rua
        apagar: [[755, 563, 15]],
        fogos: [...LUSTRE, [752, 384, 784, 430]],
        vidros: [[382, 318, 478, 446], [1060, 318, 1155, 446]],
        rua: VAO,
        // o lampião da entrada fica na frente do céu
        tapa: [[752, 374], [784, 374], [789, 386], [783, 424], [777, 432], [768, 444], [759, 432], [753, 424], [747, 386]],
        raios: [[640, 744], [896, 744], [1130, 1024], [420, 1024]],
      },
      {
        arte: 'taverna-do-sol-nascente-a-lareira.png',
        fundo: 3,
        chao: [[1024, noChao(1024)], [808, noChao(808)], [742, 3.01]],
        pecas: [
          { z: 2.75, borda: 12, pontos: [[690, 440], [846, 440], [905, 605], [632, 605]] },
          { z: 2.5, borda: 8, pontos: [[614, 602], [922, 602], [900, 660], [916, 766], [622, 766], [638, 660]] },
          { z: 2.6, borda: 10, pontos: [[300, 340], [1236, 340], [1236, 440], [300, 440]] },
          // o palco, a mesa e o banco
          { z: 2.12, borda: 8, pontos: [[946, 735], [985, 710], [1240, 710], [1240, 795], [946, 780]] },
          { z: 1.85, borda: 10, pontos: [[362, 680], [600, 680], [600, 812], [362, 822]] },
          { z: 1.95, borda: 10, pontos: [[205, 592], [408, 592], [408, 700], [362, 812], [205, 812]] },
          { z: 1.08, borda: 10, pontos: [[1092, 728], [1345, 710], [1345, 945], [1092, 918]] },
          ...BEIRA, ...arco,
        ],
        fogos: [...LUSTRE, ...NOS_POSTES, [712, 676, 828, 748], [640, 550, 702, 604], [826, 550, 900, 604]],
        vidros: [[478, 525, 542, 654], [974, 526, 1018, 654]],
      },
    ],
    // quem aparece: o recorte da página do personagem, no tamanho em que a sala o mostra
    gente: ['mike', 'kael', 'bhalin', 'annatar', 'paimon', 'rycard', 'luca', 'weisel', 'lucien'],
  },
  igreja: {
    /** medidas em pixels das pinturas (1536×1024). Todas têm a mesma moldura e o mesmo horizonte */
    fuga: [768, 700],
    /** até onde a parede do lado chega em z = 1 (px a partir do meio) e altura do teto */
    parede: 506,
    teto: 1250,
    /** na ordem de quem vira para a direita. fundo: z da parede do fundo; chao: [y, z] de perto para longe, com a escada no meio */
    paredes: [
      {
        arte: 'igreja-de-solis-o-orgao.png',
        fundo: 2.7,
        chao: [[1024, 0.852], [945, 1.126], [858, 1.3], [822, 1.75], [797, 2.2]],
        pecas: [
          // o órgão, pendurado no meio da nave
          { z: 1.95, borda: 12, pontos: [[768, 190], [800, 262], [850, 300], [905, 350], [922, 400], [922, 545], [880, 612], [845, 590], [820, 520], [768, 545], [716, 520], [691, 590], [656, 612], [614, 545], [614, 400], [631, 350], [686, 300], [736, 262]] },
          { z: 2.25, borda: 10, pontos: [[768, 640], [845, 690], [895, 740], [895, 822], [641, 822], [641, 740], [691, 690]] },
          ...frente(488, 880),
        ],
      },
      {
        arte: 'igreja-de-solis-o-vitral.png',
        fundo: 2.2,
        chao: [[1024, 0.852], [942, 1.126], [873, 1.32], [850, 1.8], [822, 2.1]],
        // o vidro fica de pé, num plano só: é nele que a chapa encosta
        longe: { z: 2.2, borda: 16, pontos: [[590, 836], [590, 380], [625, 300], [690, 225], [768, 170], [846, 225], [911, 300], [946, 380], [946, 836]] },
        pecas: frente(552, 905),
      },
      {
        arte: 'igreja-de-solis-a-porta.png',
        fundo: 1.95,
        chao: [[1024, 0.852], [945, 1.126], [880, 1.85]],
        // a cidade fica longe: é o que mais anda quando a cabeça se mexe
        longe: { z: 3.1, borda: 14, pontos: [[676, 436], [860, 436], [860, 868], [676, 868]] },
        pecas: [
          { z: 1.6, borda: 10, pontos: [[610, 432], [678, 458], [678, 880], [610, 880]] },
          { z: 1.6, borda: 10, pontos: [[926, 432], [858, 458], [858, 880], [926, 880]] },
          ...frente(490, 925),
        ],
      },
      {
        arte: 'igreja-de-solis-a-capela.png',
        fundo: 2.9,
        chao: [[1024, 0.852], [940, 1.126], [858, 1.3], [772, 2.2], [738, 2.6]],
        pecas: [
          { z: 1.12, fixo: true, borda: 8, pontos: [[236, 806], [530, 806], [530, 786], [588, 786], [588, 812], [684, 812], [684, 942], [236, 942]] },
          { z: 1.12, fixo: true, borda: 8, pontos: [[1300, 806], [1006, 806], [1006, 786], [948, 786], [948, 812], [852, 812], [852, 942], [1300, 942]] },
          { z: 1.12, borda: 6, pontos: [[534, 672], [560, 650], [586, 672], [570, 786], [550, 786]] },
          { z: 1.12, borda: 6, pontos: [[950, 672], [976, 650], [1002, 672], [986, 786], [966, 786]] },
        ],
      },
    ],
    /** olhos: a caixa das fendas da máscara, x, y, largura, altura */
    vulto: { arte: 'skrarag-de-pe-na-igreja.png', olhos: [470, 335, 84, 90] },
    objetos: [
      { id: 'orbe', arte: 'Orbe verde.png', largura: 360, circulo: [271, 282, 198] },
      { id: 'pedra', arte: 'Fragmento do Tenebriun.jpg', largura: 300, pontos: [[280, 30], [292, 60], [330, 150], [372, 238], [414, 306], [416, 344], [388, 392], [318, 486], [292, 513], [272, 512], [236, 462], [188, 400], [146, 330], [150, 310], [180, 262], [206, 200], [246, 100], [268, 42]] },
      { id: 'lampiao', arte: 'Lampião com almas.png', largura: 420, pontos: [[318, 104], [327, 40], [336, 104], [343, 42], [351, 106], [364, 38], [375, 104], [392, 92], [388, 72], [402, 50], [412, 62], [406, 84], [440, 86], [446, 44], [437, 38], [440, 28], [467, 40], [462, 84], [466, 122], [503, 76], [486, 126], [530, 84], [540, 90], [514, 142], [507, 152], [508, 182], [499, 192], [494, 250], [486, 372], [540, 376], [520, 394], [490, 404], [438, 405], [433, 438], [410, 447], [378, 440], [364, 448], [356, 480], [346, 480], [338, 512], [324, 514], [325, 474], [317, 438], [300, 428], [290, 404], [268, 414], [263, 380], [271, 362], [240, 350], [207, 320], [212, 306], [270, 330], [276, 300], [282, 240], [299, 204], [312, 160], [308, 148], [314, 132], [309, 112]] },
    ],
  },
};

const [, , id, ...resto] = process.argv;
const L = LUGARES[id];
if (!L) {
  console.error(`uso: node scripts/lugar.mjs <${Object.keys(LUGARES).join('|')}> [--debug <png>]`);
  process.exit(1);
}
const saida = `public/lugares/${id}`;
await fs.mkdir(saida, { recursive: true });

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const [W, H] = [1536, 1024]; // todas as pinturas saem do gerador neste tamanho

// ---------------------------------------------------------------- a arte em tinta
/** Kuwahara: cada ponto vira a média do quadrante mais liso em volta. Some o ruído, ficam manchas de aguada. */
function manchas(rgb, w, h, r) {
  const n = (w + 1) * (h + 1);
  const somas = [0, 1, 2, 3].map(() => new Float64Array(n)); // r, g, b, luz²
  const luz = [new Float64Array(n)];
  for (let y = 0; y < h; y++) {
    const linha = [0, 0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const l = rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11;
      linha[0] += rgb[i];
      linha[1] += rgb[i + 1];
      linha[2] += rgb[i + 2];
      linha[3] += l * l;
      linha[4] += l;
      const k = (y + 1) * (w + 1) + x + 1;
      for (let c = 0; c < 4; c++) somas[c][k] = somas[c][k - w - 1] + linha[c];
      luz[0][k] = luz[0][k - w - 1] + linha[4];
    }
  }
  const area = (s, x0, y0, x1, y1) => s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0];
  const out = new Uint8ClampedArray(rgb.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let [pr, pg, pb, pt] = [0, 0, 0, 0];
      for (let q = 0; q < 4; q++) {
        const x0 = Math.max(0, q & 1 ? x : x - r);
        const x1 = Math.min(w, (q & 1 ? x + r : x) + 1);
        const y0 = Math.max(0, q & 2 ? y : y - r);
        const y1 = Math.min(h, (q & 2 ? y + r : y) + 1);
        const a = (x1 - x0) * (y1 - y0);
        const m = area(luz[0], x0, y0, x1, y1) / a;
        const v = Math.max(0, area(somas[3], x0, y0, x1, y1) / a - m * m);
        // peso pela lisura, em vez de escolher um só: sem isso as manchas ficam quadradas
        const peso = 1 / (1 + v * v * 0.02);
        pr += (area(somas[0], x0, y0, x1, y1) / a) * peso;
        pg += (area(somas[1], x0, y0, x1, y1) / a) * peso;
        pb += (area(somas[2], x0, y0, x1, y1) / a) * peso;
        pt += peso;
      }
      const i = (y * w + x) * 3;
      out[i] = pr / pt;
      out[i + 1] = pg / pt;
      out[i + 2] = pb / pt;
    }
  return out;
}

/** Nanquim: diferença de dois desfoques (XDoG). 1 = papel, 0 = traço. */
async function traco(cinza, w, h, sigma, forca, corte) {
  const des = (s) => sharp(Buffer.from(cinza), { raw: { width: w, height: h, channels: 1 } }).blur(s).toColourspace('b-w').raw().toBuffer();
  const [a, b] = await Promise.all([des(sigma), des(sigma * 1.6)]);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const d = (a[i] - b[i]) / 255;
    out[i] = d > -corte ? 1 : 1 + Math.tanh((d + corte) * forca);
  }
  return out;
}

async function tinta(arquivo, w, h, { cor = 0.8 } = {}) {
  const { data } = await sharp(arquivo).removeAlpha().resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).sharpen({ sigma: 1.4 }).raw().toBuffer({ resolveWithObject: true });
  const m = manchas(data, w, h, 3);
  const cinza = new Uint8Array(w * h);
  for (let i = 0; i < cinza.length; i++) cinza[i] = m[i * 3] * 0.3 + m[i * 3 + 1] * 0.59 + m[i * 3 + 2] * 0.11;
  const [fino, grosso] = await Promise.all([traco(cinza, w, h, 0.9, 26, 0.012), traco(cinza, w, h, 2.4, 18, 0.03)]);
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const l = cinza[i] / 255;
    // a linha pesa mais nos meios-tons; na luz forte ela some, como tinta sobre papel queimado de sol
    const t = 1 - (1 - Math.min(fino[i] * 0.55 + 0.45, grosso[i])) * (0.85 - 0.6 * smooth(0.6, 0.95, l));
    // o detalhe original volta um pouco por cima das manchas
    for (let c = 0; c < 3; c++) {
      const v = m[i * 3 + c] * 0.62 + data[i * 3 + c] * 0.38;
      out[i * 3 + c] = clamp((cinza[i] + (v - cinza[i]) * cor) * t, 0, 255);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

// ---------------------------------------------------------------- a sala
const PASSO = 6;

/** distância com sinal até um polígono (positiva dentro) */
function dentro(pts, x, y) {
  let d = Infinity;
  let sim = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sim = !sim;
    const [ex, ey, wx, wy] = [xj - xi, yj - yi, x - xi, y - yi];
    const k = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, Math.hypot(wx - ex * k, wy - ey * k));
  }
  return sim ? d : -d;
}
/** 1/z do chão: em linha reta entre os pontos medidos, e zero no horizonte */
function chaoEm(pontos, y) {
  const pts = [...pontos, [L.fuga[1], Infinity]];
  let i = 0;
  while (i < pts.length - 2 && y < pts[i + 1][0]) i++;
  const [[y0, z0], [y1, z1]] = [pts[i], pts[i + 1]];
  return 1 / z0 + ((1 / z1 - 1 / z0) * (y - y0)) / (y1 - y0);
}
/** 1/z num ponto da pintura: paredes, chão, teto e fundo, com os cantos arredondados como numa abóbada; `longe` achata ou afasta um vão, e as peças saltam */
function campo(p, x, y) {
  const lado = Math.abs(x - L.fuga[0]) / L.parede;
  const acima = y < L.fuga[1];
  const alto = acima ? (L.fuga[1] - y) / (p.teto ?? L.teto) : chaoEm(p.chao, y);
  const e = 5 + 7 * smooth(L.fuga[1] - 90, L.fuga[1] + 30, y); // a abóbada é redonda, o rodapé é quina
  // o casco é um cilindro deitado: acima do olho, a distância até o eixo já é a profundidade
  const volta = L.abobada && acima ? Math.hypot(lado, alto) : (lado ** e + alto ** e) ** (1 / e);
  let d = (volta ** e + (1 / p.fundo) ** e) ** (1 / e);
  if (p.longe) d += (1 / p.longe.z - d) * smooth(0, p.longe.borda, dentro(p.longe.pontos, x, y));
  for (const q of p.pecas) {
    const k = smooth(0, q.borda, dentro(q.pontos, x, y));
    const z = typeof q.z === 'function' ? q.z(x, y) : q.z;
    if (k) d += ((q.fixo ? 1 / z : Math.max(d, 1 / z)) - d) * k; // fixo: muro reto, que não acompanha a curva da sala
  }
  return d;
}
const [nx, ny] = [W / PASSO + 1, Math.floor(H / PASSO) + 1];
const malhas = await Promise.all(
  L.paredes.map(async (p, n) => {
    // Cabeçalho: colunas, linhas, passo, margem, largura e altura da pintura, ponto de fuga. Depois, 1/z por vértice
    const malha = new Uint16Array(8 + nx * ny);
    malha.set([nx, ny, PASSO, 0, W, H, ...L.fuga]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) malha[8 + j * nx + i] = Math.round(clamp(campo(p, i * PASSO, j * PASSO) / 4) * 65535);
    await fs.writeFile(`${saida}/malha${n ? `-${n}` : ''}.bin`, Buffer.from(malha.buffer));
    const cor = `${saida}/${n ? `parede-${n}` : 'cor'}.webp`;
    if (p.preparo) {
      const r = await L.preparar(GERADAS + p.arte, ...p.preparo, saida);
      const crua = { raw: { width: W, height: H, channels: 3 } };
      p.pronta = await sharp(r.cor, crua).png().toBuffer();
      await sharp(p.pronta).webp({ quality: 84, smartSubsample: true }).toFile(cor);
      await gravarMascara(r.mascara, `${saida}/luz-${n}.webp`);
      return malha;
    }
    await sharp(await semSol(p)).resize(W, H, { fit: 'fill' }).webp({ quality: 84, smartSubsample: true }).toFile(cor);
    if (p.fogos) await mascara(p, `${saida}/luz-${n}.webp`);
    return malha;
  }),
);

/** apaga um disco pequeno no céu: cada linha dele vira a cor que está logo à esquerda */
async function semSol(p) {
  const arte = sharp(GERADAS + p.arte).removeAlpha();
  if (!p.apagar) return GERADAS + p.arte;
  const { data, info } = await arte.raw().toBuffer({ resolveWithObject: true });
  for (const [cx, cy, r] of p.apagar)
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        const k = smooth(r, r * 0.6, Math.hypot(x - cx, y - cy));
        for (let c = 0; c < 3; c++) {
          const i = (y * info.width + x) * 3 + c;
          data[i] = Math.round(data[i] + (data[(y * info.width + cx - r - 2) * 3 + c] - data[i]) * k);
        }
      }
  return sharp(data, { raw: info }).png().toBuffer();
}

/** O que muda quando é noite, na metade do tamanho. Vermelho: a chama e o vidro que ela acende. Verde: a claridade de fora (janela, rua e o sol deitado no chão). Azul: o que só esta casa acende. */
async function mascara(p, arquivo) {
  const { data } = await sharp(GERADAS + p.arte).removeAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H * 3);
  const caixa = (lista, x, y) => (lista ?? []).some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 3) {
      const l = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
      const naFrente = p.tapa ? smooth(-1, 1, dentro(p.tapa, x, y)) : 0;
      if (caixa(p.fogos, x, y)) out[i] = 255 * smooth(0.5, 0.78, l) * (p.tapa && y > 260 ? naFrente : 1);
      let g = caixa(p.vidros, x, y) ? smooth(0.5, 0.64, l) : 0;
      if (p.rua) g = Math.max(g, smooth(-1, 1, dentro(p.rua, x, y)) * (1 - naFrente));
      // céu pintado: claro e sem o amarelo do metal
      if (p.ceu?.some(([cx, cy, r, ate]) => y < ate && Math.hypot(x - cx, y - cy) < r)) g = Math.max(g, smooth(64, 40, data[i] - data[i + 2]) * smooth(0.48, 0.58, l));
      if (p.raios) g = Math.max(g, smooth(0, 40, dentro(p.raios, x, y)) * smooth(0.36, 0.62, l) * 0.92);
      out[i + 1] = 255 * g;
      // azul: o que a casa acende por conta própria (runa, vidro da maca)
      const noAnel = p.anel && Math.abs(Math.hypot(x - p.anel[0], y - p.anel[1]) - (p.anel[2] + p.anel[3]) / 2) < (p.anel[3] - p.anel[2]) / 2;
      if (noAnel || caixa(p.runas, x, y)) out[i + 2] = 255 * smooth(noAnel ? 0.5 : 0.46, noAnel ? 0.68 : 0.62, l);
      if (p.tubo) out[i + 2] = Math.max(out[i + 2], 255 * smooth(0, 5, dentro(p.tubo, x, y)) * smooth(34, 8, data[i] - data[i + 2]));
    }
  await gravarMascara(out, arquivo);
}
function gravarMascara(rgb, arquivo) {
  return sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).blur(0.8).resize(W / 2, H / 2).webp({ quality: 88, smartSubsample: true }).toFile(arquivo);
}

// ---------------------------------------------------------------- a gente do lugar
for (const nome of L.gente ?? []) {
  // 'theo:figura' é a outra pose da página dele
  const [quem, pose = 'pose'] = nome.split(':');
  await sharp(await sharp(`public/recortes/${quem}/${pose}.webp`).trim({ threshold: 4 }).toBuffer()).resize({ height: 620 }).webp({ quality: 84, alphaQuality: 88 }).toFile(`${saida}/${nome.replace(':', '-')}.webp`);
}

// ---------------------------------------------------------------- quem pode virar estátua
await Promise.all((L.herois ?? []).map((id) => palacio.heroi(id, `${saida}/heroi-${id}.webp`)));
// quem ainda não tem retrato fica sob o pano
for (const id of L.veladas ?? []) await velada(`${saida}/heroi-${id}.webp`);

await L.depois?.(saida);

// ---------------------------------------------------------------- um pedaço de outra arte, de fundo liso
if (L.recortes) {
  const pasta = await fs.mkdtemp('/tmp/lugar-');
  for (const { id: nome, arte, caixa: [left, top, width, height], altura } of L.recortes) {
    const [de, para] = [`${pasta}/${nome}.png`, `${pasta}/${nome}.webp`];
    await sharp(GERADAS + arte).extract({ left, top, width, height }).png().toFile(de);
    execFileSync(process.execPath, ['scripts/recortar.mjs', de, para, '30', '--fino', '--ilhas=0.0004'], { stdio: ['ignore', 'ignore', 'inherit'] });
    await sharp(await sharp(para).trim({ threshold: 4 }).toBuffer()).resize({ height: altura, withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 90 }).toFile(`${saida}/${nome}.webp`);
  }
  await fs.rm(pasta, { recursive: true });
}

// ---------------------------------------------------------------- os objetos
for (const o of L.objetos ?? []) {
  const { width: ow, height: oh } = await sharp(MESA + o.arte).metadata();
  const forma = o.circulo ? `<circle cx="${o.circulo[0]}" cy="${o.circulo[1]}" r="${o.circulo[2]}" fill="#fff"/>` : `<polygon points="${o.pontos.map((p) => p.join(',')).join(' ')}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`;
  const mascara = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ow}" height="${oh}">${forma}</svg>`)).blur(0.8).extractChannel(3).toBuffer();
  const base = await (await tinta(MESA + o.arte, ow, oh, { cor: 0.95 })).png().toBuffer();
  const junto = await sharp(base).joinChannel(mascara).png().toBuffer();
  await sharp(junto).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).resize({ width: o.largura, withoutEnlargement: true }).webp({ quality: 86 }).toFile(`${saida}/${o.id}.webp`);
}

// ---------------------------------------------------------------- quem estava lá dentro
if (L.vulto) {
  // vermelho = mapa de luz, verde = olhos, alfa = silhueta. A cor da pintura não vai: quem ilumina é a sala
  const recorte = path.join(await fs.mkdtemp('/tmp/lugar-'), 'vulto.webp');
  execFileSync(process.execPath, ['scripts/recortar.mjs', GERADAS + L.vulto.arte, recorte, '30', '--fino', '--ilhas=0.00001'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const { data, info } = await sharp(recorte).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ox, oy, ol, oa] = L.vulto.olhos;
  for (let i = 0; i < info.width * info.height; i++) {
    const l = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
    const [x, y] = [i % info.width, Math.floor(i / info.width)];
    const olho = x >= ox && x < ox + ol && y >= oy && y < oy + oa ? smooth(0.62, 0.9, l) : 0;
    data[i * 4] = Math.round(smooth(0.12, 0.6, l) * (1 - olho) * 255);
    data[i * 4 + 1] = Math.round(olho * 255);
    data[i * 4 + 2] = 0;
  }
  await fs.rm(path.dirname(recorte), { recursive: true });
  // de longe as fendas somem: elas engordam um pouco, com um halo curto
  const fendas = Buffer.alloc(info.width * info.height);
  for (let i = 0; i < fendas.length; i++) fendas[i] = data[i * 4 + 1];
  const gordas = await sharp(fendas, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(3).linear(2.6, 0).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < fendas.length; i++) data[i * 4 + 1] = Math.max(fendas[i], gordas[i]);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize({ width: 640 }).webp({ quality: 84, alphaQuality: 90, exact: true }).toFile(`${saida}/vulto.webp`);
}

const iDebug = resto.indexOf('--debug');
if (iDebug >= 0) {
  // a profundidade de cada parede ao lado da pintura
  const cel = [];
  for (const [n, malha] of malhas.entries()) {
    const px = Buffer.alloc(nx * ny);
    for (let k = 0; k < px.length; k++) px[k] = clamp((malha[8 + k] / 65535) * 4 * 0.75) * 255;
    const prof = await sharp(px, { raw: { width: nx, height: ny, channels: 1 } }).resize(768, 512, { fit: 'fill' }).toColourspace('srgb').png().toBuffer();
    cel.push({ input: prof, left: (n % 2) * 1536, top: (n >> 1) * 512 }, { input: await sharp(L.paredes[n].pronta ?? GERADAS + L.paredes[n].arte).resize(768, 512).png().toBuffer(), left: (n % 2) * 1536 + 768, top: (n >> 1) * 512 });
  }
  await sharp({ create: { width: 3072, height: 1024, channels: 3, background: '#6b6760' } }).composite(cel).jpeg({ quality: 90 }).toFile(path.resolve(resto[iDebug + 1]));
}
for (const f of await fs.readdir(saida)) console.log(f, Math.round((await fs.stat(`${saida}/${f}`)).size / 1024) + ' KB');
