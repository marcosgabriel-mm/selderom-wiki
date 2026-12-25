/** O leão e o morcego (S013), como riscos entre estrelas. Cada um cabe em -0.5 a 0.5, y para cima. */
type Risco = [number, number, number, number];
const ligar = (...pts: [number, number][]): Risco[] => pts.slice(1).map((p, i) => [...pts[i], ...p]);

export const LEAO: Risco[] = [
  ...ligar([0.46, 0.14], [0.4, 0.27], [0.27, 0.36], [0.14, 0.27], [0.12, 0.1], [-0.12, 0.13], [-0.34, 0.12], [-0.5, 0.24], [-0.43, 0.36]),
  ...ligar([0.46, 0.14], [0.35, 0.07], [0.25, 0.0], [0.23, -0.17], [0.35, -0.28]),
  ...ligar([0.12, 0.1], [0.25, 0.0], [-0.1, -0.05], [-0.31, -0.1], [-0.41, -0.2], [-0.24, -0.3]),
  ...ligar([-0.34, 0.12], [-0.31, -0.1]),
];
const ASA: [number, number][] = [[0, 0.05], [0.16, 0.12], [0.42, 0.22], [0.5, 0], [0.34, -0.04], [0.2, -0.13], [0.07, -0.08], [0, -0.2]];
export const MORCEGO: Risco[] = [
  ...ligar(...ASA),
  ...ligar(...ASA.map(([x, y]): [number, number] => [-x, y])),
  ...ligar([-0.06, 0.17], [0, 0.05], [0.06, 0.17]),
];
/** põe um deles no lugar: meio (x, y) e tamanho */
export const por = (riscos: Risco[], x: number, y: number, t: number): Risco[] => riscos.map(([a, b, c, d]) => [x + a * t, y + b * t, x + c * t, y + d * t]);
