// Interpretador dos comandos de voz em português. Sem DOM: testável no Node.
import { hideOrdinals, parseSets, findDuration, isCardio, isStrength, moreSets } from './workout.js';
import { parsePages } from './reading.js';

export const DEFAULT_CATEGORIES = [
  { id: 'mercado', icon: '🛒', name: 'Mercado', keywords: ['mercado', 'supermercado', 'feira', 'padaria', 'açougue', 'hortifruti'] },
  { id: 'alimentacao', icon: '🍽️', name: 'Alimentação', keywords: ['almoço', 'jantar', 'lanche', 'restaurante', 'café', 'pizza', 'ifood'] },
  { id: 'presentes', icon: '🎁', name: 'Presentes', keywords: ['presente', 'presentes', 'lembrancinha'] },
  { id: 'saude', icon: '💊', name: 'Saúde', keywords: ['saúde', 'farmácia', 'remédio', 'remédios', 'médico', 'consulta', 'exame', 'dentista'] },
  { id: 'bem-estar', icon: '🧘', name: 'Bem-estar', keywords: ['bem-estar', 'bem estar', 'academia', 'massagem', 'salão', 'barbearia', 'terapia', 'yoga'] },
  { id: 'lazer', icon: '🍿', name: 'Lazer', keywords: ['lazer', 'cinema', 'show', 'bar', 'passeio', 'viagem', 'jogo', 'streaming'] },
  { id: 'combustivel', icon: '⛽', name: 'Combustível', keywords: ['combustível', 'gasolina', 'etanol', 'álcool', 'diesel', 'posto', 'abastecimento', 'abasteci'] },
  { id: 'contas', icon: '🧾', name: 'Contas mensais', keywords: ['conta', 'contas', 'luz', 'água', 'internet', 'aluguel', 'condomínio', 'telefone', 'energia', 'gás'] },
  { id: 'dividas', icon: '💸', name: 'Saldos devedores', keywords: ['saldo devedor', 'saldos devedores', 'dívida', 'empréstimo', 'parcela', 'financiamento'] },
  { id: 'outros', icon: '📦', name: 'Outros', keywords: [] },
  { id: 'salario', icon: '💰', name: 'Salário', kind: 'entrada', keywords: ['salário', 'holerite', 'ordenado'] },
  { id: 'renda-extra', icon: '🛠️', name: 'Renda extra', kind: 'entrada', keywords: ['freela', 'freelance', 'bico', 'comissão', 'venda', 'vendi'] },
  { id: 'outras-entradas', icon: '➕', name: 'Outras entradas', kind: 'entrada', keywords: ['reembolso', 'estorno'] },
  { id: 'poupanca', icon: '🐷', name: 'Poupança e investimentos', kind: 'saida', keywords: ['poupança', 'investimento', 'investimentos', 'investi', 'guardei', 'apliquei'] },
  { id: 'transferencias', icon: '🔁', name: 'Entre minhas contas', kind: 'ignorar', keywords: ['entre contas'] },
  { id: 'saque', icon: '🏧', name: 'Saque (virtual → dinheiro)', kind: 'ignorar', keywords: [] },
  { id: 'deposito', icon: '🏦', name: 'Depósito (dinheiro → virtual)', kind: 'ignorar', keywords: [] },
  { id: 'fatura', icon: '💳', name: 'Pagamento da fatura', kind: 'ignorar', keywords: [] },
].map((c) => ({ kind: 'gasto', ...c }));

// Minúsculas e sem acentos, preservando o tamanho para os índices baterem com o original.
export function fold(s) {
  return s.normalize('NFC').split('').map((c) => c.normalize('NFD')[0].toLowerCase()[0]).join('');
}

const UNITS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const TEENS = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const TENS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const HUNDREDS = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const WORDS = { ...UNITS, ...TEENS, ...TENS, ...HUNDREDS };
const rank = (n) => (n >= 100 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0);

// "cento e vinte e cinco" -> "125". Só junta composições válidas ("quinze e trinta" fica separado).
export function wordsToDigits(text) {
  const tokens = text.normalize('NFC').split(/\s+/).filter(Boolean);
  const f = tokens.map((t) => fold(t).replace(/[.,!?]+$/, ''));
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const start = i;
    let total = 0;
    let group = 0;
    let used = false;
    let last = 4;
    while (i < tokens.length) {
      let j = i;
      if (used && f[j] === 'e') j++;
      const w = f[j];
      if (w === 'mil') {
        const prev = !used && out.length && /^\d+$/.test(out[out.length - 1]) ? Number(out.pop()) : null;
        total = (group || prev || 1) * 1000;
        group = 0;
        last = 4;
      } else if (w in WORDS) {
        const v = WORDS[w];
        const r = rank(v);
        const fits = last === 4 || (last === 3 && r < 3) || (last === 2 && r === 0);
        if (!fits) break;
        group += v;
        last = r;
      } else break;
      used = true;
      i = j + 1;
      if (/[.,!?]$/.test(tokens[j])) break;
    }
    if (!used) {
      out.push(tokens[i++]);
      continue;
    }
    // "um"/"uma" sozinhos costumam ser artigo ("um presente").
    const lone = i - start === 1 && (f[start] === 'um' || f[start] === 'uma');
    const next = f[i] || '';
    if (lone && !/^(real|reais|conto|hora|da|e|serie|series|repeticao)$/.test(next) && !/^(as|daqui)$/.test(f[start - 1] || '')) {
      out.push(tokens[start]);
    } else {
      const punct = tokens[i - 1].match(/[.,!?]+$/)?.[0] || '';
      out.push(String(total + group) + punct);
    }
  }
  return out.join(' ');
}

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

export function isoDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Data válida ou null (evita "31 de fevereiro" virar março).
function makeDate(y, m, d) {
  const x = new Date(y, m, d);
  return x.getMonth() === ((m % 12) + 12) % 12 && x.getDate() === d ? x : null;
}

// Procura uma data no texto. past=true para gastos ("dia 5" é o último dia 5).
export function findDate(f, now, past = false) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hit = (m, date) => (date ? { date, span: [m.index, m.index + m[0].length] } : null);
  const yearless = (month, day) => {
    const d = makeDate(today.getFullYear(), month, day);
    if (d && (past ? d <= today : d >= today)) return d;
    return makeDate(today.getFullYear() + (past ? -1 : 1), month, day);
  };
  let m;
  if ((m = /\bdepois de amanha\b/.exec(f))) return hit(m, addDays(today, 2));
  if ((m = /\banteontem\b/.exec(f))) return hit(m, addDays(today, -2));
  if ((m = /\bamanha\b/.exec(f))) return hit(m, addDays(today, 1));
  if ((m = /\bontem\b/.exec(f))) return hit(m, addDays(today, -1));
  if ((m = /\bhoje\b/.exec(f))) return hit(m, today);
  if ((m = /\b(?:daqui a|em) (\d+) (dias?|semanas?)\b/.exec(f))) {
    return hit(m, addDays(today, Number(m[1]) * (m[2].startsWith('semana') ? 7 : 1)));
  }
  const months = MONTHS.join('|');
  if ((m = new RegExp(`\\b(?:no )?(?:dia )?(\\d{1,2}) (?:de |do )?(${months})(?: de (\\d{4}))?\\b`).exec(f))) {
    const month = MONTHS.indexOf(m[2]);
    return hit(m, m[3] ? makeDate(Number(m[3]), month, Number(m[1])) : yearless(month, Number(m[1])));
  }
  if ((m = /\b(?:no )?(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(f))) {
    const [d, mo] = [Number(m[1]), Number(m[2]) - 1];
    if (mo >= 0 && mo < 12) {
      const y = m[3] && Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
      return hit(m, y ? makeDate(y, mo, d) : yearless(mo, d));
    }
  }
  if ((m = /\b(?:no )?dia (\d{1,2})\b/.exec(f))) {
    const day = Number(m[1]);
    const step = past ? -1 : 1;
    for (let k = 0; k <= 2; k++) {
      const d = makeDate(today.getFullYear(), today.getMonth() + k * step, day);
      if (d && (past ? d <= today : d >= today)) return hit(m, d);
    }
  }
  const wd = new RegExp(`\\b(?:(?:na|no|nesta|neste|essa|esse) )?(?:(?:proxima|proximo) )?(${WEEKDAYS.join('|')})(?:[- ]feira)?\\b(?: que vem)?`).exec(f);
  if (wd) {
    const target = WEEKDAYS.indexOf(wd[1]);
    const diff = past ? -(((today.getDay() - target + 7) % 7) || 7) : ((target - today.getDay() + 7) % 7) || 7;
    return hit(wd, addDays(today, diff));
  }
  return null;
}

export function findTime(f) {
  const hit = (m, h, min) => (h < 24 && min < 60 ? { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, span: [m.index, m.index + m[0].length] } : null);
  let m;
  if ((m = /(?:\b(?:ao|as|a) )?\bmeio[- ]dia( e meia)?\b/.exec(f))) return hit(m, 12, m[1] ? 30 : 0);
  if ((m = /(?:\ba )?\bmeia[- ]noite( e meia)?\b/.exec(f))) return hit(m, 0, m[1] ? 30 : 0);
  const period = '(?: (?:da|de|a) (manha|tarde|noite|madrugada))?';
  const patterns = [
    new RegExp(`(?:\\b(?:as|a|a partir das) )?\\b(\\d{1,2})(?::|h)(\\d{2})\\b(?: ?h(?:oras?)?\\b)?${period}`),
    new RegExp(`(?:\\b(?:as|a) )?\\b(\\d{1,2}) ?(?:h|horas?)\\b(?: e (meia|\\d{1,2})\\b)?${period}`),
    new RegExp(`\\b(?:as|a partir das) (\\d{1,2})\\b(?: e (meia|\\d{1,2})\\b)?${period}`),
    new RegExp(`\\b(\\d{1,2})(?: e (meia|\\d{1,2}))? (?:da|de) (manha|tarde|noite|madrugada)\\b`),
  ];
  for (const re of patterns) {
    if (!(m = re.exec(f))) continue;
    let h = Number(m[1]);
    const min = m[2] === 'meia' ? 30 : Number(m[2] || 0);
    const p = m[3];
    if ((p === 'tarde' || p === 'noite') && h < 12) h += 12;
    else if (p === 'noite' && h === 12) h = 0;
    else if (!p && h >= 1 && h <= 6) h += 12; // "às 3" é quase sempre 15h
    return hit(m, h, min);
  }
  return null;
}

const toNumber = (s) => Number(/,/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s);

const NUM = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';

function findAmount(f) {
  const patterns = [
    new RegExp(`r\\$ ?${NUM}(?: e (\\d{1,2}) centavos)?`),
    new RegExp(`\\b${NUM} ?(?:reais|real|contos?|pila)\\b(?: e (\\d{1,2})(?: centavos)?\\b)?`),
    new RegExp(`\\b${NUM}\\b(?: e (\\d{1,2}) centavos)?`),
  ];
  for (const re of patterns) {
    const m = re.exec(f);
    if (!m) continue;
    const cents = Math.round(toNumber(m[1]) * 100) + Number(m[2] || 0);
    if (cents > 0) return { cents, span: [m.index, m.index + m[0].length] };
  }
  return null;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function matchCategory(text, categories) {
  const f = fold(text);
  let best = null;
  for (const c of categories) {
    for (const [kw, weight] of [[c.name, 2], ...(c.keywords || []).map((k) => [k, 1])]) {
      const m = new RegExp(`(?<![a-z0-9])${escapeRe(fold(kw))}(?![a-z0-9])`).exec(f);
      if (!m) continue;
      // Nome de categoria citado vence palavra-chave; depois, a citada primeiro.
      if (!best || weight > best.weight || (weight === best.weight && m.index < best.index)) {
        best = { id: c.id, weight, index: m.index };
      }
    }
  }
  return best?.id ?? null;
}

function cut(text, spans) {
  const chars = text.split('');
  for (const s of spans) if (s) for (let i = s[0]; i < s[1]; i++) chars[i] = i === s[0] ? ' ' : '';
  return chars.join('');
}

function tidy(s) {
  let t = s.replace(/\s+/g, ' ').replace(/^[\s,.;:-]+|[\s,.;:!?-]+$/g, '');
  const edge = /^(?:(?:no|na|nos|nas|em|de|do|da|com|para|pra|o|a|os|as|um|uma|que|e)\s+)+|(?:\s+(?:no|na|em|de|do|da|com|para|pra|e|às|as))+$/giu;
  t = t.replace(edge, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

// Remove do começo do texto o que casar com re (testado sem acentos).
function dropPrefix(text, re) {
  const m = re.exec(fold(text));
  return m ? text.slice(m[0].length) : text;
}

const SPENT = /\b(gastei|paguei|comprei|abasteci|torrei|gasto de|gastos? com|despesa)\b/;
const RECEIVED = /\b(recebi|ganhei|vendi|entrou|caiu (?:o |meu |na conta )|me pagaram|depositaram)/;
const SAVED = /\b(guardei|investi|apliquei)\b/;
const CARD = /(?:\b(?:no|na|em|com o|com|pelo|pela|via|por) )?\b(cartao(?: de)? credito|credito|cartao(?: de)? debito|debito|pix|transferencia(?= bancaria)(?: bancaria)?|cartao|dinheiro(?: vivo| fisico)?|especie)\b/;

// Forma de pagamento falada. "cartão" sozinho fica em aberto (crédito ou débito).
function findMethod(f) {
  const m = CARD.exec(f);
  if (!m) return null;
  const word = m[1];
  const method = /credito/.test(word) ? 'credito' : /debito|pix|transferencia/.test(word) ? 'debito' : word === 'cartao' ? null : 'dinheiro';
  return { method, span: [m.index, m.index + m[0].length] };
}

// "treino de costas", "hoje é dia de perna"
const GROUP = /^(?:(?:hoje|ontem) )?(?:(?:e|foi) )?(?:o )?(?:treino (?:de|do|da)|dia de(?= (?:peito|perna|costas|ombro|bra|bic|tric|abd|glut))) (.+?)(?: (?:hoje|ontem))?$/;

const AGENDA = /\b(agenda|agendar|agende|marcar|marca|marque|marquei|compromisso|lembr\w+|consulta|reuniao|aniversario|dentista|medico|exame|entrevista|encontro|vencimento|vence)\b/;

export function parseCommand(raw, { now = new Date(), categories = DEFAULT_CATEGORIES } = {}) {
  const text = wordsToDigits(String(raw).normalize('NFC').trim()).replace(/[.!?]+$/, '');
  const f = fold(text);
  if (!f) return { type: 'unknown', text: '' };

  let m = /^(?:(?:quero )?(?:criar|crie|cria|adicionar|adicione|adiciona)(?: a| uma)?(?: nova)? |nova )categoria(?: (?:chamada|com o nome(?: de)?|de))? +/.exec(f);
  if (m) {
    const name = text.slice(m[0].length).trim();
    if (name) return { type: 'category', name: name[0].toUpperCase() + name.slice(1) };
  }

  if (/\b(comecar|comeca|iniciar|inicia|inicie|comece)\b.*\bleitura\b|\b(quero|vou) ler\b/.test(f)) return { type: 'reading' };

  if (/^(?:quero )?grifar\b|\bfazer um grifo\b/.test(f)) return { type: 'highlight' };

  const pages = parsePages(text, f);
  if (pages) {
    const date = findDate(f, now, true);
    // Título de livro pode começar com artigo ("O Hobbit"), então não passa pelo tidy().
    const rest = dropPrefix(cut(text, [...pages.spans, date?.span]).replace(/\s+/g, ' ').trim(), /^(?:(?:hoje|eu|estou|to|li|lendo|terminei|parei|comecei|leitura)\b ?)*(?:(?:de |do )?(?:o )?livro\b ?)?/)
      .replace(/(?:[\s,;.]+(?:e|na|da|hoje|comecei|parei|terminei))*[\s,;.]*$/i, '').trim();
    const book = rest ? rest[0].toUpperCase() + rest.slice(1) : '';
    return { type: 'pages', book, start: pages.start, end: pages.end, date: isoDate(date?.date ?? now) };
  }

  if (!AGENDA.test(f) && !/\b(amanha|as \d)/.test(f) && !findAmount(f) && (m = GROUP.exec(f))) {
    const group = text.slice(m.index + m[0].indexOf(m[1]), m.index + m[0].indexOf(m[1]) + m[1].length);
    return { type: 'group', group: group[0].toUpperCase() + group.slice(1), date: isoDate(findDate(f, now, true)?.date ?? now) };
  }

  const only = (...kinds) => categories.filter((c) => kinds.includes(c.kind ?? 'gasto'));
  // Trocas entre dinheiro e virtual, e pagamento da fatura.
  const move = /\b(saquei|saque de)\b/.test(f) ? 'saque'
    : /\bdepositei\b/.test(f) && !matchCategory(text, only('saida')) ? 'deposito'
      : /\b(paguei|pagamento)\b.*\bfatura\b/.test(f) ? 'fatura' : null;
  if (move) {
    const date = findDate(f, now, true);
    const amount = findAmount(date ? cut(f, [date.span]) : f);
    const name = { saque: 'Saque', deposito: 'Depósito', fatura: 'Fatura do cartão' }[move];
    return { type: 'expense', cents: amount?.cents ?? null, categoryId: move, description: name, date: isoDate(date?.date ?? now), method: null };
  }
  if (SPENT.test(f)) return expense(text, f, now, only('gasto', 'saida', 'ignorar'));
  if (RECEIVED.test(f)) return expense(text, f, now, only('entrada'), 'outras-entradas');
  if (SAVED.test(f)) return expense(text, f, now, only('saida'), 'poupanca');

  const workout = workoutCommand(text, f, now);
  if (workout) return workout;

  const time = findTime(f);
  const date = findDate(f, now);
  const money = /r\$|\b(reais|real|contos?)\b/.test(f);
  if (AGENDA.test(f) || /^pagar\b/.test(f) || ((time || date) && !money)) return appointment(text, f, now, time, date);

  if (money || (matchCategory(text, categories) && findAmount(f))) return expense(text, f, now, categories);

  return { type: 'unknown', text };
}

function workoutCommand(text, f, now) {
  if (/r\$|\b(reais|real)\b/.test(f)) return null;
  const hidden = hideOrdinals(f);
  const date = findDate(hidden, now, true);
  const day = isoDate(date?.date ?? now);
  const blank = (s, spans) => spans.reduce((t, [a, b]) => t.slice(0, a) + ' '.repeat(b - a) + t.slice(b), s);
  const body = date ? blank(hidden, [date.span]) : hidden;

  const more = moreSets(body);
  if (more) {
    const { sets } = parseSets(blank(body, [[0, more[0].length]]));
    return sets.length ? { type: 'set', sets, date: day } : null;
  }
  // "lembrar de caminhar 30 minutos amanhã" continua sendo compromisso.
  // Horário marcado ("às 7h") também é compromisso, não duração.
  if (AGENDA.test(f) || /\b(amanha|lembr\w+)\b|\b(as|a partir das) \d/.test(f)) return null;

  const name = (spans, firstIndex) => {
    const strip = (s) => tidy(dropPrefix(s.replace(/[|,;]+/g, ' ').replace(/\s+/g, ' ').trim(), /^(?:(?:eu )?(?:fiz|treinei|pratiquei|hoje)\b ?(?:(?:o|um) )?(?:exercicio )?(?:de )?)+/));
    const all = date ? [date.span, ...spans] : spans;
    return strip(cut(text.slice(0, firstIndex), all.filter(([, b]) => b <= firstIndex))) || strip(cut(text, all));
  };

  if (isCardio(body) && !isStrength(body)) {
    const d = findDuration(body);
    return { type: 'cardio', name: name([d.span], d.span[0]).replace(/^Cardio (?:de |na |no )/i, '').replace(/^./, (c) => c.toUpperCase()) || 'Cardio', minutes: d.minutes, date: day };
  }
  if (!isStrength(body)) return null;
  const { sets, spans, counted } = parseSets(body);
  if (!sets.length) return null;
  return { type: 'strength', name: name(spans, spans[0][0]), sets, counted, date: day };
}

function expense(raw, rawFolded, now, categories, fallback = 'outros') {
  // A forma de pagamento sai do texto antes, para não influenciar a categoria.
  const pay = findMethod(rawFolded);
  const text = pay ? cut(raw, [pay.span]).replace(/\s+/g, ' ').trim() : raw;
  const f = fold(text);
  const date = findDate(f, now, true);
  const amount = findAmount(date ? cut(f, [date.span]) : f);
  // cut() mantém os índices até o trecho removido; recalcula sobre o texto já sem a data.
  const noDate = date ? cut(text, [date.span]) : text;
  let desc = amount ? cut(noDate, [amount.span]) : noDate;
  desc = dropPrefix(desc.trim(), /^(?:eu )?(?:gastei|paguei|comprei|torrei|gasto de|gastos? com|despesa(?: de)?|recebi|ganhei|entrou|caiu|me pagaram|depositaram|guardei|investi|apliquei)\b/);
  const categoryId = matchCategory(text, categories) || fallback;
  return {
    type: 'expense',
    cents: amount?.cents ?? null,
    categoryId,
    description: tidy(desc) || categories.find((c) => c.id === categoryId)?.name || 'Lançamento',
    date: isoDate(date?.date ?? now),
    // Entrada sem forma dita cai no banco (Pix); “em dinheiro” continua valendo.
    method: pay ? pay.method : categories.find((c) => c.id === categoryId)?.kind === 'entrada' ? 'debito' : null,
  };
}

function appointment(text, f, now, time, date) {
  let day = date?.date;
  if (!day) {
    day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (time && time.time <= hhmm) day = addDays(day, 1);
  }
  let title = cut(text, [time?.span, date?.span]).replace(/\s+/g, ' ').trim();
  title = dropPrefix(title, /^(?:por favor )?(?:(?:agendar|agende|agenda|marcar|marca|marque|marquei|anotar|anote|anota|adicionar|adicione|criar|crie|me lembre|me lembra|lembre-me|lembrar-me|lembrar|lembrete|lembre|tenho)\b ?(?:(?:um|uma) )?(?:(?:compromisso|lembrete|evento)\b ?(?:(?:de|para) )?)?(?:na agenda ?)?)+/);
  return { type: 'event', title: tidy(title) || 'Compromisso', date: isoDate(day), time: time?.time ?? null };
}
