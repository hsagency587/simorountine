/* G Work — il salvataggio automatico (piano 3.5).
   - Ogni modifica fa ripartire un timer di 2,5 secondi; quando scade, si salva.
   - Si salva subito quando l'app va in secondo piano e quando torna la rete.
   - Se c'e' qualcosa in coda si riprova ogni 60 secondi.
   - Lo stato si legge sempre: verde (tutto salvato), giallo (salvo, o in
     coda), rosso (problema). */
(function (root) {
  'use strict';

  const ATTESA = 2500, GIRO = 60000;

  function Salva(opt) {
    /* opt.salvatori: [{ nome, salva: async () => void, inCoda: () => n, giri: () => n, errore: () => '' }]
       opt.onStato(stato) */
    this.opt = opt;
    this.timer = null;
    this.corsa = null;
    this.ultimo = 0;
    this.attivo = false;
    const self = this;
    this.battito = null;
    if (opt.avvia !== false && typeof setInterval !== 'undefined') {
      this.battito = setInterval(() => { if (self.inCoda()) self.adesso(); }, GIRO);
    }
  }

  Salva.prototype.inCoda = function () {
    return this.opt.salvatori.reduce((n, s) => n + (s.inCoda() || 0), 0);
  };

  /* una modifica: il timer riparte */
  Salva.prototype.cambio = function () {
    clearTimeout(this.timer);
    const self = this;
    this.timer = setTimeout(() => self.adesso(), ATTESA);
    this.dipingi();
  };

  Salva.prototype.adesso = function () {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.corsa) { this.ancora = true; return this.corsa; }
    const self = this;
    this.attivo = true;
    this.dipingi();
    this.corsa = (async () => {
      try {
        for (const s of self.opt.salvatori) {
          if (!s.inCoda()) continue;
          try { await s.salva(); } catch (e) { /* lo dice lo stato */ }
        }
      } finally {
        self.corsa = null;
        self.attivo = false;
        if (!self.inCoda()) self.ultimo = Date.now();
        self.dipingi();
        if (self.ancora) { self.ancora = false; self.cambio(); }
      }
    })();
    return this.corsa;
  };

  /* { livello: 'verde'|'giallo'|'rosso', testo } */
  Salva.prototype.stato = function () {
    const n = this.inCoda();
    const errori = this.opt.salvatori.map(s => s.errore && s.errore()).filter(Boolean);
    const giri = this.opt.salvatori.reduce((m, s) => Math.max(m, (s.giri && s.giri()) || 0), 0);
    const ora = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    if (n && giri >= 3) return { livello: 'rosso', testo: errori.indexOf('conflitto') >= 0 ? 'non salvato: conflitto' : 'non salvato · riprovo', errori: errori };
    if (this.attivo) return { livello: 'giallo', testo: 'salvo…' };
    if (n) return { livello: errori.length ? 'rosso' : 'giallo', testo: errori.length ? 'non salvato · riprovo' : 'in coda: ' + n, errori: errori };
    return { livello: 'verde', testo: this.ultimo ? 'salvato alle ' + ora(this.ultimo) : 'tutto salvato' };
  };

  Salva.prototype.dipingi = function () {
    if (this.opt.onStato) this.opt.onStato(this.stato());
  };

  /* Gli agganci del browser: secondo piano, rete tornata. */
  Salva.prototype.aggancia = function (win, doc) {
    const self = this;
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden' && self.inCoda()) self.adesso(); });
    win.addEventListener('pagehide', () => { if (self.inCoda()) self.adesso(); });
    win.addEventListener('online', () => { if (self.inCoda()) self.adesso(); });
  };

  const GWSalva = { ATTESA, GIRO, Salva };
  root.GWSalva = GWSalva;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWSalva;
})(typeof window !== 'undefined' ? window : globalThis);
