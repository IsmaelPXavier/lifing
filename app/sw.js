// Rede primeiro (para receber atualizações), cache como reserva para uso sem internet.
const CACHE = 'lifing-v15';
const FILES = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/parser.js', 'js/store.js', 'js/reminders.js', 'js/voice.js', 'js/money.js', 'js/workout.js', 'js/treino.js', 'js/wallet.js', 'js/reading.js', 'js/leitura.js', 'js/mascote.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge.png',
  ...['feliz', 'tranquila', 'triste'].flatMap((m) => ['', '-i'].map((s) => `icons/hamster-${m}${s}.png`)),
  ...['neutro', 'neutro-i', 'meio-feliz', 'meio-triste'].map((n) => `icons/hamster-${n}.png`)];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('lifing-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // 'no-cache' confere com o servidor, para uma versão nova não ficar presa no cache do navegador.
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = e.notification.tag === 'leitura' ? '#leitura' : '#agenda';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    if (list[0]) return list[0].focus().then((c) => c.navigate(`./${hash}`)).catch(() => {});
    return self.clients.openWindow(`./${hash}`);
  }));
});
