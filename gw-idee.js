/* G Work — le Idee (piano 6.3, Rilascio B). Solo i dati: creare, aggiungere,
   cercare, copiare per Claude. Lo schermo sta in idee-ui.js.
   Un'idea: { id, creata, agg, titolo, testo_originale, testo_ordinato,
   punti: [{ id, testo, task? }] }, tolta: { id, tolto:true, agg }.
   Le idee vecchie possono avere ancora «progetto» e «tag»: restano nei dati,
   non si usano piu'.
   L'id comincia con la data locale (2026-12-16-…): il file e' quello del mese
   di creazione, ideas/YYYY-MM.json. Script normale: window.GWIdee; in node require(). */
(function (root) {
  'use strict';

  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ').trim();
  const pad = n => String(n).padStart(2, '0');
  const chiave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const rnd = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  const nuovoId = (adesso) => chiave(adesso || new Date()) + '-' + rnd();
  const punti = l => (Array.isArray(l) ? l : []).map(t => String(t || '').trim()).filter(Boolean)
    .map(t => ({ id: 'p' + rnd(), testo: t }));

  /* Un'idea nuova da un'azione «idea» del modello (o scritta a mano). */
  function crea(a, originale, adesso) {
    const d = adesso || new Date();
    const ora = d.toISOString();
    return {
      id: nuovoId(d), creata: ora, agg: ora,
      titolo: String(a.titolo || '').trim() || 'Idea',
      testo_originale: String(originale || a.testo_ordinato || ''),
      testo_ordinato: String(a.testo_ordinato || originale || '').trim(),
      punti: punti(a.punti)
    };
  }

  /* Aggiunge a un'idea che c'e' gia': il testo originale non si perde mai. */
  function aggiungi(idea, a, originale, adesso) {
    const ora = (adesso || new Date()).toISOString();
    const out = JSON.parse(JSON.stringify(idea));
    out.testo_originale = (out.testo_originale ? out.testo_originale + '\n\n' : '') + String(originale || a.aggiunta_ordinata || '');
    out.testo_ordinato = (out.testo_ordinato ? out.testo_ordinato + '\n\n' : '') + String(a.aggiunta_ordinata || '').trim();
    out.punti = (out.punti || []).concat(punti(a.punti));
    out.agg = ora;
    return out;
  }

  /* Le idee vive, la piu' recente prima. */
  const vive = mappa => Object.keys(mappa || {}).map(k => mappa[k]).filter(i => i && !i.tolto && i.titolo != null)
    .sort((a, b) => (a.creata < b.creata ? 1 : a.creata > b.creata ? -1 : 0));

  /* Cerca nel titolo e nei due testi, senza maiuscole e accenti. */
  function cerca(lista, testo) {
    const q = norma(testo);
    if (!q) return lista.slice();
    return lista.filter(i => [i.titolo, i.testo_ordinato, i.testo_originale].map(norma).join(' \n ').indexOf(q) >= 0);
  }

  /* «Copia per Claude»: tutto in Markdown, pronto da incollare. */
  function perClaude(lista) {
    const righe = ['# Idee da G Work', ''];
    for (const i of lista) {
      righe.push('## ' + i.titolo);
      if (i.creata) righe.push('_creata ' + i.creata.slice(0, 10) + '_');
      righe.push('', i.testo_ordinato || '');
      if ((i.punti || []).length) {
        righe.push('', 'Punti:');
        for (const p of i.punti) righe.push('- ' + p.testo + (p.task ? ' (già task)' : ''));
      }
      if (i.testo_originale && i.testo_originale !== i.testo_ordinato) righe.push('', 'Testo originale:', '> ' + i.testo_originale.replace(/\n/g, '\n> '));
      righe.push('');
    }
    return righe.join('\n');
  }

  const GWIdee = { norma, nuovoId, crea, aggiungi, vive, cerca, perClaude };
  root.GWIdee = GWIdee;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWIdee;
})(typeof window !== 'undefined' ? window : globalThis);
