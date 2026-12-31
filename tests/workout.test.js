import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../app/js/parser.js';
import { volume, periods, trend, defaultSets } from '../app/js/workout.js';

const now = new Date(2026, 11, 30, 10, 0); // quarta, 30/12/2026
const p = (text) => parseCommand(text, { now });
const sets = (...list) => list.map(([reps, kg]) => ({ reps, kg }));

const cases = [
  ['supino, 4 séries de 10 com 40 quilos', 'Supino', sets([10, 40], [10, 40], [10, 40], [10, 40])],
  ['supino primeira série 8 repetições com 20 kg segunda série 15 repetições com 30 kg', 'Supino', sets([8, 20], [15, 30])],
  ['supino na 1 série 8 repetições com 20 kg e na 2 série 15 repetições com 30kg', 'Supino', sets([8, 20], [15, 30])],
  ['supino 1ª série oito repetições com vinte quilos, 2ª série quinze com trinta', 'Supino', sets([8, 20], [15, 30])],
  ['fiz agachamento 8 repetições com 60 quilos, 6 repetições com 70 quilos', 'Agachamento', sets([8, 60], [6, 70])],
  ['leg press 3x12 com 100', 'Leg press', sets([12, 100], [12, 100], [12, 100])],
  ['rosca direta 3 séries de 12 repetições com 12,5 kg', 'Rosca direta', sets([12, 12.5], [12, 12.5], [12, 12.5])],
  ['remada com 30 quilos', 'Remada', sets([null, 30])],
  ['desenvolvimento 10 repetições', 'Desenvolvimento', sets([10, null])],
];
for (const [text, name, expected] of cases) {
  test(`treino: ${text}`, () => {
    const { counted, ...cmd } = p(text);
    assert.deepEqual(cmd, { type: 'strength', name, sets: expected, date: '2026-12-30' });
  });
}

test('série a mais, data e volume', () => {
  assert.deepEqual(p('mais uma, 15 com 30'), { type: 'set', sets: sets([15, 30]), date: '2026-12-30' });
  assert.deepEqual(p('mais uma série de 10 com 35 quilos').sets, sets([10, 35]));
  assert.equal(p('ontem supino 3 séries de 10 com 40 quilos').date, '2026-12-29');
  assert.equal(volume({ sets: sets([8, 20], [15, 30], [null, 50]) }), 610);
});

test('cardio', () => {
  const got = (t) => [p(t).type, p(t).name, p(t).minutes];
  assert.deepEqual(got('30 minutos de esteira'), ['cardio', 'Esteira', 30]);
  assert.deepEqual(got('fiz meia hora de bicicleta'), ['cardio', 'Bicicleta', 30]);
  assert.deepEqual(got('cardio 1 hora e 10 minutos'), ['cardio', 'Cardio', 70]);
});

test('não confunde com gastos e compromissos', () => {
  assert.equal(p('gastei 100 reais na academia').type, 'expense');
  assert.equal(p('corrida dia 10 às 7h').type, 'event');
  assert.equal(p('me lembre de caminhar 30 minutos amanhã').type, 'event');
  assert.equal(p('consulta dia 10 às 15h').type, 'event');
  assert.equal(p('começar leitura').type, 'reading');
});

test('períodos e tendência', () => {
  const w = (date, kg) => ({ type: 'strength', date, sets: sets([10, kg]) });
  const judge = (kgs) => {
    const list = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'].map((d, i) => w(d, kgs[i]));
    return trend(periods(list, 'semana', 8, now), 4, '2026-12-01').status;
  };
  assert.equal(judge([40, 44, 48, 52]), 'evoluindo');
  assert.equal(judge([50, 51, 49, 50]), 'estagnado');
  assert.equal(judge([52, 51, 50, 49]), 'declinio');
  assert.equal(trend(periods([w('2026-12-22', 40)], 'semana', 8, now), 4, '2026-12-22'), null);
  const months = periods([w('2026-10-05', 40)], 'mes', 6, now);
  assert.equal(months[3].start, '2026-10-01');
  assert.equal(months[3].end, '2026-10-31');
  assert.equal(months[5].partial, true);
});

test('mês começado pela metade fica fora da tendência', () => {
  const list = periods([{ type: 'strength', date: '2026-09-20', sets: sets([10, 40]) }], 'mes', 6, now);
  // set, out, nov são os completos; setembro começou no dia 20 e não conta.
  assert.equal(trend(list, 3, '2026-09-20'), null);
});

test('4 séries por padrão', () => {
  const sets = (text) => { const c = parseCommand(text); return defaultSets(c.sets, c.counted).length; };
  assert.equal(sets('supino 8 repetições com 20 quilos'), 4);
  assert.equal(sets('supino 3 séries de 10 com 20 quilos'), 3);
  assert.equal(sets('supino 1 série de 10 com 20 quilos'), 1);
  assert.equal(sets('supino primeira série 8 com 20 quilos, segunda série 15 com 30 quilos'), 2);
});
