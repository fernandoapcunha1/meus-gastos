/**
 * Tamanho de fonte para `text` caber em `width` px numa linha, sem passar de `base`.
 * Substitui o `adjustsFontSizeToFit`, que no Android calcula mal a altura e o texto
 * invade a linha de baixo. `ratio`: largura media de um caractere em relacao a fonte.
 */
export function fitFont(text: string, width: number, base: number, ratio = 0.62): number {
  const fit = width / Math.max(text.length * ratio, 1);
  return Math.max(10, Math.min(base, Math.floor(fit)));
}
