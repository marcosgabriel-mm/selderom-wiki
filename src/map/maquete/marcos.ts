import type { Planta } from '../medidas';
import { Construtor, COR, type Malha } from './construtor';
import { CRATERA } from './cratera';
import { assentar } from './ferrovia';

/**
 * As construções feitas à mão, em pixels da arte de cada mapa (alturas também).
 * A chave é o `id` do pino em content/mapa.json; o que começa com "_" é só cenário (não acende nem abre ficha).
 */
export type Obra = (c: Construtor, m: number, p: Planta) => void;

const acaso = (s: number) => {
  let a = s;
  return () => {
    a = (a * 16807 + 11) % 2147483647;
    return (a & 0xfffff) / 0xfffff;
  };
};

const MIRLANA: Record<string, Obra> = {
  polaris: (c, m) => {
    // castelo da frente, entre as duas torres de telhado estrelado
    c.em(517, 208, -62, m).casa(0, 0, 20, 42, 22, 13, { gira: 90, cor: COR.pedra, telha: COR.telhaFria });
    c.caixa(0, 12, 14, 8, 17, { tipo: 'pedra', cor: COR.pedra }).quatroAguas(0, 12, 16, 10, 8, { y: 17, cor: COR.telhaFria });
    for (const x of [-25, 26]) {
      c.torre(x, 0, 9.5, 33, { tipo: 'pedra', cor: COR.pedra, n: 8 }).cone(x, 0, 12.5, 23, { y: 33, n: 8, cor: COR.telhaFria });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.78;
        const [dx, dz] = [Math.cos(a) * 10.5, Math.sin(a) * 10.5];
        c.torre(x + dx, dz, 2.6, 38, { cor: COR.calEscura, n: 6 }).cone(x + dx, dz, 3.6, 10, { y: 38, n: 6, cor: COR.telhaFria });
      }
    }
    // torre do meio: em cima dela, a estrela que dá nome à casa
    c.torre(0, -3, 7.5, 58, { tipo: 'pedra', cor: COR.pedra, n: 8, r2: 6 }).torre(0, -3, 8, 4, { y: 58, cor: COR.pedra, n: 8, tipo: 'pedra' });
    c.cone(0, -3, 8, 26, { y: 62, n: 8, cor: COR.telhaFria }).joia(0, -3, 3.4, 15, { y: 90 });
    // ala comprida, com as duas pontas redondas
    c.em(437, 168, -57, m).casa(0, -9, 16, 80, 14, 9, { gira: 90, telha: COR.telhaFria });
    for (const x of [-43, 43]) c.torre(x, -3, 13, 17, { cor: COR.pedra, tipo: 'pedra', n: 12 }).cone(x, -3, 15, 13, { y: 17, n: 12, cor: COR.telhaFria });
    for (let k = -4; k <= 4; k++) c.torre(k * 8.6, 3, 0.9, 9, { cor: COR.osso, tipo: 'liso', n: 5 });
    c.caixa(0, 1.5, 76, 4.4, 1.6, { y: 9, cor: COR.pedra, tipo: 'liso' });
    for (const x of [-21, 21]) c.caixa(x, -9, 9, 9, 24, { cor: COR.pedra, tipo: 'pedra' }).quatroAguas(x, -9, 11, 11, 11, { y: 24, cor: COR.telhaFria });
    // jardim e fonte
    c.em(479, 187, 30, m).torre(0, 0, 6, 2.4, { tipo: 'pedra', cor: COR.pedra, n: 10 }).torre(0, 0, 1.6, 8, { tipo: 'liso', cor: COR.osso, n: 6 }).joia(0, 0, 1.2, 4, { y: 8 });
    for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) c.caixa(x, z, 9, 9, 2.6, { tipo: 'liso', cor: '#59573f' });
  },

  vesirion: (c, m) => {
    c.em(505, 468, 0, m);
    // contrafortes em raio, como no desenho visto de cima
    for (let k = 0; k < 16; k++) {
      const g = (k / 16) * 360;
      const a = (g * Math.PI) / 180;
      c.caixa(Math.cos(a) * 27, Math.sin(a) * 27, 20, 2, k % 2 ? 13 : 22, { gira: g, tipo: 'pedra', cor: COR.pedra });
      if (k % 2 === 0) c.cone(Math.cos(a) * 36, Math.sin(a) * 36, 2.2, 12, { y: 20, n: 5, cor: COR.telhaFria });
    }
    c.torre(0, 0, 21, 28, { n: 16, tipo: 'pedra', cor: COR.pedra, r2: 18 });
    c.torre(0, 0, 16, 52, { y: 28, n: 16, cor: COR.calEscura, r2: 13 });
    c.torre(0, 0, 17, 4, { y: 80, n: 16, tipo: 'pedra', cor: COR.pedra });
    c.torre(0, 0, 11.5, 40, { y: 84, n: 12, cor: COR.calEscura, r2: 9.5 });
    c.torre(0, 0, 13, 3.4, { y: 124, n: 12, tipo: 'pedra', cor: COR.pedra });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.torre(Math.cos(a) * 11, Math.sin(a) * 11, 1.2, 9, { y: 127, n: 5, cor: COR.pedra, tipo: 'liso' }).cone(Math.cos(a) * 11, Math.sin(a) * 11, 1.8, 9, { y: 136, n: 5, cor: COR.telhaFria });
    }
    c.torre(0, 0, 7.5, 16, { y: 127, n: 10, cor: COR.calEscura }).cone(0, 0, 9.5, 34, { y: 143, n: 10, cor: COR.telhaFria }).joia(0, 0, 2, 9, { y: 178 });
  },

  copo: (c, m) => {
    c.em(747, 503, 4, m).casa(0, 0, 15, 30, 12, 9, { gira: 90 }).casa(5, 13, 12, 14, 10, 7);
    c.caixa(9, -3, 3, 3, 26, { tipo: 'pedra', cor: COR.pedra });
    // o deque sobre a água
    c.caixa(-13, 14, 18, 13, 1.2, { y: 1.6, tipo: 'liso', cor: COR.madeira });
    for (const [x, z] of [[-21, 9], [-21, 19], [-13, 20], [-5, 20]]) c.torre(x, z, 0.8, 5, { tipo: 'liso', cor: COR.madeira, n: 5 });
    // a placa é um copo, e fica acesa
    c.torre(-4, 0, 2.8, 1, { y: 21, n: 8, tipo: 'liso', cor: COR.madeira }).torre(-4, 0, 0.7, 5, { y: 22, n: 6, tipo: 'liso', cor: COR.madeira });
    c.torre(-4, 0, 1.2, 6, { y: 27, r2: 4.4, n: 10, tipo: 'luz', cor: COR.luz });
  },

  mansao: (c, m) => {
    c.em(593, 392, 4, m).caixa(0, 0, 37, 55, 1.6, { tipo: 'pedra', cor: COR.pedra });
    c.casa(1, 3, 17, 34, 17, 10, { y: 1.6 }).casa(-1, -15, 15, 31, 15, 9, { y: 1.6, gira: 90 }).casa(3, 18, 13, 28, 14, 8, { y: 1.6, gira: 90 });
    c.torre(-8, 15, 6.4, 32, { n: 8, tipo: 'pedra', cor: COR.pedra }).cone(-8, 15, 8.6, 18, { y: 32, n: 8 });
    c.torre(12, -20, 4.2, 25, { n: 8, cor: COR.calEscura }).cone(12, -20, 5.8, 12, { y: 25, n: 8 });
    for (let k = 0; k < 6; k++) c.torre(-15, -9 + k * 4, 0.9, 11, { n: 5, tipo: 'liso', cor: COR.osso });
    c.caixa(-14, 1, 5, 24, 1.4, { y: 11, tipo: 'liso', cor: COR.pedra });
    for (const [x, z] of [[4, -4], [-6, -17], [7, 10]]) c.caixa(x, z, 2, 2, 33, { tipo: 'pedra', cor: COR.pedra });
  },

  fabrica: (c, m) => {
    c.em(755, 441, 15, m);
    for (const x of [-9.5, 9.5]) {
      c.casa(x, 0, 16.5, 46, 18, 6, { cor: COR.calEscura, telha: COR.telhaFria });
      for (let k = -2; k <= 2; k++) c.caixa(x, k * 9, 5, 4.4, 5, { y: 20, tipo: 'parede', cor: COR.calEscura, topo: 'telhado' });
    }
    // a água passa entre os dois galpões e move a roda
    const aro: [number, number, number, number][] = Array.from({ length: 15 }, (_, k) => {
      const a = (k / 14) * Math.PI * 2;
      return [0, 6 + Math.sin(a) * 9, -25 + Math.cos(a) * 9, 0.7];
    });
    c.tubo(aro, { cor: COR.madeira, n: 5 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      c.tubo([[0, 6, -25, 0.5], [0, 6 + Math.sin(a) * 9, -25 + Math.cos(a) * 9, 0.5]], { cor: COR.madeira, n: 4 });
    }
    for (const [x, z, h] of [[-9, 16, 58], [9, 14, 50], [13, -14, 42]]) {
      c.torre(x, z, 3.6, h, { n: 9, r2: 2.4, tipo: 'pedra', cor: '#7b6a58' }).torre(x, z, 3, 2.4, { y: h, n: 9, tipo: 'pedra', cor: COR.pedra });
    }
  },

  estacao: (c, m) => {
    c.em(926, 198, 0, m);
    for (const x of [-9.5, 9.5]) c.arco(x, 0, 13, 31, 10, 7, { telha: COR.telhaFria });
    for (let k = -2; k <= 2; k++) for (const x of [-3, 3]) c.torre(x, k * 6.6, 0.6, 16, { n: 5, tipo: 'liso', cor: COR.tinta });
    c.arco(0, 0, 7, 31, 16, 3.4, { tipo: 'liso', telha: '#3a4444', cor: '#3a4444', y: 0 });
    // o relógio olha para a cidade
    for (const x of [-7, 7]) c.caixa(x, 18, 10, 5, 15, { cor: COR.calEscura });
    c.caixa(0, 18, 8, 6, 30, { tipo: 'pedra', cor: COR.pedra }).quatroAguas(0, 18, 10, 8, 11, { y: 30, cor: COR.telhaFria });
    c.torre(0, 21, 0.1, 0.1, { n: 3 }).caixa(0, 21.2, 4.6, 0.5, 4.6, { y: 21, tipo: 'luz', cor: COR.luz });
    // plataforma e dormentes
    c.caixa(-4.6, -24, 3, 18, 1.6, { tipo: 'liso', cor: COR.pedra }).caixa(4.6, -24, 3, 18, 1.6, { tipo: 'liso', cor: COR.pedra });
  },

  biblioteca: (c, m) => {
    c.em(616, 326, 14, m).caixa(0, 0, 38, 44, 2.2, { tipo: 'pedra', cor: COR.pedra }).caixa(0, 0, 35, 41, 4, { tipo: 'pedra', cor: COR.pedra });
    c.casa(2, 0, 25, 37, 20, 10, { y: 4, cor: COR.cal, telha: COR.telhaFria });
    for (let k = -4; k <= 4; k++) c.torre(-14.5, k * 4.4, 1.2, 17, { y: 4, n: 7, tipo: 'liso', cor: COR.osso });
    c.casa(-13.5, 0, 38, 8, 2, 7, { y: 21, gira: 90, telha: COR.telhaFria, cor: COR.pedra });
    c.torre(2, 0, 10, 12, { y: 28, n: 14, cor: COR.pedra }).cupula(2, 0, 10.6, { y: 40, alto: 10, n: 14, cor: COR.telhaFria });
    c.torre(2, 0, 2.4, 5, { y: 49, n: 8, tipo: 'luz', cor: COR.luz }).cone(2, 0, 3.2, 5, { y: 54, n: 8 });
  },

  'rio-fluente': (c, m) => {
    for (const [x, z, g] of [[836, 529, 34], [835, 540, 2], [829, 550, -36]]) c.em(x, z, g, m).casa(0, 0, 11, 13.5, 11, 8, {});
    c.em(835, 540, 2, m).caixa(3, 2, 2.4, 2.4, 26, { tipo: 'pedra', cor: COR.pedra });
    c.caixa(-6.4, 0, 2, 3, 6, { tipo: 'liso', cor: COR.madeira }).caixa(-8, 3.4, 1.4, 1.4, 1.8, { y: 8, tipo: 'luz', cor: COR.luz });
    c.torre(-8, 3.4, 0.4, 8, { n: 4, tipo: 'liso', cor: COR.tinta });
    // mesas na pracinha e o poço
    for (const [x, z] of [[821, 530], [824, 541], [819, 545]]) c.em(x, z, 0, m).torre(0, 0, 1.8, 2.4, { n: 7, tipo: 'liso', cor: COR.madeira });
    c.em(817, 537, 0, m).torre(0, 0, 2.2, 3, { n: 8, tipo: 'pedra', cor: COR.pedra });
  },

  tribunal: (c, m) => {
    c.em(651, 457, 10, m).caixa(0, 1, 25, 23, 1.6, { tipo: 'pedra', cor: COR.pedra }).caixa(0, 1, 22, 20, 3.2, { tipo: 'pedra', cor: COR.pedra });
    c.casa(0, -1, 18, 15, 18, 7, { y: 3.2, telha: COR.telhaFria });
    for (let k = 0; k < 5; k++) c.torre(-8 + k * 4, 9, 1.1, 16, { y: 3.2, n: 7, tipo: 'liso', cor: COR.osso });
    c.casa(0, 8, 20, 6, 2, 7, { y: 19, telha: COR.telhaFria, cor: COR.pedra });
    // a balança
    c.torre(0, 0, 0.5, 11, { y: 27, n: 5, tipo: 'liso', cor: COR.tinta }).caixa(0, 0, 11, 0.7, 0.7, { y: 36, tipo: 'liso', cor: COR.tinta });
    for (const x of [-5, 5]) c.torre(x, 0, 0.3, 4.2, { y: 32, n: 4, r2: 0.3, tipo: 'liso', cor: COR.tinta }).torre(x, 0, 0.6, 1.2, { y: 31, r2: 2, n: 8, tipo: 'liso', cor: COR.osso });
    c.caixa(-20, 0, 15, 15, 14, { cor: COR.calEscura }).quatroAguas(-20, 0, 17, 17, 8, { y: 14 });
    c.caixa(20, 0, 15, 15, 14, { cor: COR.calEscura }).quatroAguas(20, 0, 17, 17, 8, { y: 14 });
  },

  pousada: (c, m) => {
    c.em(981, 414, -38, m).casa(0, 0, 15, 29, 16, 11).caixa(3, 9, 2.6, 2.6, 33, { tipo: 'pedra', cor: COR.pedra });
    c.em(993, 419, 48, m).casa(0, 0, 12, 17, 13, 9);
    c.em(973, 432, 0, m).torre(0, 0, 6.6, 20, { n: 10, cor: COR.calEscura }).cone(0, 0, 8.6, 16, { y: 20, n: 10 }).joia(0, 0, 1.4, 5, { y: 37, tipo: 'luz', cor: COR.luz });
  },

  _feira: (c) => {
    const r = acaso(77);
    c.em(960, 376).torre(0, 0, 6.5, 2, { n: 12, tipo: 'pedra', cor: COR.pedra });
    const tenda = (x: number, z: number, g: number, k: number) => {
      c.em(x, z, g);
      for (const [a, b] of [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]]) c.torre(a, b, 0.25, 4, { n: 4, tipo: 'liso', cor: COR.tinta });
      c.caixa(0, 0, 4, 2, 2, { tipo: 'liso', cor: COR.madeira }).quatroAguas(0, 0, 5.4, 4.4, 2.8, { y: 4, cor: k % 4 === 0 ? COR.sangue : k % 3 === 0 ? COR.calEscura : COR.osso });
    };
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 14, Math.sin(a) * 21];
      tenda(960 + x * 0.9 - z * 0.42, 378 + z * 0.9 + x * 0.42, (a * 180) / Math.PI, k);
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + r() * 0.2;
      const d = 1.35 + r() * 0.4;
      const [x, z] = [Math.cos(a) * 24 * d, Math.sin(a) * 27 * d];
      if (Math.hypot(960 + x - 984, 378 + z - 418) < 26 || x > 26) continue;
      tenda(960 + x, 378 + z, r() * 180, k);
    }
  },
  _campo: (c) => {
    c.em(951, 530);
    for (let k = -4; k <= 4; k++) c.caixa(k * 4.2, 0, 2, Math.sqrt(21 * 21 - (k * 4.4) ** 2) * 1.9, 1.6, { tipo: 'liso', cor: k % 2 ? '#6d6238' : '#857643', y: 0 });
  },
};

const LYS: Record<string, Obra> = {
  palacio: (c, m) => {
    // agulhas brancas, como na pintura do vault
    const r = acaso(9);
    c.em(506, 262, -52, m).caixa(0, 0, 34, 22, 10, { tipo: 'pedra', cor: COR.osso }).caixa(0, 0, 24, 16, 20, { cor: COR.osso });
    c.caixa(0, 0, 12, 10, 44, { cor: COR.osso }).quatroAguas(0, 0, 12, 10, 26, { y: 44, cor: COR.gelo });
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2;
      const d = 0.25 + r() * 0.75;
      const h = 58 - d * 40 + r() * 14;
      const [x, z] = [Math.cos(a) * d * 16, Math.sin(a) * d * 10];
      c.torre(x, z, 1.7, h, { n: 6, cor: COR.osso, r2: 1.3 }).cone(x, z, 1.7, 12, { y: h, n: 6, cor: COR.gelo });
    }
    c.joia(0, 0, 1.4, 7, { y: 71, tipo: 'luz', cor: COR.luz });
    for (const [x, z] of [[516, 229], [542, 258], [460, 304], [512, 316]]) c.em(x, z, 0, m).torre(0, 0, 4.2, 19, { n: 8, tipo: 'pedra', cor: COR.osso }).cone(0, 0, 5.4, 12, { y: 19, n: 8, cor: COR.gelo });
    c.em(490, 270, 0, m).torre(0, 0, 1.4, 9, { n: 6, tipo: 'liso', cor: COR.luz }).joia(0, 0, 1.6, 6, { y: 9, tipo: 'luz', cor: COR.luz });
  },
  igreja: (c, m) => {
    c.em(634, 324, 0, m).caixa(0, 0, 25, 27, 1.6, { tipo: 'pedra', cor: COR.pedra });
    c.casa(0, 0, 11, 25, 17, 9, { cor: COR.osso, telha: COR.telhaFria }).casa(0, -3, 10, 22, 15, 8, { gira: 90, cor: COR.osso, telha: COR.telhaFria });
    c.torre(0, -3, 6, 10, { y: 20, n: 12, cor: COR.osso }).cupula(0, -3, 6.6, { y: 30, alto: 7, n: 12, cor: '#9a7b3f' });
    for (const x of [-6, 6]) c.caixa(x, 12, 4.4, 4.4, 28, { cor: COR.osso }).quatroAguas(x, 12, 5, 5, 11, { y: 28, cor: COR.telhaFria });
    // o sol da igreja
    c.joia(0, -3, 2.2, 9, { y: 37, n: 8, tipo: 'luz', cor: COR.luz });
  },
  biblioteca: (c, m) => {
    c.em(606, 350, 0, m).casa(0, 0, 14, 27, 14, 7, { telha: '#54424a' }).torre(0, 0, 8.6, 24, { n: 12, cor: COR.calEscura });
    c.cupula(0, 0, 9.4, { y: 24, alto: 8, n: 12, cor: '#54424a' }).torre(0, 0, 1.8, 5, { y: 31, n: 8, tipo: 'luz', cor: COR.luz }).cone(0, 0, 2.6, 5, { y: 36, n: 8 });
  },
  centro: (c, m) => {
    const r = acaso(31);
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        if (i === 0 && j === 0) continue;
        const h = 14 + r() * 18;
        c.em(760, 386, -20, m).caixa(i * 8, j * 10.5, 6.4, 8, h, { cor: r() > 0.5 ? COR.cal : COR.calEscura }).quatroAguas(i * 8, j * 10.5, 7.4, 9, 5 + r() * 4, { y: h });
      }
    }
    c.torre(0, 0, 4.6, 34, { n: 10, cor: COR.osso }).cupula(0, 0, 5.4, { y: 34, alto: 7, n: 10, cor: COR.telhaFria }).cone(0, 0, 1, 9, { y: 40, n: 6 });
  },
  taverna: (c, m) => {
    c.em(636, 272, 0, m).casa(0, 0, 13, 20, 13, 9).casa(4, 4, 9, 14, 10, 7, { gira: 90 }).caixa(-3, -5, 2.4, 2.4, 27, { tipo: 'pedra', cor: COR.pedra });
    c.caixa(-7.6, 3, 1.2, 1.2, 2, { y: 8, tipo: 'luz', cor: COR.luz }).joia(0, 10, 1.6, 5, { y: 21, n: 8, tipo: 'luz', cor: COR.luz });
  },
  quartel: (c, m) => {
    c.em(928, 281, 0, m);
    const [a, b] = [21, 17];
    for (const [x, z, w, g] of [[0, -b, 42, 0], [0, b, 42, 0], [-a, 0, 34, 90], [a, 0, 34, 90]]) {
      c.caixa(x, z, w, 3, 13, { gira: g, tipo: 'pedra', cor: COR.pedra });
      const n = Math.floor(w / 5);
      for (let k = 0; k < n; k++) {
        const d = -w / 2 + (k + 0.5) * (w / n);
        c.caixa(g ? x : d, g ? d : z, 2.4, 3, 2.4, { y: 13, gira: g, tipo: 'pedra', cor: COR.pedra });
      }
    }
    for (const x of [-a, a]) for (const z of [-b, b]) c.torre(x, z, 5, 21, { n: 10, tipo: 'pedra', cor: COR.pedra }).cone(x, z, 6.4, 10, { y: 21, n: 10 });
    c.casa(-9, -4, 12, 18, 11, 7).casa(10, -7, 9, 12, 8, 5, { gira: 90 });
    c.torre(0, b, 5.5, 26, { n: 8, tipo: 'pedra', cor: COR.pedra }).torre(0, b, 6.4, 3, { y: 26, n: 8, tipo: 'pedra', cor: COR.pedra });
  },
  melissa: (c, m) => {
    // uma casa só, fora dos muros, e a chaminé torta
    c.em(275, 461, 0, m).torre(0, 0, 8.5, 13, { n: 9, cor: COR.cal }).cone(0, 0, 11.5, 17, { y: 13, n: 9 }).casa(10, 3, 9, 13, 9, 6, { gira: 80 });
    c.tubo([[-5, 10, 3, 1.6], [-6, 22, 4, 1.3], [-4, 28, 3, 1.2], [-6, 33, 4, 1.4]], { tipo: 'pedra', cor: COR.pedra });
    c.caixa(3, 9.4, 1.4, 1, 2, { y: 7, tipo: 'luz', cor: COR.luz });
    for (let k = 0; k < 9; k++) c.caixa(-16 + (k % 3) * 5, 10 + Math.floor(k / 3) * 5, 3, 3, 1.6, { tipo: 'liso', cor: '#5c6140' });
  },
  _ruina: (c) => {
    const r = acaso(5);
    c.em(776, 158);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      c.caixa(Math.cos(a) * 17, Math.sin(a) * 12, 8, 2.6, 4 + r() * 13, { gira: (a * 180) / Math.PI + 90, tipo: 'pedra', cor: '#6f695e' });
    }
    c.torre(-14, -6, 5.5, 25, { n: 9, tipo: 'pedra', cor: '#6f695e', r2: 5 }).torre(12, 5, 4.4, 14, { n: 9, tipo: 'pedra', cor: '#6f695e' });
    c.caixa(0, 0, 14, 9, 9, { tipo: 'pedra', cor: '#6f695e', gira: 12 });
  },
};

/** no mundo a casa cabe em poucos pixels: telha e pedra mais claras para a cidade não virar um borrão */
const CLARA = { telha: '#8a5a3c', fria: '#6f7f86', pedra: '#a89c86' } as const;

/** cidade do mapa-múndi: muralha, castelo ou torre no meio, casario dentro e um pouco fora */
const cidade = (c: Construtor, x: number, y: number, k: number, o: { m?: number; telha?: string; cor?: string; casas?: number; muro?: boolean; castelo?: boolean } = {}) => {
  const { m = -1, telha = CLARA.telha, cor = COR.cal, casas = 22, muro = true, castelo = true } = o;
  const r = acaso(Math.round(x * 7 + y));
  const R = 13 * k;
  if (muro) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const [x0, y0, x1, y1] = [x + Math.cos(a) * R, y + Math.sin(a) * R * 0.86, x + Math.cos(b) * R, y + Math.sin(b) * R * 0.86];
      c.em(x0, y0, 0, m).torre(0, 0, 1.3 * k, 6.4 * k, { n: 6, tipo: 'pedra', cor: CLARA.pedra }).cone(0, 0, 1.8 * k, 3 * k, { y: 6.4 * k, n: 6, cor: telha });
      if (i === 2) continue; // o portão
      c.em((x0 + x1) / 2, (y0 + y1) / 2, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI, m).caixa(0, 0, Math.hypot(x1 - x0, y1 - y0), 1.1 * k, 4 * k, { tipo: 'pedra', cor: CLARA.pedra });
    }
  }
  c.em(x, y - 1, 0, m);
  if (castelo) {
    const q = 0.62 * k;
    c.caixa(0, 0, 13 * q, 10 * q, 11 * q, { tipo: 'pedra', cor }).caixa(0, 0, 7 * q, 6 * q, 21 * q, { cor }).quatroAguas(0, 0, 8 * q, 7 * q, 10 * q, { y: 21 * q, cor: telha });
    for (const a of [-1, 1]) for (const b of [-1, 1]) c.torre(a * 6.8 * q, b * 5 * q, 2 * q, 17 * q, { n: 7, tipo: 'pedra', cor }).cone(a * 6.8 * q, b * 5 * q, 2.8 * q, 8 * q, { y: 17 * q, n: 7, cor: telha });
  } else c.torre(0, 0, 1.5 * k, 10 * k, { n: 7, cor: CLARA.pedra, tipo: 'pedra' }).cone(0, 0, 2.2 * k, 6 * k, { y: 10 * k, n: 7, cor: telha });
  for (let i = 0; i < casas; i++) {
    const a = i * 2.4 + r() * 0.5;
    const fora = muro && i % 5 === 0;
    const d = (fora ? 1.12 + r() * 0.35 : (castelo ? 0.5 : 0.3) + r() * 0.38) * R;
    const l = 2.6 + r() * 1.7 + k * 0.4;
    c.em(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86, (a * 180) / Math.PI + (r() > 0.5 ? 90 : 0), m).casa(0, 0, l, l * 1.5, l * 0.95, l * 0.8, { telha: r() > 0.7 ? CLARA.telha : telha, cor: r() > 0.4 ? cor : COR.calEscura, beiral: 0.25 });
  }
};
const vila = (c: Construtor, x: number, y: number, telha: string = CLARA.telha, m = -1) => cidade(c, x, y, 1.15, { m, telha, casas: 19, muro: false, castelo: false });

const MUNDO: Record<string, Obra> = {
  // as cidades que têm pino acendem com ele
  serentia: (c, m) => cidade(c, 930, 278, 2.35, { m, telha: '#8a7440', cor: COR.osso, casas: 92 }), // Lys
  arindor: (c, m) => cidade(c, 948, 588, 2, { m, telha: CLARA.fria, casas: 66 }),
  mirlana: (c, m) => cidade(c, 880, 708, 1.75, { m, casas: 58, castelo: false, muro: false }),
  krondur: (c, m) => cidade(c, 864, 794, 1.6, { m, telha: CLARA.fria, casas: 40, castelo: false }),
  shairam: (c, m) => cidade(c, 322, 152, 1.8, { m, telha: '#5b6a78', cor: COR.gelo, casas: 52 }), // Winterfall
  'reteria-norte': (c, m) => cidade(c, 1452, 150, 1.6, { m, casas: 40, telha: CLARA.fria }),
  'reteria-sul': (c, m) => cidade(c, 1448, 424, 1.6, { m, casas: 40 }),
  lotrian: (c, m) => {
    cidade(c, 206, 918, 1.4, { m, telha: '#4f5a3c', casas: 32 });
    // a árvore
    c.em(284, 978, 0, m).tubo([[4, -3, 0, 5], [0, 14, 0, 3.6], [5, 27, 0, 3], [1, 40, 0, 2]], { cor: COR.madeira });
    for (const [x, z] of [[-9, 4], [9, 5], [2, -9]]) c.tubo([[x, -2, z, 1.2], [x * 0.3, 5, z * 0.3, 2.2]], { cor: COR.madeira, n: 5 });
    for (const [x, y, z, r] of [[-15, 24, 2, 11], [15, 28, -3, 12], [0, 42, 0, 13], [-9, 34, -8, 9], [12, 40, 7, 9], [2, 30, 12, 9], [-6, 38, 8, 8], [8, 49, -4, 8]]) c.cupula(x, z, r, { y, alto: r * 0.75, n: 9, tipo: 'liso', cor: r > 10 ? '#3c4f35' : '#48603f' });
  },
  zhoria: (c, m) => {
    cidade(c, 868, 1064, 1.5, { m, casas: 36 });
    vila(c, 1200, 1074, CLARA.telha, m);
    vila(c, 1375, 1089, CLARA.telha, m);
  },
  arethar: (c, m) => {
    // a caverna e os dois olhos
    c.em(1288, 776, 0, m).cupula(0, 0, 25, { alto: 34, n: 12, y: -3, tipo: 'pedra', cor: '#2a1a14' });
    for (const x of [-7, 7]) c.joia(x, 23, 2.2, 4.4, { y: 9, n: 8, tipo: 'luz', cor: COR.osso });
    const r = acaso(19);
    for (let k = 0; k < 9; k++) c.torre(-20 + k * 5, 24 + r() * 5, 1 + r() * 1.4, 4 + r() * 9, { n: 5, r2: 0.2, tipo: 'pedra', cor: '#4a2418' });
  },
  _cidades: (c, _m, p) => {
    for (const [x, y] of [[762, 300], [800, 467], [1480, 340], [1427, 487], [1430, 87], [1476, 212], [343, 870], [203, 1012]]) vila(c, x, y);
    for (const [x, y] of [[265, 30], [92, 68], [455, 16]]) vila(c, x, y, COR.gelo);
    vila(c, 124, 480, '#5a2f24');
    // a comporta do rio, na divisa de Sorvine
    c.em(961, 684, 8).caixa(-7, 0, 5, 9, 17, { tipo: 'pedra', cor: '#4b443b' }).caixa(7, 0, 5, 9, 17, { tipo: 'pedra', cor: '#4b443b' }).caixa(0, 0, 18, 6, 4, { y: 14, tipo: 'pedra', cor: '#4b443b' });
    // os portões vermelhos que a arte põe nos rios
    for (const [x, y, g] of [[143, 447, 20], [867, 466, 20], [697, 700, -10], [347, 825, 0], [1318, 350, 50], [240, 1005, 40], [330, 990, 30]]) {
      c.em(x, y, g, -1, 0.1);
      for (const l of [-5, 5]) c.caixa(l, 0, 1.6, 2.2, 9, { tipo: 'liso', cor: '#7a3b2a' });
      c.caixa(0, 0, 14, 2.6, 1.5, { y: 9, tipo: 'telhado', cor: '#7a3b2a' }).caixa(0, 0, 10, 1, 0.9, { y: 6, tipo: 'liso', cor: '#7a3b2a' });
    }
    for (const [x, y, g, vao] of p.pontes ?? []) {
      c.em(x, y, g, -1, 0.13);
      const n = Math.max(3, Math.round(vao / 3));
      for (let k = 0; k <= n; k++) {
        const f = k / n - 0.5;
        c.caixa(f * (vao + 6), 0, (vao + 6) / n + 0.3, 3.4, 0.8, { y: 1 + (0.25 - f * f) * 8, tipo: 'pedra', cor: CLARA.pedra });
      }
    }
  },
  _lugares: (c, _m, p) => {
    for (const [x, y, tipo, g] of p.lugares ?? []) {
      c.em(x, y, g);
      if (tipo === 0) c.torre(0, 0, 1.1, 7, { n: 6, tipo: 'pedra', cor: CLARA.pedra }).cone(0, 0, 1.7, 4, { y: 7, n: 6 });
      else if (tipo === 1) {
        // moinho: corpo, chapéu e as quatro pás
        c.torre(0, 0, 2.6, 9, { n: 8, r2: 1.8, cor: COR.cal }).cone(0, 0, 2.5, 3.4, { y: 9, n: 8 });
        for (let k = 0; k < 4; k++) {
          const a = k * 1.5708 + 0.5;
          const [s, q] = [Math.sin(a), Math.cos(a)];
          const pa: [number, number, number][] = [[q * 0.6 - s * 0.9, 9 + s * 0.6 + q * 0.9, 2.9], [q * 7, 9 + s * 7, 2.9], [q * 7 + s * 0.9, 9 + s * 7 - q * 0.9, 2.9], [q * 0.6 + s * 0.9, 9 + s * 0.6 - q * 0.9, 2.9]];
          c.face(pa, { tipo: 'liso', cor: COR.osso }).face([...pa].reverse(), { tipo: 'liso', cor: COR.osso });
        }
      } else if (tipo === 2) {
        c.torre(0, 0, 2.4, 1.6, { n: 8, tipo: 'pedra', cor: CLARA.pedra }).torre(0, 0, 1.7, 15, { n: 8, r2: 1.1, cor: COR.osso }).torre(0, 0, 1.2, 2, { y: 15, n: 8, tipo: 'luz', cor: COR.luz }).cone(0, 0, 1.8, 2.6, { y: 17, n: 8, cor: COR.sangue });
      } else if (tipo === 3) {
        c.torre(0, 0, 2, 12, { n: 7, tipo: 'pedra', cor: CLARA.pedra, r2: 1.7 }).torre(0, 0, 2.5, 1.8, { y: 12, n: 7, tipo: 'pedra', cor: CLARA.pedra }).cone(0, 0, 2.4, 3.6, { y: 13.8, n: 7, cor: CLARA.fria });
        c.muro([[x - 9, y + 3], [x - 2, y + 1]], 0.035, 1.2).muro([[x + 2, y - 1], [x + 9, y - 2]], 0.035, 1.2);
      } else if (tipo === 4) {
        const r = acaso(Math.round(x * y));
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          c.caixa(Math.cos(a) * 6.5, Math.sin(a) * 5.6, 1.7, 1.1, 2.5 + r() * 5, { gira: (a * 180) / Math.PI + 90, tipo: 'pedra', cor: '#6f695e' });
        }
        c.caixa(0, 0, 3, 2, 1.2, { tipo: 'pedra', cor: '#6f695e' });
      } else {
        // cais: estacas e uma lanterna na ponta
        for (const l of [-1, 1]) c.em(x, y, g + 90 * l, -1, 0.05).caixa(8, 0, 13, 1.7, 0.7, { y: 1.4, tipo: 'liso', cor: COR.madeira });
        c.em(x, y, g + 90, -1, 0.05).caixa(14, 0, 0.5, 0.5, 5, { tipo: 'liso', cor: COR.tinta }).caixa(14, 0, 1.1, 1.1, 1.3, { y: 5, tipo: 'luz', cor: COR.luz });
      }
    }
    // a muralha velha que separa Serentia da mancha
    c.muro([[1000, 262], [1012, 292], [1016, 322], [1010, 352], [1022, 384], [1046, 408]], 0.075, 2.2, 2.6);
    // e a que fecha o passo ao pé da Montanha Indomável
    c.muro([[418, 268], [452, 290], [478, 322], [484, 356]], 0.07, 2.2, 2.6);
  },
  _ferrovias: (c, _m, p) => p.ferrovias?.forEach((f) => assentar(c, p, f)),
  _vulcoes: (c) => {
    // o das ilhas, em brasa, e o do norte, que solta verde
    for (const [x, y, r, cor] of [[598, 780, 6, '#ff7a35'], [1250, 186, 7.5, '#8fd6a4']] as const) {
      c.em(x, y);
      c.torre(0, 0, r, 1.4, { y: -5, n: 10, tipo: 'luz', cor });
      const g = acaso(Math.round(x));
      for (let k = 0; k < 5; k++) {
        const a = 0.5 + k * 0.62 + g() * 0.3;
        for (let t = 0; t < 7; t++) {
          const d = r * 0.9 + t * 2.6;
          const [px, pz] = [Math.cos(a + Math.sin(t * 1.3 + k) * 0.14) * d, Math.sin(a + Math.sin(t * 1.3 + k) * 0.14) * d];
          if (t > 3 + g() * 5) break;
          c.em(x + px, y + pz).torre(0, 0, 1.5 - t * 0.15, 0.7, { y: 0, n: 5, tipo: 'luz', cor });
        }
      }
    }
  },
  _ondas: (c) => {
    // a fila de ondas ao sul de Arethar
    for (let k = 0; k < 6; k++) {
      const pts = Array.from({ length: 9 }, (_, i) => {
        const a = -0.5 + (i / 8) * 3.9;
        const r = 11 * (1 - i * 0.075);
        return [-Math.cos(a) * r, Math.sin(a) * r + 3, 0, 3.4 * (1 - i / 9.5)] as [number, number, number, number];
      });
      c.em(955 + k * 43, 910 - k * 0.8, 0, -1, 0).tubo(pts, { cor: '#5b6b62', n: 7 }).tubo([[-14, -2, 0, 2], [-2, 2.5, 0, 5], [12, 3.5, 0, 6], [26, -1, 0, 3]], { cor: '#4c5a53', n: 7 });
      c.torre(-4, 0, 1, 1.6, { y: 13, n: 5, tipo: 'liso', cor: COR.osso });
    }
  },
  _rosa: (c) => {
    // a rosa dos ventos: oito espadas fincadas no papel
    for (let k = 0; k < 8; k++) {
      const l = k % 2 ? 24 : k === 6 ? 62 : 40;
      c.em(83, 1078, k * 45, -1, 0.03);
      c.caixa(l * 0.55, 0, l * 0.9, 2.2, 0.8, { y: 0.8, tipo: 'liso', cor: k % 2 ? '#8b8a84' : COR.gelo }).torre(l, 0, 1.2, 1, { y: 0.7, n: 4, tipo: 'liso', cor: COR.gelo });
      c.caixa(l * 0.2, 0, 1.6, 8, 1.4, { y: 0.7, tipo: 'liso', cor: '#6b5a34' });
    }
    c.em(83, 1078, 0, -1, 0.03).torre(0, 0, 5, 2.6, { n: 8, tipo: 'liso', cor: '#6b5a34' }).joia(0, 0, 2, 5, { y: 2.4, tipo: 'luz', cor: COR.luz });
  },
  yevh: (c, m) => {
    // a torre no mar, preta, com o farol em cima das nuvens
    c.em(62, 466, 0, m, 0).torre(0, 0, 25, 34, { n: 9, r2: 15, tipo: 'pedra', cor: '#3a2a22' }).torre(0, 0, 15, 52, { y: 34, n: 8, r2: 8, tipo: 'pedra', cor: '#2f2420' });
    c.torre(0, 0, 8, 46, { y: 86, n: 7, r2: 4, tipo: 'pedra', cor: '#2a211e' }).torre(0, 0, 6.4, 4, { y: 132, n: 8, tipo: 'pedra', cor: '#3a2a22' });
    c.joia(0, 0, 4, 14, { y: 138, n: 8, tipo: 'luz', cor: COR.luz });
  },
  marca: (c, m) => {
    // a explosão: lajes arrancadas da beira, tombadas para fora, e o que ficou no fundo
    const r = acaso(13);
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2 + r() * 0.09;
      const d = 1.0 + r() * 0.5;
      const [x, z] = [1118 + Math.cos(a) * d * 82, 322 + Math.sin(a) * d * 68];
      const h = (9 + r() * 15) * (1.7 - d);
      const f = 0.55 + r() * 0.7;
      c.em(x, z, 0, m).tubo([[0, -3, 0, 2 + r() * 2.4], [Math.cos(a) * h * f * 0.5, h * 0.5, Math.sin(a) * h * f * 0.5, 1.7], [Math.cos(a) * h * f, h, Math.sin(a) * h * f, 0.05]], { cor: k % 3 ? '#2a201b' : '#4a372b', n: 4, traco: true });
    }
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2;
      const d = 0.25 + r() * 0.6;
      c.em(1118 + Math.cos(a) * d * 82, 322 + Math.sin(a) * d * 68, r() * 180, m).caixa(0, 0, 2 + r() * 5, 2 + r() * 3, 1 + r() * 4, { tipo: 'liso', cor: '#231a17' });
    }
    c.em(1118, 322, 0, m).joia(0, 0, 3.4, 22, { y: 2, tipo: 'alma', cor: COR.sangue });
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      c.em(1118 + Math.cos(a) * 13, 322 + Math.sin(a) * 11, 0, m).joia(0, 0, 1.2 + r(), 5 + r() * 7, { y: 0, tipo: 'alma', cor: COR.sangue });
    }
  },
  _bichos: (c) => {
    const verde = '#46543f';
    // serpente: três voltas e o pescoço
    c.em(690, 126, 0, -1, 0);
    for (const [x, r] of [[-58, 13], [-30, 16], [2, 19]]) {
      c.tubo(Array.from({ length: 9 }, (_, k) => {
        const a = (k / 8) * Math.PI;
        return [x - Math.cos(a) * r * 0.8, Math.sin(a) * r * 1.5 - 3, 0, 4.4 * (0.6 + 0.4 * Math.sin(a))] as [number, number, number, number];
      }), { cor: verde });
    }
    c.tubo([[24, -4, 0, 4], [30, 14, 0, 4.4], [27, 30, 0, 4.2], [34, 42, 0, 4], [46, 42, 0, 4.4], [58, 37, 0, 1.6]], { cor: verde });
    // tentáculo
    c.em(905, 214, 0, -1, 0).tubo([[0, -4, 0, 7], [-7, 14, 0, 6], [0, 30, 0, 4.8], [11, 38, 0, 3.6], [14, 48, 0, 2.4], [6, 52, 0, 1.4], [2, 47, 0, 0.5]], { cor: '#51604a' });
    // o que espia ao norte
    for (const [x, z, r] of [[866, 62, 20], [886, 58, 28], [908, 64, 17]]) c.em(x, z, 0, -1, 0).cupula(0, 0, r, { y: -2, alto: r * 1.25, n: 12, tipo: 'liso', cor: '#2b2622' });
    for (const [x, y, z] of [[878, 22, 85], [893, 22, 85], [905, 14, 80], [866, 12, 80]]) c.em(x, z, 0, -1, 0).joia(0, 0, 1.8, 3.6, { y, n: 8, tipo: 'luz', cor: COR.osso });
    // navio
    c.em(832, 146, 0, -1, 0).tubo([[-13, 5, 0, 1], [-8, 2, 0, 4], [6, 2, 0, 4.4], [14, 6, 0, 1]], { cor: COR.madeira });
    for (const x of [-5, 4]) c.torre(x, 0, 0.5, 22, { n: 4, tipo: 'liso', cor: COR.madeira }).caixa(x, 0, 0.8, 11, 9, { y: 10, tipo: 'liso', cor: '#8a4a3c' });
  },
};

const OBRAS: Record<string, Record<string, Obra>> = { mirlana: MIRLANA, serentia: LYS, selderom: MUNDO, cratera: CRATERA };

export interface Maquete {
  malha: Malha;
  /** índice do marco no shader, por id de pino */
  indice: Map<string, number>;
  /** topo (altura na cena) de cada marco, por id de pino */
  topo: Map<string, number>;
}

/** Ergue tudo o que é construção num mapa: marcos, casas da planta, muros, trilhos e postes. */
export function construir(planta: Planta): Maquete {
  const c = new Construtor(planta);
  const obras = Object.entries(OBRAS[planta.id] ?? {});
  const indice = new Map<string, number>();
  obras.forEach(([id, obra], i) => {
    const m = id.startsWith('_') ? -1 : i;
    if (m >= 0) indice.set(id, m);
    obra(c, m, planta);
  });
  const r = acaso(42);
  for (const [x, y, w, h, g] of planta.casas) {
    const alt = planta.id === 'selderom' ? w * (0.8 + r() * 0.3) : 5.5 + w * 0.34 + r() * 4;
    c.em(x, y, g).casa(0, 0, w * 0.9, h * 0.94, alt, w * (0.4 + r() * 0.16), {
      cor: r() > 0.35 ? COR.cal : COR.calEscura,
      telha: planta.id === 'selderom' ? (r() > 0.42 ? CLARA.telha : CLARA.fria) : r() > 0.42 ? COR.telha : COR.telhaFria,
      beiral: w * 0.07,
    });
    if (r() > 0.5) c.caixa(w * 0.18, h * 0.2, w * 0.13, w * 0.13, alt + w * 0.6, { tipo: 'pedra', cor: COR.pedra });
  }
  for (const p of planta.paredes) c.muro(p.pts, p.alt, planta.id === 'mirlana' ? 2 : 2.4, p.alt > 0.11 ? 3 : 0);

  if (planta.trilhos) {
    for (let k = 0; k < planta.trilhos.length - 1; k++) {
      const [[x0, y0], [x1, y1]] = [planta.trilhos[k], planta.trilhos[k + 1]];
      const d = Math.hypot(x1 - x0, y1 - y0);
      const g = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      c.em((x0 + x1) / 2, (y0 + y1) / 2, g);
      for (const s of [-1.3, 1.3]) c.caixa(0, s, d + 0.8, 0.5, 1.3, { tipo: 'liso', cor: '#3b3835' });
      for (let t = 0; t < d; t += 3) c.caixa(t - d / 2, 0, 1.1, 4.6, 0.7, { tipo: 'liso', cor: COR.madeira });
    }
  }
  // postes ao longo das ruas (os eletricistas agradecem ao Mike); no mundo as ruas são estradas, sem poste
  for (const rua of planta.id === 'selderom' ? [] : planta.ruas) {
    let resto = 14;
    for (let k = 0; k < rua.pts.length - 1; k++) {
      const [[x0, y0], [x1, y1]] = [rua.pts[k], rua.pts[k + 1]];
      const d = Math.hypot(x1 - x0, y1 - y0);
      if (resto >= d) {
        resto -= d;
        continue;
      }
      for (let t = resto; t < d; t += 38) {
        const lado = Math.round(t / 38) % 2 ? 1 : -1;
        const f = t / d;
        const [nx, ny] = [(-(y1 - y0) / d) * (rua.l / 2 + 1.5) * lado, ((x1 - x0) / d) * (rua.l / 2 + 1.5) * lado];
        c.em(x0 + (x1 - x0) * f + nx, y0 + (y1 - y0) * f + ny);
        c.caixa(0, 0, 0.55, 0.55, 8, { tipo: 'liso', cor: COR.tinta }).caixa(0, 0, 1.5, 1.5, 1.9, { y: 8, tipo: 'luz', cor: COR.luz });
        resto = 38 - (d - t);
      }
    }
  }
  const topo = new Map<string, number>();
  indice.forEach((m, id) => topo.set(id, c.topos.get(m) ?? 0));
  return { malha: c.malha(), indice, topo };
}
