/* G Work — come si uniscono due copie dello stesso file (telefono e GitHub,
   oppure telefono e PC). Regole del piano (3.5):
   - elementi con un id (task, rapporti, idee, storie): vince l'agg piu' recente;
     un elemento cancellato resta 30 giorni come { id, tolto:true, agg }, cosi'
     la cancellazione non torna indietro;
   - giorni e date: vince l'agg piu' recente del giorno;
   - sezioni senza id: vince la sezione con l'agg piu' recente.
   Niente si perde in silenzio: a parita' di agg vince la copia del telefono. */
(function (root) {
  'use strict';

  const TOLTO_MS = 30 * 24 * 60 * 60 * 1000;

  const tempo = a => { const t = Date.parse(a || ''); return isNaN(t) ? 0 : t; };

  /* vero se b e' strettamente piu' recente di a */
  const piuNuovo = (b, a) => tempo(b) > tempo(a);

  /* Due elenchi di elementi con id (anche gia' tolti). Il risultato tiene
     l'ordine della prima copia, poi gli elementi che ha solo la seconda.
     I tolti piu' vecchi di 30 giorni spariscono del tutto. */
  function unisciElenco(locale, remoto, adesso) {
    const ora = adesso == null ? Date.now() : adesso;
    const per = new Map();
    const ordine = [];
    const metti = x => {
      if (!x || typeof x !== 'object' || !x.id) return;
      const c = per.get(x.id);
      if (!c) { per.set(x.id, x); ordine.push(x.id); return; }
      if (piuNuovo(x.agg, c.agg)) per.set(x.id, x);
    };
    (locale || []).forEach(metti);
    (remoto || []).forEach(metti);
    return ordine.map(id => per.get(id))
                 .filter(x => !(x.tolto && ora - tempo(x.agg) > TOLTO_MS));
  }

  /* Due mappe di giorni (o date): { "2026-12-16": { agg, ... } }. */
  function unisciGiorni(locale, remoto) {
    const out = {};
    const a = locale || {}, b = remoto || {};
    for (const k of Object.keys(a)) out[k] = a[k];
    for (const k of Object.keys(b)) {
      if (!out[k] || piuNuovo(b[k] && b[k].agg, out[k].agg)) out[k] = b[k];
    }
    return out;
  }

  /* tasks.json: { tasks:[], tolti:[], agg:{sezione:iso}, routine, dieta, ... }.
     Le task si uniscono per id; ogni sezione senza id vince intera. */
  const SEZIONI = ['wk', 'dieta', 'limiti', 'schede', 'routine', 'clienti'];

  function unisciTasks(locale, remoto, adesso) {
    const L = locale || {}, R = remoto || {};
    const tutteL = (L.tasks || []).concat(L.tolti || []);
    const tutteR = (R.tasks || []).concat(R.tolti || []);
    const unite = unisciElenco(tutteL, tutteR, adesso);
    const out = Object.assign({}, R, L);
    out.tasks = unite.filter(x => !x.tolto);
    out.tolti = unite.filter(x => x.tolto);
    const aggL = L.agg || {}, aggR = R.agg || {};
    out.agg = {};
    for (const s of SEZIONI) {
      const daRemoto = !(s in L) || piuNuovo(aggR[s], aggL[s]);
      if (daRemoto && s in R) { out[s] = R[s]; if (aggR[s]) out.agg[s] = aggR[s]; }
      else { if (s in L) out[s] = L[s]; if (aggL[s]) out.agg[s] = aggL[s]; }
    }
    return out;
  }

  /* Un file mensile (overrides/ o logs/): { v, <radice>: { giorno: {...} } } */
  function unisciMese(locale, remoto, radice) {
    const out = Object.assign({ v: 1 }, remoto || {}, locale || {});
    out[radice] = unisciGiorni((locale || {})[radice], (remoto || {})[radice]);
    return out;
  }

  const GWUnisci = { TOLTO_MS, tempo, piuNuovo, unisciElenco, unisciGiorni, unisciTasks, unisciMese, SEZIONI };
  root.GWUnisci = GWUnisci;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWUnisci;
})(typeof window !== 'undefined' ? window : globalThis);
