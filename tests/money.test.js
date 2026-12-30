import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, DEFAULT_CATEGORIES as cats } from '../app/js/parser.js';
import { balances, openBill, moodOf, flow } from '../app/js/wallet.js';
import { muscleOf, dayGroup } from '../app/js/workout.js';
import { pagesRead } from '../app/js/reading.js';

const now = new Date(2026, 11, 30, 10, 0);
const p = (text) => parseCommand(text, { now });
const got = (text) => { const r = p(text); return [r.categoryId, r.method, r.cents, r.description]; };

test('forma de pagamento', () => {
  assert.deepEqual(got('gastei 80 no mercado no cartão de crédito'), ['mercado', 'credito', 8000, 'Mercado']);
  assert.deepEqual(got('gastei 80 no mercado no débito'), ['mercado', 'debito', 8000, 'Mercado']);
  assert.deepEqual(got('paguei 20 em dinheiro na padaria'), ['mercado', 'dinheiro', 2000, 'Padaria']);
  assert.deepEqual(got('recebi 3000 de salário no pix'), ['salario', 'debito', 300000, 'Salário']);
  assert.equal(p('gastei 80 no mercado no cartão').method, null);
  assert.equal(p('gastei 80 no mercado').method, null);
});

test('saque, depósito e fatura', () => {
  assert.deepEqual(got('saquei 200'), ['saque', null, 20000, 'Saque']);
  assert.deepEqual(got('depositei 100 reais'), ['deposito', null, 10000, 'Depósito']);
  assert.equal(p('depositei 200 na poupança').categoryId, 'poupanca');
  assert.deepEqual(got('paguei a fatura do cartão 500 reais'), ['fatura', null, 50000, 'Fatura do cartão']);
  assert.equal(p('me lembre de pagar a fatura dia 5').type, 'event');
});

test('saldos', () => {
  const wallet = { dinheiro: 10000, virtual: 100000, date: '2026-12-30', at: 5 };
  const mv = (categoryId, cents, method = null, date = '2026-12-30', at = 10) => ({ categoryId, cents, method, date, at });
  const list = [
    mv('mercado', 2000, 'dinheiro'), mv('mercado', 3000, 'debito'), mv('lazer', 7000, 'credito'),
    mv('salario', 50000, 'debito'), mv('saque', 20000), mv('deposito', 1000), mv('fatura', 5000),
    mv('mercado', 999, 'dinheiro', '2026-12-29'), mv('mercado', 999, 'dinheiro', '2026-12-30', 1), mv('mercado', 500),
  ];
  assert.deepEqual(balances(wallet, list, cats), { dinheiro: 27000, virtual: 123000, semForma: 1 });
  assert.equal(openBill(list, cats), 2000);
  assert.equal(balances(null, list, cats), null);
});

test('páginas lidas e grifo por voz', () => {
  const pages = (t) => { const r = p(t); return [r.type, r.book, r.start, r.end]; };
  assert.deepEqual(pages('li Dom Casmurro da página 10 à 25'), ['pages', 'Dom Casmurro', 10, 25]);
  assert.deepEqual(pages('estou lendo O Hobbit, comecei na página 5 e parei na página 30'), ['pages', 'O Hobbit', 5, 30]);
  assert.deepEqual(pages('parei na página cinquenta'), ['pages', '', null, 50]);
  assert.equal(pagesRead({ start: 10, end: 25 }), 16);
  assert.equal(p('grifar').type, 'highlight');
});

test('grupo muscular', () => {
  assert.deepEqual([p('hoje é treino de costas').type, p('hoje é treino de costas').group], ['group', 'Costas']);
  assert.equal(p('treino de peito e tríceps').group, 'Peito e tríceps');
  assert.equal(p('amanhã treino de perna às 7').type, 'event');
  assert.equal(muscleOf('Supino reto'), 'Peito');
  assert.equal(muscleOf('Leg press'), 'Perna');
  const w = [{ type: 'strength', date: '2026-12-28', name: 'Supino' }];
  assert.equal(dayGroup('2026-12-28', w, {}), 'Peito');
  assert.equal(dayGroup('2026-12-28', w, { '2026-12-28': 'Costas' }), 'Costas');
});

test('humor do mascote', () => {
  const mv = (categoryId, cents, method = 'debito') => ({ categoryId, cents, method, date: '2026-12-30', at: 10 });
  const mood = (wallet, list) => moodOf(wallet, list, cats, '2026-12');
  const wallet = { dinheiro: 0, virtual: 1000, date: '2026-12-30', at: 5 };
  assert.equal(mood(null, []), 'tranquila');
  assert.equal(mood(null, [mv('salario', 100)]), 'feliz');
  assert.equal(mood(null, [mv('mercado', 100)]), 'triste');
  assert.equal(mood(wallet, []), 'feliz');
  assert.equal(mood(wallet, [mv('mercado', 2000)]), 'triste');
  assert.equal(mood(wallet, [mv('mercado', 2000, 'credito')]), 'triste');
  assert.equal(mood(wallet, [mv('mercado', 1000)]), 'tranquila');
});

test('entrada falada vai para o banco, salvo se disser dinheiro', () => {
  assert.equal(p('recebi 3000 de salário').method, 'debito');
  assert.equal(p('recebi 50 em dinheiro').method, 'dinheiro');
  assert.equal(p('gastei 80 no mercado').method, null);
});

test('resultado do mês em dinheiro e no banco', () => {
  const mv = (categoryId, cents, method) => ({ categoryId, cents, method, date: '2026-11-10', at: 0 });
  const b = flow([mv('salario', 100000, 'debito'), mv('mercado', 3000, 'dinheiro'), mv('lazer', 5000, 'credito'), mv('saque', 10000, null)], cats);
  assert.deepEqual([b.dinheiro, b.virtual], [7000, 90000]);
});
