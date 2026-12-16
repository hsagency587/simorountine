/* G Work — il registro dei giorni: logs/YYYY-MM.json (piano 3.4).
   Nel telefono i dati restano dove sono sempre stati (spunte, record, diario,
   task fatte e mancate) piu' i rapporti; il registro ne e' la copia su GitHub,
   un file al mese, un giorno con il suo "agg".
   Le task fatte e mancate si salvano con nome, importanza e sessioni, non solo
   con l'id: una task archiviata non esiste piu' nel file delle task, e lo
   Storico deve poterla leggere. */
(function (root) {
  'use strict';

  const BACKUP_KEY = 'gwork-backup-v55';

  const vuoto = o => !o || (typeof o === 'object' && !Array.isArray(o) && !Object.keys(o).length)
                       || (Array.isArray(o) && !o.length);

  /* Il giorno k come va nel file, o null se non c'e' niente da scrivere.
     s = { checks, records, diario, archivio, mancate, rapporti, voce, agg } */
  function giorno(s, k) {
    const g = {};
    if (!vuoto(s.checks[k])) g.fatte = Object.assign({}, s.checks[k]);
    if (s.records[k]) g.record = Object.assign({}, s.records[k]);
    const d = s.diario[k];
    if (d) {
      if (typeof d.voto === 'number') g.voto = d.voto;
      if (d.commento) g.diario = String(d.commento);
    }
    const fatte = s.archivio[k] || [], mancate = s.mancate[k] || [];
    if (fatte.length || mancate.length) g.task = { fatte: fatte.slice(), mancate: mancate.slice() };
    if (s.rapporti[k] && s.rapporti[k].length) g.rapporti = s.rapporti[k].slice();
    if (s.voce && s.voce[k] && s.voce[k].length) g.voce = s.voce[k].slice();
    if (s.sveglie && s.sveglie[k]) g.sveglia = String(s.sveglie[k]);
    if (!Object.keys(g).length && !s.agg[k]) return null;
    g.agg = s.agg[k] || new Date(0).toISOString();
    return g;
  }

  /* Mette nel telefono un giorno arrivato dal file (piu' nuovo del nostro). */
  function applica(s, k, g) {
    const set = (m, v) => { if (vuoto(v)) delete m[k]; else m[k] = v; };
    set(s.checks, g.fatte ? Object.assign({}, g.fatte) : null);
    if (g.record) s.records[k] = Object.assign({}, g.record); else delete s.records[k];
    if (typeof g.voto === 'number' || g.diario) s.diario[k] = { voto: g.voto, commento: g.diario || '' };
    else delete s.diario[k];
    set(s.archivio, g.task && g.task.fatte ? g.task.fatte.slice() : null);
    set(s.mancate, g.task && g.task.mancate ? g.task.mancate.slice() : null);
    set(s.rapporti, g.rapporti ? g.rapporti.slice() : null);
    if (s.voce) set(s.voce, g.voce ? g.voce.slice() : null);
    if (s.sveglie) { if (g.sveglia) s.sveglie[k] = String(g.sveglia); else delete s.sveglie[k]; }
    s.agg[k] = g.agg;
  }

  /* I giorni di un mese che hanno qualcosa (o un agg) */
  function mese(s, m) {
    const giorni = new Set();
    for (const mappa of [s.checks, s.records, s.diario, s.archivio, s.mancate, s.rapporti, s.voce, s.sveglie, s.agg])
      for (const k of Object.keys(mappa || {})) if (k.slice(0, 7) === m) giorni.add(k);
    const out = {};
    for (const k of Array.from(giorni).sort()) {
      const g = giorno(s, k);
      if (g) out[k] = g;
    }
    return out;
  }

  /* I mesi che hanno almeno un giorno */
  function mesi(s) {
    const set = new Set();
    for (const mappa of [s.checks, s.records, s.diario, s.archivio, s.mancate, s.rapporti, s.voce, s.sveglie])
      for (const k of Object.keys(mappa || {})) set.add(k.slice(0, 7));
    return Array.from(set).sort();
  }

  /* I numeri da confrontare prima e dopo la migrazione */
  function conta(s) {
    let spunte = 0, voti = 0, fatte = 0, mancate = 0;
    for (const k of Object.keys(s.checks)) spunte += Object.keys(s.checks[k] || {}).length;
    for (const k of Object.keys(s.diario)) if (s.diario[k] && typeof s.diario[k].voto === 'number') voti++;
    for (const k of Object.keys(s.archivio)) fatte += (s.archivio[k] || []).length;
    for (const k of Object.keys(s.mancate)) mancate += (s.mancate[k] || []).length;
    return { spunte, record: Object.keys(s.records).length, voti, fatte, mancate };
  }

  /* La migrazione, una volta sola. 1) copia di sicurezza di tutte le voci
     gwork-* del telefono in gwork-backup-v55; 2) ogni giorno con qualcosa
     prende l'agg dell'ora della migrazione, cosi' entra in coda e sale.
     Le voci vecchie non si toccano. Torna i giorni da mandare su, o null se
     era gia' fatta. */
  function migra(ls, s, ora) {
    if (ls.getItem(BACKUP_KEY)) return null;
    const copia = {};
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.indexOf('gwork-') === 0 && k !== BACKUP_KEY) copia[k] = ls.getItem(k);
    }
    copia._quando = ora;
    try { ls.setItem(BACKUP_KEY, JSON.stringify(copia)); }
    catch (e) { return null; }    /* senza copia di sicurezza non si migra */
    const giorni = [];
    for (const m of mesi(s)) {
      for (const k of Object.keys(mese(s, m))) {
        if (!s.agg[k]) s.agg[k] = ora;
        giorni.push(k);
      }
    }
    return giorni;
  }

  /* Il previsto di un rapporto: la foto delle task del blocco, con il loro q
     (1 se non hanno numero). Il fatto: il testo letto a pezzi. */
  function previsto(tasks) {
    return (tasks || []).map(x => ({ task: x.id, nome: x.nome, q: x.q || 1 }));
  }

  /* senza maiuscole e accenti */
  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

  /* Un testo diviso a frasi: a capo, punto e virgola, punto seguito da spazio.
     Via il punto in fondo, via i pezzi vuoti. */
  const frasi = t => String(t || '').split(/\n+|;\s*|\.\s+/)
    .map(p => p.trim().replace(/\.+$/, '').trim()).filter(Boolean);

  /* I punti di un rapporto: la fonte sola per la sessione, il workout, lo
     Storico, la ricerca e «Scarica .md». Al massimo 5 righe.
     - i punti scritti dal modello; se mancano, il testo diviso a frasi (nel
       workout la nota);
     - workout con la scheda seguita: «Scheda seguita» in testa;
     - workout con la scheda non seguita e niente da dire: «Scheda non seguita». */
  const MAX_PUNTI = 5;
  function puntiDi(rp) {
    if (!rp) return [];
    const w = rp.workout || null;
    let p = (Array.isArray(rp.punti) ? rp.punti : []).map(x => String(x || '').trim()).filter(Boolean);
    if (!p.length) p = frasi(w ? w.nota : rp.testo);
    if (w && w.seguita === true && !p.some(x => norma(x).indexOf('scheda seguita') >= 0)) p = ['Scheda seguita'].concat(p);
    if (w && w.seguita === false && !p.length) p = ['Scheda non seguita'];
    return p.slice(0, MAX_PUNTI);
  }

  /* PROVVISORIO: serve ancora alla tabella vecchia, si toglie con lei */
  function confronto(r) {
    const righe = [];
    const per = new Map();
    for (const p of r.previsto || []) {
      const k = norma(p.nome);
      const x = { nome: p.nome, previsto: p.q, fatto: null };
      per.set(k, x); righe.push(x);
    }
    for (const f of r.fatto || []) {
      const k = norma(f.nome);
      const x = per.get(k);
      if (x) x.fatto = (x.fatto || 0) + (f.q || 1);
      else { const n = { nome: f.nome, previsto: null, fatto: f.q || 1 }; per.set(k, n); righe.push(n); }
    }
    for (const x of righe) x.diverso = x.previsto !== x.fatto;
    return righe;
  }

  const GWRegistro = { BACKUP_KEY, giorno, applica, mese, mesi, conta, migra, previsto, confronto, norma, frasi, puntiDi, MAX_PUNTI };
  root.GWRegistro = GWRegistro;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWRegistro;
})(typeof window !== 'undefined' ? window : globalThis);
