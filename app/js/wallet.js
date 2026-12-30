// Dinheiro físico e virtual (conta, Pix e cartões). Sem DOM.
import { kindOf } from './money.js';

export const METHODS = { dinheiro: 'Dinheiro', debito: 'Débito ou Pix', credito: 'Cartão de crédito' };
// Trocas entre os saldos: não são gasto nem receita.
export const MOVES = ['saque', 'deposito', 'fatura'];

export const needsMethod = (categories, categoryId) => !MOVES.includes(categoryId) && kindOf(categories, categoryId) !== 'ignorar';

// O que entra na conta do saldo: só o que aconteceu depois de o saldo inicial ser informado.
const counts = (m, w) => m.date > w.date || (m.date === w.date && (m.at || 0) > w.at);

export function balances(wallet, movements, categories) {
  if (!wallet) return null;
  const b = { dinheiro: wallet.dinheiro, virtual: wallet.virtual, semForma: 0 };
  for (const m of movements.filter((x) => counts(x, wallet))) {
    const c = m.cents;
    if (m.categoryId === 'saque') {
      b.virtual -= c;
      b.dinheiro += c;
    } else if (m.categoryId === 'deposito') {
      b.dinheiro -= c;
      b.virtual += c;
    } else if (m.categoryId === 'fatura') b.virtual -= c;
    else if (needsMethod(categories, m.categoryId)) {
      const sign = kindOf(categories, m.categoryId) === 'entrada' ? 1 : -1;
      if (!m.method) b.semForma++;
      else if (m.method === 'dinheiro') b.dinheiro += sign * c;
      else if (m.method === 'debito' || sign > 0) b.virtual += sign * c;
    }
  }
  return b;
}

// Compras no crédito ainda não pagas.
export function openBill(movements, categories) {
  const sorted = [...movements].sort((a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0));
  return sorted.reduce((debt, m) => {
    if (m.categoryId === 'fatura') return Math.max(0, debt - m.cents);
    const spends = needsMethod(categories, m.categoryId) && kindOf(categories, m.categoryId) !== 'entrada';
    return m.method === 'credito' && spends ? debt + m.cents : debt;
  }, 0);
}
