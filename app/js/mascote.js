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

let direction = 1;
let walking = false;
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

// Alterna os quadros: passos enquanto anda; parado, pisca, acena, respira ou faz chover.
export function animateMascot(el) {
  setInterval(() => {
    tick++;
    if (el.hidden || calm()) return;
    const { mood } = el.dataset;
    if (walking) return show(el, mood, ['-a', '-b'][tick % 2]);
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

// Na troca de tela ele sai andando por um lado e volta pelo outro, alternando esquerda e direita.
export function walkMascot(el) {
  if (el.hidden || calm()) return;
  direction = -direction; // a primeira saída é para a esquerda
  el.getAnimations().forEach((a) => a.cancel());

  const home = el.getBoundingClientRect();
  const offLeft = -home.right - 8;
  const offRight = innerWidth - home.left + 8;
  const [out, back] = direction < 0 ? [offLeft, offRight] : [offRight, offLeft];
  // Divide o tempo pela distância, para andar na mesma velocidade na ida e na volta.
  const turn = Math.min(0.85, Math.max(0.15, Math.abs(out) / (Math.abs(out) + Math.abs(back))));
  const flip = direction < 0 ? 1 : -1;
  const at = (x, side, offset) => ({ transform: `translateX(${x}px) scaleX(${side})`, offset });
  const walk = el.animate([at(0, flip, 0), at(out, flip, turn), at(back, flip, turn), at(0, flip, 0.999), at(0, 1, 1)], { duration: 1300, easing: 'linear' });
  walking = true;
  walk.finished.then(() => (walking = el.getAnimations().length > 0), () => {});
}
