import { bagagem, fabricar, type Obra, type Pedido } from './oficina';

export type Recado = { n: number; obra: Obra } | { n: number; erro: string };
const eu = self as unknown as { onmessage: (e: MessageEvent<Pedido & { n: number }>) => void; postMessage: (m: Recado, t?: Transferable[]) => void };

eu.onmessage = ({ data }) => {
  fabricar(data).then(
    (obra) => eu.postMessage({ n: data.n, obra }, bagagem(obra)),
    (e: unknown) => eu.postMessage({ n: data.n, erro: e instanceof Error ? e.message : String(e) }),
  );
};
