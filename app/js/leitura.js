// Diário de páginas e grifos.
import { isoDate } from './parser.js';
import { state, save, uid } from './store.js';
import { pagesRead } from './reading.js';
import { listen, voiceSupported } from './voice.js';

let ctx; // { esc, day, form, render, toast, sheet, pause, resume, listening }
export const initLeitura = (helpers) => (ctx = helpers);

const today = () => isoDate(new Date());
const latest = (list) => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).at(-1);
export const currentBook = () => latest([...state.reading.pages, ...state.reading.highlights])?.book || '';

const books = () => [...new Set([...state.reading.pages, ...state.reading.highlights].map((x) => x.book).filter(Boolean))];
const bookField = (value) => `<label>Livro<input name="book" maxlength="120" required list="books" value="${ctx.esc(value)}"></label>
  <datalist id="books">${books().map((b) => `<option value="${ctx.esc(b)}">`).join('')}</datalist>`;

function store(list, item) {
  const items = state.reading[list];
  const i = items.findIndex((x) => x.id === item.id);
  if (i >= 0) items[i] = item;
  else items.push(item);
  save();
}

const removeButton = (list, item) => (state.reading[list].some((x) => x.id === item.id)
  ? `<button class="danger" data-act="delete-reading" data-list="${list}" data-id="${item.id}">Excluir</button>` : '');

export function diaryCards() {
  const { esc, day } = ctx;
  const pages = [...state.reading.pages].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const groups = books().map((book) => ({ book, items: state.reading.highlights.filter((h) => h.book === book).sort((a, b) => a.page - b.page) })).filter((g) => g.items.length);
  return `
    <section class="card"><h2>Diário de leitura</h2>
      ${pages.length ? `<ul class="list">${pages.slice(0, 15).map((p) => `<li><button data-act="edit-pages" data-id="${p.id}">
        <span class="date">${day(p.date)}</span>
        <span class="grow">${esc(p.book)}<small>página ${p.start ?? '?'} a ${p.end ?? '?'}</small></span>
        <b>${pagesRead(p) ? `${pagesRead(p)} pág.` : ''}</b></button></li>`).join('')}</ul>`
    : '<p class="empty">Diga “li Dom Casmurro da página 10 à 25”.</p>'}
      <div class="row"><button data-act="new-pages">Registrar páginas</button></div>
    </section>
    <section class="card"><h2>Meus grifos</h2>
      ${groups.length ? groups.map((g) => `<h3>${esc(g.book)}</h3><ul class="list">${g.items.map((h) => `<li><button data-act="edit-highlight" data-id="${h.id}">
        <span class="grow"><q>${esc(h.text)}</q><small>página ${h.page} · ${day(h.date)}</small></span></button></li>`).join('')}</ul>`).join('')
    : '<p class="empty">Toque em “Grifar” durante a leitura para guardar um trecho.</p>'}
    </section>`;
}

export function pagesForm(entry, heard) {
  const { esc, form, toast } = ctx;
  const book = entry.book || currentBook();
  const previous = latest(state.reading.pages.filter((p) => p.book === book && p.id !== entry.id && p.end !== null));
  const start = entry.start ?? (previous ? previous.end + 1 : null);
  form('Páginas lidas', `
    ${heard ? `<p class="heard">“${esc(heard)}”</p>` : ''}
    ${bookField(book)}
    <label>Página em que começou<input name="start" type="number" inputmode="numeric" min="1" max="99999" required value="${start ?? ''}"></label>
    <label>Página em que parou<input name="end" type="number" inputmode="numeric" min="1" max="99999" value="${entry.end ?? ''}"></label>
    <label>Data<input name="date" type="date" required value="${entry.date}"></label>`,
  (v) => {
    const end = v.end ? Number(v.end) : null;
    if (end !== null && end < Number(v.start)) {
      toast('A página final não pode ser menor que a inicial.');
      return false;
    }
    store('pages', { id: entry.id, date: v.date, book: v.book.trim(), start: Number(v.start), end });
    toast('Leitura anotada.');
  },
  removeButton('pages', entry));
}

export function highlightForm(entry) {
  const { esc, form, toast, sheet } = ctx;
  const root = form('Grifar', `
    ${bookField(entry.book || currentBook())}
    <label>Trecho que chamou sua atenção<textarea name="text" rows="4" maxlength="2000" required>${esc(entry.text)}</textarea></label>
    ${voiceSupported ? '<button type="button" class="dictate">🎙 Ditar</button>' : ''}
    <label>Página<input name="page" type="number" inputmode="numeric" min="1" max="99999" required value="${entry.page ?? ''}"></label>`,
  (v) => {
    if (!v.text.trim()) return false;
    store('highlights', { id: entry.id, date: entry.date, book: v.book.trim(), page: Number(v.page), text: v.text.trim() });
    toast('Grifo guardado.');
  },
  removeButton('highlights', entry));
  root.querySelector('.dictate')?.addEventListener('click', () => {
    const area = root.querySelector('textarea');
    const before = area.value.trim();
    const write = (t) => (area.value = before ? `${before} ${t}` : t);
    try {
      ctx.listening(listen({ onPartial: write, onFinal: write, onError: toast, onEnd: () => {} }));
    } catch {
      toast('Não consegui abrir o microfone.');
    }
    sheet.scrollTop = 0;
  });
}

// Grifar durante a leitura: pausa o timer e retoma ao fechar.
export function startHighlight() {
  const running = ctx.pause();
  highlightForm({ id: uid(), date: today(), text: '', page: null });
  if (running) ctx.sheet.addEventListener('close', ctx.resume, { once: true });
}

export const leituraActions = {
  highlight: startHighlight,
  'new-pages': () => pagesForm({ id: uid(), date: today(), book: '', start: null, end: null }),
  'edit-pages': (el) => pagesForm(state.reading.pages.find((p) => p.id === el.dataset.id)),
  'edit-highlight': (el) => highlightForm(state.reading.highlights.find((h) => h.id === el.dataset.id)),
  'delete-reading': (el) => {
    if (!confirm('Excluir?')) return;
    state.reading[el.dataset.list] = state.reading[el.dataset.list].filter((x) => x.id !== el.dataset.id);
    save();
    ctx.sheet.close();
    ctx.render();
  },
};
