export const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * Espera a rolagem sossegar (no máximo `limite` ms). É para trabalho que prende a placa de vídeo:
 * parado, um quadro longo não se nota; no meio do movimento, trava.
 */
export async function sossego(limite = 3000) {
  let y = scrollY;
  for (let quieto = 0, t = 0; quieto < 3 && t < limite; t += 60) {
    await espera(60);
    quieto = scrollY === y ? quieto + 1 : 0;
    y = scrollY;
  }
}
