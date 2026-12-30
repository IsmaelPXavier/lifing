import { parseCommand, isoDate } from './parser.js';
import { state, save, reload, replaceState, uid, upsert, remove, addCategory } from './store.js';
import { eventDate, leadLabel, pastLeads, dueEvents, readingDue, streak, calendarLink, weekDays, monthWeeks, shiftDate } from './reminders.js';
import { KINDS, kindOf, totals, fallbackCategory, slices } from './money.js';
import { initTreino, treinoScreen, treinoActions, workoutCommand, setExercise, setGroup, showWorkoutDay } from './treino.js';
import { initLeitura, diaryCards, leituraActions, pagesForm, startHighlight } from './leitura.js';
import { METHODS, MOVES, needsMethod, balances, openBill, moodOf } from './wallet.js';
import { updateFada, flyFada } from './fada.js';
import { mascotImage, saveMascot, clearMascot } from './mascote.js';
import { listen, voiceSupported } from './voice.js';

const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');
const sheet = $('#sheet');
const menu = $('#menu');
const fada = $('#fada');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const catName = (id) => state.categories.find((c) => c.id === id)?.name || 'Outros';
const day = (iso, opts) => {
  const text = new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', opts || { day: '2-digit', month: 'short' });
  return opts ? text : text.replace(' de ', ' ').replace('.', '');
};
const today = () => isoDate(new Date());

let month = today().slice(0, 7);
let slice = null; // categoria destacada na pizza
let agendaMode = 'semana';
let selected = today(); // dia em foco na tela de compromissos
let cancelListen = null;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.classList.remove('show'), 4500);
}

// ---------- telas ----------

const monthExpenses = (m) => state.expenses.filter((e) => e.date.startsWith(m));
const sum = (list) => list.reduce((a, e) => a + e.cents, 0);
const spent = (m) => monthExpenses(m).filter((e) => kindOf(state.categories, e.categoryId) === 'gasto');
const upcoming = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return state.events.filter((e) => eventDate(e) >= start).sort((a, b) => eventDate(a) - eventDate(b));
};

const eventsOn = (iso) => state.events.filter((e) => e.date === iso).sort((a, b) => eventDate(a) - eventDate(b));
// Item dentro de um dia: a data já está no título, então mostra só o horário.
const dayItem = (e) => `
  <li><button data-act="edit-event" data-id="${e.id}">
    <span class="date">${e.time || 'dia todo'}</span>
    <span class="grow">${esc(e.title)}</span>
  </button></li>`;
const longDay = (iso) => day(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function weekView() {
  return `<div class="week">${weekDays(selected).map((iso) => {
    const items = eventsOn(iso);
    return `
      <div class="weekday ${iso === today() ? 'today' : ''}">
        <h3>${longDay(iso)}</h3>
        ${items.length ? `<ul class="list">${items.map(dayItem).join('')}</ul>` : '<p class="empty">Livre</p>'}
      </div>`;
  }).join('')}</div>`;
}

function monthView() {
  const items = eventsOn(selected);
  return `
    <div class="calendar">
      ${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => `<span aria-hidden="true">${d}</span>`).join('')}
      ${monthWeeks(selected).flat().map((iso) => {
        if (iso.slice(0, 7) !== selected.slice(0, 7)) return '<span></span>';
        const n = eventsOn(iso).length;
        return `<button data-act="pick-day" data-day="${iso}" class="${iso === today() ? 'today' : ''}" aria-pressed="${iso === selected}"
          aria-label="${longDay(iso)}${n ? `, ${n} compromisso${n > 1 ? 's' : ''}` : ''}">${Number(iso.slice(8))}<i>${'•'.repeat(Math.min(n, 3))}</i></button>`;
      }).join('')}
    </div>
    <h3>${longDay(selected)}</h3>
    ${items.length ? `<ul class="list">${items.map(dayItem).join('')}</ul>` : '<p class="empty">Nada marcado neste dia.</p>'}`;
}

const eventItem = (e) => `
  <li><button data-act="edit-event" data-id="${e.id}">
    <span class="date">${day(e.date)}</span>
    <span class="grow">${esc(e.title)}<small>${day(e.date, { weekday: 'long' })}${e.time ? ` · ${e.time}` : ''}</small></span>
  </button></li>`;

const expenseItem = (e) => {
  const kind = kindOf(state.categories, e.categoryId);
  const sign = kind === 'entrada' ? '+ ' : kind === 'ignorar' ? '' : '− ';
  return `
  <li><button data-act="edit-expense" data-id="${e.id}">
    <span class="date">${day(e.date)}</span>
    <span class="grow">${esc(e.description)}<small>${esc(catName(e.categoryId))}${e.method ? ` · ${METHODS[e.method]}` : ''}${kind === 'ignorar' ? ' · não conta' : ''}</small></span>
    <b class="${kind}">${sign}${money(e.cents)}</b>
  </button></li>`;
};

// Cores validadas para daltonismo sobre o cartão verde escuro; o cinza é o "Demais".
const PIE = ['#338ced', '#d28e05', '#e24d8b', '#9887ef', '#e76624'];
const REST = '#8c9a92';

function pie(byCat, total) {
  if (!byCat.length) return '<p class="empty">Nenhum gasto neste mês.</p>';
  const parts = slices(byCat);
  const pct = (v) => `${((v / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: v / total < 0.01 ? 1 : 0 })}%`;
  const chosen = byCat.find(([id]) => id === slice);
  let start = 0;
  const arcs = parts.map((p, i) => {
    const size = (p.cents / total) * 100;
    const length = parts.length > 1 ? Math.max(0.3, size - 0.7) : 100; // espaço entre fatias
    const name = p.id ? catName(p.id) : 'Demais';
    const arc = `<circle r="40" cx="50" cy="50" pathLength="100" stroke="${p.rest ? REST : PIE[i]}" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-start}"
      ${p.id ? `data-act="slice" data-id="${p.id}"` : ''} class="${chosen && p.id !== slice ? 'dim' : ''}"><title>${esc(name)}: ${money(p.cents)} (${pct(p.cents)})</title></circle>`;
    start += size;
    return arc;
  }).join('');
  return `
    <div class="donut">
      <svg viewBox="0 0 100 100" role="img" aria-label="Gráfico de pizza dos gastos do mês. Os valores estão na lista abaixo."><g transform="rotate(-90 50 50)">${arcs}</g></svg>
      <div><small>${chosen ? esc(catName(chosen[0])) : 'Total gasto'}</small><strong>${money(chosen ? chosen[1] : total)}</strong>${chosen ? `<small>${pct(chosen[1])}</small>` : ''}</div>
    </div>
    <ul class="legend">${byCat.map(([id, v], i) => `<li><button data-act="slice" data-id="${id}" aria-pressed="${id === slice}">
      <i style="background:${PIE[i] || REST}"></i><span>${esc(catName(id))}</span><b>${money(v)}</b><em>${pct(v)}</em></button></li>`).join('')}</ul>
    ${byCat.length > 6 ? '<p class="note">As categorias em cinza aparecem juntas no gráfico, como “Demais”.</p>' : ''}`;
}

const screens = {
  treino: treinoScreen,

  inicio() {
    const read = Math.floor(state.reading.log[today()] || 0);
    const goal = state.reading.goal;
    const next = upcoming().slice(0, 3);
    return `
      <section class="card hint">
        <p>Toque no microfone e diga, por exemplo:</p>
        <ul><li>“Gastei 80 no mercado”</li><li>“Recebi 3.000 de salário”</li><li>“Consulta dia 10 às 15h”</li><li>“Supino, 4 séries de 10 com 40 quilos”</li><li>“Criar categoria pet”</li></ul>
      </section>
      <a class="card stat" href="#gastos"><span>Gastos do mês</span><strong>${money(sum(spent(today().slice(0, 7))))}</strong></a>
      <a class="card stat" href="#leitura"><span>Leitura de hoje</span><strong>${read} <em>de ${goal} min</em></strong>
        <div class="meter"><i style="width:${Math.min(100, (read / goal) * 100)}%"></i></div></a>
      <section class="card"><h2>Próximos compromissos</h2>
        ${next.length ? `<ul class="list">${next.map(eventItem).join('')}</ul>` : '<p class="empty">Nada marcado.</p>'}
      </section>
      `;
  },

  gastos() {
    const items = monthExpenses(month).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const t = totals(items, state.categories);
    const byCat = Object.entries(spent(month).reduce((acc, e) => ({ ...acc, [e.categoryId]: (acc[e.categoryId] || 0) + e.cents }), {})).sort((a, b) => b[1] - a[1]);
    const total = t.gasto;
    const [y, m] = month.split('-').map(Number);
    const history = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(y, m - 6 + i, 1);
      const key = isoDate(d).slice(0, 7);
      return { key, label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), total: sum(spent(key)) };
    });
    const top = Math.max(1, ...history.map((h) => h.total));
    return `
      <div class="month">
        <button data-act="month" data-step="-1" aria-label="Mês anterior">‹</button>
        <h2>${day(`${month}-15`, { month: 'long', year: 'numeric' })}</h2>
        <button data-act="month" data-step="1" aria-label="Próximo mês">›</button>
      </div>
      ${introCard()}
      ${walletCard()}
      <section class="card"><h2>Resumo do mês</h2>
        <table>
          <tr><th scope="row">Entradas</th><td class="entrada">${money(t.entradas)}</td></tr>
          <tr><th scope="row">Saídas</th><td>${money(t.saidas)}</td></tr>
          <tr class="sub"><th scope="row">↳ Total gasto</th><td>${money(t.gasto)}</td></tr>
          <tr class="balance"><th scope="row">Resultado do mês</th><td class="${t.saldo < 0 ? 'negative' : 'entrada'}">${money(t.saldo)}</td></tr>
        </table>
        <div class="row"><button data-act="categories">O que conta como entrada e saída</button></div>
      </section>
      <section class="card"><h2>Gastos por categoria</h2>
        ${pie(byCat, total)}
      </section>
      <section class="card"><h2>Gastos nos últimos 6 meses</h2>
        <div class="columns">${history.map((h) => `
          <button data-act="goto-month" data-month="${h.key}" class="${h.key === month ? 'on' : ''}" aria-label="${h.label}: ${money(h.total)}">
            <small>${h.total ? Math.round(h.total / 100).toLocaleString('pt-BR') : ''}</small>
            <span><i style="height:${(h.total / top) * 100}%"></i></span>
            <small>${h.label}</small>
          </button>`).join('')}</div>
        <p class="note">Valores em reais. Toque em um mês para ver os detalhes.</p>
      </section>
      <section class="card"><h2>Lançamentos</h2>
        <ul class="list">${items.map(expenseItem).join('')}</ul>
        <div class="row"><button data-act="new-expense">Adicionar lançamento</button></div>
      </section>`;
  },

  leitura() {
    const r = state.reading;
    const t = r.timer;
    const running = !!t?.endsAt;
    const days = streak(r.log, r.goal);
    return `
      <section class="card timer">
        <div class="ring" id="ring"><div><strong id="clock"></strong><span>${running ? 'lendo…' : t ? 'pausado' : 'pronto para ler'}</span></div></div>
        <div class="row">
          <button class="primary" data-act="${running ? 'pause' : 'start'}">${running ? 'Pausar' : t ? 'Continuar' : 'Começar leitura'}</button>
          <button data-act="highlight">✏️ Grifar</button>
          ${t ? '<button data-act="stop">Encerrar</button>' : ''}
        </div>
        <p>Hoje: <b>${Math.floor(r.log[today()] || 0)} min</b> · Sequência: <b>${days} dia${days === 1 ? '' : 's'}</b></p>
      </section>
      ${diaryCards()}
      <section class="card"><h2>Lembrete diário</h2>
        <label class="check"><input type="checkbox" data-set="remind" ${r.remind ? 'checked' : ''}> Lembrar de parar e ler</label>
        <label>Horário<input type="time" data-set="time" value="${r.time}"></label>
        <label>Minutos por dia<input type="number" inputmode="numeric" min="1" max="180" data-set="goal" value="${r.goal}"></label>
        <p class="note">O aviso do Lifing só aparece com o app aberto. Para o celular avisar sempre, adicione o lembrete à sua agenda:</p>
        <a class="button" target="_blank" rel="noopener" href="${calendarLink({ title: `Leitura (${r.goal} min) 📖`, date: today(), time: r.time, minutes: r.goal, daily: true })}">Repetir todo dia na Google Agenda</a>
      </section>`;
  },

  agenda() {
    const week = weekDays(selected);
    const title = agendaMode === 'mes' ? day(selected, { month: 'long', year: 'numeric' }) : `${day(week[0])} – ${day(week[6])}`;
    return `
      <div class="tabs">
        <button data-act="agenda-mode" data-mode="semana" aria-pressed="${agendaMode === 'semana'}">Semana</button>
        <button data-act="agenda-mode" data-mode="mes" aria-pressed="${agendaMode === 'mes'}">Mês</button>
      </div>
      <div class="month">
        <button data-act="agenda-step" data-step="-1" aria-label="Anterior">‹</button>
        <h2>${title}</h2>
        <button data-act="agenda-step" data-step="1" aria-label="Próximo">›</button>
      </div>
      <section class="card">
        ${agendaMode === 'mes' ? monthView() : weekView()}
        <div class="row"><button data-act="new-event">Adicionar compromisso</button><button data-act="agenda-today">Hoje</button></div>
      </section>
      <section class="card"><h2>Avisar com antecedência</h2>
        ${[2880, 1440, 180, 60, 15].map((l) => `<label class="check"><input type="checkbox" data-lead="${l}" ${state.leads.includes(l) ? 'checked' : ''}> ${leadLabel(l)}</label>`).join('')}
        <p class="note">Esses avisos dependem do Lifing estar aberto (ou em segundo plano recente). Em compromissos importantes, toque nele e use “Salvar na Google Agenda”.</p>
        ${notifyButton()}
      </section>`;
  },
};

function notifyButton() {
  if (!('Notification' in window)) return '<p class="note">Este navegador não tem notificações.</p>';
  if (Notification.permission === 'granted') return '<p class="note">✓ Notificações permitidas.</p>';
  if (Notification.permission === 'denied') return '<p class="note">Notificações bloqueadas. Libere nas configurações do site no navegador.</p>';
  return '<button class="primary" data-act="notify">Permitir notificações</button>';
}

function walletCard() {
  const b = balances(state.wallet, state.expenses, state.categories);
  const bill = openBill(state.expenses, state.categories);
  return `<section class="card"><h2>Saldos</h2>
    ${b ? `<table>
      <tr><th scope="row">💵 Dinheiro</th><td class="${b.dinheiro < 0 ? 'negative' : ''}">${money(b.dinheiro)}</td></tr>
      <tr><th scope="row">💳 Virtual (conta e Pix)</th><td class="${b.virtual < 0 ? 'negative' : ''}">${money(b.virtual)}</td></tr>
      <tr class="sub"><th scope="row">Fatura do cartão em aberto</th><td>${money(bill)}</td></tr>
    </table>${b.semForma ? `<p class="note">${b.semForma} lançamento(s) sem forma de pagamento ficaram fora dos saldos.</p>` : ''}`
    : '<p class="empty">Informe quanto você tem hoje para acompanhar os saldos.</p>'}
    <div class="row"><button data-act="wallet">${b ? 'Ajustar saldos' : 'Informar saldo inicial'}</button><button data-act="move" data-move="saque">Saquei</button><button data-act="move" data-move="deposito">Depositei</button></div>
  </section>`;
}

const introCard = () => (state.introSeen || state.expenses.length ? '' : `
  <section class="card intro"><h2>Como usar</h2>
    <p>Toque no microfone e fale, dizendo se foi no cartão ou em dinheiro:</p>
    <ul><li>“Gastei 80 no mercado no cartão de débito”</li><li>“Recebi 3.000 de salário no Pix”</li><li>“Saquei 200” ou “Depositei 100”</li><li>“Paguei a fatura, 500 reais”</li></ul>
    <p class="note">Você confere tudo antes de salvar.</p>
    <button class="primary" data-act="intro-ok">Entendi</button>
  </section>`);

function walletForm() {
  const b = balances(state.wallet, state.expenses, state.categories);
  const value = (v) => (v === undefined ? '' : (v / 100).toFixed(2));
  form(b ? 'Ajustar saldos' : 'Saldo inicial', `
    <p class="note">Quanto você tem agora em cada um. Os próximos lançamentos partem daqui.</p>
    <label>Dinheiro físico (R$)<input name="dinheiro" type="number" inputmode="decimal" step="0.01" required value="${value(b?.dinheiro)}"></label>
    <label>Virtual: conta e Pix (R$)<input name="virtual" type="number" inputmode="decimal" step="0.01" required value="${value(b?.virtual)}"></label>`,
  (v) => {
    state.wallet = { dinheiro: Math.round(Number(v.dinheiro) * 100), virtual: Math.round(Number(v.virtual) * 100), date: today(), at: Date.now() };
    save();
    toast('Saldos salvos.');
  });
}

function render() {
  const route = Object.hasOwn(screens, location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
  view.innerHTML = screens[route]();
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.hash === `#${route}`);
  $('#today').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  drawTimer();
  updateFada(fada, moodOf(state.wallet, state.expenses, state.categories, today().slice(0, 7)), state.fada, mascotImage());
}

// ---------- folhas (formulários) ----------

function stopListening() {
  cancelListen?.();
  cancelListen = null;
  $('#mic').classList.remove('on');
}

function openSheet(html) {
  sheet.innerHTML = `<button class="close" data-act="close" aria-label="Fechar">×</button>${html}`;
  if (!sheet.open) sheet.showModal();
}

sheet.addEventListener('close', stopListening);

function form(title, fields, onSave, extra = '') {
  openSheet(`<h2>${title}</h2><form>${fields}<button class="primary" type="submit">Salvar</button></form>${extra}`);
  $('form', sheet).addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (onSave(Object.fromEntries(new FormData(ev.target)), ev.target) !== false) {
      sheet.close();
      render();
    }
  });
  return $('form', sheet);
}

function expenseForm(e, heard) {
  const isSaved = state.expenses.some((x) => x.id === e.id);
  form(isSaved ? 'Editar lançamento' : 'Novo lançamento', `
    ${heard ? `<p class="heard">“${esc(heard)}”</p>` : ''}
    <label>Valor (R$)<input name="value" type="number" inputmode="decimal" step="0.01" min="0.01" required value="${e.cents ? (e.cents / 100).toFixed(2) : ''}"></label>
    <label>Categoria<select name="categoryId">${Object.entries(KINDS).map(([kind, label]) => `<optgroup label="${label}">${state.categories.filter((c) => c.kind === kind).map((c) => `<option value="${c.id}" ${c.id === e.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label class="method">Forma de pagamento<select name="method"><option value="">Escolha…</option>${Object.entries(METHODS).map(([v, label]) => `<option value="${v}" ${v === e.method ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <label>Descrição<input name="description" maxlength="200" value="${esc(e.description)}"></label>
    <label>Data<input name="date" type="date" required value="${e.date}"></label>`,
  (v) => {
    const cents = Math.round(Number(v.value) * 100);
    if (!(cents > 0)) return false;
    const method = needsMethod(state.categories, v.categoryId) ? v.method || null : null;
    state.introSeen = true;
    upsert('expenses', { id: e.id, cents, categoryId: v.categoryId, description: v.description.trim() || catName(v.categoryId), date: v.date, method, at: e.at ?? Date.now() });
    month = v.date.slice(0, 7);
    toast('Lançamento salvo.');
  },
  isSaved ? `<button class="danger" data-act="delete" data-list="expenses" data-id="${e.id}">Excluir</button>` : '');
  // A forma de pagamento é obrigatória em lançamentos novos, e some nas trocas entre saldos.
  const category = $('[name=categoryId]', sheet);
  const update = () => {
    const needed = needsMethod(state.categories, category.value);
    $('.method', sheet).hidden = !needed;
    $('[name=method]', sheet).required = needed && !isSaved;
  };
  category.addEventListener('change', update);
  update();
}

function eventForm(e, heard) {
  const saved = state.events.find((x) => x.id === e.id);
  form(saved ? 'Editar compromisso' : 'Novo compromisso', `
    ${heard ? `<p class="heard">“${esc(heard)}”</p>` : ''}
    <label>O quê<input name="title" maxlength="200" required value="${esc(e.title)}"></label>
    <label>Data<input name="date" type="date" required value="${e.date}"></label>
    <label>Horário (opcional)<input name="time" type="time" value="${e.time || ''}"></label>`,
  (v) => {
    const item = { id: e.id, title: v.title.trim() || 'Compromisso', date: v.date, time: v.time || null, fired: [] };
    const moved = !saved || saved.date !== item.date || saved.time !== item.time;
    item.fired = moved ? pastLeads(item, state.leads) : saved.fired;
    upsert('events', item);
    selected = item.date;
    askNotifications();
    // Oferece o alarme garantido logo após salvar.
    setTimeout(() => openSheet(`<h2>Salvo ✓</h2>
      <p><b>${esc(item.title)}</b><br>${day(item.date, { weekday: 'long', day: 'numeric', month: 'long' })}${item.time ? ` às ${item.time}` : ''}</p>
      <p class="note">Para o celular avisar mesmo com o Lifing fechado, salve também na sua agenda.</p>
      <a class="button primary" target="_blank" rel="noopener" href="${calendarLink(item)}">Salvar na Google Agenda</a>`));
  },
  saved ? `<a class="button" target="_blank" rel="noopener" href="${calendarLink(saved)}">Salvar na Google Agenda</a>
    <button class="danger" data-act="delete" data-list="events" data-id="${e.id}">Excluir</button>` : '');
}

const kindOptions = (current) => Object.entries(KINDS).map(([v, label]) => `<option value="${v}" ${v === current ? 'selected' : ''}>${label}</option>`).join('');

function categoriesSheet() {
  openSheet(`<h2>Entradas e saídas</h2>
    <p class="note">Escolha como cada categoria conta. Saídas somam os gastos e as saídas que não são gasto.</p>
    <ul class="kinds">${state.categories.filter((c) => !MOVES.includes(c.id)).map((c) => `<li>
      <span>${esc(c.name)}</span>
      <select data-kind="${c.id}" aria-label="Como conta: ${esc(c.name)}">${kindOptions(c.kind)}</select>
      ${c.id.startsWith('c-') ? `<button data-act="del-category" data-id="${c.id}" aria-label="Excluir ${esc(c.name)}">×</button>` : ''}
    </li>`).join('')}</ul>
    <form><label>Nova categoria<input name="name" maxlength="40" required></label>
      <label>Conta como<select name="kind">${kindOptions('gasto')}</select></label>
      <button class="primary">Criar</button></form>`);
  $('form', sheet).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const data = new FormData(ev.target);
    const name = data.get('name').trim();
    if (!name) return;
    createCategory(name, data.get('kind'));
    categoriesSheet();
  });
}

function createCategory(name, kind) {
  const { category, created } = addCategory(name, kind);
  toast(created ? `Categoria “${category.name}” criada.` : `A categoria “${category.name}” já existe.`);
  render();
}

function settingsSheet() {
  openSheet(`<h2>Ajustes e backup</h2>
    <p class="note">Seus dados ficam apenas neste aparelho. Limpar os dados do navegador apaga tudo, então baixe um backup de vez em quando.</p>
    <label class="check"><input type="checkbox" id="show-fada" ${state.fada ? 'checked' : ''}> Mostrar o mascote</label>
    <div class="row"><label class="button">Escolher imagem do mascote<input type="file" id="mascot" accept="image/*" hidden></label>${mascotImage() ? '<button data-act="mascot-reset">Voltar para a fada</button>' : ''}</div>
    <p class="note">A imagem é cortada em um quadrado pelo centro. Ela fica só neste aparelho e não entra no backup.</p>
    <div class="row"><button data-act="categories">O que conta como entrada e saída</button></div>
    <div class="row"><button data-act="export">Baixar backup</button><label class="button">Restaurar<input type="file" id="import" accept="application/json,.json" hidden></label></div>
    ${notifyButton()}`);
  $('#show-fada', sheet).addEventListener('change', (ev) => {
    state.fada = ev.target.checked;
    save();
    render();
  });
  $('#mascot', sheet).addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      await saveMascot(file);
      state.fada = true;
      save();
      sheet.close();
      render();
      toast('Mascote trocado.');
    } catch {
      toast('Não consegui usar essa imagem.');
    }
  });
  $('#import', sheet).addEventListener('change', async (ev) => {
    try {
      const data = JSON.parse(await ev.target.files[0].text());
      if (!Array.isArray(data.expenses) || !Array.isArray(data.events)) throw new Error('formato');
      if (!confirm('Substituir os dados atuais pelo backup?')) return;
      replaceState(data);
      sheet.close();
      render();
      toast('Backup restaurado.');
    } catch {
      toast('Esse arquivo não é um backup do Lifing.');
    }
  });
}

// ---------- voz ----------

function handleText(text) {
  const cmd = parseCommand(text, { categories: state.categories });
  if (cmd.type === 'category') {
    sheet.close();
    createCategory(cmd.name);
  } else if (cmd.type === 'expense') {
    expenseForm({ id: uid(), ...cmd }, text);
  } else if (cmd.type === 'event') {
    eventForm({ id: uid(), ...cmd }, text);
  } else if (cmd.type === 'pages') {
    location.hash = 'leitura';
    pagesForm({ id: uid(), ...cmd }, text);
  } else if (cmd.type === 'highlight') {
    sheet.close();
    location.hash = 'leitura';
    // Espera a folha anterior terminar de fechar antes de abrir o grifo.
    setTimeout(startHighlight, 50);
  } else if (cmd.type === 'group') {
    sheet.close();
    showWorkoutDay(cmd.date);
    location.hash = 'treino';
    setGroup(cmd.group, cmd.date);
    toast(`Treino de ${cmd.group.toLowerCase()} marcado.`);
  } else if (['strength', 'cardio', 'set'].includes(cmd.type)) {
    location.hash = 'treino';
    workoutCommand(cmd, text);
  } else if (cmd.type === 'reading') {
    sheet.close();
    location.hash = 'leitura';
    startTimer();
  } else {
    commandSheet('Não entendi. Tente “gastei 30 na farmácia” ou “reunião sexta às 14h”.', text);
  }
}

function commandSheet(message, text = '') {
  openSheet(`<h2 id="status">${esc(message)}</h2>
    <form><input name="text" placeholder="ou escreva aqui" value="${esc(text)}" autocomplete="off" aria-label="Comando">
    <button class="primary">Enviar</button></form>
    ${voiceSupported ? '<button data-act="listen">🎙 Falar de novo</button>' : ''}`);
  $('form', sheet).addEventListener('submit', (ev) => {
    ev.preventDefault();
    stopListening();
    handleText(new FormData(ev.target).get('text'));
  });
}

function startListening() {
  stopListening();
  if (!voiceSupported) {
    commandSheet('Este navegador não reconhece voz. Use o Chrome, ou escreva:');
    return;
  }
  commandSheet('Ouvindo…');
  $('#mic').classList.add('on');
  const input = () => $('input[name=text]', sheet);
  try {
    cancelListen = listen({
      onPartial: (t) => input() && (input().value = t),
      onFinal: handleText,
      onError: (msg) => ($('#status', sheet).textContent = msg),
      onEnd: () => {
        $('#mic').classList.remove('on');
        if ($('#status', sheet)?.textContent === 'Ouvindo…') $('#status', sheet).textContent = 'Fale ou escreva um comando';
      },
    });
  } catch {
    stopListening();
    $('#status', sheet).textContent = 'Não consegui abrir o microfone. Escreva o comando:';
  }
}

// ---------- leitura ----------

let wakeLock = null;
let audio = null;

const secondsLeft = () => {
  const t = state.reading.timer;
  if (!t) return state.reading.goal * 60;
  return t.endsAt ? Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) : t.left;
};

async function keepAwake(on) {
  try {
    if (on && !wakeLock) {
      wakeLock = await navigator.wakeLock?.request('screen');
      wakeLock?.addEventListener('release', () => (wakeLock = null));
    } else if (!on) await wakeLock?.release();
  } catch { /* economia de bateria pode negar; o timer segue normal */ }
}

function startTimer() {
  const t = state.reading.timer;
  const left = t ? t.left : state.reading.goal * 60;
  if (t?.endsAt) return;
  state.reading.timer = { total: t?.total ?? left, left, endsAt: Date.now() + left * 1000 };
  save();
  audio ??= window.AudioContext ? new AudioContext() : null; // precisa nascer de um toque
  audio?.resume();
  keepAwake(true);
  askNotifications();
  render();
}

function creditReading(finished) {
  const t = state.reading.timer;
  const minutes = (t.total - (finished ? 0 : secondsLeft())) / 60;
  if (minutes >= 1) {
    const key = isoDate(new Date(finished && t.endsAt ? t.endsAt : Date.now()));
    state.reading.log[key] = (state.reading.log[key] || 0) + minutes;
  }
  state.reading.timer = null;
  save();
  keepAwake(false);
}

function beep() {
  if (!audio) return;
  [0, 0.35, 0.7].forEach((at, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = [523, 659, 784][i];
    gain.gain.setValueAtTime(0.2, audio.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + 0.6);
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + at);
    osc.stop(audio.currentTime + at + 0.6);
  });
}

function drawTimer() {
  const clock = $('#clock');
  if (!clock) return;
  const left = secondsLeft();
  const total = state.reading.timer?.total ?? left;
  clock.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('#ring').style.setProperty('--done', `${(1 - left / total) * 100}%`);
}

function tickTimer() {
  if (!state.reading.timer?.endsAt) return;
  if (secondsLeft() > 0) return drawTimer();
  creditReading(true);
  beep();
  navigator.vibrate?.([300, 150, 300]);
  notify('Leitura concluída 🌌', 'Muito bem! Você terminou sua leitura.', 'leitura');
  render();
}

// ---------- notificações ----------

function askNotifications() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(render);
}

async function notify(title, body, tag) {
  toast(`${title} — ${body}`);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  reg?.showNotification(title, { body, tag, icon: 'icons/icon-192.png', badge: 'icons/badge.png', vibrate: [200, 100, 200] });
}

function checkReminders() {
  const due = dueEvents(state.events, state.leads);
  for (const e of due) notify(e.title, `${day(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}${e.time ? ` às ${e.time}` : ''}`, e.id);
  const reading = readingDue(state.reading);
  if (reading) {
    state.reading.lastReminder = today();
    notify('Hora de ler 📖', `Pare um pouco: ${state.reading.goal} minutos de leitura.`, 'leitura');
  }
  if (due.length || reading) save();
}

// ---------- eventos de interface ----------

const actions = {
  ...treinoActions,
  ...leituraActions,
  'mascot-reset': () => { clearMascot(); sheet.close(); render(); toast('A fada voltou.'); },
  'intro-ok': () => { state.introSeen = true; save(); render(); },
  wallet: walletForm,
  move: (el) => expenseForm({ id: uid(), categoryId: el.dataset.move, description: el.dataset.move === 'saque' ? 'Saque' : 'Depósito', date: today() }),
  listen: startListening,
  close: () => sheet.close(),
  settings: () => { menu.close(); settingsSheet(); },
  categories: categoriesSheet,
  notify: () => Notification.requestPermission().then(() => { sheet.close(); render(); }),
  month: (el) => {
    const [y, m] = month.split('-').map(Number);
    month = isoDate(new Date(y, m - 1 + Number(el.dataset.step), 1)).slice(0, 7);
    render();
  },
  slice: (el) => { slice = slice === el.dataset.id ? null : el.dataset.id; render(); },
  'goto-month': (el) => { month = el.dataset.month; render(); },
  'new-expense': () => expenseForm({ id: uid(), categoryId: 'outros', description: '', date: today() }),
  'edit-expense': (el) => expenseForm(state.expenses.find((e) => e.id === el.dataset.id)),
  'new-event': () => eventForm({ id: uid(), title: '', date: agendaMode === 'mes' ? selected : today(), time: null }),
  'agenda-mode': (el) => { agendaMode = el.dataset.mode; render(); },
  'agenda-step': (el) => {
    selected = shiftDate(selected, agendaMode, Number(el.dataset.step));
    if (agendaMode === 'mes' && selected.slice(0, 7) === today().slice(0, 7)) selected = today();
    render();
  },
  'agenda-today': () => { selected = today(); render(); },
  'pick-day': (el) => { selected = el.dataset.day; render(); },
  'edit-event': (el) => eventForm(state.events.find((e) => e.id === el.dataset.id)),
  delete: (el) => {
    if (!confirm('Excluir?')) return;
    remove(el.dataset.list, el.dataset.id);
    sheet.close();
    render();
  },
  'del-category': (el) => {
    const removed = state.categories.find((c) => c.id === el.dataset.id);
    const target = fallbackCategory(state.categories, removed);
    if (!confirm(`Excluir a categoria? Os lançamentos dela vão para “${catName(target)}”.`)) return;
    for (const e of state.expenses) if (e.categoryId === removed.id) e.categoryId = target;
    remove('categories', el.dataset.id);
    categoriesSheet();
    render();
  },
  start: startTimer,
  pause: () => {
    const t = state.reading.timer;
    state.reading.timer = { total: t.total, left: secondsLeft(), endsAt: null };
    save();
    keepAwake(false);
    render();
  },
  stop: () => { creditReading(false); render(); },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = `lifing-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (el) actions[el.dataset.act]?.(el);
});

sheet.addEventListener('change', (ev) => {
  const category = state.categories.find((c) => c.id === ev.target.dataset.kind);
  if (!category) return;
  category.kind = ev.target.value;
  save();
  render();
});

view.addEventListener('change', (ev) => {
  const { set, lead } = ev.target.dataset;
  if (set === 'exercise') return setExercise(ev.target.value);
  if (set === 'group') return setGroup(ev.target.value);
  if (lead) {
    const l = Number(lead);
    state.leads = state.leads.filter((x) => x !== l);
    if (ev.target.checked) state.leads.push(l);
    // Não dispara em massa avisos de horários que já passaram.
    for (const e of state.events) e.fired = [...new Set([...e.fired, ...pastLeads(e, [l])])];
  } else if (set === 'remind') {
    state.reading.remind = ev.target.checked;
    if (ev.target.checked) askNotifications();
  } else if (set === 'time' && ev.target.value) {
    state.reading.time = ev.target.value;
    state.reading.lastReminder = null;
  } else if (set === 'goal') {
    state.reading.goal = Math.min(180, Math.max(1, Math.round(Number(ev.target.value)) || 30));
  } else return;
  save();
  render();
});

initTreino({ esc, day, longDay, form, render, toast });
initLeitura({
  esc,
  day,
  form,
  render,
  toast,
  sheet,
  listening: (cancel) => { cancelListen?.(); cancelListen = cancel; },
  // Devolve true se o timer estava correndo, para retomar depois.
  pause: () => {
    const running = !!state.reading.timer?.endsAt;
    if (running) actions.pause();
    return running;
  },
  resume: () => startTimer(),
});
$('#mic').addEventListener('click', startListening);
$('#burger').addEventListener('click', () => menu.showModal());
// Fecha ao escolher uma tela ou tocar fora do painel.
menu.addEventListener('click', (ev) => {
  if (ev.target === menu || ev.target.closest('a')) menu.close();
});
// Transição leve só na troca de tela, não a cada atualização dos dados.
window.addEventListener('hashchange', () => {
  render();
  scrollTo(0, 0);
  view.classList.remove('enter');
  void view.offsetWidth; // reinicia a animação em trocas seguidas
  view.classList.add('enter');
  flyFada(fada);
});
window.addEventListener('storage', () => { reload(); render(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.reading.timer?.endsAt) keepAwake(true);
  tickTimer();
  checkReminders();
  if (!sheet.open) render();
});

setInterval(tickTimer, 1000);
setInterval(checkReminders, 30000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
render();
tickTimer();
checkReminders();
