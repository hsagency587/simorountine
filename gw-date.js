/* G Work — le date: chiavi locali, finestre, cambi di una data sola (piano 3.3, 3.7).
   Le chiavi dei giorni e dei mesi si fanno SEMPRE con l'ora locale del
   telefono: mai toISOString().slice(0,10), che in Italia fra mezzanotte e le
   2 darebbe il giorno prima. Solo gli "agg" sono ISO in UTC. */
(function (root) {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const chiave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const mese = k => String(k).slice(0, 7);
  const daChiave = k => new Date(k + 'T00:00:00');
  const sposta = (k, n) => { const d = daChiave(k); d.setDate(d.getDate() + n); return chiave(d); };
  const dow = k => daChiave(k).getDay();

  /* il mese prima e quello dopo di "YYYY-MM" */
  function meseVicino(m, n) {
    const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }

  /* Finestra delle spunte: da ieri a fra 7 giorni (come prima).
     Finestra del programma: da ieri a fra 60 giorni (E4). */
  const SPUNTE = 7, PROGRAMMA = 60;
  const finestra = (oggi, avanti) => {
    const out = [];
    for (let n = -1; n <= avanti; n++) out.push(sposta(oggi, n));
    return out;
  };
  const inFinestra = (k, oggi, avanti) => k >= sposta(oggi, -1) && k <= sposta(oggi, avanti);
  const inSpunte = (k, oggi) => inFinestra(k, oggi, SPUNTE);
  const inProgramma = (k, oggi) => inFinestra(k, oggi, PROGRAMMA);

  /* I mesi da leggere all'avvio: questo, quello prima e, se domani e' in un
     altro mese, quello dopo. */
  function mesiAvvio(oggi) {
    const m = mese(oggi);
    const l = [meseVicino(m, -1), m];
    const dom = mese(sposta(oggi, 1));
    if (dom !== m) l.push(dom);
    return l;
  }

  const CAMPI = ['t', 'da', 'a', 'cat', 'nota', 'linea', 'g', 'pasto'];

  /* La settimana con i cambi di una data applicati alle sessioni del suo
     giorno della settimana. Torna una copia; senza cambi torna la stessa.
     - via:true toglie la sessione quel giorno;
     - i campi scritti sostituiscono;
     - nuova:true aggiunge una sessione solo quel giorno.
     Le sessioni tolte restano in out.saltate, per disegnarle tratteggiate. */
  function applicaCambi(week, cambiData, wd) {
    const sess = cambiData && cambiData.sess;
    if (!week || !sess || !Object.keys(sess).length) return week;
    const out = Object.assign({}, week);
    const viste = new Set();
    const nuove = [];
    const saltate = [];
    for (const s of week.sess) {
      const c = s.day === wd ? sess[s.id] : null;
      if (!c) { nuove.push(s); continue; }
      viste.add(s.id);
      if (c.via) { saltate.push(s); continue; }
      const x = Object.assign({}, s);
      for (const k of CAMPI) if (k in c) x[k] = c[k];
      if (!(x.a > x.da)) x.a = Math.min(1440, x.da + 15);
      x.cambiata = true;
      nuove.push(x);
    }
    /* le sessioni nuove: un numero per le task fra quelli liberi del giorno */
    const usati = new Set(nuove.filter(s => s.day === wd && Number.isInteger(s.g)).map(s => s.g));
    for (const id of Object.keys(sess)) {
      const c = sess[id];
      if (!c || !c.nuova || viste.has(id) || c.via) continue;
      if (!Number.isInteger(c.da) || !(c.a > c.da) || !c.t) continue;
      let g = 0;
      while (g <= 23 && usati.has(g)) g++;
      usati.add(g);
      nuove.push({ id: id, day: wd, da: c.da, a: Math.min(1440, c.a), t: String(c.t), cat: c.cat || '',
                   nota: String(c.nota || ''), linea: false, group: '', g: g <= 23 ? g : null,
                   cambiata: true, nuova: true });
    }
    out.sess = nuove;
    out.saltate = saltate;
    return out;
  }

  /* Il testo di un pasto quel giorno: prima il cambio della data, poi la
     dieta fissa. { testo, soloOggi } */
  function pastoDel(cambiData, id, fisso) {
    const d = cambiData && cambiData.dieta;
    if (d && typeof d[id] === 'string' && d[id].trim()) return { testo: d[id], soloOggi: true };
    return { testo: fisso || '', soloOggi: false };
  }

  /* Gli esercizi di una scheda con i cambi della data: { esercizio, con, q }.
     Torna una copia della lista. */
  function eserciziDel(cambiData, slot, lista) {
    const w = cambiData && cambiData.workout && cambiData.workout[slot];
    const cambi = (w && Array.isArray(w.cambi)) ? w.cambi : [];
    if (!cambi.length) return lista;
    return (lista || []).map(e => {
      const c = cambi.find(x => x.esercizio === e.id);
      if (!c) return e;
      const n = Object.assign({}, e, { cambiato: true });
      if (c.con) n.nome = c.con;
      if (c.q) n.q = c.q;
      return n;
    });
  }

  const GWDate = { pad, chiave, mese, daChiave, sposta, dow, meseVicino, SPUNTE, PROGRAMMA,
                   finestra, inSpunte, inProgramma, mesiAvvio, applicaCambi, pastoDel, eserciziDel };
  root.GWDate = GWDate;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWDate;
})(typeof window !== 'undefined' ? window : globalThis);
