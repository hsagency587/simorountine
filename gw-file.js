/* G Work — leggere e scrivere i file sul ramo "task" di GitHub, e la coda in
   uscita (piano 3.5).
   - Ogni file ha la sua coda e la sua sha (l'impronta di GitHub).
   - Un conflitto (409/422): si rilegge, si uniscono le copie, si riprova una
     volta; poi al giro dopo; dopo 3 giri falliti lo stato lo dice. La coda
     resta: niente va perso.
   - Prima di scrivere un mese mai letto, lo si legge: non si scrive mai sopra
     un file che non si e' letto.
   - La coda (i mesi da salvare) sta in IndexedDB, "uscita": sopravvive alla
     chiusura dell'app e al telefono senza rete. */
(function (root) {
  'use strict';

  const C = root.GWCifra || (typeof require !== 'undefined' ? require('./gw-cifra.js') : null);
  const U = root.GWUnisci || (typeof require !== 'undefined' ? require('./gw-unisci.js') : null);

  const cfg = {
    api: 'https://api.github.com/repos/hsagency587/simorountine/contents/',
    ramo: 'task',
    intestazioni: () => ({ Accept: 'application/vnd.github+json' }),
    chiave: () => '',
    fetch: (a, b) => root.fetch(a, b)
  };
  function configura(o) { Object.assign(cfg, o || {}); }

  /* ------------------------------------------------------ lettura grezza --- */

  async function leggiGrezzo(path) {
    let r;
    try {
      r = await cfg.fetch(cfg.api + path + '?ref=' + cfg.ramo, { headers: cfg.intestazioni(), cache: 'no-store' });
    } catch (e) { return { stato: 'rete' }; }
    if (r.status === 404) return { stato: 'nessuno' };
    if (!r.ok) return { stato: 'errore', codice: r.status };
    let j;
    try { j = await r.json(); } catch (e) { return { stato: 'errore', codice: 'json' }; }
    if (!j || !j.sha) return { stato: 'errore', codice: 'json' };
    /* oltre 1 MB la Contents API non manda il contenuto: si chiede il blob */
    let contenuto = j.content;
    if (!contenuto && j.git_url) {
      try {
        const b = await cfg.fetch(j.git_url, { headers: cfg.intestazioni(), cache: 'no-store' });
        if (b.ok) contenuto = (await b.json()).content;
      } catch (e) { return { stato: 'rete' }; }
    }
    return { stato: 'ok', sha: j.sha, contenuto: String(contenuto || '').replace(/\s/g, '') };
  }

  /* { stato:'ok', dati, sha } | { stato:'nessuno' } | { stato:'chiave' } | { stato:'rete' } | { stato:'errore', codice } */
  async function leggi(path) {
    const g = await leggiGrezzo(path);
    if (g.stato !== 'ok') return g;
    let dati;
    try {
      dati = JSON.parse(await C.decifra(C.b64dec(g.contenuto), cfg.chiave()));
    } catch (e) { return { stato: 'chiave', sha: g.sha }; }
    return { stato: 'ok', dati: dati, sha: g.sha };
  }

  /* I file di una cartella del ramo: [{ path, sha }] o null se non si legge. */
  async function elenco(dir) {
    let r;
    try {
      r = await cfg.fetch(cfg.api + dir + '?ref=' + cfg.ramo, { headers: cfg.intestazioni(), cache: 'no-store' });
    } catch (e) { return null; }
    if (r.status === 404) return [];
    if (!r.ok) return null;
    try {
      const j = await r.json();
      return Array.isArray(j) ? j.filter(x => x && x.type !== 'dir' && x.path).map(x => ({ path: x.path, sha: x.sha })) : null;
    } catch (e) { return null; }
  }

  /* ---------------------------------------------------------- scrittura --- */

  async function scriviGrezzo(path, contenutoB64, sha, messaggio) {
    const payload = { message: messaggio || ('g work: ' + path), content: contenutoB64, branch: cfg.ramo };
    if (sha) payload.sha = sha;
    let r;
    try {
      r = await cfg.fetch(cfg.api + path, {
        method: 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, cfg.intestazioni()),
        body: JSON.stringify(payload)
      });
    } catch (e) { return { stato: 'rete' }; }
    if (r.status === 409 || r.status === 422) return { stato: 'conflitto' };
    if (!r.ok) return { stato: 'errore', codice: r.status };
    let j = null;
    try { j = await r.json(); } catch (e) { /* scritto comunque */ }
    return { stato: 'ok', sha: j && j.content && j.content.sha };
  }

  async function scrivi(path, dati, sha, messaggio) {
    let corpo;
    try {
      corpo = await C.cifra(JSON.stringify(dati, null, 2) + '\n', cfg.chiave());
    } catch (e) { return { stato: 'errore', codice: 'cifra' }; }
    return scriviGrezzo(path, C.b64enc(corpo), sha, messaggio);
  }

  /* ---------------------------------------------------- la coda salvata --- */

  /* Un deposito chiave → valore. Nel browser IndexedDB ("gwork", "uscita"),
     altrove (test) in memoria. Le letture sono dalla memoria: il disco si
     scrive dietro, e all'avvio si ricarica con apri(). */
  function Deposito() {
    const mem = {};
    let db = null;
    const idb = root.indexedDB;
    const apri = () => new Promise(ok => {
      if (!idb) return ok();
      let q;
      try { q = idb.open('gwork', 1); } catch (e) { return ok(); }
      q.onupgradeneeded = () => { q.result.createObjectStore('uscita'); };
      q.onerror = () => ok();
      q.onsuccess = () => {
        db = q.result;
        try {
          const t = db.transaction('uscita', 'readonly').objectStore('uscita');
          const c = t.openCursor();
          c.onsuccess = () => {
            const cur = c.result;
            if (cur) {
              /* quello scritto in memoria prima dell'apertura vince, ma una
                 coda (un oggetto di mesi) si unisce: niente mese si perde */
              const k = cur.key, v = cur.value;
              if (!(k in mem)) mem[k] = v;
              else if (mem[k] && v && typeof mem[k] === 'object' && typeof v === 'object') {
                mem[k] = Object.assign({}, v, mem[k]);
                scrivi(k, mem[k]);
              }
              cur.continue();
            } else ok();
          };
          c.onerror = () => ok();
        } catch (e) { ok(); }
      };
    });
    const scrivi = (k, v) => {
      if (v === undefined) delete mem[k]; else mem[k] = v;
      if (!db) return;
      try {
        const s = db.transaction('uscita', 'readwrite').objectStore('uscita');
        if (v === undefined) s.delete(k); else s.put(v, k);
      } catch (e) { /* resta in memoria */ }
    };
    return { apri: apri, prendi: k => mem[k], metti: scrivi, chiavi: () => Object.keys(mem) };
  }

  /* ------------------------------------------------------ i file mensili --- */

  /* Un tipo di file mensile: overrides/YYYY-MM.json (radice "date") oppure
     logs/YYYY-MM.json (radice "giorni").
     opt.locale(mese) → { giorno: { agg, ... } } i giorni del telefono di quel mese
     opt.applica(k, g) mette nel telefono un giorno arrivato da fuori, piu' nuovo
     opt.prima() promessa da attendere prima di ogni scrittura (la copia di sicurezza)
     opt.deposito  la coda salvata (Deposito) */
  function Mensile(opt) {
    const self = this;
    this.opt = opt;
    this.sha = {};          /* mese → sha */
    this.letto = {};        /* mese → true se letto (anche se non c'era) */
    this.lettura = {};      /* mese → promessa in corso */
    this.ver = {};          /* mese → numero dei cambi, per non perderne durante un invio */
    this.ultimoErrore = '';
    this.chiave = false;
    this.salvando = null;
    const dep = opt.deposito;
    const K = 'coda:' + opt.prefisso;
    this.coda = () => (dep && dep.prendi(K)) || {};      /* mese → { giri } */
    this.mettiCoda = c => { if (dep) dep.metti(K, Object.keys(c).length ? c : undefined); else self._c = c; };
    if (!dep) { this._c = {}; this.coda = () => self._c; }
  }

  Mensile.prototype.percorso = function (mese) { return this.opt.prefisso + mese + '.json'; };

  /* Legge un mese e mette nel telefono i giorni piu' nuovi arrivati da fuori. */
  Mensile.prototype.carica = function (mese) {
    if (this.lettura[mese]) return this.lettura[mese];
    const self = this;
    const p = (async () => {
      const r = await leggi(self.percorso(mese));
      if (r.stato === 'nessuno') { self.letto[mese] = true; self.sha[mese] = null; return r.stato; }
      if (r.stato === 'chiave') { self.chiave = true; return r.stato; }
      if (r.stato !== 'ok') return r.stato;
      self.chiave = false;
      const fuori = (r.dati && r.dati[self.opt.radice]) || {};
      const qui = self.opt.locale(mese) || {};
      for (const k of Object.keys(fuori)) {
        const g = fuori[k];
        if (!g || typeof g !== 'object') continue;
        if (!qui[k] || U.piuNuovo(g.agg, qui[k].agg)) self.opt.applica(k, g);
      }
      self.sha[mese] = r.sha;
      self.letto[mese] = true;
      return 'ok';
    })();
    this.lettura[mese] = p;
    p.then(() => { delete self.lettura[mese]; }, () => { delete self.lettura[mese]; });
    return p;
  };

  /* Un giorno di quel mese e' cambiato: il mese entra in coda. */
  Mensile.prototype.segna = function (k) {
    const mese = String(k).slice(0, 7);
    this.ver[mese] = (this.ver[mese] || 0) + 1;
    const c = Object.assign({}, this.coda());
    if (!c[mese]) c[mese] = { giri: 0 };
    this.mettiCoda(c);
  };

  Mensile.prototype.errore = function () { return this.ultimoErrore; };

  Mensile.prototype.inCoda = function () { return Object.keys(this.coda()).length; };
  Mensile.prototype.giri = function () {
    const c = this.coda();
    return Object.keys(c).reduce((m, k) => Math.max(m, c[k].giri || 0), 0);
  };

  /* Manda tutti i mesi in coda. Uno alla volta: due invii insieme dello stesso
     file farebbero conflitto fra loro. */
  Mensile.prototype.salva = function () {
    if (this.salvando) return this.salvando;
    const self = this;
    this.salvando = (async () => {
      try {
        for (const mese of Object.keys(self.coda()).sort()) await self.salvaMese(mese);
      } finally { self.salvando = null; }
    })();
    return this.salvando;
  };

  Mensile.prototype.salvaMese = async function (mese) {
    const self = this;
    const giro = (stato) => {
      const c = Object.assign({}, self.coda());
      if (c[mese]) { c[mese] = { giri: (c[mese].giri || 0) + 1 }; self.mettiCoda(c); }
      self.ultimoErrore = stato;
      return stato;
    };
    if (this.opt.prima) {
      const okPrima = await this.opt.prima();
      if (okPrima === false) return giro('backup');
    }
    if (!this.letto[mese]) {
      const s = await this.carica(mese);
      if (s !== 'ok' && s !== 'nessuno') return giro(s);
    }
    for (let tentativo = 0; tentativo < 2; tentativo++) {
      const ver = this.ver[mese] || 0;
      const dati = { v: 1 };
      dati[this.opt.radice] = this.opt.locale(mese) || {};
      const r = await scrivi(this.percorso(mese), dati, this.sha[mese], this.opt.messaggio ? this.opt.messaggio(mese) : null);
      if (r.stato === 'ok') {
        this.sha[mese] = r.sha || this.sha[mese];
        this.ultimoErrore = '';
        if ((this.ver[mese] || 0) === ver) {
          const c = Object.assign({}, this.coda());
          delete c[mese];
          this.mettiCoda(c);
        }
        return 'ok';
      }
      if (r.stato !== 'conflitto') return giro(r.stato === 'errore' ? 'errore ' + r.codice : r.stato);
      /* conflitto: si rilegge (i giorni piu' nuovi di fuori entrano nel
         telefono) e si riprova una volta con la sha nuova */
      this.letto[mese] = false;
      const s = await this.carica(mese);
      if (s !== 'ok' && s !== 'nessuno') return giro(s);
    }
    return giro('conflitto');
  };

  const GWFile = { configura, leggi, leggiGrezzo, elenco, scrivi, scriviGrezzo, Deposito, Mensile, cfg };
  root.GWFile = GWFile;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWFile;
})(typeof window !== 'undefined' ? window : globalThis);
