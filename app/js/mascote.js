// Hamster do Lifing (desenho original em pixel art). O humor acompanha o saldo.
const LABELS = { feliz: 'Hamster feliz: saldo positivo', tranquila: 'Hamster tranquilo', triste: 'Hamster triste: saldo negativo' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sprite = (mood, step = '') => `icons/hamster-${mood}${step}.png`;

export function updateMascot(el, mood, visible) {
  el.hidden = !visible;
  if (el.dataset.mood === mood) return;
  el.dataset.mood = mood;
  el.setAttribute('aria-label', LABELS[mood]);
  el.firstElementChild.src = sprite(mood);
}

let direction = 1;
let steps = null;

// Na troca de tela ele sai andando por um lado e volta pelo outro, alternando esquerda e direita.
export function walkMascot(el) {
  if (el.hidden || calm()) return;
  direction = -direction; // a primeira saída é para a esquerda
  const img = el.firstElementChild;
  el.getAnimations().forEach((a) => a.cancel());
  clearInterval(steps);

  const home = el.getBoundingClientRect();
  const offLeft = -home.right - 8;
  const offRight = innerWidth - home.left + 8;
  const [out, back] = direction < 0 ? [offLeft, offRight] : [offRight, offLeft];
  // Divide o tempo pela distância, para andar na mesma velocidade na ida e na volta.
  const turn = Math.min(0.85, Math.max(0.15, Math.abs(out) / (Math.abs(out) + Math.abs(back))));
  const at = (x, flip, offset) => ({ transform: `translateX(${x}px) scaleX(${flip})`, offset });
  const flip = direction < 0 ? 1 : -1;
  const walk = el.animate([at(0, flip, 0), at(out, flip, turn), at(back, flip, turn), at(0, flip, 0.999), at(0, 1, 1)], { duration: 1300, easing: 'linear' });

  let frame = 0;
  steps = setInterval(() => (img.src = sprite(el.dataset.mood, ['-a', '-b'][frame++ % 2])), 110);
  const stop = () => {
    if (el.getAnimations().length) return; // outra caminhada já começou
    clearInterval(steps);
    img.src = sprite(el.dataset.mood);
  };
  walk.finished.then(stop, () => {});
}
