/* G Work — lo Storico: la ricerca nei rapporti e i nomi delle settimane.
   Solo calcoli; lo schermo sta in app.js.
   Script normale: window.GWStorico; in node require(). */
(function (root) {
  'use strict';

  /* i punti di un rapporto vengono da una fonte sola: GWRegistro.puntiDi */
  const REG = root.GWRegistro || (typeof require === 'function' ? require('./gw-registro.js') : null);

  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pad = n => String(n).padStart(2, '0');
  const chiave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const daChiave = k => new Date(k + 'T00:00:00');
  const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

  /* Il lunedi' della settimana di k */
  function lunedi(k) {
    const d = daChiave(k);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return chiave(d);
  }
  const domenica = k => { const d = daChiave(lunedi(k)); d.setDate(d.getDate() + 6); return chiave(d); };

  /* Il nome di una settimana: «14–20 dic»; a cavallo di due mesi «30 nov–6 dic» */
  function titolo(k) {
    const d1 = daChiave(lunedi(k)), d2 = daChiave(domenica(k));
    return d1.getMonth() === d2.getMonth()
      ? d1.getDate() + '–' + d2.getDate() + ' ' + MESI[d2.getMonth()]
      : d1.getDate() + ' ' + MESI[d1.getMonth()] + '–' + d2.getDate() + ' ' + MESI[d2.getMonth()];
  }

  /* La pagina dello Storico di un mese va a settimane intere: un giorno sta
     nella pagina m se la sua settimana tocca m. Cosi' la settimana a cavallo
     di due mesi («30 nov–6 dic») sta intera in tutte e due le pagine, mai
     spezzata, e il mese di oggi ha sempre la settimana di adesso. */
  const inPagina = (k, m) => lunedi(k).slice(0, 7) === m || domenica(k).slice(0, 7) === m;
  /* I mesi da leggere per la pagina m: m; se il giorno 1 non e' lunedi' anche
     il mese prima (la prima settimana parte li'); se l'ultimo giorno non e'
     domenica anche il mese dopo (l'ultima settimana finisce li'). */
  function mesiPagina(m) {
    const p = lunedi(m + '-01').slice(0, 7);
    const u = new Date(+m.slice(0, 4), +m.slice(5, 7), 0);   /* l'ultimo giorno di m */
    const d = domenica(chiave(u)).slice(0, 7);
    return (p === m ? [] : [p]).concat([m], d === m ? [] : [d]);
  }

  /* «mer 16 dic» */
  const giornoBreve = k => { const d = daChiave(k); return GIORNI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()]; };

  /* Cerca nei rapporti: nei punti, nella nota del workout, nel testo, nei
     nomi delle cose fatte; poi nel nome della scheda del workout e nel nome
     della sessione (nomeDi(r, k), se c'e'). rapporti: { giorno: [rapporto] }.
     Torna [{ k, r, dove, pezzi, nome? }] dal piu' recente; pezzi = la riga
     trovata divisa per evidenziare la parola: [{ t, si:bool }]. Trovato nel
     nome ('scheda', 'nome'): pezzi = il primo punto, senza segni, e nome = il
     nome in pezzi con la parola segnata. */
  function cerca(rapporti, testo, da, nomeDi) {
    const q = norma(testo).trim();
    if (!q) return [];
    const out = [];
    for (const k of Object.keys(rapporti || {}).sort().reverse()) {
      if (da && k < da) continue;
      for (const r of (rapporti[k] || []).slice().reverse()) {
        const righe = [];
        for (const p of REG.puntiDi(r)) righe.push({ dove: 'punto', t: p });
        if (r.workout && r.workout.nota) righe.push({ dove: 'nota', t: String(r.workout.nota) });
        if (r.testo) righe.push({ dove: 'testo', t: String(r.testo) });
        for (const f of r.fatto || []) righe.push({ dove: 'fatto', t: f.nome + (f.q && f.q > 1 ? ' ' + f.q : '') });
        const hit = righe.find(f => norma(f.t).indexOf(q) >= 0);
        if (hit) { out.push({ k: k, r: r, dove: hit.dove, pezzi: evidenzia(hit.t, q) }); continue; }
        /* nel nome: della scheda del workout, o della sessione */
        const nomi = [];
        if (r.workout && r.workout.scheda) nomi.push({ dove: 'scheda', t: String(r.workout.scheda) });
        if (typeof nomeDi === 'function') { const n = nomeDi(r, k); if (n) nomi.push({ dove: 'nome', t: String(n) }); }
        const hn = nomi.find(f => norma(f.t).indexOf(q) >= 0);
        if (hn) out.push({ k: k, r: r, dove: hn.dove, pezzi: [{ t: righe.length ? righe[0].t : hn.t, si: false }], nome: evidenzia(hn.t, q) });
      }
    }
    return out;
  }

  /* La frase in pezzi, con la parola trovata segnata (senza badare agli
     accenti: si confronta lettera per lettera sulla forma normalizzata). */
  function evidenzia(t, q) {
    const n = norma(t);
    const out = [];
    let i = 0;
    for (;;) {
      const j = n.indexOf(q, i);
      if (j < 0 || !q) break;
      if (j > i) out.push({ t: t.slice(i, j), si: false });
      out.push({ t: t.slice(j, j + q.length), si: true });
      i = j + q.length;
    }
    if (i < t.length) out.push({ t: t.slice(i), si: false });
    return out;
  }

  const GWStorico = { norma, lunedi, domenica, titolo, inPagina, mesiPagina, giornoBreve, cerca, evidenzia };
  root.GWStorico = GWStorico;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWStorico;
})(typeof window !== 'undefined' ? window : globalThis);
