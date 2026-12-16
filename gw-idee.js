/* G Work — le Idee (piano 6.3, Rilascio B). Solo i dati: creare, aggiungere,
   cercare, filtrare, copiare per Claude. Lo schermo sta in idee-ui.js.
   Un'idea: { id, creata, agg, titolo, testo_originale, testo_ordinato,
   progetto, tag[], punti: [{ id, testo, task? }] }, tolta: { id, tolto:true, agg }.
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
  const pulisciTag = l => (Array.isArray(l) ? l : []).map(t => String(t || '').trim().replace(/^#/, ''))
    .filter(Boolean).filter((t, i, a) => a.findIndex(x => norma(x) === norma(t)) === i).slice(0, 5);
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
      progetto: String(a.progetto || '').trim(),
      tag: pulisciTag(a.tag),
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
    if (a.tag) out.tag = pulisciTag((out.tag || []).concat(a.tag));
    out.agg = ora;
    return out;
  }

  /* Le idee vive, la piu' recente prima. */
  const vive = mappa => Object.keys(mappa || {}).map(k => mappa[k]).filter(i => i && !i.tolto && i.titolo != null)
    .sort((a, b) => (a.creata < b.creata ? 1 : a.creata > b.creata ? -1 : 0));

  /* I filtri: Tutte, poi i progetti, poi i tag; dal piu' usato negli ultimi
     30 giorni. [{ tipo: 'progetto'|'tag', nome, n }] */
  function filtri(lista, adesso) {
    const da = (adesso || new Date()).getTime() - 30 * 86400000;
    const conta = (tipo, nome, recente) => {
      const k = tipo + '|' + norma(nome);
      const x = m.get(k) || { tipo: tipo, nome: nome, n: 0, tot: 0 };
      x.tot++; if (recente) x.n++;
      m.set(k, x);
    };
    const m = new Map();
    for (const i of lista) {
      const recente = Date.parse(i.agg || i.creata) >= da;
      if (i.progetto) conta('progetto', i.progetto, recente);
      for (const t of i.tag || []) conta('tag', t, recente);
    }
    const ord = (a, b) => b.n - a.n || b.tot - a.tot || a.nome.localeCompare(b.nome, 'it');
    const l = Array.from(m.values());
    return l.filter(x => x.tipo === 'progetto').sort(ord).concat(l.filter(x => x.tipo === 'tag').sort(ord));
  }

  /* Cerca nei due testi e nel titolo, senza maiuscole e accenti; un progetto
     e piu' tag scelti insieme devono esserci tutti. */
  function cerca(lista, testo, scelti) {
    const q = norma(testo);
    const sel = scelti || [];
    return lista.filter(i => {
      if (q && [i.titolo, i.testo_ordinato, i.testo_originale, i.progetto].concat(i.tag || [])
        .map(norma).join(' \n ').indexOf(q) < 0) return false;
      for (const f of sel) {
        if (f.tipo === 'progetto' && norma(i.progetto) !== norma(f.nome)) return false;
        if (f.tipo === 'tag' && !(i.tag || []).some(t => norma(t) === norma(f.nome))) return false;
      }
      return true;
    });
  }

  /* «Copia per Claude»: tutto in Markdown, pronto da incollare. */
  function perClaude(lista) {
    const righe = ['# Idee da G Work', ''];
    for (const i of lista) {
      righe.push('## ' + i.titolo);
      const meta = [i.creata ? 'creata ' + i.creata.slice(0, 10) : '', i.progetto ? 'progetto: ' + i.progetto : '',
                    (i.tag || []).length ? 'tag: ' + i.tag.join(', ') : ''].filter(Boolean).join(' · ');
      if (meta) righe.push('_' + meta + '_');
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

  const GWIdee = { norma, nuovoId, crea, aggiungi, vive, filtri, cerca, perClaude, pulisciTag };
  root.GWIdee = GWIdee;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWIdee;
})(typeof window !== 'undefined' ? window : globalThis);
