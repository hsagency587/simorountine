/* G Work — la cifratura dei file sul repository (pubblico).
   Spostata da app.js senza cambiare il formato: { enc:1, [fp], salt, iv, ct },
   AES-GCM a 256 bit, chiave ricavata dalla parola con PBKDF2-SHA256 a 150.000
   giri. Un file senza "enc" e' in chiaro e si legge com'e'.
   Script normale (non modulo): espone window.GWCifra. In node: require(). */
(function (root) {
  'use strict';

  const ITER = 150000;

  const bytesB64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
  const b64Bytes = b => {
    const bin = atob(String(b).replace(/\s/g, ''));
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  };

  async function derivaChiave(pass, salt) {
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  /* Senza chiave il testo passa com'e'. */
  async function cifra(testo, chiave, fp) {
    if (!chiave) return testo;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv   = crypto.getRandomValues(new Uint8Array(12));
    const k    = await derivaChiave(chiave, salt);
    const ct   = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k,
                                             new TextEncoder().encode(testo));
    const p = { enc: 1, salt: bytesB64(salt), iv: bytesB64(iv), ct: bytesB64(new Uint8Array(ct)) };
    if (fp) p.fp = fp;
    return JSON.stringify(p, null, 2) + '\n';
  }

  /* Il testo in chiaro. Un file gia' in chiaro torna identico. Se il pacchetto
     e' cifrato e la chiave manca o non e' quella, lancia. */
  async function decifra(testo, chiave) {
    let p = null;
    try { p = JSON.parse(testo); } catch (e) { return testo; }
    if (!p || p.enc !== 1) return testo;
    if (!chiave) throw new Error('key missing');
    const k = await derivaChiave(chiave, b64Bytes(p.salt));
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64Bytes(p.iv) },
                                            k, b64Bytes(p.ct));
    return new TextDecoder().decode(buf);
  }

  /* base64 di testo UTF-8, nei due sensi: btoa da solo si rompe sugli accenti */
  function b64enc(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64dec(b) {
    const bin = atob(String(b).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  const GWCifra = { ITER, derivaChiave, cifra, decifra, b64enc, b64dec, bytesB64, b64Bytes };
  root.GWCifra = GWCifra;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWCifra;
})(typeof window !== 'undefined' ? window : globalThis);
