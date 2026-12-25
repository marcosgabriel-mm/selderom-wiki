export const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * Espera a rolagem sossegar (no máximo `limite` ms). É para trabalho que prende a placa de vídeo:
 * parado, um quadro longo não se nota; no meio do movimento, trava. Responde se sossegou mesmo ou só venceu o prazo.
 * Cada conferida espera um quadro novo: durante uma trava o relógio anda e a rolagem não, e isso parecia uma pausa.
 */
export async function sossego(limite = 3000) {
  let y = scrollY;
  let quieto = 0;
  for (const t0 = performance.now(); quieto < 3 && performance.now() - t0 < limite; ) {
    await espera(60);
    if (!document.hidden) await Promise.race([new Promise(requestAnimationFrame), espera(1000)]);
    quieto = scrollY === y ? quieto + 1 : 0;
    y = scrollY;
  }
  return quieto >= 3;
}
