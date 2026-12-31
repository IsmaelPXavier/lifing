import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleEvent, googleId, isClientId } from '../app/js/gevent.js';

const minutes = (e) => e.reminders.overrides.map((o) => o.minutes);

test('compromisso com horário', () => {
  const e = googleEvent({ title: 'Dentista', date: '2026-12-31', time: '23:30' }, [2880, 180], 'America/Sao_Paulo');
  assert.equal(e.start.dateTime, '2026-12-31T23:30:00');
  assert.equal(e.end.dateTime, '2027-01-01T00:30:00');
  assert.deepEqual(minutes(e), [2880, 180, 0]);
});

test('dia inteiro avisa às 9h', () => {
  const e = googleEvent({ title: 'Vence', date: '2026-02-28', time: null }, [2880, 1440, 60], 'America/Sao_Paulo');
  assert.deepEqual([e.start.date, e.end.date], ['2026-02-28', '2026-03-01']);
  assert.deepEqual(minutes(e), [2340, 900]);
});

test('no máximo 5 avisos, id aceito pelo Google e formato do ID do cliente', () => {
  assert.deepEqual(minutes(googleEvent({ title: 'x', date: '2026-01-01', time: '10:00' }, [2880, 1440, 180, 60, 15], 'UTC')), [2880, 1440, 180, 60, 0]);
  assert.match(googleId('mz9wxy-_Ab'), /^[a-v0-9]{5,1024}$/);
  assert.ok(isClientId('123-abc.apps.googleusercontent.com'));
  assert.ok(!isClientId('GOCSPX-segredo'));
});
