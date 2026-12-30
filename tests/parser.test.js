import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, wordsToDigits, DEFAULT_CATEGORIES } from '../app/js/parser.js';
import { dueEvents, pastLeads, readingDue, streak, calendarLink, weekDays, monthWeeks, shiftDate } from '../app/js/reminders.js';
import { totals, fallbackCategory, slices } from '../app/js/money.js';

const now = new Date(2026, 11, 30, 10, 0); // quarta, 30/12/2026
const p = (text, categories) => parseCommand(text, { now, categories });
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));

const expenses = [
  ['gastei 80 no mercado', 8000, 'mercado', '2026-12-30', 'Mercado'],
  ['Gastei R$ 1.250,50 no cartão', 125050, 'outros', '2026-12-30', 'Outros'],
  ['paguei cento e vinte e cinco reais de luz ontem', 12500, 'contas', '2026-12-29', 'Luz'],
  ['comprei um presente de 50 reais', 5000, 'presentes', '2026-12-30', 'Presente'],
  ['abasteci 200 reais', 20000, 'combustivel', '2026-12-30', 'Abasteci'],
  ['mercado 45 reais e 90 centavos', 4590, 'mercado', '2026-12-30', 'Mercado'],
  ['gastei 2 mil na parcela do financiamento', 200000, 'dividas', '2026-12-30', 'Parcela do financiamento'],
  ['gastei 30 na farmácia dia 5', 3000, 'saude', '2026-12-05', 'Farmácia'],
  ['paguei 90 da consulta', 9000, 'saude', '2026-12-30', 'Consulta'],
];
for (const [text, cents, categoryId, date, description] of expenses) {
  test(`gasto: ${text}`, () => {
    assert.deepEqual(pick(p(text), ['type', 'cents', 'categoryId', 'date', 'description']), { type: 'expense', cents, categoryId, date, description });
  });
}

const events = [
  ['consulta dia 10 às 15h', 'Consulta', '2027-01-10', '15:00'],
  ['agendar dentista amanhã às nove e meia', 'Dentista', '2026-12-31', '09:30'],
  ['reunião sexta às 14h30', 'Reunião', '2027-01-01', '14:30'],
  ['marcar consulta no dia 5 de março às 3 da tarde', 'Consulta', '2027-03-05', '15:00'],
  ['me lembre de pagar o aluguel dia 5', 'Pagar o aluguel', '2027-01-05', null],
  ['aniversário da Ana 12/02', 'Aniversário da Ana', '2027-02-12', null],
  ['pagar boleto de 200 reais dia 10', 'Pagar boleto de 200 reais', '2027-01-10', null],
  ['jantar hoje às 8 da noite', 'Jantar', '2026-12-30', '20:00'],
  ['reunião às 9', 'Reunião', '2026-12-31', '09:00'],
  ['médico daqui a duas semanas ao meio-dia', 'Médico', '2027-01-13', '12:00'],
];
for (const [text, title, date, time] of events) {
  test(`agenda: ${text}`, () => {
    assert.deepEqual(pick(p(text), ['type', 'title', 'date', 'time']), { type: 'event', title, date, time });
  });
}

test('categorias por voz', () => {
  assert.deepEqual(p('criar categoria pet'), { type: 'category', name: 'Pet' });
  assert.deepEqual(p('Adicionar uma nova categoria chamada material escolar.'), { type: 'category', name: 'Material escolar' });
  const cats = [...DEFAULT_CATEGORIES, { id: 'c-pet', name: 'Pet', keywords: [] }];
  assert.equal(p('gastei 60 com pet', cats).categoryId, 'c-pet');
});

test('leitura, desconhecido e sem valor', () => {
  assert.equal(p('começar leitura').type, 'reading');
  assert.equal(p('bom dia').type, 'unknown');
  assert.equal(p('').type, 'unknown');
  assert.equal(p('gastei no mercado').cents, null);
});

test('números por extenso', () => {
  assert.equal(wordsToDigits('quinze e trinta'), '15 e 30');
  assert.equal(wordsToDigits('dois mil e quinhentos reais'), '2500 reais');
  assert.equal(wordsToDigits('um presente'), 'um presente');
});

test('avisos disparam uma vez só', () => {
  const e = { date: '2026-12-30', time: '10:30', fired: [] };
  e.fired = pastLeads(e, [1440, 60], now);
  assert.deepEqual(e.fired, [1440, 60]);
  assert.equal(dueEvents([e], [1440, 60], now).length, 0);
  assert.equal(dueEvents([e], [1440, 60], new Date(2026, 11, 30, 10, 30)).length, 1);
  assert.equal(dueEvents([e], [1440, 60], new Date(2026, 11, 30, 10, 31)).length, 0);
});

test('lembrete de leitura e sequência', () => {
  const r = { remind: true, time: '09:00', goal: 30, lastReminder: null, log: {} };
  assert.equal(readingDue(r, now), true);
  assert.equal(readingDue({ ...r, log: { '2026-12-30': 30 } }, now), false);
  assert.equal(streak({ '2026-12-28': 30, '2026-12-29': 31 }, 30, now), 2);
});

test('link da Google Agenda', () => {
  const url = new URL(calendarLink({ title: 'Consulta', date: '2027-01-10', time: '15:00' }));
  assert.equal(url.searchParams.get('dates'), '20270110T150000/20270110T160000');
  const allDay = new URL(calendarLink({ title: 'x', date: '2026-12-31', time: null }));
  assert.equal(allDay.searchParams.get('dates'), '20261231/20270101');
});

test('semana e mês da agenda', () => {
  assert.deepEqual(weekDays('2026-12-30').filter((_, i) => i === 0 || i === 6), ['2026-12-27', '2027-01-02']);
  const weeks = monthWeeks('2026-12-15');
  assert.equal(weeks.length, 5);
  assert.equal(weeks[0][0], '2026-11-29');
  assert.equal(weeks[4][6], '2027-01-02');
  assert.equal(monthWeeks('2026-02-01').length, 4);
  assert.equal(shiftDate('2026-12-30', 'semana', 1), '2027-01-06');
  assert.equal(shiftDate('2027-01-31', 'mes', 1), '2027-02-01');
});

test('entradas e saídas por voz', () => {
  const got = (t) => pick(p(t), ['cents', 'categoryId', 'description']);
  assert.deepEqual(got('recebi 3.000 de salário'), { cents: 300000, categoryId: 'salario', description: 'Salário' });
  assert.deepEqual(got('caiu o salário de 2 mil'), { cents: 200000, categoryId: 'salario', description: 'Salário' });
  assert.equal(p('ganhei 150 de freela').categoryId, 'renda-extra');
  assert.equal(p('recebi 40 do João').categoryId, 'outras-entradas');
  assert.equal(p('guardei 200 na poupança').categoryId, 'poupanca');
  assert.equal(p('transferi 500 reais entre minhas contas').categoryId, 'transferencias');
  assert.equal(p('paguei 90 de luz').categoryId, 'contas');
});

test('totais do mês', () => {
  const m = [['salario', 300000], ['mercado', 8000], ['poupanca', 20000], ['transferencias', 50000]].map(([categoryId, cents]) => ({ categoryId, cents }));
  assert.deepEqual(totals(m, DEFAULT_CATEGORIES), { entradas: 300000, saidas: 28000, gasto: 8000, saldo: 272000 });
  assert.equal(fallbackCategory(DEFAULT_CATEGORIES, { id: 'c-x', kind: 'entrada' }), 'outras-entradas');
});

test('fatias da pizza', () => {
  const data = [70, 60, 50, 40, 30, 20, 10].map((v, i) => [`c${i}`, v]);
  assert.equal(slices(data).length, 6);
  assert.deepEqual(slices(data)[5], { id: null, cents: 30, rest: true });
  assert.equal(slices(data.slice(0, 6))[5].id, 'c5');
  assert.equal(slices(data.slice(0, 2)).length, 2);
});
