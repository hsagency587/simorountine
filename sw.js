/* G Work — cache network-first.
   calendar.json sta in cache solo come riserva offline: con la rete
   non deve mai essere servita una copia vecchia. */

/* Il numero della cache: cambiandolo, all'attivazione la vecchia viene buttata
   e i file si riscaricano tutti. Si alza quando un telefono resta indietro con
   una copia vecchia in cache. */
const CACHE = 'gwork-r211';

/* Il calendario non e` piu` un file del sito: sta su un altro dominio. Senza
   questa eccezione il service worker lo lascerebbe passare senza guardarlo, e
   offline resteremmo senza eventi. Il battito invece non si mette mai in
   cache: una risposta vecchia direbbe che il ponte e` vivo quando non lo e`. */
const CAL_URL = 'https://raw.githubusercontent.com/hsagency587/simorountine/dati/calendar.json';

const SHELL = [
  './',
  'index.html',
  'styles.css',
  'persona.js',
  'scambio.js',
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
      .then(ks => Promise.all(ks.map(k => (k !== CACHE && /^gwork-[rv]\d/.test(k) ? caches.delete(k) : null))))
      .then(() => self.clients.claim())
  );
});

const lenti = new Set();      /* le pagine aperte dalla copia perche' la rete non rispondeva */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isCal = (url.origin + url.pathname) === CAL_URL;
  if (req.headers.has('X-Scambio')) return;      /* scambio.js controlla da se' i file dell'altra app */
  if ((url.origin !== self.location.origin && !isCal) || /\.apk$/.test(url.pathname)) return;   /* il widget si scarica e basta */

  /* In cache del calendario ne tengo una copia sola, sotto la chiave pulita. */
  const key = isCal ? CAL_URL : req;

  /* I file dell'app si chiedono sempre al sito: GitHub Pages dice al browser
     di tenerli buoni per dieci minuti, e con quella copia un telefono restava
     indietro (o prendeva meta' file nuovi e meta' vecchi). 'no-cache' chiede
     ogni volta se sono cambiati: se no, la risposta e' due righe. */
  const fresca = isCal ? req : new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' });

  /* prima la copia di qui; quella dell'altra app sta nella sua, o in quella che tiene scambio.js. Nella propria non si mette */
  const mia = isCal || req.url.startsWith(self.registration.scope), da = k => caches.open(CACHE).then(c => c.match(k, { ignoreSearch: true })).then(hit => hit || caches.match(k, { ignoreSearch: true }));
  const copia = () => da(key).then(hit => hit || (req.mode === 'navigate' ? da('index.html') : undefined));
  const chi = req.mode === 'navigate' ? e.resultingClientId : e.clientId;
  if (mia && !isCal && lenti.has(chi)) { e.respondWith(copia().then(hit => hit || fetch(fresca))); return; }

  const rete = fetch(fresca)
      .then(res => {
        if (mia && res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => copia().then(hit => hit || Response.error()));
  /* rete che c'e' ma non risponde: dopo 4 secondi la pagina si apre con la copia, e tutti i suoi file vengono da li' */
  e.respondWith(req.mode !== 'navigate' || !mia ? rete : Promise.race([rete, new Promise(ok => setTimeout(ok, 4000)).then(copia).then(hit => { if (!hit) return rete; lenti.add(chi); return hit; })]));
});
