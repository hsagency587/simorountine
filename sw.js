/* G Work — cache network-first.
   calendar.json sta in cache solo come riserva offline: con la rete
   non deve mai essere servita una copia vecchia. */

/* Il numero della cache: cambiandolo, all'attivazione la vecchia viene buttata
   e i file si riscaricano tutti. Si alza quando un telefono resta indietro con
   una copia vecchia in cache. */
const CACHE = 'gwork-r200';

/* Il calendario non e` piu` un file del sito: sta su un altro dominio. Senza
   questa eccezione il service worker lo lascerebbe passare senza guardarlo, e
   offline resteremmo senza eventi. Il battito invece non si mette mai in
   cache: una risposta vecchia direbbe che il ponte e` vivo quando non lo e`. */
const CAL_URL = 'https://raw.githubusercontent.com/hsagency587/simorountine/dati/calendar.json';

const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'routine-editor.js',
  'routine-week.html',
  'clienti-editor.js',
  'giornata.css',
  'giornata-routine.js',
  'giornata.js',
  'collega.js',
  'voce.js',
  'workout/index.html',
  'workout/dati.js',
  'workout/app.js',
  'workout/editor.js',
  'workout/styles.css',
  'workout/giornata.css',
  'workout/giornata.js',
  'workout/esercizi.json',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      /* una risorsa mancante non deve far fallire l'installazione */
      /* 'reload': si scarica dal sito, non dalla copia che il browser tiene
         per dieci minuti. Senno' in cache finirebbero i file vecchi. */
      .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.map(k => (k === CACHE ? null : caches.delete(k)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isCal = (url.origin + url.pathname) === CAL_URL;
  if ((url.origin !== self.location.origin && !isCal) || /\.apk$/.test(url.pathname)) return;   /* il widget si scarica e basta */

  /* In cache del calendario ne tengo una copia sola, sotto la chiave pulita. */
  const key = isCal ? CAL_URL : req;

  /* I file dell'app si chiedono sempre al sito: GitHub Pages dice al browser
     di tenerli buoni per dieci minuti, e con quella copia un telefono restava
     indietro (o prendeva meta' file nuovi e meta' vecchi). 'no-cache' chiede
     ogni volta se sono cambiati: se no, la risposta e' due righe. */
  const fresca = isCal ? req : new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' });

  e.respondWith(
    fetch(fresca)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(key, { ignoreSearch: true })
          .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
          .then(hit => hit || Response.error())
      )
  );
});
