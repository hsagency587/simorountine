/* G Work — lo Storico completo (piano 6.5, Rilascio B): la ricerca nei
   rapporti e i totali di ogni settimana. Solo calcoli; lo schermo in app.js.
   Script normale: window.GWStorico; in node require(). */
(function (root) {
  'use strict';

  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pad = n => String(n).padStart(2, '0');
  const chiave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const daChiave = k => new Date(k + 'T00:00:00');

  /* Il lunedi' della settimana di k */
  function lunedi(k) {
    const d = daChiave(k);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return chiave(d);
  }
  const domenica = k => { const d = daChiave(lunedi(k)); d.setDate(d.getDate() + 6); return chiave(d); };

  /* Cerca nei rapporti: nel testo, nel previsto e nel fatto.
     rapporti: { giorno: [rapporto] }. Torna [{ k, r, dove, pezzi }] dal piu'
     recente; pezzi = la frase divisa per evidenziare la parola:
     [{ t, si:bool }]. */
  function cerca(rapporti, testo, da) {
    const q = norma(testo).trim();
    if (!q) return [];
    const out = [];
    for (const k of Object.keys(rapporti || {}).sort().reverse()) {
      if (da && k < da) continue;
      for (const r of (rapporti[k] || []).slice().reverse()) {
        const frasi = [];
        if (r.testo) frasi.push({ dove: 'testo', t: r.testo });
        for (const p of r.previsto || []) frasi.push({ dove: 'previsto', t: p.nome + (p.q ? ' ' + p.q : '') });
        for (const f of r.fatto || []) frasi.push({ dove: 'fatto', t: f.nome + (f.q ? ' ' + f.q : '') });
        const hit = frasi.find(f => norma(f.t).indexOf(q) >= 0);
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

  /* I totali di una settimana (lunedi' → domenica).
     d = { diario: {k:{voto}}, records: {k:{fatte,totale}}, rapporti: {k:[...]}, chiuso(k) → bool }
     { da, a, voto (media dei giorni chiusi, o null), giorniVoto, percentuale (o null),
       numeri: [{ nome, q }] dal piu' grande } */
  function settimana(d, k) {
    const da = lunedi(k), a = domenica(k);
    let somma = 0, nv = 0, fatte = 0, totale = 0;
    const per = new Map();
    const giorno = daChiave(da);
    for (let i = 0; i < 7; i++) {
      const g = chiave(giorno);
      const v = d.diario[g];
      if (v && typeof v.voto === 'number' && (!d.chiuso || d.chiuso(g))) { somma += v.voto; nv++; }
      const r = d.records[g];
      if (r && r.totale) { fatte += r.fatte || 0; totale += r.totale; }
      for (const rp of d.rapporti[g] || []) for (const f of rp.fatto || []) {
        const n = norma(f.nome).trim();
        if (!n) continue;
        const x = per.get(n) || { nome: f.nome, q: 0 };
        x.q += f.q || 1;
        per.set(n, x);
      }
      giorno.setDate(giorno.getDate() + 1);
    }
    return {
      da: da, a: a,
      voto: nv ? Math.round(somma / nv * 10) / 10 : null, giorniVoto: nv,
      percentuale: totale ? Math.round(100 * fatte / totale) : null,
      numeri: Array.from(per.values()).sort((x, y) => y.q - x.q)
    };
  }

  /* «Settimana 14–20 dic   voto 7,2 · 81% · Outreach 140 · Loom 9» */
  const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  function riga(s) {
    const d1 = daChiave(s.da), d2 = daChiave(s.a);
    const date = d1.getMonth() === d2.getMonth()
      ? d1.getDate() + '–' + d2.getDate() + ' ' + MESI[d2.getMonth()]
      : d1.getDate() + ' ' + MESI[d1.getMonth()] + '–' + d2.getDate() + ' ' + MESI[d2.getMonth()];
    const pezzi = [];
    if (s.voto != null) pezzi.push('voto ' + s.voto.toFixed(1).replace('.', ','));
    if (s.percentuale != null) pezzi.push(s.percentuale + '%');
    for (const n of s.numeri) pezzi.push(n.nome + ' ' + n.q);
    return { titolo: 'Settimana ' + date, testo: pezzi.join(' · ') || '—' };
  }

  const GWStorico = { norma, lunedi, domenica, cerca, evidenzia, settimana, riga };
  root.GWStorico = GWStorico;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWStorico;
})(typeof window !== 'undefined' ? window : globalThis);
