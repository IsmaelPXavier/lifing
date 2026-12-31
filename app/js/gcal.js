// Envio dos compromissos para a Google Agenda (só do Lifing para a Google).
// Usa o login do próprio Google no aparelho; não há servidor nem chave secreta.
import { state, save } from './store.js';
import { shiftDay, googleEvent, googleId } from './gevent.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TOKEN = 'lifing:gtoken';

let loading = null;
let running = null;
let again = false;

export const connected = () => !!state.gcal.clientId;

// Precisa estar carregado antes do toque, porque a janela do Google só abre durante ele.
export function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('sem conexão com o Google'));
    };
    document.head.append(script);
  });
  return loading;
}

function savedToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN));
    return t && t.expires > Date.now() ? t.value : null;
  } catch {
    return null;
  }
}

// Sem await antes de requestAccessToken: o navegador bloquearia a janela.
function getToken(consent) {
  const token = savedToken();
  if (token) return Promise.resolve(token);
  if (!window.google?.accounts?.oauth2) {
    loadGoogle().catch(() => {});
    return Promise.reject(new Error('o Google ainda não carregou'));
  }
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: state.gcal.clientId,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token || !window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('a permissão não foi dada'));
        sessionStorage.setItem(TOKEN, JSON.stringify({ value: r.access_token, expires: Date.now() + (Number(r.expires_in) - 60) * 1000 }));
        resolve(r.access_token);
      },
      error_callback: () => reject(new Error('a janela do Google não abriu ou foi fechada')),
    });
    client.requestAccessToken({ prompt: consent ? 'consent' : '' });
  });
}

async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401) sessionStorage.removeItem(TOKEN);
  return res.status;
}

const ok = (status) => status >= 200 && status < 300;

async function push(token, event) {
  const id = googleId(event.id);
  const body = googleEvent(event, state.leads, Intl.DateTimeFormat().resolvedOptions().timeZone);
  let status = await call(token, 'PUT', `/${id}`, body);
  if (status === 404) status = await call(token, 'POST', '', { id, ...body });
  if (!ok(status)) throw new Error(`o Google respondeu ${status}`);
}

async function flush(token) {
  for (const id of [...state.gcal.deleted]) {
    const status = await call(token, 'DELETE', `/${googleId(id)}`);
    if (!ok(status) && status !== 404 && status !== 410) throw new Error(`o Google respondeu ${status}`);
    state.gcal.deleted = state.gcal.deleted.filter((x) => x !== id);
    save();
  }
  for (const event of state.events.filter((e) => e.synced === false)) {
    await push(token, event);
    // Se foi editado durante o envio, continua pendente para a próxima rodada.
    if (state.events.includes(event)) event.synced = true;
    else again = true;
    save();
  }
}

export const pending = () => state.gcal.deleted.length + state.events.filter((e) => e.synced === false).length;

// Chame direto de um toque. Devolve quantas mudanças foram enviadas.
export function syncGoogle({ consent = false } = {}) {
  if (!connected() || (!pending() && !consent)) return Promise.resolve(0);
  if (running) {
    again = true;
    return running;
  }
  const count = pending();
  running = getToken(consent)
    .then(async (token) => {
      do {
        again = false;
        await flush(token);
      } while (again);
      return count;
    })
    .finally(() => (running = null));
  return running;
}

// Marca os compromissos de hoje em diante para (re)enviar.
export function markUpcoming(today) {
  for (const e of state.events) if (e.date >= shiftDay(today, 0)) e.synced = false;
  save();
}

export function disconnect() {
  const token = savedToken();
  if (token) window.google?.accounts?.oauth2?.revoke(token);
  sessionStorage.removeItem(TOKEN);
  state.gcal = { clientId: '', deleted: [] };
  save();
}
