import { DEFAULT_CATEGORIES, fold } from './parser.js';
import { KINDS } from './money.js';
import { isClientId } from './gevent.js';
import { METHODS, MOVES } from './wallet.js';

const KEY = 'lifing:v1';

const fresh = () => ({
  categories: structuredClone(DEFAULT_CATEGORIES),
  removed: [], // categorias padrão que o usuário excluiu
  expenses: [],
  workouts: [],
  groups: {},
  wallet: null,
  introSeen: false,
  mascot: true,
  events: [],
  reading: { goal: 30, remind: true, time: '21:00', lastReminder: null, log: {}, timer: null, pages: [], highlights: [] },
  leads: [1440, 60],
  gcal: { clientId: '', deleted: [] }, // Google Agenda
});

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isId = (s) => typeof s === 'string' && /^[\w-]+$/.test(s);
const str = (s) => (typeof s === 'string' ? s.slice(0, 200) : '');

const icon = (s) => (typeof s === 'string' ? s.trim().slice(0, 16) : '');
// Destino dos lançamentos de categorias excluídas e das trocas entre saldos.
export const FIXED = ['outros', 'outras-entradas', 'poupanca', 'transferencias', ...MOVES];

const positive = (n) => (Number.isFinite(n) && n >= 0 ? n : null);

// Valida dados lidos do aparelho ou de um backup importado.
export function sanitize(data) {
  const base = fresh();
  if (!data || typeof data !== 'object') return base;
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  const categories = list(data.categories)
    .filter((c) => isId(c.id) && str(c.name))
    .map((c) => ({
      id: c.id,
      name: str(c.name),
      icon: icon(c.icon) || (base.categories.find((d) => d.id === c.id)?.icon ?? '🏷️'),
      ceiling: Number.isInteger(c.ceiling) && c.ceiling > 0 ? c.ceiling : null,
      kind: MOVES.includes(c.id) ? 'ignorar' : Object.hasOwn(KINDS, c.kind) ? c.kind : base.categories.find((d) => d.id === c.id)?.kind ?? 'gasto',
      // Palavras-chave das categorias padrão acompanham a versão do app.
      keywords: base.categories.find((d) => d.id === c.id)?.keywords ?? (Array.isArray(c.keywords) ? c.keywords.map(str) : []),
    }));
  // Acrescenta as categorias padrão que faltam, sem duplicar nomes criados pelo usuário.
  const removed = (Array.isArray(data.removed) ? data.removed : []).filter((id) => base.categories.some((c) => c.id === id) && !FIXED.includes(id));
  for (const c of base.categories) if (!removed.includes(c.id) && !categories.some((x) => x.id === c.id || fold(x.name) === fold(c.name))) categories.push(c);
  const r = data.reading || {};
  return {
    categories,
    removed,
    expenses: list(data.expenses)
      .filter((e) => isId(e.id) && Number.isInteger(e.cents) && e.cents > 0 && isDate(e.date) && isId(e.categoryId))
      .map(({ id, cents, date, categoryId, description, method, at, icon: own }) => ({ ...(icon(own) && { icon: icon(own) }), id, cents, date, categoryId, description: str(description), method: Object.hasOwn(METHODS, method) ? method : null, at: Number.isFinite(at) ? at : 0 })),
    groups: Object.fromEntries(Object.entries(data.groups || {}).filter(([k, v]) => isDate(k) && str(v)).map(([k, v]) => [k, str(v)])),
    wallet: data.wallet && isDate(data.wallet.date) && Number.isInteger(data.wallet.dinheiro) && Number.isInteger(data.wallet.virtual)
      ? { dinheiro: data.wallet.dinheiro, virtual: data.wallet.virtual, date: data.wallet.date, at: Number(data.wallet.at) || 0 }
      : null,
    introSeen: data.introSeen === true,
    mascot: (data.mascot ?? data.fada) !== false, // 'fada' era o nome da versão anterior
    workouts: list(data.workouts)
      .filter((w) => isId(w.id) && isDate(w.date) && (w.type === 'cardio' ? w.minutes > 0 : w.type === 'strength' && Array.isArray(w.sets)))
      .map((w) => (w.type === 'cardio'
        ? { id: w.id, type: 'cardio', date: w.date, name: str(w.name), minutes: Math.round(Number(w.minutes)) || 1 }
        : { id: w.id, type: 'strength', date: w.date, name: str(w.name), sets: list(w.sets).map((s) => ({ reps: positive(s.reps), kg: positive(s.kg) })) })),
    events: list(data.events)
      .filter((e) => isId(e.id) && isDate(e.date) && (e.time === null || isTime(e.time)))
      .map((e) => ({ ...(typeof e.synced === 'boolean' && { synced: e.synced }), id: e.id, title: str(e.title), date: e.date, time: e.time, fired: Array.isArray(e.fired) ? e.fired.filter(Number.isFinite) : [] })),
    reading: {
      goal: Number(r.goal) >= 1 && Number(r.goal) <= 180 ? Math.round(r.goal) : 30,
      remind: r.remind !== false,
      time: isTime(r.time) ? r.time : '21:00',
      lastReminder: isDate(r.lastReminder) ? r.lastReminder : null,
      log: Object.fromEntries(Object.entries(r.log || {}).filter(([k, v]) => isDate(k) && Number.isFinite(v) && v > 0)),
      timer: r.timer && Number.isFinite(r.timer.left) ? { left: r.timer.left, total: Number(r.timer.total) || 1800, endsAt: Number.isFinite(r.timer.endsAt) ? r.timer.endsAt : null } : null,
      pages: list(r.pages)
        .filter((x) => isId(x.id) && isDate(x.date))
        .map((x) => ({ id: x.id, date: x.date, book: str(x.book), start: positive(x.start), end: positive(x.end) })),
      highlights: list(r.highlights)
        .filter((x) => isId(x.id) && isDate(x.date) && typeof x.text === 'string')
        .map((x) => ({ id: x.id, date: x.date, book: str(x.book), page: positive(x.page) ?? 0, text: x.text.slice(0, 2000) })),
    },
    gcal: {
      clientId: isClientId(data.gcal?.clientId) ? data.gcal.clientId : '',
      deleted: (Array.isArray(data.gcal?.deleted) ? data.gcal.deleted : []).filter(isId),
    },
    leads: Array.isArray(data.leads) ? data.leads.filter((n) => Number.isInteger(n) && n >= 0) : base.leads,
  };
}

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    localStorage.setItem(`${KEY}:corrompido`, raw); // não perde o original
    return fresh();
  }
}

export let state = load();

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function replaceState(data) {
  state = sanitize(data);
  save();
}

export function reload() {
  state = load();
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function addCategory(name, kind = 'gasto', extra = {}) {
  const clean = name.trim().slice(0, 40);
  const existing = state.categories.find((c) => fold(c.name) === fold(clean));
  if (existing) return { category: existing, created: false };
  const category = { id: `c-${uid()}`, name: clean, kind, keywords: [], icon: '🏷️', ceiling: null, ...extra };
  state.categories.push(category);
  save();
  return { category, created: true };
}

export function upsert(list, item) {
  const i = state[list].findIndex((x) => x.id === item.id);
  if (i >= 0) state[list][i] = item;
  else state[list].push(item);
  save();
}

export function remove(list, id) {
  state[list] = state[list].filter((x) => x.id !== id);
  save();
}
