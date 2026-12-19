// Coordenadas relativas al borde superior izquierdo de la primera página.
export function detectarMatricula(items) {
  const unica = values => values.size === 1 ? [...values][0] : '';
  const texto = items.map(item => item.text).join(' ');
  if (/WEB\s*-\s*EEP/i.test(texto)) {
    // La etiqueta del cupón está dibujada. El número debe repetirse arriba.
    const numero = (x0, x1, y0, y1) => unica(new Set(items
      .filter(({ x, y, text }) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && /^\d{4,15}$/.test(text))
      .map(item => item.text)));
    const cabecera = numero(.78, .98, 0, .045);
    const cupon = numero(.04, .20, .94, .99);
    return cabecera === cupon ? cabecera : '';
  }

  const patron = /\bmatr[ií]cula\b\s*(?:n(?:ro|o|[°º])\.?\s*)?[:#-]?\s*([a-z0-9]+(?:-[a-z0-9]+)*)(?=\s|$)/gi;
  const candidatos = Array.from(texto.matchAll(patron), match => match[1])
    .filter(valor => valor.length <= 40 && /\d/.test(valor));
  return unica(new Set(candidatos));
}
