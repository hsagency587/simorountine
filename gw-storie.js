/* G Work — le Storie (piano 6.4, Rilascio B): stories/index.json (l'elenco)
   e stories/<id>.json (il testo di una storia). Qui i dati e il salvataggio;
   lo schermo sta in storie-ui.js.
   - L'elenco: { v:1, storie: [{ id, titolo, creata, agg, stato:'bozza'|'finita',
     origine:'foto'|'dettata'|'scritta', parole, tolto? }] }, unito per id e agg.
   - Una storia: { v:1, id, titolo, testo, testo_ocr?, agg }: vince l'agg piu' recente.
   - La coda (cosa resta da salvare) sta nel Deposito: sopravvive alla chiusura.
   Script normale: window.GWStorie; in node require(). */
(function (root) {
  'use strict';

  const F = root.GWFile || (typeof require !== 'undefined' ? require('./gw-file.js') : null);
  const U = root.GWUnisci || (typeof require !== 'undefined' ? require('./gw-unisci.js') : null);

  const INDICE = 'stories/index.json';
  const percorso = id => 'stories/' + id + '.json';

  const parole = t => (String(t || '').match(/[\p{L}\p{N}'’]+/gu) || []).length;

  /* opt: { deposito, indice() → [voci], metti_indice(voci), testo(id) → {..}|null,
            metti_testo(id, t), prima() } */
  function Storie(opt) {
    this.opt = opt;
    this.sha = {};
    this.letto = {};
    this.ultimoErrore = '';
    this.salvando = null;
    const dep = opt.deposito, K = 'coda:stories/';
    const self = this;
    this.coda = () => (dep && dep.prendi(K)) || {};          /* path → { giri } */
    this.mettiCoda = c => { if (dep) dep.metti(K, Object.keys(c).length ? c : undefined); else self._c = c; };
    if (!dep) { this._c = {}; this.coda = () => self._c; }
  }

  Storie.prototype.segna = function (id) {
    const c = Object.assign({}, this.coda());
    c[INDICE] = c[INDICE] || { giri: 0 };
    if (id) c[percorso(id)] = c[percorso(id)] || { giri: 0 };
    this.mettiCoda(c);
  };
  Storie.prototype.inCoda = function () { return Object.keys(this.coda()).length; };
  Storie.prototype.giri = function () { const c = this.coda(); return Object.keys(c).reduce((m, k) => Math.max(m, c[k].giri || 0), 0); };
  Storie.prototype.errore = function () { return this.ultimoErrore; };

  /* L'elenco da fuori, unito al nostro. */
  Storie.prototype.caricaIndice = async function () {
    const r = await F.leggi(INDICE);
    if (r.stato === 'nessuno') { this.letto[INDICE] = true; this.sha[INDICE] = null; return r.stato; }
    if (r.stato !== 'ok') return r.stato;
    const fuori = (r.dati && r.dati.storie) || [];
    const unite = U.unisciElenco(this.opt.indice(), fuori);
    this.opt.metti_indice(unite);
    this.sha[INDICE] = r.sha;
    this.letto[INDICE] = true;
    return 'ok';
  };

  /* Il testo di una storia da fuori, se piu' nuovo del nostro. */
  Storie.prototype.caricaTesto = async function (id) {
    const p = percorso(id);
    const r = await F.leggi(p);
    if (r.stato === 'nessuno') { this.letto[p] = true; this.sha[p] = null; return r.stato; }
    if (r.stato !== 'ok') return r.stato;
    const qui = this.opt.testo(id);
    if (r.dati && (!qui || U.piuNuovo(r.dati.agg, qui.agg))) this.opt.metti_testo(id, r.dati);
    this.sha[p] = r.sha;
    this.letto[p] = true;
    return 'ok';
  };

  Storie.prototype.salva = function () {
    if (this.salvando) return this.salvando;
    const self = this;
    this.salvando = (async () => {
      try {
        const l = Object.keys(self.coda()).sort((a, b) => (a === INDICE) - (b === INDICE));  /* l'elenco per ultimo */
        for (const p of l) await self.salvaUno(p);
      } finally { self.salvando = null; }
    })();
    return this.salvando;
  };

  Storie.prototype.salvaUno = async function (p) {
    const self = this;
    const giro = stato => {
      const c = Object.assign({}, self.coda());
      if (c[p]) { c[p] = { giri: (c[p].giri || 0) + 1 }; self.mettiCoda(c); }
      self.ultimoErrore = stato;
      return stato;
    };
    const fatto = () => { const c = Object.assign({}, self.coda()); delete c[p]; self.mettiCoda(c); self.ultimoErrore = ''; return 'ok'; };
    if (this.opt.prima) { const ok = await this.opt.prima(); if (ok === false) return giro('backup'); }
    const id = p === INDICE ? null : p.slice(8, -5);
    const carica = () => id ? self.caricaTesto(id) : self.caricaIndice();
    if (!this.letto[p]) { const s = await carica(); if (s !== 'ok' && s !== 'nessuno') return giro(s); }
    for (let t = 0; t < 2; t++) {
      let dati;
      if (id) {
        const x = this.opt.testo(id);
        if (!x) return fatto();
        dati = Object.assign({ v: 1, id: id }, x);
      } else dati = { v: 1, storie: this.opt.indice() };
      const r = await F.scrivi(p, dati, this.sha[p], 'storie: ' + (id || 'elenco'));
      if (r.stato === 'ok') { this.sha[p] = r.sha || this.sha[p]; return fatto(); }
      if (r.stato !== 'conflitto') return giro(r.stato === 'errore' ? 'errore ' + r.codice : r.stato);
      this.letto[p] = false;
      const s = await carica();
      if (s !== 'ok' && s !== 'nessuno') return giro(s);
    }
    return giro('conflitto');
  };

  /* I filtri dell'elenco: Tutte · Bozze · Da foto · Dettate; e la ricerca
     nel titolo e nel testo (senza maiuscole e accenti). */
  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function filtra(voci, filtro, testo, testi) {
    const q = norma(testo).trim();
    return (voci || []).filter(v => !v.tolto).filter(v =>
      filtro === 'bozze' ? v.stato !== 'finita'
      : filtro === 'foto' ? v.origine === 'foto'
      : filtro === 'dettate' ? v.origine === 'dettata' : true)
      .filter(v => !q || norma(v.titolo).indexOf(q) >= 0 || norma((testi(v.id) || {}).testo).indexOf(q) >= 0)
      .sort((a, b) => (a.agg < b.agg ? 1 : -1));
  }

  /* Una pagina letta da una foto va in fondo, con «— pag. N —» (E7). */
  function aggiungiPagina(testo, letto, n) {
    const base = String(testo || '').replace(/\s+$/, '');
    return (base ? base + '\n\n— pag. ' + n + ' —\n' : '') + String(letto || '').trim();
  }

  const GWStorie = { INDICE, percorso, parole, Storie, filtra, aggiungiPagina };
  root.GWStorie = GWStorie;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWStorie;
})(typeof window !== 'undefined' ? window : globalThis);
