// Regras de entradas e saídas. Sem DOM.
export const KINDS = {
  entrada: 'Entrada',
  gasto: 'Gasto',
  saida: 'Saída que não é gasto',
  ignorar: 'Não contar',
};

export const kindOf = (categories, id) => categories.find((c) => c.id === id)?.kind ?? 'gasto';

// "Saídas" inclui os gastos; o saldo é entradas menos saídas.
export function totals(movements, categories) {
  const by = { entrada: 0, gasto: 0, saida: 0, ignorar: 0 };
  for (const m of movements) by[kindOf(categories, m.categoryId)] += m.cents;
  const saidas = by.gasto + by.saida;
  return { entradas: by.entrada, saidas, gasto: by.gasto, saldo: by.entrada - saidas };
}

// Para onde vão os lançamentos de uma categoria excluída, sem mudar os totais.
export function fallbackCategory(categories, removed) {
  const preferred = { entrada: 'outras-entradas', gasto: 'outros', saida: 'poupanca', ignorar: 'transferencias' };
  const others = categories.filter((c) => c.id !== removed.id && c.kind === removed.kind);
  return (others.find((c) => c.id === preferred[removed.kind]) || others[0])?.id ?? 'outros';
}

// Fatias da pizza: as 5 maiores e o resto somado. Recebe [[id, centavos]] já em ordem decrescente.
export function slices(byCategory, max = 5) {
  const top = byCategory.slice(0, max).map(([id, cents]) => ({ id, cents }));
  const rest = byCategory.slice(max);
  if (rest.length) top.push({ id: rest.length === 1 ? rest[0][0] : null, cents: rest.reduce((a, [, v]) => a + v, 0), rest: true });
  return top;
}
