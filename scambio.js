'use strict';
/* L'app dell'altro coi dati miei. Questo file e' uguale nelle due app e si carica per primo, subito dopo persona.js.
   Comanda sempre la pagina di casa, cioe' il sito che ho aperto: legge la scelta, prende tutta l'app dell'altro, la controlla, le da' i miei dati (GW_OSPITE)
   e solo allora la mette al suo posto. Le variabili e gli orologi di qui restano vivi anche dopo: se l'altra app si rompe, e' questo pezzo che riporta a casa.
   L'altra app non decide niente: di suo non esegue ne' persona.js ne' scambio.js, tranne nelle cornici (workout, editor), dove scambio.js copia la protezione
   dalla pagina e una riga nella cornice ferma tutto se non ci riesce.
   La scelta sta nei dati, PV.mod.scambio: l'ora del tocco, col segno. Sopra zero l'app dell'altro, sotto zero la mia. Vale il tocco piu' recente.
   Il ritorno per un guasto sta solo su questo apparecchio: la scelta non cambia. */
(() => {
  /* ---- la protezione: ogni nome dell'altro in memoria diventa il mio, e verso il suo deposito non parte niente ---- */
  function proteggi(O) {
    window.GW_OSPITE = O; self.GW_IO = O.io;
    const suo = O.io.altra.prefisso, mio = O.io.prefisso, cambia = (da, a) => k => (typeof k === 'string' && k.startsWith(da) ? a + k.slice(da.length) : k), via = cambia(suo, mio), torna = cambia(mio, suo);
    for (const f of ['getItem', 'setItem', 'removeItem']) { const v = Storage.prototype[f]; Storage.prototype[f] = function (k, ...x) { return v.call(this, via(k), ...x); }; }
    { const v = IDBFactory.prototype.open; IDBFactory.prototype.open = function (k, ...x) { return v.call(this, via(k), ...x); }; }
    { const d = Object.getOwnPropertyDescriptor(StorageEvent.prototype, 'key'); Object.defineProperty(StorageEvent.prototype, 'key', { configurable: true, get() { return torna(d.get.call(this)); } }); }
    { const v = window.fetch, NO = 'https://api.github.com/repos/' + O.io.altra.repo + '/'; window.fetch = function (r, ...x) { return String((r && r.url) || r).startsWith(NO) ? Promise.reject(new TypeError('scambio')) : v.call(window, r, ...x); }; }
    window.GW_PROTETTA = true;
  }
  /* una cornice: se la pagina che la contiene e' in prestito, la stessa protezione. Senza GW_PROTETTA la cornice non parte (la riga dopo questo file) */
  if (parent !== window) { let O = null; try { O = parent.GW_OSPITE || null; } catch (e) { /* non e' una pagina nostra */ } if (O) proteggi(O); return; }

  const io = self.GW_IO, casa = new URL('./', location.href).href, la = new URL(io.altra.dove, casa).href, FERMA = io.prefisso + 'scambio-ferma', COPIA = 'scambio-' + io.altra.prefisso, ORA = io.prefisso + 'scambio-ora';
  /* la memoria vera, presa prima che la protezione la cambi */
  const { getItem, setItem, removeItem } = Storage.prototype, LS = window.localStorage, SS = window.sessionStorage;
  const leggi = (S, k) => { try { return JSON.parse(getItem.call(S, k)); } catch (e) { return null; } };
  const scrivi = (S, k, v) => { try { if (v == null) removeItem.call(S, k); else setItem.call(S, k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  /* appunti che passano una ricarica, anche con la memoria del telefono piena */
  const appunti = () => leggi(SS, 'scambio') || (history.state && history.state.scambio) || {};
  function appunta(x) { const v = Object.assign(appunti(), x); if (scrivi(SS, 'scambio', v)) return true; try { history.replaceState({ scambio: v }, ''); return true; } catch (e) { return false; } }

  /* due apparecchi hanno scelto senza vedersi: vale il tocco piu' recente */
  const recente = (a, b) => (Math.abs(a || 0) >= Math.abs(b || 0) ? a : b);
  /* l'ora giusta: di quanto l'orologio di qui e' fuori lo dice il sito, e si ricorda per quando manca la rete */
  let scarto = +leggi(LS, ORA) || 0;
  const guardaOra = () => fetch(casa + 'manifest.webmanifest', { method: 'HEAD', cache: 'no-store' }).then(r => { const d = Date.parse(r.headers.get('date')); if (!d) return; const s = d - Date.now(); scarto = Math.abs(s) > 60000 ? s : 0; scrivi(LS, ORA, scarto || null); }).catch(() => {});
  const adesso = () => Date.now() + scarto;

  /* ---- prendere tutta l'app dell'altro. O arriva intera e si legge, o non si tocca niente ---- */
  const ATTESA = 6000, src = h => [...h.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]), css = h => [...h.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
  const guasto = (tipo, p) => Object.assign(new Error(tipo), { tipo: tipo, i: p });
  async function tutti(uno) {
    const p = {}, piu = async l => Promise.all(l.filter(f => !(f in p)).map(async f => { p[f] = ''; p[f] = await uno(f); }));
    await piu(['index.html', 'workout/index.html', 'routine-week.html']);
    await piu([].concat(src(p['index.html']), css(p['index.html']), ['workout/index.html'].flatMap(c => src(p[c]).concat(css(p[c])).map(f => new URL(f, 'http://x/' + c).pathname.slice(1))), src(p['routine-week.html'])));
    return p;
  }
  const impronta = p => { let h = 2166136261; for (const f of Object.keys(p).sort()) for (const t of [f, p[f]]) for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  function controlla(p) {
    const i = impronta(p), RIGA = 'parent.GW_OSPITE && !self.GW_PROTETTA';
    if (!p['index.html'].includes('<script src="scambio.js">') || !p['workout/index.html'].includes(RIGA) || !p['routine-week.html'].includes(RIGA)) throw guasto('vecchia', i);
    for (const f in p) if (/\.js$/.test(f)) try { new Function(p[f]); } catch (e) { throw guasto('codice', i); }      /* si legge soltanto: non parte niente */
    return { p: p, i: i };
  }
  const daCopia = async () => { const c = await caches.open(COPIA); return tutti(async f => { const r = await c.match(la + f); if (!r) throw guasto('rete'); return r.text(); }); };
  async function prendi() {
    const basta = new AbortController(), t = setTimeout(() => basta.abort(), ATTESA);
    try {
      return controlla(await tutti(async f => {
        let r, x; try { r = await fetch(la + f, { cache: 'no-cache', signal: basta.signal, headers: { 'X-Scambio': '1' } }); x = await r.text(); } catch (e) { throw guasto('rete'); }
        if (!r.ok) throw guasto('manca'); return x;
      }));
    } catch (e) {
      basta.abort(); if (e.tipo !== 'rete') throw e;
      return controlla(await daCopia());      /* senza rete: l'ultima che e' partita bene, intera */
    } finally { clearTimeout(t); }
  }
  const tieni = async a => { const c = await caches.open(COPIA); for (const k of await c.keys()) if (!(k.url.slice(la.length) in a.p)) await c.delete(k); await Promise.all(Object.keys(a.p).map(f => c.put(la + f, new Response(a.p[f], { headers: { 'Content-Type': /\.js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : 'text/html; charset=utf-8' } })))); };

  /* ---- quale app ---- */
  let ospite = false, ferma = false, partita = false, guasti = 0;
  const scelta = () => {
    const pv = leggi(LS, io.prefisso + 'pv-v1'); return recente(pv && pv.mod && pv.mod.scambio, appunti().scelta) > 0;
  };
  /* un guasto certo tiene ferma quella versione, finche' non ne esce un'altra. Uno dubbio, al secondo di fila, per mezza giornata */
  const bloccata = () => { const f = leggi(LS, FERMA) || appunti().ferma; return f && (f.certo || (f.n > 1 && Math.abs(adesso() - f.q) < 432e5)) ? f : null; };
  const segnaFerma = f => { if (!scrivi(LS, FERMA, f)) appunta({ ferma: f }); else if (appunti().ferma) appunta({ ferma: null }); };
  /* si torna alla mia, su questo apparecchio. La scelta resta */
  function aCasa(f) { if (f) segnaFerma(f); if (appunta({ salta: 1, avviso: 1 })) location.reload(); }

  if (scelta()) {
    const s = appunti();
    if (s.salta) { appunta({ salta: 0 }); ferma = true; }
    else if (bloccata()) ferma = true;
    else {
      document.documentElement.style.background = getItem.call(LS, io.prefisso + 'tema-v1') === 'light' ? '#e3e8f0' : '#181e2c';
      /* il resto della mia pagina diventa testo nascosto: non parte niente. Quando e' finita, al suo posto si scrive l'altra */
      document.write('<plaintext style="display:none">');
      Promise.all([prendi(), new Promise(ok => document.addEventListener('DOMContentLoaded', ok))]).then(([a]) => apri(a), e => aCasa(e.tipo === 'codice' && { i: e.i, certo: 1 }));
      ospite = true;
    }
  }

  function apri(a) {
    const f0 = leggi(LS, FERMA) || appunti().ferma, n = f0 && f0.i === a.i ? f0.n || 0 : 0;
    segnaFerma({ i: a.i, n: n + 1, q: adesso() });      /* se si pianta prima di partire, alla riapertura questo segno c'e' ancora */
    proteggi({ io: io, casa: casa });
    /* gli script entrano gia' presi e controllati; i suoi persona.js e scambio.js no. Gli indirizzi valgono da casa sua; il manifesto resta il mio, se no il telefono la prende per un'altra app */
    const h = a.p['index.html'].replace(/<script src="([^"]+)"><\/script>/g, (x, f) => (f === 'persona.js' || f === 'scambio.js' ? '' : '<script>' + a.p[f].replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--') + '\n//# sourceURL=' + la + f + '\n</script>'))
      .replace(/<head>/, () => '<head>\n<base href="' + la + '">').replace('href="manifest.webmanifest"', () => 'href="' + casa + 'manifest.webmanifest"');
    document.open();
    const rotta = certo => { if (!partita) aCasa(certo ? { i: a.i, certo: 1 } : null); };
    window.addEventListener('error', e => {
      if (!(e instanceof ErrorEvent) || /ResizeObserver/.test(e.message)) return;
      if (!partita) return rotta(true);
      /* e' partita ma sbaglia: tre errori in un minuto, o le Impostazioni senza il bottone per tornare, e si torna */
      guasti++; setTimeout(() => { guasti--; }, 60000);
      setTimeout(() => { let chiusa = false; try { chiusa = !!pagina && pagina.n === 'impostazioni' && !document.getElementById('pag').innerText.includes(window.scambio.voce); } catch (x) { chiusa = true; } if (guasti > 2 || chiusa) aCasa({ i: a.i, certo: 1 }); });
    }, true);
    ascolta(); document.write(h); document.close();
    const pronta = () => { try { return !!(PV && tstore && [vai, salvaOra, gwStato, salvaPV, render].every(f => typeof f === 'function') && document.querySelector('#list > *')); } catch (e) { return false; } };
    let giri = 0; const guarda = setInterval(() => {
      if (document.readyState === 'loading' && giri++ < 60) return;
      if (pronta()) { clearInterval(guarda); partita = true; segnaFerma(null); tieni(a).catch(() => {}); }
      else if (giri++ > 60) { clearInterval(guarda); rotta(false); }
    }, 250);
    /* un'app in prestito non ha il suo service worker al comando: se ne arriva uno nuovo si riparte, come fa a casa sua */
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration(la).then(r => {
      if (r) r.addEventListener('updatefound', () => { const w = r.installing; if (r.active && w) w.addEventListener('statechange', () => { if (w.state === 'activated') window.scambio.nuova = true; }); });
    }).catch(() => {});
  }

  /* ---- si sta scrivendo? Vale per la pagina e per le cornici: allora il passaggio che arriva dall'altro apparecchio aspetta ---- */
  const scritti = new Set(), campo = x => x && (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) || x.isContentEditable);
  function ascolta() {
    const su = d => d.addEventListener('input', e => { if (campo(e.target) && !/^(checkbox|radio|range)$/.test(e.target.type)) scritti.add(e.target); }, true);
    su(document); document.addEventListener('load', e => { if (e.target.tagName === 'IFRAME') try { su(e.target.contentDocument); } catch (x) { /* non e' nostra */ } }, true);
  }
  function occupato() {
    if (document.body.classList.contains('edi') || /\b(wkp|ed-largo|foglio)\b/.test((document.getElementById('wdrawer') || {}).className)) return true;      /* l'editor della Routine, quello dei workout, un esercizio aperto */
    /* un campo scritto e non ancora mandato; quelli che si salvano a ogni lettera no */
    for (const x of scritti) if (!x.isConnected || !x.value) scritti.delete(x); else if (!('scrive' in x.dataset) && x.checkVisibility()) return true;
    const fogli = [document]; for (const f of document.querySelectorAll('iframe')) if (f.checkVisibility()) try { if (f.contentDocument) fogli.push(f.contentDocument); } catch (e) { /* non e' nostra */ }
    return fogli.some(d => d.querySelector('dialog[open], .nuovariga, #tmr:not([hidden])') || campo(d.activeElement));
  }

  if (!ospite) { ascolta(); if (appunti().avviso) window.addEventListener('load', () => { appunta({ avviso: 0 }); avvisa('Non riesco ad aprire l\'app di ' + io.altra.nome); }); }
  /* ferma per un guasto: con calma si guarda se ne e' uscita un'altra, e allora si riprova */
  if (ferma && bloccata()) window.addEventListener('load', () => setTimeout(() => prendi().then(a => a.i, e => e.i).then(i => { const f = bloccata(); if (i && (!f || f.i !== i)) { segnaFerma(null); ferma = false; } }), 4000));
  window.addEventListener('online', () => { guardaOra(); if (!bloccata()) ferma = false; });
  guardaOra();

  window.scambio = {
    nuova: false,                      /* c'e' una versione nuova da prendere */
    voce: ospite ? 'Torna alla mia app' : 'Usa l\'app di ' + io.altra.nome,
    /* i dati dicono un'app diversa da questa? (o ce n'e' una piu' nuova) */
    daCambiare: v => window.scambio.nuova || ((v > 0) !== ospite && !(ferma && v > 0)),
    recente: recente, occupato: occupato,
    /* si riparte con l'app scelta. Mai piu' di tre volte in un minuto, e solo se la scelta passa la ricarica */
    riparti(v) {
      const q = Date.now(), l = (appunti().giri || []).filter(x => Math.abs(q - x) < 60000); if (l.length > 2 || !appunta({ scelta: recente(v, appunti().scelta), giri: l.concat(q) })) return;
      if ((appunti().scelta > 0) === (v > 0)) location.reload();
    },
    async tocca() {
      const no = () => avvisa(ospite ? 'Non riesco ad aprire la tua app' : 'Non riesco ad aprire l\'app di ' + io.altra.nome);
      if (!ospite) {
        if (!PV.mod.vera) return avvisa('Prima metti le tue chiavi');
        try { const a = await prendi(), f = bloccata(); if (f && f.certo && f.i === a.i) return no(); } catch (e) { return no(); }
        segnaFerma(null);
      }
      const era = recente(PV.mod.scambio, appunti().scelta), q = Math.max(adesso(), Math.abs(era || 0) + 1) * (ospite ? -1 : 1);
      try {
        PV.mod.scambio = q; salvaPV();
        /* prima di ripartire si manda online: l'altro apparecchio lo sa subito. Senza rete parte al prossimo salvataggio, se sta scritto nel telefono */
        await Promise.race([window.salvaOra(), new Promise(ok => setTimeout(ok, 4000))]);
        if (!window.gwAlSicuro()) { PV.mod.scambio = era; salvaPV(); return no(); }
      } catch (e) {
        if (!ospite) return no();
        /* l'altra app e' rotta: a casa si torna lo stesso, e la scelta si scrive a mano. La manda online la mia */
        const kp = io.prefisso + 'pv-v1', ks = io.prefisso + 'gw-stato-v1', pv = leggi(LS, kp); if (pv && pv.mod) { pv.mod.scambio = q; scrivi(LS, kp, pv); scrivi(LS, ks, Object.assign(leggi(LS, ks) || {}, { dirty: true })); }
      }
      if (appunta({ scelta: q, salta: 0 })) location.reload(); else no();
    }
  };
})();
