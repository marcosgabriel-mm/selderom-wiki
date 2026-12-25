const EXTENSO = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];

/** número por extenso até doze; acima disso, algarismos */
export const extenso = (n: number) => EXTENSO[n] ?? String(n);
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
