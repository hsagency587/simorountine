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

  /* «mer 16 dic» */
  const giornoBreve = k => { const d = daChiave(k); return GIORNI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()]; };

  /* Cerca nei rapporti: nei punti, nella nota del workout, nel testo e nei
     nomi delle cose fatte. rapporti: { giorno: [rapporto] }. Torna
     [{ k, r, dove, pezzi }] dal piu' recente; pezzi = la riga trovata divisa
     per evidenziare la parola: [{ t, si:bool }]. */
  function cerca(rapporti, testo, da) {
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
        if (hit) out.push({ k: k, r: r, dove: hit.dove, pezzi: evidenzia(hit.t, q) });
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

  const GWStorico = { norma, lunedi, domenica, titolo, giornoBreve, cerca, evidenzia };
  root.GWStorico = GWStorico;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWStorico;
})(typeof window !== 'undefined' ? window : globalThis);
