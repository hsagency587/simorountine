#!/usr/bin/env node
/* G Work — la prova delle 42 frasi della voce (piano 6.1 punto 12).

   Per ogni frase di prova-voce-frasi.json e per ogni modello:
     1. costruisce il contesto con contesto() di gw-voce.js, dalla giornata
        finta di prova-voce-giornata.json (mercoledì 16 dicembre 2026, 15:10);
     2. chiama il modello con capisci() (le stesse istruzioni dell'app);
     3. passa le azioni dai controlli, controlla();
     4. confronta le azioni buone con quelle attese.
   Alla fine scrive un rapporto in Markdown, in italiano.

   Le frasi partono una alla volta, mai insieme. Se Anthropic risponde 429
   (troppe richieste) aspetta 20 secondi e riprova una volta.

   Serve Node 18 o più nuovo. Nessuna libreria.

   USO
     bw get password "G Work - Anthropic" | node strumenti/prova-voce.mjs --stdin

   OPZIONI
     --stdin                 legge la chiave Anthropic da stdin (tutto il testo,
                             tolti spazi e a capo in fondo). È l'unico modo:
                             la chiave non arriva mai da variabili d'ambiente o
                             da file, non si scrive e non si stampa.
     --modelli sonnet,haiku  quali modelli provare (i nomi di GWVoce.MODELLI).
                             Di base: tutti e due.
     --solo N                prova solo la frase numero N.
     --uscita <file.md>      dove scrivere il rapporto. Di base:
                             C:\PERSONALE\G Work\Info\Progetto nuova G Work\Prova voce - risultati.md
                             (cioè ../Info/Progetto nuova G Work/ accanto al repository).
     --fetch-finto <file.mjs> solo per le prove: un modulo che esporta (default)
                             una funzione fetch finta al posto di quella vera.
                             Con questa opzione la chiave non serve.
     --attesa-limite <sec>   solo per le prove: quanto aspettare dopo un 429
                             (di base 20).
     --aiuto, -h             questo testo.

   CODICI DI USCITA
     0 la prova è finita (anche con frasi sbagliate: si leggono nel rapporto);
     1 errore (opzioni, chiave mancante o rifiutata, file che non si leggono). */

import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const V = require('../gw-voce.js');

const QUI = path.dirname(fileURLToPath(import.meta.url));
export const FILE_GIORNATA = path.join(QUI, 'prova-voce-giornata.json');
export const FILE_FRASI = path.join(QUI, 'prova-voce-frasi.json');
const USCITA_BASE = path.resolve(QUI, '..', '..', 'Info', 'Progetto nuova G Work', 'Prova voce - risultati.md');

class Uscita extends Error {}

/* --------------------------------------------- la giornata finta --- */

/* Dalla giornata in JSON alla «fonte» che vuole contesto(). */
export function fonteDa(g) {
  const giorno = k => (g.giorni && g.giorni[k]) || {};
  return {
    oggi: g.oggi,
    ora: g.ora,
    blocchi: k => giorno(k).blocchi || [],
    taskDi: k => giorno(k).task || [],
    raccolta: () => g.raccolta || [],
    clienti: g.clienti || [],
    categorie: g.categorie || [],
    routine: g.routine || [],
    idee: g.idee || [],
    pasti: k => giorno(k).pasti || [],
    esercizi: k => giorno(k).esercizi || []
  };
}

/* Dalla giornata in JSON al «ctx» che vuole controlla(): tutti gli id che
   esistono, anche quelli che non sono finiti nel contesto. */
export function ctxDa(g) {
  const giorni = Object.values(g.giorni || {});
  const schede = {};
  for (const d of giorni) {
    for (const s of d.esercizi || []) {
      schede[s.scheda_id] = schede[s.scheda_id] || new Set();
      for (const e of s.esercizi || []) schede[s.scheda_id].add(e.id);
    }
  }
  const ids = l => new Set((l || []).map(x => x.id));
  return {
    oggi: g.oggi,
    blocchi: k => ((g.giorni && g.giorni[k] && g.giorni[k].blocchi) || []),
    task: new Set([...giorni.flatMap(d => (d.task || []).map(x => x.id)), ...(g.raccolta || []).map(x => x.id)]),
    sess: ids(g.routine),
    categorie: ids(g.categorie),
    clienti: ids(g.clienti),
    idee: ids(g.idee),
    pasti: new Set(giorni.flatMap(d => (d.pasti || []).map(p => p.id))),
    schede
  };
}

/* Una frase dal microfono di una sezione: solo le sue azioni, e la storia
   aperta fra quelle che esistono. */
export function ctxFrase(ctx, f) {
  if (!f.ambito) return ctx;
  return Object.assign({}, ctx, { ambito: f.ambito.tipo,
    storie: new Set(f.ambito.storia ? [f.ambito.storia.id] : []) });
}

/* ------------------------------------------------- il confronto --- */

/* senza maiuscole, accenti, spazi e segni */
const piatto = s => V.norma(s).replace(/ /g, '');
const primitivo = x => x === null || typeof x !== 'object';

/* Un valore atteso contro quello arrivato. */
export function uguale(att, val) {
  if (att === null) return val == null || val === '';
  if (Array.isArray(att)) {
    const v = val == null ? [] : val;
    if (!Array.isArray(v)) return false;
    if (att.every(primitivo)) {
      /* una lista di id: gli stessi, in qualunque ordine */
      const a = [...new Set(att.map(x => piatto(x)))];
      const b = [...new Set(v.map(x => piatto(x)))];
      return a.length === b.length && a.every(x => b.includes(x));
    }
    return abbina(att, v);
  }
  if (typeof att === 'object') {
    return val != null && typeof val === 'object' && Object.keys(att).every(k => uguale(att[k], val[k]));
  }
  if (typeof att === 'number') {
    if (typeof val === 'number') return val === att;
    return typeof val === 'string' && val.trim() !== '' && Number(val) === att;
  }
  if (typeof att === 'boolean') return val === att;
  if (val == null || typeof val === 'object') return false;
  if (att.startsWith('~')) return piatto(val).includes(piatto(att.slice(1)));
  const m = V.minuti(att);
  if (m != null) return V.minuti(String(val)) === m;
  return piatto(val) === piatto(att);
}

/* Ogni atteso deve avere un suo arrivato, diverso da quelli degli altri. */
export function abbina(attese, arrivate) {
  const usate = new Set();
  const prova = i => {
    if (i === attese.length) return true;
    for (let j = 0; j < arrivate.length; j++) {
      if (usate.has(j) || !uguale(attese[i], arrivate[j])) continue;
      usate.add(j);
      if (prova(i + 1)) return true;
      usate.delete(j);
    }
    return false;
  };
  return prova(0);
}

/* Una lista attesa contro le azioni buone. Torna { ok, motivi[] }. */
function confrontaLista(attese, buone, esatte) {
  const motivi = [];
  for (const a of attese) {
    if (!buone.some(b => uguale(a, b))) motivi.push('manca ' + JSON.stringify(a));
  }
  if (!motivi.length && !abbina(attese, buone)) motivi.push('le azioni giuste non bastano per tutte quelle attese');
  const tipi = new Set(attese.map(a => a.tipo));
  for (const b of buone) if (!tipi.has(b.tipo)) motivi.push('in più: ' + b.tipo);
  if (esatte && buone.length !== attese.length) motivi.push('attese ' + attese.length + ' azioni, arrivate ' + buone.length);
  return { ok: !motivi.length, motivi };
}

/* La frase con le sue risposte possibili («atteso» e «oppure»). */
export function valuta(frase, buone, oggi) {
  /* nel rapporto senza giorno vale oggi, come in controlla() */
  const b = (buone || []).map(a => (a && a.tipo === 'rapporto' && a.giorno == null) ? Object.assign({}, a, { giorno: oggi }) : a);
  const prima = confrontaLista(frase.atteso, b, frase.esatte);
  if (prima.ok) return prima;
  for (const alt of frase.oppure || []) {
    const r = confrontaLista(alt, b, frase.esatte);
    if (r.ok) return r;
  }
  return prima;
}

/* ---------------------------------------------------- le opzioni --- */

function leggiOpzioni(argv) {
  const o = { stdin: false, modelli: Object.keys(V.MODELLI), solo: null, uscita: USCITA_BASE, fetchFinto: null, attesa: 20, aiuto: false };
  const valore = (i, nome) => {
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Uscita('Manca il valore di ' + nome + '.');
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--stdin') o.stdin = true;
    else if (a === '--aiuto' || a === '-h' || a === '--help') o.aiuto = true;
    else if (a === '--modelli') {
      o.modelli = valore(i, a).split(',').map(s => s.trim()).filter(Boolean); i++;
      const no = o.modelli.filter(m => !V.MODELLI[m]);
      if (!o.modelli.length || no.length) throw new Uscita('Modello sconosciuto: ' + (no.join(', ') || '(vuoto)') + '. Si può scegliere fra: ' + Object.keys(V.MODELLI).join(', ') + '.');
    } else if (a === '--solo') {
      o.solo = Number(valore(i, a)); i++;
      if (!Number.isInteger(o.solo) || o.solo < 1) throw new Uscita('--solo vuole il numero di una frase (1, 2, ...).');
    } else if (a === '--uscita') { o.uscita = path.resolve(valore(i, a)); i++; }
    else if (a === '--fetch-finto') { o.fetchFinto = path.resolve(valore(i, a)); i++; }
    else if (a === '--attesa-limite') {
      o.attesa = Number(valore(i, a)); i++;
      if (!(o.attesa >= 0)) throw new Uscita('--attesa-limite vuole un numero di secondi.');
    } else throw new Uscita('Opzione sconosciuta: ' + a + '. Scrivi --aiuto per l\'elenco.');
  }
  return o;
}

async function leggiStdin() {
  const pezzi = [];
  for await (const p of process.stdin) pezzi.push(p);
  return Buffer.concat(pezzi).toString('utf8').trim();
}

/* ------------------------------------------------------ il rapporto --- */

const dataLunga = d => d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const oraCorta = d => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const codice = x => '`' + JSON.stringify(x).replace(/`/g, '\'') + '`';
const cella = s => String(s).replace(/\|/g, '/').replace(/\s+/g, ' ');
const corta = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;

function rapporto(o, frasi, risultati, inizio) {
  const r = [];
  const fine = new Date();
  r.push('# Prova della voce — risultati', '');
  r.push('- Quando: ' + dataLunga(inizio) + ', dalle ' + oraCorta(inizio) + ' alle ' + oraCorta(fine) + '.');
  r.push('- Giornata finta: mercoledì 16 dicembre 2026 alle 15:10 (`strumenti/prova-voce-giornata.json`).');
  r.push('- Frasi: `strumenti/prova-voce-frasi.json`' + (o.solo ? ', solo la numero ' + o.solo : '') + '.');
  r.push('- Ogni frase: contesto() → capisci() → controlla() di `gw-voce.js`, poi il confronto con l\'atteso.');
  if (o.fetchFinto) r.push('- **Prova con il fetch finto** (' + path.basename(o.fetchFinto) + '): nessuna chiamata vera.');
  r.push('', '## Quante giuste', '', '| Modello | Giuste |', '|---|---|');
  for (const m of o.modelli) {
    const l = risultati[m];
    r.push('| ' + m + ' (`' + V.MODELLI[m] + '`) | ' + l.filter(x => x.ok).length + ' / ' + l.length + ' |');
  }
  r.push('', '## Frase per frase', '', '| n | Frase | ' + o.modelli.join(' | ') + ' |', '|---|---|' + o.modelli.map(() => '---|').join(''));
  for (const f of frasi) {
    r.push('| ' + f.n + ' | ' + cella(corta(f.frase, 90)) + ' | ' + o.modelli.map(m => {
      const x = risultati[m].find(y => y.n === f.n);
      return x.ok ? 'giusta' : '**sbagliata**';
    }).join(' | ') + ' |');
  }
  for (const m of o.modelli) {
    const sbagliate = risultati[m].filter(x => !x.ok);
    r.push('', '## Sbagliate — ' + m + ' (' + sbagliate.length + ')');
    if (!sbagliate.length) { r.push('', 'Nessuna.'); continue; }
    for (const x of sbagliate) {
      const f = frasi.find(y => y.n === x.n);
      r.push('', '### ' + f.n + '. «' + f.frase + '»', '');
      r.push('- Cosa prova: ' + (f.perche || '—'));
      r.push('- Atteso: ' + codice(f.atteso));
      for (const alt of f.oppure || []) r.push('- Va bene anche: ' + codice(alt));
      if (x.errore) r.push('- Arrivato: **errore della chiamata** (' + x.errore + ')');
      else {
        r.push('- Arrivato (passato dai controlli): ' + codice(x.buone));
        if (x.scartate.length) r.push('- Scartato dai controlli: ' + x.scartate.map(s => codice(s.azione) + ' (' + s.motivo + ')').join('; '));
        r.push('- Cosa non va: ' + x.motivi.join('; '));
      }
    }
  }
  r.push('');
  return r.join('\n');
}

/* ------------------------------------------------------- la prova --- */

const dorme = ms => new Promise(ok => setTimeout(ok, ms));

async function prova(o) {
  const giornata = JSON.parse(await readFile(FILE_GIORNATA, 'utf8'));
  const tutte = JSON.parse(await readFile(FILE_FRASI, 'utf8')).frasi;
  const frasi = o.solo ? tutte.filter(f => f.n === o.solo) : tutte;
  if (!frasi.length) throw new Uscita('Non c\'è la frase numero ' + o.solo + ' (sono ' + tutte.length + ').');

  let fetch = globalThis.fetch, chiave = '';
  if (o.fetchFinto) {
    const mod = await import(pathToFileURL(o.fetchFinto).href);
    fetch = mod.default || mod.fetch;
    if (typeof fetch !== 'function') throw new Uscita('Il modulo di --fetch-finto deve esportare una funzione fetch.');
  }
  if (o.stdin) chiave = await leggiStdin();
  if (!chiave && !o.fetchFinto) throw new Uscita('Manca la chiave: lancia con  bw get password "G Work - Anthropic" | node strumenti/prova-voce.mjs --stdin');
  if (typeof fetch !== 'function') throw new Uscita('Questo Node non ha fetch: serve Node 18 o più nuovo.');

  const fonte = fonteDa(giornata);
  const ctx = ctxDa(giornata);
  const risultati = {};
  const inizio = new Date();
  for (const m of o.modelli) {
    risultati[m] = [];
    for (const f of frasi) {
      const domanda = { chiave: chiave || 'finta', modello: V.MODELLI[m], contesto: V.contesto(fonte, f.frase, f.ambito), frase: f.frase, fetch };
      let r = await V.capisci(domanda);
      if (!r.ok && r.errore === 'limite') {
        console.log('  ' + m + ' frase ' + f.n + ': troppe richieste (429), aspetto ' + o.attesa + ' secondi e riprovo una volta.');
        await dorme(o.attesa * 1000);
        r = await V.capisci(domanda);
      }
      if (!r.ok && r.errore === 'chiave') throw new Uscita('Anthropic rifiuta la chiave (401/403). Controlla la voce «G Work - Anthropic» in Bitwarden.');
      let esito;
      if (!r.ok) esito = { n: f.n, ok: false, errore: r.errore };
      else {
        const c = V.controlla(r.azioni, ctxFrase(ctx, f));
        const v = valuta(f, c.buone, giornata.oggi);
        esito = { n: f.n, ok: v.ok, motivi: v.motivi, buone: c.buone, scartate: c.scartate };
      }
      risultati[m].push(esito);
      console.log('  ' + m + ' ' + String(f.n).padStart(2) + '/' + tutte.length + ' ' + (esito.ok ? 'giusta' : 'SBAGLIATA') + '  ' + corta(f.frase, 60));
    }
  }
  const testo = rapporto(o, frasi, risultati, inizio);
  await mkdir(path.dirname(o.uscita), { recursive: true });
  await writeFile(o.uscita, testo, 'utf8');
  console.log('');
  for (const m of o.modelli) console.log(m + ': ' + risultati[m].filter(x => x.ok).length + ' / ' + risultati[m].length + ' giuste');
  console.log('Rapporto: ' + o.uscita);
}

async function principale() {
  try {
    const o = leggiOpzioni(process.argv.slice(2));
    if (o.aiuto) {
      const testo = await readFile(fileURLToPath(import.meta.url), 'utf8');
      console.log(testo.slice(testo.indexOf('/*') + 2, testo.indexOf('*/')).replace(/^\n/, ''));
      return;
    }
    await prova(o);
  } catch (e) {
    console.error(e instanceof Uscita ? e.message : 'Errore: ' + (e && e.message || e));
    process.exitCode = 1;
  }
}

/* Lanciato da riga di comando: parte. Importato (dalle prove): no. */
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) principale();
