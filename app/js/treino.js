// Tela e formulários de treino.
import { isoDate, fold } from './parser.js';
import { weekDays, shiftDate } from './reminders.js';
import { state, uid, upsert, save } from './store.js';
import { DEFAULT_SETS, defaultSets, volume, incomplete, periods, change, trend, dayGroup, groupOf } from './workout.js';

let tab = 'semana';
let date = isoDate(new Date());
let scale = 'semana';
let filter = ''; // '' = todos; 'e:nome' = exercício; 'g:nome' = grupo muscular
let ctx; // { esc, day, longDay, form, render, toast }

export const initTreino = (helpers) => (ctx = helpers);

const num = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const compact = (n) => (n >= 10000 ? `${num(n / 1000)} mil` : num(Math.round(n)));
const signed = (p) => (p === null ? '—' : `${p > 0.05 ? '+' : ''}${num(Math.round(p * 10) / 10)}%`);
const tone = (p) => (p === null ? '' : p > 5 ? 'entrada' : p < -5 ? 'negative' : '');
const STATUS = { evoluindo: ['▲ Evoluindo', 'entrada'], estagnado: ['● Estagnado', ''], declinio: ['▼ Em declínio', 'negative'] };

const onDay = (iso) => state.workouts.filter((w) => w.date === iso);
const setText = (s) => `${s.reps ?? '?'} × ${s.kg === null ? '?' : `${num(s.kg)} kg`}`;

function item(w) {
  const { esc } = ctx;
  const cardio = w.type === 'cardio';
  return `<li><button data-act="edit-workout" data-id="${w.id}">
    <span class="grow">${esc(w.name)}<small>${cardio ? 'Cardio' : w.sets.map(setText).join(' · ')}${incomplete(w) && !cardio ? ' · incompleto' : ''}</small></span>
    <b>${cardio ? `${w.minutes} min` : `${num(volume(w))} kg`}</b>
  </button></li>`;
}

function columns(values, labels, unit, highlight) {
  const top = Math.max(1, ...values);
  return `<div class="columns">${values.map((v, i) => `
    <div class="${i === highlight ? 'on' : ''}" title="${labels[i]}: ${num(v)} ${unit}">
      <small>${v ? compact(v) : ''}</small><span><i style="height:${(v / top) * 100}%"></i></span><small>${labels[i]}</small>
    </div>`).join('')}</div>`;
}

export function setGroup(value, day = date) {
  const name = value.trim().slice(0, 60);
  if (name) state.groups[day] = name;
  else delete state.groups[day];
  date = day;
  save();
  ctx.render();
}

export function showWorkoutDay(day) {
  date = day;
  tab = 'dia';
}

function weekTab() {
  const week = weekDays(date);
  return `
    <div class="month">
      <button data-act="workout-week" data-step="-1" aria-label="Semana anterior">‹</button>
      <h2>${ctx.day(week[0])} – ${ctx.day(week[6])}</h2>
      <button data-act="workout-week" data-step="1" aria-label="Próxima semana">›</button>
    </div>
    ${week.map((iso) => {
    const list = onDay(iso);
    const group = dayGroup(iso, state.workouts, state.groups);
    const weekday = ctx.day(iso, { weekday: 'long' }).replace('-feira', '');
    return `<section class="card folder ${iso === isoDate(new Date()) ? 'today' : ''}">
      <button data-act="open-workout-day" data-day="${iso}"><span>${weekday.replace(/^./, (c) => c.toUpperCase())}${group ? ` · ${ctx.esc(group)}` : ''}</span><small>${ctx.day(iso)} ›</small></button>
      ${list.length ? `<ul class="list">${list.map(item).join('')}</ul>` : '<p class="empty">Sem registro</p>'}
    </section>`;
  }).join('')}
    <p class="note">Toque num dia para registrar ou trocar o grupo muscular.</p>`;
}

function dayTab() {
  const list = onDay(date);
  const total = list.reduce((a, w) => a + volume(w), 0);
  const minutes = list.reduce((a, w) => a + (w.minutes || 0), 0);
  const week = weekDays(date);
  const labels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const vol = week.map((d) => onDay(d).reduce((a, w) => a + volume(w), 0));
  const min = week.map((d) => onDay(d).reduce((a, w) => a + (w.minutes || 0), 0));
  return `
    <div class="month">
      <button data-act="workout-day" data-step="-1" aria-label="Dia anterior">‹</button>
      <h2>${ctx.longDay(date)}</h2>
      <button data-act="workout-day" data-step="1" aria-label="Próximo dia">›</button>
    </div>
    <section class="card">
      <label>Grupo muscular do dia<input data-set="group" maxlength="60" list="muscles" placeholder="ex.: Peito" value="${ctx.esc(dayGroup(date, state.workouts, state.groups))}"></label>
      <datalist id="muscles">${['Peito', 'Perna', 'Costas', 'Ombro', 'Braço', 'Abdômen', 'Descanso'].map((m) => `<option value="${m}">`).join('')}</datalist>
      <div class="pair"><div class="stat"><span>Volume</span><strong>${num(total)} kg</strong></div><div class="stat"><span>Cardio</span><strong>${minutes} min</strong></div></div>
      ${list.length ? `<ul class="list">${list.map(item).join('')}</ul>` : '<p class="empty">Nada registrado. Diga “supino, 4 séries de 10 com 40 quilos” ou “30 minutos de esteira”.</p>'}
      <div class="row"><button data-act="new-strength">Adicionar exercício</button><button data-act="new-cardio">Adicionar cardio</button></div>
    </section>
    <section class="card"><h2>Volume por dia na semana (kg)</h2>${columns(vol, labels, 'kg', week.indexOf(date))}</section>
    <section class="card"><h2>Cardio por dia na semana (min)</h2>${columns(min, labels, 'min', week.indexOf(date))}</section>`;
}

function evolutionTab() {
  const { esc, day } = ctx;
  const names = [...new Map(state.workouts.filter((w) => w.type === 'strength').map((w) => [fold(w.name), w.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const muscles = [...new Set(state.workouts.filter((w) => w.type === 'strength').map((w) => groupOf(w, state.groups)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (!names.some(([k]) => `e:${k}` === filter) && !muscles.some((m) => `g:${fold(m)}` === filter)) filter = '';
  const matches = (w) => !filter || (filter.startsWith('e:') ? fold(w.name) === filter.slice(2) : fold(groupOf(w, state.groups) || '') === filter.slice(2));
  const strength = state.workouts.filter((w) => w.type === 'strength' && matches(w));
  const oneExercise = filter.startsWith('e:');
  const option = (value, name) => `<option value="${esc(value)}" ${value === filter ? 'selected' : ''}>${esc(name)}</option>`;
  const cardio = state.workouts.filter((w) => w.type === 'cardio');
  const [n, size] = scale === 'semana' ? [8, 4] : [6, 3];
  const span = scale === 'semana' ? `nas últimas ${size} semanas completas` : `nos últimos ${size} meses completos`;
  const label = (p) => (scale === 'semana' ? day(p.start, { day: '2-digit', month: '2-digit' }) : day(p.start, { month: 'short' }).replace('.', ''));
  const first = (list) => list.map((w) => w.date).sort()[0];

  const block = (title, list, key, suffix) => {
    const data = periods(list, scale, n);
    const t = trend(data, size, first(list), key);
    return `<section class="card"><h2>${title}</h2>
      <p class="verdict">${t ? `<b class="${STATUS[t.status][1]}">${STATUS[t.status][0]}</b> <span>tendência de ${signed(t.percent)} ${span}</span>`
    : `<span>Ainda não há histórico suficiente: preciso de registros ${span}.</span>`}</p>
      ${columns(data.map((p) => p[key]), data.map(label), suffix, n - 1)}
      <table class="compare">
        <tr><th>${scale === 'semana' ? 'Semana de' : 'Mês'}</th><th>${suffix === 'kg' ? 'Volume' : 'Tempo'}</th>${oneExercise && key === 'volume' ? '<th>Peso máx.</th>' : ''}<th>Variação</th></tr>
        ${data.map((p, i) => ({ p, prev: data[i - 1] })).slice(1).reverse().map(({ p, prev }) => {
    const c = p[key] || prev[key] ? change(p[key], prev[key]) : null;
    return `<tr><th scope="row">${label(p)}${p.partial ? ' <small>parcial</small>' : ''}</th><td>${num(p[key])} ${suffix}</td>${oneExercise && key === 'volume' ? `<td>${p.maxKg ? `${num(p.maxKg)} kg` : '—'}</td>` : ''}<td class="${p.partial ? '' : tone(c)}">${signed(c)}</td></tr>`;
  }).join('')}
      </table></section>`;
  };

  return `
    <div class="tabs">
      <button data-act="workout-scale" data-scale="semana" aria-pressed="${scale === 'semana'}">Semana a semana</button>
      <button data-act="workout-scale" data-scale="mes" aria-pressed="${scale === 'mes'}">Mês a mês</button>
    </div>
    <label class="filter">Comparar<select data-set="exercise"><option value="">Todos (volume total)</option>
      <optgroup label="Grupo muscular">${muscles.map((m) => option(`g:${fold(m)}`, m)).join('')}</optgroup>
      <optgroup label="Exercício">${names.map(([k, name]) => option(`e:${k}`, name)).join('')}</optgroup></select></label>
    ${block(oneExercise ? 'Volume do exercício' : filter ? 'Volume do grupo' : 'Volume de musculação', strength, 'volume', 'kg')}
    ${block('Cardio', cardio, 'minutes', 'min')}
    <p class="note">Evoluindo: alta acima de 5%. Estagnado: até 5% para mais ou para menos. Em declínio: queda acima de 5%. Uma semana leve de propósito também reduz o volume.</p>`;
}

export const treinoScreen = () => `
  <div class="tabs">
    <button data-act="workout-tab" data-tab="semana" aria-pressed="${tab === 'semana'}">Semana</button>
    <button data-act="workout-tab" data-tab="dia" aria-pressed="${tab === 'dia'}">Dia</button>
    <button data-act="workout-tab" data-tab="evolucao" aria-pressed="${tab === 'evolucao'}">Evolução</button>
  </div>
  ${tab === 'semana' ? weekTab() : tab === 'dia' ? dayTab() : evolutionTab()}`;

export function setExercise(value) {
  filter = value;
  ctx.render();
}

const setRow = (s) => `<tr>
  <th scope="row"></th>
  <td><input name="reps" type="number" inputmode="numeric" min="1" max="999" aria-label="Repetições" value="${s.reps ?? ''}"></td>
  <td><input name="kg" type="number" inputmode="decimal" min="0" max="9999" step="any" aria-label="Peso em kg" value="${s.kg ?? ''}"></td>
  <td class="vol"></td>
  <td><button type="button" class="remove" aria-label="Apagar série">×</button></td>
</tr>`;

export function strengthForm(entry, heard) {
  const { esc, form, toast } = ctx;
  const saved = state.workouts.some((w) => w.id === entry.id);
  const names = [...new Set(state.workouts.filter((w) => w.type === 'strength').map((w) => w.name))];
  const root = form(saved ? 'Editar exercício' : 'Novo exercício', `
    ${heard ? `<p class="heard">“${esc(heard)}”</p>` : ''}
    <label>Exercício<input name="name" maxlength="80" required list="exercises" value="${esc(entry.name)}"></label>
    <datalist id="exercises">${names.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    <label>Data<input name="date" type="date" required value="${entry.date}"></label>
    <table class="sets">
      <thead><tr><th>Série</th><th>Reps</th><th>Peso (kg)</th><th>Volume</th><th></th></tr></thead>
      <tbody>${(entry.sets.length ? entry.sets : Array.from({ length: DEFAULT_SETS }, () => ({ reps: null, kg: null }))).map(setRow).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th><td class="reps"></td><td></td><td class="total"></td><td></td></tr></tfoot>
    </table>
    <button type="button" class="add">+ série</button>`,
  (_, el) => {
    const value = (i) => (i.value === '' ? null : Number(i.value));
    const sets = [...el.querySelectorAll('tbody tr')]
      .map((tr) => ({ reps: value(tr.querySelector('[name=reps]')), kg: value(tr.querySelector('[name=kg]')) }))
      .filter((s) => s.reps !== null || s.kg !== null);
    const name = el.querySelector('[name=name]').value.trim();
    if (!sets.length || !name) {
      toast('Preencha o exercício e pelo menos uma série.');
      return false;
    }
    date = el.querySelector('[name=date]').value;
    tab = 'dia';
    upsert('workouts', { id: entry.id, type: 'strength', date, name, sets });
    toast('Treino salvo.');
  },
  saved ? `<button class="danger" data-act="delete" data-list="workouts" data-id="${entry.id}">Excluir</button>` : '');

  const body = root.querySelector('tbody');
  const totals = () => {
    let reps = 0;
    let total = 0;
    [...body.rows].forEach((tr, i) => {
      const r = Number(tr.querySelector('[name=reps]').value);
      const v = r * Number(tr.querySelector('[name=kg]').value);
      reps += r;
      total += v;
      tr.cells[0].textContent = i + 1;
      tr.querySelector('.vol').textContent = v ? `${num(v)} kg` : '—';
    });
    root.querySelector('tfoot .reps').textContent = reps;
    root.querySelector('tfoot .total').textContent = `${num(total)} kg`;
  };
  // Exercício novo com séries iguais: o que se digita na 1ª vale para as que não foram mexidas.
  if (!saved && new Set(entry.sets.map(setText)).size <= 1) {
    body.addEventListener('input', (ev) => {
      const { name } = ev.target;
      if (ev.target.closest('tr') !== body.rows[0]) return void (ev.target.dataset.own = '1');
      for (const tr of [...body.rows].slice(1)) {
        const input = tr.querySelector(`[name=${name}]`);
        if (!input.dataset.own) input.value = ev.target.value;
      }
    });
  }
  body.addEventListener('input', totals);
  body.addEventListener('click', (ev) => {
    const button = ev.target.closest('.remove');
    if (!button) return;
    button.closest('tr').remove();
    totals();
  });
  root.querySelector('.add').addEventListener('click', () => {
    body.insertAdjacentHTML('beforeend', setRow({ reps: null, kg: null }));
    totals();
    body.lastElementChild.querySelector('input').focus();
  });
  totals();
}

export function cardioForm(entry, heard) {
  const { esc, form, toast } = ctx;
  const saved = state.workouts.some((w) => w.id === entry.id);
  form(saved ? 'Editar cardio' : 'Novo cardio', `
    ${heard ? `<p class="heard">“${esc(heard)}”</p>` : ''}
    <label>Atividade<input name="name" maxlength="80" required value="${esc(entry.name)}"></label>
    <label>Minutos<input name="minutes" type="number" inputmode="numeric" min="1" max="1440" required value="${entry.minutes ?? ''}"></label>
    <label>Data<input name="date" type="date" required value="${entry.date}"></label>`,
  (v) => {
    date = v.date;
    tab = 'dia';
    upsert('workouts', { id: entry.id, type: 'cardio', date, name: v.name.trim() || 'Cardio', minutes: Math.round(Number(v.minutes)) });
    toast('Cardio salvo.');
  },
  saved ? `<button class="danger" data-act="delete" data-list="workouts" data-id="${entry.id}">Excluir</button>` : '');
}

// Comando de voz já interpretado.
export function workoutCommand(cmd, heard) {
  if (cmd.type === 'cardio') return cardioForm({ id: uid(), name: cmd.name, minutes: cmd.minutes, date: cmd.date }, heard);
  const same = (w) => w.type === 'strength' && w.date === cmd.date;
  if (cmd.type === 'set') {
    const last = state.workouts.filter(same).at(-1);
    if (last) return strengthForm({ ...last, sets: [...last.sets, ...cmd.sets] }, heard);
    return strengthForm({ id: uid(), name: '', date: cmd.date, sets: cmd.sets }, heard);
  }
  // Mesmo exercício no mesmo dia: junta as séries.
  const existing = state.workouts.find((w) => same(w) && fold(w.name) === fold(cmd.name));
  strengthForm(existing ? { ...existing, sets: [...existing.sets, ...cmd.sets] } : { id: uid(), name: cmd.name, date: cmd.date, sets: defaultSets(cmd.sets, cmd.counted) }, heard);
}

export const treinoActions = {
  'workout-tab': (el) => { tab = el.dataset.tab; ctx.render(); },
  'workout-scale': (el) => { scale = el.dataset.scale; ctx.render(); },
  'workout-week': (el) => { date = shiftDate(date, 'semana', Number(el.dataset.step)); ctx.render(); },
  'open-workout-day': (el) => { showWorkoutDay(el.dataset.day); ctx.render(); scrollTo(0, 0); },
  'workout-day': (el) => {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + Number(el.dataset.step));
    date = isoDate(d);
    ctx.render();
  },
  'new-strength': () => strengthForm({ id: uid(), name: '', date, sets: [] }),
  'new-cardio': () => cardioForm({ id: uid(), name: '', minutes: null, date }),
  'edit-workout': (el) => {
    const w = state.workouts.find((x) => x.id === el.dataset.id);
    (w.type === 'cardio' ? cardioForm : strengthForm)(w);
  },
};
