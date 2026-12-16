// Le prove di strumenti/prova-voce.mjs. Uso: node --test tests/prova-voce.test.mjs
// Nessuna chiamata vera: lo script si lancia con un fetch finto, scritto in una
// cartella temporanea, che risponde con le azioni attese (o con una sbagliata).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fonteDa, ctxDa, ctxFrase, valuta, FILE_GIORNATA, FILE_FRASI } from '../strumenti/prova-voce.mjs';

const require = createRequire(import.meta.url);
const V = require('../gw-voce.js');

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(QUI, '..', 'strumenti', 'prova-voce.mjs');
const CHIAVE = 'chiave-finta-da-non-stampare-7Qx';

const giornata = JSON.parse(await readFile(FILE_GIORNATA, 'utf8'));
const FRASI = JSON.parse(await readFile(FILE_FRASI, 'utf8')).frasi;

/* Il modulo del fetch finto. Risponde con l'atteso di ogni frase, reso una
   risposta vera (le parole con ~ diventano testo, i campi null spariscono, i
   testi liberi obbligatori si riempiono). sbagliata: il numero della frase a
   cui risponde male. limite: la prima chiamata risponde 429. */
function moduloFinto(o) {
  return `
const FRASI = ${JSON.stringify(FRASI)};
const o = ${JSON.stringify(o || {})};
let chiamate = 0;
const LIBERI = { idea: { titolo: 'Titolo', testo_ordinato: 'Testo' }, storia: { titolo: 'Storia', testo: 'Testo' },
  domanda: { testo: 'Quale?' }, aggiorna_idea: { aggiunta_ordinata: 'Aggiunta' }, rapporto: { fatto: [{ nome: 'Lavoro' }] },
  metti_tappa_giorno: { nome: 'Blocco' } };
function vero(x) {
  if (Array.isArray(x)) return x.map(vero);
  if (x && typeof x === 'object') {
    const y = {};
    for (const k of Object.keys(x)) if (x[k] !== null) y[k] = vero(x[k]);
    return y;
  }
  return typeof x === 'string' && x[0] === '~' ? x.slice(1) : x;
}
export default async function fetch(url, init) {
  chiamate++;
  if (o.limite && chiamate === 1) return { ok: false, status: 429, json: async () => ({}) };
  if (init.headers['x-api-key'] !== o.chiave) return { ok: false, status: 401, json: async () => ({}) };
  const corpo = JSON.parse(init.body);
  const testo = corpo.messages[0].content;
  const frase = testo.slice(testo.indexOf('FRASE DETTATA:\\n') + 'FRASE DETTATA:\\n'.length);
  const f = FRASI.find(x => x.frase === frase);
  let azioni = f ? f.atteso.map(a => Object.assign({}, LIBERI[a.tipo] || {}, vero(a))) : [{ tipo: 'domanda', testo: '?' }];
  if (f && f.n === o.sbagliata) azioni = [{ tipo: 'completa_task', task_id: 't101' }, { tipo: 'togli_task', task_id: 'non-esiste' }];
  return { ok: true, status: 200, json: async () => ({ content: [{ type: 'tool_use', name: 'azioni', input: { azioni } }] }) };
}
`;
}

function lancia(args, stdin) {
  return new Promise((ok, ko) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('error', ko);
    p.on('close', code => ok({ code, out, err }));
    p.stdin.end(stdin == null ? '' : stdin);
  });
}

let cartella;
test.before(async () => { cartella = await mkdtemp(path.join(os.tmpdir(), 'gw-prova-voce-')); });
test.after(async () => { await rm(cartella, { recursive: true, force: true }); });

async function finto(nome, o) {
  const f = path.join(cartella, nome);
  await writeFile(f, moduloFinto(Object.assign({ chiave: CHIAVE }, o)));
  return f;
}

test('i file della prova: 42 frasi numerate, ogni tipo di azione c\'è almeno una volta', () => {
  assert.equal(FRASI.length, 42);
  assert.deepEqual(FRASI.map(f => f.n), Array.from({ length: 42 }, (_, i) => i + 1));
  const tipi = new Set(FRASI.flatMap(f => f.atteso.map(a => a.tipo)));
  for (const t of V.TIPI) assert.ok(tipi.has(t), 'manca una frase per ' + t);
  assert.equal(giornata.raccolta.length, 40);
});

test('il contesto della giornata finta: sotto i 3.000 token circa e al massimo 35 task della Raccolta', () => {
  const fonte = fonteDa(giornata);
  for (const f of FRASI) {
    const c = V.contesto(fonte, f.frase);
    const n = JSON.stringify(c).length;
    assert.ok(n < 12000, 'frase ' + f.n + ': ' + n + ' caratteri');
    assert.ok(c.raccolta.length <= 35, 'frase ' + f.n + ': ' + c.raccolta.length + ' task della Raccolta');
    assert.ok(c.raccolta.length >= 30);
  }
  // la task nominata fuori dalle prime 30 (frase 8) entra fra le simili, nelle altre no
  const r40 = x => x.startsWith('r40 ');
  assert.ok(V.contesto(fonte, FRASI[7].frase).raccolta.some(r40));
  assert.ok(!V.contesto(fonte, FRASI[0].frase).raccolta.some(r40));
  // pasti ed esercizi di oggi ci sono sempre; quelli di domani solo se la frase parla di corpo
  const c = V.contesto(fonte, FRASI[0].frase);
  assert.ok(c.giorni[0].pasti.some(p => p.startsWith('cena ')));
  assert.equal(c.giorni[0].workout[0].scheda_id, 'Fascia 1');
  assert.ok(!('pasti' in c.giorni[1]));
  assert.ok('pasti' in V.contesto(fonte, FRASI[28].frase).giorni[1]);
  assert.ok('workout' in V.contesto(fonte, FRASI[24].frase).giorni[1]);
  // l'idea di 10 minuti fa
  assert.ok(c.idee[0].endsWith(' 10 minuti fa'));
});

test('ogni atteso passa i controlli di gw-voce.js (gli id esistono)', () => {
  const ctx = ctxDa(giornata);
  const LIBERI = { idea: { titolo: 'T', testo_ordinato: 'T' }, storia: { testo: 'T' }, domanda: { testo: '?' },
    aggiorna_idea: { aggiunta_ordinata: 'T' }, rapporto: { fatto: [{ nome: 'x' }] }, metti_tappa_giorno: { nome: 'B' } };
  const vero = x => Array.isArray(x) ? x.map(vero) : x && typeof x === 'object'
    ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null).map(([k, v]) => [k, vero(v)]))
    : typeof x === 'string' && x[0] === '~' ? x.slice(1) : x;
  for (const f of FRASI) {
    for (const lista of [f.atteso, ...(f.oppure || [])]) {
      const azioni = lista.map(a => Object.assign({}, LIBERI[a.tipo] || {}, vero(a)));
      const r = V.controlla(azioni, ctxFrase(ctx, f));
      assert.deepEqual(r.scartate, [], 'frase ' + f.n);
      assert.ok(valuta(f, r.buone, giornata.oggi).ok, 'frase ' + f.n);
    }
  }
});

test('il confronto: maiuscole, accenti, ore, ~, null, liste, tipi in più, esatte, oppure', () => {
  const f = { atteso: [{ tipo: 'aggiungi_task', giorno: '2026-12-17', tappa_id: 'outreach', nome: 'Outreach', q: 20, rank: null }] };
  assert.ok(valuta(f, [{ tipo: 'aggiungi_task', giorno: '2026-12-17', tappa_id: 'outreach', nome: 'OUTREACH', q: 20 }], '2026-12-16').ok);
  assert.ok(!valuta(f, [{ tipo: 'aggiungi_task', giorno: '2026-12-17', tappa_id: 'outreach', nome: 'Outreach', q: 40 }]).ok);
  assert.ok(!valuta(f, [{ tipo: 'aggiungi_task', giorno: '2026-12-17', tappa_id: 'outreach', nome: 'Outreach', q: 20, rank: 'A' }]).ok);
  // un'azione di un altro tipo in piu': sbagliata; dello stesso tipo: va
  const giusta = { tipo: 'aggiungi_task', giorno: '2026-12-17', tappa_id: 'outreach', nome: 'Outreach', q: 20 };
  assert.ok(!valuta(f, [giusta, { tipo: 'completa_task', task_id: 't1' }]).ok);
  assert.ok(valuta(f, [giusta, Object.assign({}, giusta, { nome: 'Loom' })]).ok);
  assert.ok(!valuta(Object.assign({ esatte: true }, f), [giusta, Object.assign({}, giusta, { nome: 'Loom' })]).ok);
  // ore e ~
  const m = { atteso: [{ tipo: 'metti_tappa_giorno', da: '9:00', nome: '~incontro' }] };
  assert.ok(valuta(m, [{ tipo: 'metti_tappa_giorno', da: '09:00', nome: 'Incontro col cliente' }]).ok);
  // rapporto: giorno di base oggi, liste di id in qualunque ordine, fatto con elementi in piu'
  const r = { atteso: [{ tipo: 'rapporto', giorno: '2026-12-16', tappe_id: ['outreach', 'asset'], fatto: [{ nome: 'Outreach', q: 20 }] }] };
  assert.ok(valuta(r, [{ tipo: 'rapporto', tappe_id: ['asset', 'outreach'], fatto: [{ nome: 'Loom', q: 0 }, { nome: 'outreach', q: 20 }] }], '2026-12-16').ok);
  assert.ok(!valuta(r, [{ tipo: 'rapporto', tappe_id: ['outreach'], fatto: [{ nome: 'Outreach', q: 20 }] }], '2026-12-16').ok);
  // oppure
  const o = { atteso: [{ tipo: 'togli_tappa_giorno' }, { tipo: 'metti_tappa_giorno' }], oppure: [[{ tipo: 'metti_tappa_giorno', sostituisce_id: 'x' }]] };
  assert.ok(valuta(o, [{ tipo: 'metti_tappa_giorno', sostituisce_id: 'x' }]).ok);
  assert.ok(!valuta(o, [{ tipo: 'metti_tappa_giorno' }]).ok);
});

test('lo script con il fetch finto giusto: 42 su 42 per tutti e due i modelli, la chiave mai scritta', async () => {
  const uscita = path.join(cartella, 'giusto.md');
  const r = await lancia(['--stdin', '--fetch-finto', await finto('giusto.mjs'), '--uscita', uscita], CHIAVE + '\n');
  assert.equal(r.code, 0, r.err);
  const md = await readFile(uscita, 'utf8');
  assert.match(md, /\| sonnet \(`claude-sonnet-5-5`\) \| 42 \/ 42 \|/);
  assert.match(md, /\| haiku \(`claude-haiku-5-5`\) \| 42 \/ 42 \|/);
  assert.match(md, /## Sbagliate — sonnet \(0\)/);
  assert.ok(!md.includes(CHIAVE) && !r.out.includes(CHIAVE) && !r.err.includes(CHIAVE));
});

test('lo script con una risposta sbagliata: la conta e la scrive nel rapporto', async () => {
  const uscita = path.join(cartella, 'sbagliato.md');
  const r = await lancia(['--stdin', '--modelli', 'haiku', '--fetch-finto', await finto('sbagliato.mjs', { sbagliata: 12 }), '--uscita', uscita], CHIAVE);
  assert.equal(r.code, 0, r.err);
  const md = await readFile(uscita, 'utf8');
  assert.match(md, /\| haiku \(`claude-haiku-5-5`\) \| 41 \/ 42 \|/);
  assert.ok(!md.includes('sonnet'));
  assert.match(md, /## Sbagliate — haiku \(1\)/);
  assert.ok(md.includes('### 12. «' + FRASI[11].frase + '»'));
  assert.ok(md.includes('"task_id":"t106"'), 'l\'atteso');
  assert.ok(md.includes('"tipo":"completa_task","task_id":"t101"'), 'quello che e\' arrivato');
  assert.ok(md.includes('non-esiste') && md.includes('task che non c\'e\''), 'lo scartato dai controlli');
  assert.ok(md.includes('in più: completa_task'));
});

test('lo script: 429 → aspetta e riprova una volta; --solo; chiave rifiutata; opzioni sbagliate', async () => {
  const uscita = path.join(cartella, 'limite.md');
  const r = await lancia(['--stdin', '--solo', '28', '--modelli', 'sonnet', '--attesa-limite', '0',
    '--fetch-finto', await finto('limite.mjs', { limite: true }), '--uscita', uscita], CHIAVE);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /429/);
  const md = await readFile(uscita, 'utf8');
  assert.match(md, /\| 1 \/ 1 \|/);
  assert.ok(md.includes('stasera mangio salmone'));

  const no = await lancia(['--stdin', '--solo', '1', '--fetch-finto', await finto('giusto2.mjs'), '--uscita', uscita], 'chiave-sbagliata');
  assert.equal(no.code, 1);
  assert.match(no.err, /rifiuta la chiave/);

  const senza = await lancia(['--uscita', uscita]);
  assert.equal(senza.code, 1);
  assert.match(senza.err, /Manca la chiave/);

  const mod = await lancia(['--stdin', '--modelli', 'opus'], CHIAVE);
  assert.equal(mod.code, 1);
  assert.match(mod.err, /Modello sconosciuto/);

  const fuori = await lancia(['--stdin', '--solo', '43', '--fetch-finto', await finto('giusto3.mjs'), '--uscita', uscita], CHIAVE);
  assert.equal(fuori.code, 1);
  assert.match(fuori.err, /numero 43/);
});
