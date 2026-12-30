// Fala sobre leitura. Sem DOM.

// "li Dom Casmurro da página 10 à 25" -> livro, início e fim. Recebe o texto e sua versão sem acentos.
export function parsePages(text, f) {
  if (!/\bpaginas?\b/.test(f)) return null;
  if (!/\b(li|lendo|leitura|livro|parei|comecei|terminei)\b|\bda pagina\b/.test(f)) return null;
  let start = null;
  let end = null;
  const spans = [];
  const take = (re) => {
    const m = re.exec(f);
    if (m) spans.push([m.index, m.index + m[0].length]);
    return m;
  };
  let m = take(/\b(?:da|de|das) paginas? (\d+) (?:ate |a |ao )(?:a )?(?:pagina )?(\d+)/);
  if (m) [start, end] = [Number(m[1]), Number(m[2])];
  else {
    if ((m = take(/\b(?:comecei|iniciei|comecando)(?: (?:na|da|pela))? pagina (\d+)/))) start = Number(m[1]);
    if ((m = take(/\b(?:parei|terminei|fui|cheguei)(?: (?:na|ate a|a))? pagina (\d+)/))) end = Number(m[1]);
    if (start === null && end === null && (m = take(/\bate a pagina (\d+)/))) end = Number(m[1]);
  }
  if (start === null && end === null) return null;
  return { start, end, spans };
}

export const pagesRead = (p) => (p.start !== null && p.end !== null && p.end >= p.start ? p.end - p.start + 1 : 0);
