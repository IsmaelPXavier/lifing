// Regras do treino: interpretação da fala, volume e comparação entre períodos. Sem DOM.
import { isoDate } from './parser.js';
import { weekDays, shiftDate } from './reminders.js';

const NUM = '(\\d+(?:[.,]\\d+)?)';
const KG = '(?:kg|quilos?|kilos?)\\b';
const REPS = '(?:repeticoes|repeticao|reps?|vezes)\\b';
const CARDIO = /\b(cardio|esteira|bicicleta|bike|eliptico|transport|corrida|corri|caminhada|caminhei|escada|remo|natacao|nadei|corda|spinning|pedalei|pedal)\b/;
const ORDINAL = /(?:\b(?:na|no|a) )?(?:\b(?:primeira|segunda|terceira|quarta|quinta|sexta|setima|oitava|nona|decima|ultima|proxima|outra)|\b\d+ ?(?:ª|º|°|a\b)|\b(?:na|a) \d+) serie\b|\b\d+ serie\b(?! (?:de )?\d)/g;
const MORE = /^(?:e )?(?:fiz )?(?:mais (?:uma|1)(?: serie)?|outra serie)\b/;

// Troca "segunda série" por um separador do mesmo tamanho (para não virar segunda-feira).
export const hideOrdinals = (f) => f.replace(ORDINAL, (m) => '|'.padEnd(m.length));

const toNum = (s) => Number(s.replace(',', '.'));

// Extrai as séries na ordem em que foram faladas. Devolve também os trechos usados.
export function parseSets(f) {
  const re = new RegExp([
    `(?<count>\\d+) ?(?:series? (?:de )?|x ?)(?<creps>\\d+)(?: ?${REPS})?`,
    `(?<only>\\d+) series\\b`,
    `(?<preps>\\d+)(?: ?${REPS})? (?:de |com )${NUM.replace('(', '(?<pkg>')}(?: ?${KG})?(?! ?${REPS})`,
    `(?<reps>\\d+) ?${REPS}`,
    `\\| *de (?<sreps>\\d+)`,
    `${NUM.replace('(', '(?<kg>')} ?${KG}`,
    `\\bcom ${NUM.replace('(', '(?<ckg>')}`,
    '(?<sep>\\|)',
  ].join('|'), 'g');
  const sets = [];
  const spans = [];
  let cur = { reps: null, kg: null };
  let count = 1;
  let counted = false; // a quantidade de séries foi dita
  const flush = () => {
    if (cur.reps !== null || cur.kg !== null) for (let i = 0; i < Math.min(count, 20); i++) sets.push({ ...cur });
    cur = { reps: null, kg: null };
    count = 1;
  };
  for (const m of f.matchAll(re)) {
    const g = m.groups;
    spans.push([m.index, m.index + m[0].length]);
    if (g.sep) flush();
    else if (g.count) {
      counted = true;
      flush();
      count = Number(g.count);
      cur.reps = Number(g.creps);
    } else if (g.only) {
      counted = true;
      flush();
      count = Number(g.only);
    } else if (g.preps) {
      flush();
      cur = { reps: Number(g.preps), kg: toNum(g.pkg) };
    } else if (g.reps || g.sreps) {
      if (cur.reps !== null) flush();
      cur.reps = Number(g.reps || g.sreps);
    } else {
      if (cur.kg !== null) flush();
      cur.kg = toNum(g.kg || g.ckg);
    }
  }
  flush();
  return { sets, spans, counted };
}

export function findDuration(f) {
  let m;
  if ((m = /\b(\d+) ?(?:horas?|h)(?: e (meia|\d+)(?: ?(?:minutos|min))?)?\b/.exec(f))) {
    return { minutes: Number(m[1]) * 60 + (m[2] === 'meia' ? 30 : Number(m[2] || 0)), span: [m.index, m.index + m[0].length] };
  }
  if ((m = /\bmeia hora\b/.exec(f))) return { minutes: 30, span: [m.index, m.index + m[0].length] };
  if ((m = /\b(\d+) ?(?:minutos?|min)\b/.exec(f))) return { minutes: Number(m[1]), span: [m.index, m.index + m[0].length] };
  return null;
}

export const isCardio = (f) => CARDIO.test(f) && !!findDuration(f);
export const isStrength = (f) => new RegExp(`\\bseries?\\b|${REPS.replace('|vezes', '')}|\\d ?${KG}|\\d ?x ?\\d`).test(f);
export const moreSets = (f) => MORE.exec(f);

const MUSCLES = [
  ['Peito', /\b(supino|crucifixo|peck|voador|crossover|flexao|peito)/],
  ['Perna', /\b(agachamento|leg|extensora|flexora|afundo|panturrilha|stiff|hack|avanco|perna|gluteo|abdutora|adutora)/],
  ['Costas', /\b(remada|puxada|pulldown|barra fixa|serrote|pullover|costas|terra)/],
  ['Ombro', /\b(desenvolvimento|elevacao|ombro|encolhimento)/],
  ['Braço', /\b(rosca|triceps|biceps|testa|franc|braco)/],
  ['Abdômen', /\b(abdominal|prancha|abdomen|infra)/],
];
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Grupo muscular pelo nome do exercício (null se não reconhecer).
export const muscleOf = (name) => MUSCLES.find(([, re]) => re.test(plain(name)))?.[0] ?? null;

// Nome do treino do dia: o escolhido pelo usuário ou os grupos dos exercícios.
export function dayGroup(date, workouts, groups) {
  if (groups[date]) return groups[date];
  return [...new Set(workouts.filter((w) => w.date === date && w.type === 'strength').map((w) => muscleOf(w.name)).filter(Boolean))].join(' e ');
}

export const groupOf = (w, groups) => muscleOf(w.name) || groups[w.date] || null;

const round = (n) => Math.round(n * 10) / 10;
export const volume = (w) => round((w.sets || []).reduce((a, s) => a + (s.reps || 0) * (s.kg || 0), 0));
export const incomplete = (w) => (w.sets || []).some((s) => s.reps === null || s.kg === null);

const addDay = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};

// Os últimos n períodos ('semana' ou 'mes'); o último é o atual, ainda parcial.
export function periods(workouts, mode, n, now = new Date()) {
  const today = isoDate(now);
  return Array.from({ length: n }, (_, i) => {
    const step = i - (n - 1);
    let start;
    let end;
    if (mode === 'mes') {
      start = shiftDate(`${today.slice(0, 7)}-01`, 'mes', step);
      end = addDay(shiftDate(start, 'mes', 1), -1);
    } else {
      start = shiftDate(weekDays(today)[0], 'semana', step);
      end = addDay(start, 6);
    }
    const list = workouts.filter((w) => w.date >= start && w.date <= end);
    return {
      start,
      end,
      partial: i === n - 1,
      volume: round(list.reduce((a, w) => a + volume(w), 0)),
      minutes: list.reduce((a, w) => a + (w.minutes || 0), 0),
      maxKg: Math.max(0, ...list.flatMap((w) => (w.sets || []).map((s) => s.kg || 0))),
    };
  });
}

export const change = (value, previous) => (previous > 0 ? ((value - previous) / previous) * 100 : null);

// Tendência (reta ajustada) dos últimos `size` períodos completos. null = sem histórico suficiente.
export function trend(list, size, firstDate, key = 'volume', limit = 5) {
  // Um mês em que o registro começou depois da primeira semana distorceria a tendência.
  const done = list.filter((p) => !p.partial && firstDate && firstDate <= addDay(p.start, 6)).slice(-size);
  if (done.length < size) return null;
  const values = done.map((p) => p[key]);
  const mean = values.reduce((a, v) => a + v, 0) / size;
  if (!mean) return null;
  const mid = (size - 1) / 2;
  const slope = values.reduce((a, v, i) => a + (i - mid) * (v - mean), 0) / values.reduce((a, _, i) => a + (i - mid) ** 2, 0);
  const percent = ((slope * (size - 1)) / mean) * 100;
  return { percent, status: percent > limit ? 'evoluindo' : percent < -limit ? 'declinio' : 'estagnado' };
}

export const DEFAULT_SETS = 4;
// Uma série dita sem quantidade vira 4 iguais; quantidade dita ou séries ditadas ficam como estão.
export const defaultSets = (sets, counted) => (!counted && sets.length === 1 ? Array.from({ length: DEFAULT_SETS }, () => ({ ...sets[0] })) : sets);
