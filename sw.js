/* G Work — cache network-first.
   calendar.json sta in cache solo come riserva offline: con la rete
   non deve mai essere servita una copia vecchia. */

/* Il numero della cache: cambiandolo, all'attivazione la vecchia viene buttata
   e i file si riscaricano tutti. Si alza quando un telefono resta indietro con
   una copia vecchia in cache. */
/* Il numero lo mette pages.yml a ogni pubblicazione (gwork-r<numero del
   giro>): ogni pubblicazione ha la sua cache, e i file vecchi se ne vanno. */
const CACHE = 'gwork-rLOCALE';

/* Con la rete lenta non si aspetta all'infinito: dopo 3 secondi si usa la
   copia in cache, se c'e'. */
const ATTESA_MS = 3000;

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
  'gw-cifra.js',
  'gw-unisci.js',
  'gw-date.js',
  'gw-quantita.js',
  'gw-file.js',
  'gw-salva.js',
  'gw-registro.js',
  'gw-voce.js',
  'gw-idee.js',
  'gw-storie.js',
  'gw-storico.js',
  'idee-ui.js',
  'storie-ui.js',
  'voce-ui.js',
  'voce-sezioni.js',
  'workout/index.html',
  'workout/dati.js',
  'workout/app.js',
  'workout/editor.js',
  'workout/styles.css',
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

/* La coda degli audio (gw-voce.js): un audio arrivato da «Condividi» di
   Android si mette li', poi l'app si apre con ./?shared=1 e lo lavora. */
try { importScripts('gw-voce.js'); } catch (e) { /* senza, Condividi non c'e' */ }

async function condiviso(req) {
  try {
    const fd = await req.formData();
    const files = fd.getAll('audio').filter(f => f && typeof f === 'object' && f.size);
    const ora = new Date();
    const k = self.GWVoce.chiave(ora);
    for (const f of files) {
      const ok = self.GWVoce.controllaAudio(f.size).ok;
      await self.GWVoce.audio.metti({ id: self.GWVoce.nuovoId(k, 'a'), audio: f, tipo: f.type || 'audio/mp4',
        byte: f.size, quando: ora.toISOString(), origine: 'condividi', stato: ok ? 'attesa' : 'grande' });
    }
  } catch (e) { /* l'app si apre lo stesso */ }
  return Response.redirect('./?shared=1', 303);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).searchParams.has('condividi') && self.GWVoce) {
    e.respondWith(condiviso(req));
    return;
  }
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isCal = (url.origin + url.pathname) === CAL_URL;
  if (url.origin !== self.location.origin && !isCal) return;

  /* In cache del calendario ne tengo una copia sola, sotto la chiave pulita. */
  const key = isCal ? CAL_URL : req;

  /* I file dell'app si chiedono sempre al sito: GitHub Pages dice al browser
     di tenerli buoni per dieci minuti, e con quella copia un telefono restava
     indietro (o prendeva meta' file nuovi e meta' vecchi). 'no-cache' chiede
     ogni volta se sono cambiati: se no, la risposta e' due righe. */
  const fresca = isCal ? req : new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' });

  const dallaCache = () => caches.match(key, { ignoreSearch: true })
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined));
  const rete = fetch(fresca).then(res => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
    }
    return res;
  });
  /* la rete ha 3 secondi; poi, se in cache c'e' una copia, si usa quella.
     Senza copia si aspetta la rete fino in fondo. */
  const tempo = new Promise(ok => setTimeout(ok, ATTESA_MS)).then(() => dallaCache())
    .then(hit => hit || rete);
  e.respondWith(
    Promise.race([rete, tempo])
      .catch(() => dallaCache().then(hit => hit || Response.error()))
  );
});
