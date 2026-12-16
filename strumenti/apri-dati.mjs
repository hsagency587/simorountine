#!/usr/bin/env node
/* G Work — apre i dati cifrati del repository e li mette in chiaro sul PC.

   Scarica i file del ramo "task" del repository pubblico hsagency587/simorountine
   (senza token), li decifra con la chiave dei dati e li scrive in chiaro.
   Prende solo: tasks.json, overrides/*.json, logs/*.json, ideas/*.json,
   stories/*.json (anche stories/index.json). Mai backup/.

   Formato dei file cifrati: lo stesso di gw-cifra.js, { enc:1, salt, iv, ct, fp? },
   AES-GCM a 256 bit, chiave ricavata con PBKDF2-SHA256 a 150.000 giri, base64.
   Un file senza "enc" e' gia' in chiaro e passa com'e'.

   Serve Node 18 o piu' nuovo. Nessuna libreria.

   USO
     bw get password "G Work - chiave dei dati" | node strumenti/apri-dati.mjs --stdin
     node strumenti/apri-dati.mjs            (chiede la chiave; non si vede mentre scrivi)

   OPZIONI
     --stdin              legge la chiave da stdin (tutto il testo, tolti spazi e
                          a capo in fondo).
     --stdout             non scrive nessun file: stampa ogni file come
                          "=== <path> ===" seguito dal JSON in chiaro.
     --cartella <percorso> dove scrivere i file in chiaro. Di base: la cartella
                          "Dati in chiaro" accanto al repository, cioe'
                          C:\PERSONALE\G Work\Dati in chiaro\
     --base <url>         solo per le prove: un server finto al posto di GitHub.
                          L'elenco si chiede a  <url>/git/trees/task?recursive=1
                          (stessa risposta di GitHub: { tree: [{ path, type }] })
                          e ogni file a        <url>/raw/task/<path>
     --aiuto, -h          questo testo.

   La chiave non arriva mai da variabili d'ambiente o da file, non si scrive su
   disco e non si stampa.

   CODICI DI USCITA
     0 tutto bene;  1 errore (rete, opzioni, chiave mancante);
     2 la chiave non apre i file (in quel caso non si scrive niente).

   Non cancella niente: i file gia' presenti nella cartella si sovrascrivono,
   gli altri restano. */

import { webcrypto } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'hsagency587/simorountine';
const RAMO = 'task';
const ITER = 150000;
const QUI = path.dirname(fileURLToPath(import.meta.url));
const CARTELLA_BASE = path.resolve(QUI, '..', '..', 'Dati in chiaro');

/* I file da prendere: tasks.json in cima, e i .json diretti di queste cartelle. */
const DA_PRENDERE = /^(tasks\.json|(overrides|logs|ideas|stories)\/[^/\\]+\.json)$/;

const subtle = (globalThis.crypto && globalThis.crypto.subtle) || webcrypto.subtle;

class ChiaveSbagliata extends Error {}
class Uscita extends Error {
  constructor(msg, codice) { super(msg); this.codice = codice; }
}

const dici = s => process.stderr.write(s + '\n');

/* ------------------------------------------------------------ opzioni --- */
function leggiOpzioni(argv) {
  const o = { stdin: false, stdout: false, cartella: CARTELLA_BASE, base: null, aiuto: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valore = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Uscita('Manca il valore dopo ' + a, 1);
      return v;
    };
    if (a === '--stdin') o.stdin = true;
    else if (a === '--stdout') o.stdout = true;
    else if (a === '--cartella') o.cartella = path.resolve(valore());
    else if (a === '--base') o.base = valore().replace(/\/+$/, '');
    else if (a === '--aiuto' || a === '-h' || a === '--help') o.aiuto = true;
    else throw new Uscita('Opzione sconosciuta: ' + a + ' (usa --aiuto)', 1);
  }
  return o;
}

/* ------------------------------------------------------------- chiave --- */
async function chiaveDaStdin() {
  const pezzi = [];
  for await (const p of process.stdin) pezzi.push(p);
  return Buffer.concat(pezzi).toString('utf8').replace(/\s+$/, '');
}

/* Chiede la chiave nel terminale senza farla vedere: niente eco, niente asterischi. */
function chiaveAMano() {
  return new Promise((ok, no) => {
    const ingresso = process.stdin;
    let chiave = '';
    process.stderr.write('Chiave dei dati (non si vede mentre scrivi): ');
    ingresso.setRawMode(true);
    ingresso.resume();
    ingresso.setEncoding('utf8');
    const fine = () => {
      ingresso.setRawMode(false);
      ingresso.pause();
      ingresso.removeListener('data', suTasto);
      process.stderr.write('\n');
    };
    function suTasto(testo) {
      for (const c of testo) {
        if (c === '\r' || c === '\n') { fine(); ok(chiave); return; }
        if (c === '\u0003') { fine(); no(new Uscita('Annullato.', 1)); return; }      // Ctrl+C
        if (c === '\u0004') { fine(); ok(chiave); return; }                          // Ctrl+D
        if (c === '\u007f' || c === '\b') { chiave = chiave.slice(0, -1); continue; } // indietro
        if (c < ' ') continue;                                                       // altri tasti di controllo
        chiave += c;
      }
    }
    ingresso.on('data', suTasto);
  });
}

async function prendiChiave(o) {
  let chiave;
  if (o.stdin) chiave = await chiaveDaStdin();
  else if (process.stdin.isTTY) chiave = await chiaveAMano();
  else throw new Uscita('Manca la chiave. Passala con --stdin, per esempio:\n' +
    '  bw get password "G Work - chiave dei dati" | node strumenti/apri-dati.mjs --stdin', 1);
  if (!chiave) throw new Uscita('La chiave e\' vuota.', 1);
  return chiave;
}

/* ---------------------------------------------------------------- rete --- */
function indirizzi(base) {
  if (base) return {
    elenco: base + '/git/trees/' + RAMO + '?recursive=1',
    file: p => base + '/raw/' + RAMO + '/' + p.split('/').map(encodeURIComponent).join('/'),
  };
  return {
    elenco: 'https://api.github.com/repos/' + REPO + '/git/trees/' + RAMO + '?recursive=1',
    file: p => 'https://raw.githubusercontent.com/' + REPO + '/' + RAMO + '/' +
               p.split('/').map(encodeURIComponent).join('/'),
  };
}

async function scarica(url, json) {
  let r;
  try {
    r = await fetch(url, { headers: { 'User-Agent': 'g-work-apri-dati', 'Accept': json ? 'application/vnd.github+json' : '*/*' } });
  } catch (e) {
    throw new Uscita('Non riesco a scaricare ' + url + ' (rete assente?)', 1);
  }
  if (!r.ok) {
    const extra = r.status === 403 || r.status === 429 ? ' (troppe richieste a GitHub: riprova fra un\'ora)' : '';
    throw new Uscita('Scaricando ' + url + ' GitHub risponde ' + r.status + extra, 1);
  }
  return json ? r.json() : r.text();
}

async function elencoFile(u) {
  const dati = await scarica(u.elenco, true);
  if (!dati || !Array.isArray(dati.tree)) throw new Uscita('Elenco dei file non valido.', 1);
  if (dati.truncated) dici('Attenzione: GitHub ha tagliato l\'elenco, qualche file puo\' mancare.');
  return dati.tree
    .filter(x => x.type === 'blob' && DA_PRENDERE.test(x.path))
    .map(x => x.path)
    .sort();
}

/* ------------------------------------------------------------ decifra --- */
const b64Bytes = b => new Uint8Array(Buffer.from(String(b).replace(/\s/g, ''), 'base64'));

async function derivaChiave(pass, salt) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

/* Il testo in chiaro. Un file senza "enc" torna com'e'. */
async function decifra(testo, chiave) {
  let p = null;
  try { p = JSON.parse(testo); } catch (e) { return testo; }
  if (!p || p.enc !== 1) return testo;
  try {
    const k = await derivaChiave(chiave, b64Bytes(p.salt));
    const buf = await subtle.decrypt({ name: 'AES-GCM', iv: b64Bytes(p.iv) }, k, b64Bytes(p.ct));
    return new TextDecoder().decode(buf);
  } catch (e) {
    throw new ChiaveSbagliata();
  }
}

/* JSON formattato con 2 spazi; se non e' JSON resta il testo com'e'. */
function formatta(testo, p) {
  try { return JSON.stringify(JSON.parse(testo), null, 2) + '\n'; }
  catch (e) {
    dici('Attenzione: ' + p + ' non e\' JSON, lo lascio com\'e\'.');
    return testo.endsWith('\n') ? testo : testo + '\n';
  }
}

function oraLocale() {
  return new Date().toLocaleString('it-IT', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/* ---------------------------------------------------------------- via --- */
async function principale() {
  const o = leggiOpzioni(process.argv.slice(2));
  if (o.aiuto) {
    dici('Uso: node strumenti/apri-dati.mjs [--stdin] [--stdout] [--cartella <percorso>] [--base <url>]');
    dici('Guarda le note in testa al file per i dettagli.');
    return;
  }

  const chiave = await prendiChiave(o);
  const u = indirizzi(o.base);

  dici('Scarico l\'elenco dei file...');
  const percorsi = await elencoFile(u);
  if (!percorsi.length) throw new Uscita('Nessun file da aprire nel ramo ' + RAMO + '.', 1);

  /* Prima scarica e decifra tutto in memoria: se la chiave e' sbagliata non si scrive niente. */
  dici('Apro ' + percorsi.length + ' file...');
  const aperti = [];
  for (const p of percorsi) {
    const testo = await scarica(u.file(p), false);
    aperti.push({ p, testo: formatta(await decifra(testo, chiave), p) });
  }

  if (o.stdout) {
    for (const f of aperti) process.stdout.write('=== ' + f.p + ' ===\n' + f.testo);
    dici('Aperti ' + aperti.length + ' file');
    return;
  }

  const radice = path.resolve(o.cartella);
  for (const f of aperti) {
    const dove = path.resolve(radice, ...f.p.split('/'));
    if (!dove.startsWith(radice + path.sep)) throw new Uscita('Percorso non valido: ' + f.p, 1);
    await mkdir(path.dirname(dove), { recursive: true });
    await writeFile(dove, f.testo, 'utf8');
  }
  await writeFile(path.join(radice, 'aggiornato.txt'),
    'Aggiornato: ' + oraLocale() + '\nFile aperti: ' + aperti.length + '\n', 'utf8');
  dici('Aperti ' + aperti.length + ' file in ' + radice);
}

principale().catch(e => {
  if (e instanceof ChiaveSbagliata) { dici('La chiave non apre i file'); process.exitCode = 2; return; }
  if (e instanceof Uscita) { dici(e.message); process.exitCode = e.codice; return; }
  dici('Errore: ' + (e && e.message ? e.message : e));
  process.exitCode = 1;
});
