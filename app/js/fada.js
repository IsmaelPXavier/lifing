// Fada do Lifing (desenho original). O humor acompanha o saldo.

export function fadaSvg(mood) {
  const happy = mood === 'feliz', sad = mood === 'triste';
  const skin = 'url(#f-skin)';
  const wing = (side) => `<g transform="translate(160 228) scale(${side} 1) rotate(${sad ? 20 : happy ? -10 : 4})" opacity="${sad ? 0.5 : 0.92}"><g class="f-wing">
    <path d="M18 0 C60 -92 142 -96 136 -44 C132 -8 74 10 18 10Z" fill="url(#f-wing)" stroke="#d9fff0" stroke-opacity=".75" stroke-width="2"/>
    <path d="M18 12 C74 8 118 34 100 62 C82 88 38 56 18 18Z" fill="url(#f-wing2)" stroke="#d9fff0" stroke-opacity=".6" stroke-width="2"/>
    <path d="M30 0 C66 -40 96 -54 118 -52" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>
  </g></g>`;
  const eye = (x) => sad
    ? `<ellipse cx="${x}" cy="152" rx="13" ry="15" fill="url(#f-eye)"/><circle cx="${x - 4}" cy="146" r="5" fill="#fff"/><circle cx="${x + 5}" cy="158" r="2.5" fill="#fff"/>`
    : happy
      ? `<ellipse cx="${x}" cy="148" rx="15" ry="19" fill="url(#f-eye)"/><circle cx="${x - 5}" cy="140" r="6.5" fill="#fff"/><circle cx="${x + 6}" cy="156" r="3" fill="#fff"/>`
      : `<ellipse cx="${x}" cy="149" rx="13" ry="17" fill="url(#f-eye)"/><circle cx="${x - 4}" cy="142" r="5.5" fill="#fff"/>`;
  const brows = sad ? '<path d="M104 130 Q116 128 128 118 M216 130 Q204 128 192 118" stroke="#7c8ba3" stroke-width="5" fill="none" stroke-linecap="round"/>' : '';
  const mouth = happy
    ? '<path d="M141 178 Q160 208 179 178 Q160 185 141 178Z" fill="#4a3150"/><path d="M150 192 Q160 186 170 192 Q160 200 150 192Z" fill="#ff8fa8"/>'
    : sad ? '<path d="M147 191 Q160 178 173 191" stroke="#4a3150" stroke-width="5" fill="none" stroke-linecap="round"/>'
      : '<path d="M149 182 Q160 192 171 182" stroke="#4a3150" stroke-width="5" fill="none" stroke-linecap="round"/>';
  const lamp = happy ? '#c6ff6e' : sad ? '#6f8f9c' : '#7dffd0';
  const arm = (side) => `<g transform="translate(160 236) scale(${side} 1) rotate(${happy ? -6 : sad ? 62 : 28}) translate(${happy ? 16 : 0} ${happy ? 8 : 0})"><ellipse cx="42" cy="6" rx="22" ry="12" fill="${skin}"/></g>`;
  const sparkle = (x, y, r) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z" fill="#eafff4"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 352" aria-hidden="true">
  <defs>
    <radialGradient id="f-skin" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f4f7fb"/><stop offset="1" stop-color="${sad ? '#a9b6c9' : '#c3d3e4'}"/></radialGradient>
    <linearGradient id="f-wing" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4dffa6" stop-opacity=".75"/><stop offset=".55" stop-color="#2ee6d6" stop-opacity=".55"/><stop offset="1" stop-color="#9d7bff" stop-opacity=".7"/></linearGradient>
    <linearGradient id="f-wing2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2ee6d6" stop-opacity=".65"/><stop offset="1" stop-color="#9d7bff" stop-opacity=".55"/></linearGradient>
    <radialGradient id="f-eye" cx=".5" cy=".65" r=".7"><stop offset="0" stop-color="#3b5a78"/><stop offset=".7" stop-color="#1c2440"/><stop offset="1" stop-color="#10152a"/></radialGradient>
    <radialGradient id="f-halo"><stop offset="0" stop-color="${lamp}" stop-opacity="${sad ? 0.12 : happy ? 0.5 : 0.26}"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></radialGradient>
    <radialGradient id="f-cheek"><stop offset="0" stop-color="#ff9fbd" stop-opacity="${sad ? 0.35 : 0.85}"/><stop offset="1" stop-color="#ff9fbd" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="160" cy="165" r="158" fill="url(#f-halo)"/>
  <ellipse cx="160" cy="322" rx="${happy ? 40 : 52}" ry="8" fill="#000" opacity=".22"/>
  <g transform="translate(0 ${happy ? -8 : sad ? 10 : 0})">
    ${wing(1)}${wing(-1)}
    <ellipse cx="141" cy="290" rx="15" ry="19" fill="${skin}"/><ellipse cx="179" cy="290" rx="15" ry="19" fill="${skin}"/>
    <path d="M160 208 C200 208 214 258 206 276 C196 296 124 296 114 276 C106 258 120 208 160 208Z" fill="${skin}"/>
    <path d="M122 262 Q141 280 160 264 Q179 280 198 262 L206 276 C196 296 124 296 114 276Z" fill="url(#f-wing)" opacity="${sad ? 0.45 : 0.85}"/>
    ${arm(1)}${arm(-1)}
    <g transform="rotate(${sad ? 5 : happy ? -4 : 0} 160 200)">
      <path d="${sad ? 'M164 62 C176 26 226 30 232 70' : 'M164 62 C160 24 196 6 214 26'}" stroke="#eef4fa" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="${sad ? 232 : 216}" cy="${sad ? 76 : 30}" r="22" fill="url(#f-halo)"/>
      <circle cx="${sad ? 232 : 216}" cy="${sad ? 76 : 30}" r="10" fill="${lamp}"/>
      <ellipse cx="160" cy="142" rx="94" ry="86" fill="${skin}"/>
      <path d="M118 72 C112 46 144 40 152 58 C158 34 196 40 190 62 C208 56 218 74 204 82 C178 62 142 62 118 72Z" fill="${skin}"/>
      <ellipse cx="128" cy="96" rx="28" ry="14" fill="#fff" opacity=".8" transform="rotate(-28 128 96)"/>
      <ellipse cx="100" cy="176" rx="22" ry="14" fill="url(#f-cheek)"/><ellipse cx="220" cy="176" rx="22" ry="14" fill="url(#f-cheek)"/>
      ${brows}${eye(122)}${eye(198)}${mouth}
      ${sad ? '<path d="M112 168 C106 178 104 184 111 187 C119 184 117 176 112 168Z" fill="#8fe3ff"/>' : ''}
    </g>
  </g>
  ${happy ? sparkle(44, 66, 14) + sparkle(280, 112, 10) + sparkle(56, 278, 9) + sparkle(268, 262, 13) : ''}
</svg>`;
}

const LABELS = { feliz: 'Fada feliz: saldo positivo', tranquila: 'Fada tranquila', triste: 'Fada triste: saldo negativo' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Só redesenha quando o humor muda, para não reiniciar as animações.
export function updateFada(el, mood, visible, image) {
  el.hidden = !visible;
  const key = `${mood}:${image?.length ?? 0}:${image?.slice(-24) ?? ''}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.dataset.mood = mood;
  el.setAttribute('aria-label', image ? LABELS[mood].replace('Fada', 'Mascote') : LABELS[mood]);
  if (!image) {
    el.innerHTML = fadaSvg(mood);
    return;
  }
  const img = document.createElement('img');
  img.alt = '';
  img.src = image;
  el.replaceChildren(img);
}

// Na troca de tela ela atravessa voando até o cantinho, deixando um rastro de brilho.
export function flyFada(el) {
  if (el.hidden || calm()) return;
  const home = el.getBoundingClientRect();
  const startX = -home.left - home.width;
  const startY = innerHeight * 0.3;
  const at = (x, y, scale, tilt) => ({ transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${tilt}deg)` });
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([at(startX, startY, 1.3, 14), { ...at(startX * 0.45, startY * 0.85, 1.6, 8), offset: 0.45 }, at(0, 0, 1, 0)], { duration: 750, easing: 'cubic-bezier(.35,.1,.25,1)' });
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const spark = document.createElement('i');
    spark.className = 'spark';
    spark.style.left = `${home.left + home.width / 2 + startX * (1 - t)}px`;
    spark.style.top = `${home.top + home.height / 2 + startY * (1 - t * t)}px`;
    spark.style.animationDelay = `${i * 70}ms`;
    spark.addEventListener('animationend', () => spark.remove());
    document.body.append(spark);
  }
}
