// Formato do compromisso na Google Agenda. Sem DOM.
export function shiftDay(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// O Google só aceita ids com a-v e 0-9; o mesmo compromisso gera sempre o mesmo id.
export const googleId = (id) => `11f1${[...String(id)].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}`;

export const isClientId = (s) => /^[\w-]+\.apps\.googleusercontent\.com$/.test(s);

export function googleEvent(event, leads, timeZone) {
  let start;
  let end;
  if (event.time) {
    const [h, m] = event.time.split(':').map(Number);
    const after = h * 60 + m + 60; // dura 1 hora
    const hhmm = `${String(Math.floor(after / 60) % 24).padStart(2, '0')}:${String(after % 60).padStart(2, '0')}`;
    start = { dateTime: `${event.date}T${event.time}:00`, timeZone };
    end = { dateTime: `${shiftDay(event.date, after >= 1440 ? 1 : 0)}T${hhmm}:00`, timeZone };
  } else {
    start = { date: event.date };
    end = { date: shiftDay(event.date, 1) };
  }
  // No dia inteiro o Google conta a partir da meia-noite e o Lifing a partir das 9h.
  const offset = event.time ? 0 : 540;
  const minutes = [...new Set([0, ...leads])].map((l) => l - offset).filter((l) => l >= 0).sort((a, b) => b - a);
  // O Google aceita no máximo 5 avisos: ficam os mais antecipados e o último.
  const kept = minutes.length > 5 ? [...minutes.slice(0, 4), minutes.at(-1)] : minutes;
  return { summary: event.title, status: 'confirmed', start, end, reminders: { useDefault: false, overrides: kept.map((m) => ({ method: 'popup', minutes: m })) } };
}
