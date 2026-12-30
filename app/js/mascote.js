// Hamster do Lifing (desenho original em pixel art). O humor acompanha o saldo.
const LABELS = { feliz: 'Saldo positivo! 🎉', tranquila: 'Tudo calmo: saldo zerado ou sem lançamentos.', triste: 'Saldo negativo… vamos cuidar dos gastos?' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sprite = (mood, frame = '') => `icons/hamster-${mood}${frame}.png`;

// Começa sempre neutro e só depois reage ao saldo. Zerado: fica neutro um tempo e se senta.
const SEQUENCE = {
  feliz: [['neutro', 1500], ['meio-feliz', 450]],
  triste: [['neutro', 1500], ['meio-triste', 700]],
  tranquila: [['neutro', 4000]],
};

let tick = 0;
let since = 0;

// Pose do momento dentro da sequência que termina no humor.
function pose(mood) {
  if (calm()) return mood;
  let elapsed = performance.now() - since;
  for (const [name, time] of SEQUENCE[mood]) {
    if (elapsed < time) return name;
    elapsed -= time;
  }
  return mood;
}

function show(el, name, frame = '') {
  el.dataset.pose = name;
  const next = sprite(name, frame);
  if (el.firstElementChild.getAttribute('src') !== next) el.firstElementChild.src = next;
}

export function replayMascot(el) {
  since = performance.now();
  show(el, pose(el.dataset.mood));
}

export function updateMascot(el, mood, visible) {
  el.hidden = !visible;
  if (el.dataset.mood === mood) return;
  el.dataset.mood = mood;
  el.setAttribute('aria-label', `Hamster. ${LABELS[mood]}`);
  replayMascot(el);
}

// Alterna os quadros: pisca, acena, respira ou faz chover.
export function animateMascot(el) {
  setInterval(() => {
    tick++;
    if (el.hidden || calm()) return;
    const { mood } = el.dataset;
    const name = pose(mood);
    let second = false;
    if (name === 'neutro') second = tick % 9 === 0; // piscada curta
    else if (name === 'tranquila') second = Math.floor(tick / 9) % 2 === 1;
    else if (name === 'feliz') second = Math.floor(tick / 2) % 2 === 1;
    else if (name === 'triste') second = Math.floor(tick / 2) % 2 === 1;
    return show(el, name, second ? '-i' : '');
  }, 130);
}

// Balão explicando o humor.
export function explainMascot(el, bubble) {
  bubble.textContent = LABELS[el.dataset.mood];
  bubble.hidden = false;
  clearTimeout(bubble.timer);
  bubble.timer = setTimeout(() => (bubble.hidden = true), 3500);
}
