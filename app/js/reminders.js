// Regras de lembrete. Sem DOM.
import { isoDate } from './parser.js';

export const eventDate = (e) => new Date(`${e.date}T${e.time || '09:00'}:00`);

export function leadLabel(min) {
  if (min === 0) return 'na hora';
  if (min % 1440 === 0) return `${min / 1440} dia${min > 1440 ? 's' : ''} antes`;
  if (min % 60 === 0) return `${min / 60} hora${min > 60 ? 's' : ''} antes`;
  return `${min} minutos antes`;
}

// Antecedências cujo horário já passou não devem disparar ao criar o compromisso.
export const pastLeads = (e, leads, now = new Date()) => leads.filter((l) => eventDate(e) - l * 60000 <= now);

// Devolve os compromissos que precisam avisar agora e marca os avisos como feitos.
export function dueEvents(events, leads, now = new Date()) {
  const due = [];
  for (const e of events) {
    const at = eventDate(e);
    // Sem horário, o compromisso vale até o fim do dia.
    const end = e.time ? at.getTime() + 5 * 60000 : new Date(`${e.date}T23:59:59`).getTime();
    if (now.getTime() > end) continue;
    const hits = [0, ...leads].filter((l, i, a) => a.indexOf(l) === i && !e.fired.includes(l) && now >= at - l * 60000);
    if (hits.length) {
      e.fired.push(...hits);
      due.push(e);
    }
  }
  return due;
}

export function readingDue(reading, now = new Date()) {
  const today = isoDate(now);
  if (!reading.remind || reading.lastReminder === today) return false;
  if ((reading.log[today] || 0) >= reading.goal) return false;
  return now >= new Date(`${today}T${reading.time}:00`);
}

export function streak(log, goal, now = new Date()) {
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if ((log[isoDate(d)] || 0) < goal) d.setDate(d.getDate() - 1);
  let n = 0;
  while ((log[isoDate(d)] || 0) >= goal) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// Os 7 dias (domingo a sábado) da semana que contém a data.
export function weekDays(iso) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, () => {
    const day = isoDate(d);
    d.setDate(d.getDate() + 1);
    return day;
  });
}

// Semanas completas que cobrem o mês da data.
export function monthWeeks(iso) {
  const month = iso.slice(0, 7);
  const weeks = [weekDays(`${month}-01`)];
  for (;;) {
    const next = new Date(`${weeks.at(-1)[6]}T12:00:00`);
    next.setDate(next.getDate() + 1);
    if (isoDate(next).slice(0, 7) !== month) return weeks;
    weeks.push(weekDays(isoDate(next)));
  }
}

// Avança ou volta uma semana ou um mês.
export function shiftDate(iso, mode, step) {
  const d = new Date(`${iso}T12:00:00`);
  if (mode === 'mes') d.setMonth(d.getMonth() + step, 1);
  else d.setDate(d.getDate() + 7 * step);
  return isoDate(d);
}

// Link que abre a Google Agenda com o evento preenchido (o usuário só toca em Salvar).
export function calendarLink({ title, date, time, minutes = 60, daily = false }) {
  const stamp = (d, withTime) => {
    const day = isoDate(d).replaceAll('-', '');
    return withTime ? `${day}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00` : day;
  };
  const start = new Date(`${date}T${time || '00:00'}:00`);
  const end = new Date(start);
  if (time) end.setMinutes(end.getMinutes() + minutes);
  else end.setDate(end.getDate() + 1);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(start, !!time)}/${stamp(end, !!time)}` });
  if (daily) q.set('recur', 'RRULE:FREQ=DAILY');
  return `https://calendar.google.com/calendar/render?${q}`;
}
