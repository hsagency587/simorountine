/* G Work — il numero dentro il nome di una task (piano 5.4).
   «20 outreach» → Outreach, 20 · «2 Loom» → Loom, 2 · «20.000 outreach» → 20000
   «outreach x20», «outreach ×20» → Outreach, 20.
   Non sono numeri: un orario («10:00», «10.30»), un numero attaccato a lettere
   («3D», «v2»), un anno da 1900 a 2100 seguito da una parola («2026 piano»).
   Il nome si salva con l'iniziale maiuscola. q va da 1 a 99999. */
(function (root) {
  'use strict';

  const MAX = 99999;

  const maiuscola = s => s ? s.charAt(0).toLocaleUpperCase('it-IT') + s.slice(1) : s;

  /* "20.000" e "20000" → 20000; "20,5" non e' un numero intero: null */
  function intero(s) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return +s.replace(/\./g, '');
    if (/^\d+$/.test(s)) return +s;
    return null;
  }

  const valido = n => n != null && n >= 1 && n <= MAX;

  /* { nome, q } con q null se non c'e' un numero */
  function leggi(testo) {
    const t = String(testo == null ? '' : testo).replace(/\s+/g, ' ').trim();
    if (!t) return { nome: '', q: null };

    /* numero all'inizio, seguito da uno spazio e da qualcosa */
    let m = /^(\d{1,3}(?:\.\d{3})+|\d+)\s+(.+)$/.exec(t);
    if (m) {
      const n = intero(m[1]);
      const resto = m[2];
      const anno = n >= 1900 && n <= 2100 && /^\d{4}$/.test(m[1]);
      if (!anno && valido(n)) return { nome: maiuscola(resto.trim()), q: n };
    }

    /* numero alla fine, con la x: "outreach x20", "outreach ×20", "outreach x 20" */
    m = /^(.+?)\s+[x×]\s?(\d{1,3}(?:\.\d{3})+|\d+)$/i.exec(t);
    if (m) {
      const n = intero(m[2]);
      if (valido(n)) return { nome: maiuscola(m[1].trim()), q: n };
    }

    return { nome: maiuscola(t), q: null };
  }

  /* Il «fatto» di un rapporto: pezzi separati da virgole o da « e ».
     «ho fatto 2 follow up e 40 outreach» → [{Follow up,2},{Outreach,40}].
     Le parole di contorno all'inizio («ho fatto», «fatto», «fatti») si tolgono. */
  function leggiFatto(testo) {
    const t = String(testo == null ? '' : testo).trim();
    if (!t) return [];
    return t.split(/\s*,\s*|\s+e\s+|\s*;\s*|\n+/i)
      .map(p => p.replace(/^(ho\s+)?(fatto|fatti|fatte)\s+/i, '').replace(/^(i|gli|le|la|il|lo)\s+/i, '').trim())
      .filter(Boolean)
      .map(leggi)
      .filter(x => x.nome);
  }

  const GWQuantita = { MAX, leggi, leggiFatto, maiuscola };
  root.GWQuantita = GWQuantita;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWQuantita;
})(typeof window !== 'undefined' ? window : globalThis);
