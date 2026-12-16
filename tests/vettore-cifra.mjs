// Prepara un pacchetto cifrato come lo fa G Work (app.js, cifra), per il test
// del widget in Java. Uso: node tests/vettore-cifra.mjs > vettore.json
import { webcrypto as crypto } from 'node:crypto';

const ITER = 150000;
const b64 = u => Buffer.from(u).toString('base64');

const chiave = 'prova-gwork-6';
const testo = JSON.stringify({ routine: { v: 3, week: { sess: [] } }, prova: 'àèì perché' });

const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(chiave), 'PBKDF2', false, ['deriveKey']);
const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(testo));
const p = { enc: 1, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
process.stdout.write(JSON.stringify({ chiave, testo, pacchetto: JSON.stringify(p, null, 2) + '\n' }));
