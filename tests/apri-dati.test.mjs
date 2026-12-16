// Le prove di strumenti/apri-dati.mjs. Uso: node --test tests/apri-dati.test.mjs
// Un GitHub finto in locale con file cifrati veri (cifrati con gw-cifra.js),
// poi lo script lanciato come processo figlio.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const C = require('../gw-cifra.js');

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(QUI, '..', 'strumenti', 'apri-dati.mjs');
const CHIAVE = 'prova-123';

/* I dati in chiaro di partenza. "ideas/chiaro.json" resta in chiaro sul server. */
const ORIGINALI = {
  'tasks.json': { tasks: [{ id: 1, testo: 'Comprare il pane', fatto: false }] },
  'overrides/2026-12-16.json': { giorno: '2026-12-16', note: 'perché sì' },
  'logs/2026-12.json': { mese: '2026-12', voci: [{ ora: '08:00', cosa: 'corsa àèìòù' }] },
  'ideas/idee.json': { idee: ['una', 'due'] },
  'ideas/chiaro.json': { gia: 'in chiaro', n: 3 },
  'stories/index.json': { storie: ['s1'] },
  'stories/s1.json': { titolo: 'Prima storia', testo: 'C\'era una volta' },
};
const CHIARO = 'ideas/chiaro.json';
const SCARTATI = {
  'backup/tasks.json': { vecchio: true },
  'logs/sotto/x.json': { troppo: 'in fondo' },
  'README.md': '# niente',
};

let server, base;
const sulServer = {};   // path → testo servito

test.before(async () => {
  for (const [p, v] of Object.entries(ORIGINALI)) {
    const testo = JSON.stringify(v);
    sulServer[p] = p === CHIARO ? testo : await C.cifra(testo, CHIAVE);
  }
  for (const [p, v] of Object.entries(SCARTATI)) {
    sulServer[p] = typeof v === 'string' ? v : await C.cifra(JSON.stringify(v), CHIAVE);
  }
  const tree = [
    { path: 'backup', type: 'tree' }, { path: 'logs', type: 'tree' },
    ...Object.keys(sulServer).map(p => ({ path: p, type: 'blob' })),
  ];
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/git/trees/task' && url.searchParams.get('recursive') === '1') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ sha: 'finto', tree, truncated: false }));
    }
    const pre = '/raw/task/';
    if (url.pathname.startsWith(pre)) {
      const p = decodeURIComponent(url.pathname.slice(pre.length));
      if (p.startsWith('backup/')) { res.writeHead(500); return res.end('backup non si chiede'); }
      if (sulServer[p] !== undefined) { res.writeHead(200); return res.end(sulServer[p]); }
    }
    res.writeHead(404); res.end('no');
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + server.address().port;
});

test.after(() => new Promise(ok => server.close(ok)));

/* Lancia lo script; stdin riceve il testo dato (o niente). */
function lancia(args, ingresso) {
  return new Promise((ok, no) => {
    const figlio = spawn(process.execPath, [SCRIPT, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    figlio.stdout.on('data', d => { out += d; });
    figlio.stderr.on('data', d => { err += d; });
    figlio.on('error', no);
    figlio.on('close', codice => ok({ codice, out, err }));
    figlio.stdin.end(ingresso === undefined ? '' : ingresso);
  });
}

const cartellaProva = async () => {
  const t = await mkdtemp(path.join(os.tmpdir(), 'gw-apri-'));
  return { radice: t, cartella: path.join(t, 'Dati in chiaro') };
};

test('--stdin: i file in chiaro nella cartella, identici, e aggiornato.txt', async () => {
  const { radice, cartella } = await cartellaProva();
  try {
    const r = await lancia(['--stdin', '--base', base, '--cartella', cartella], CHIAVE + '  \r\n');
    assert.equal(r.codice, 0, r.err);
    const n = Object.keys(ORIGINALI).length;
    assert.match(r.err, new RegExp('Aperti ' + n + ' file in ' + cartella.replace(/[\\.]/g, '\\$&')));
    assert.ok(!r.err.includes(CHIAVE) && !r.out.includes(CHIAVE), 'la chiave non si stampa');
    for (const [p, v] of Object.entries(ORIGINALI)) {
      const testo = await readFile(path.join(cartella, ...p.split('/')), 'utf8');
      assert.equal(testo, JSON.stringify(v, null, 2) + '\n', p);
      assert.deepEqual(JSON.parse(testo), v, p);
    }
    const agg = await readFile(path.join(cartella, 'aggiornato.txt'), 'utf8');
    assert.match(agg, /^Aggiornato: .+\d{4}.+\d{2}:\d{2}/);
    assert.match(agg, new RegExp('File aperti: ' + n));
  } finally { await rm(radice, { recursive: true, force: true }); }
});

test('--stdout: stampa il testo e non crea la cartella', async () => {
  const { radice, cartella } = await cartellaProva();
  try {
    const r = await lancia(['--stdin', '--stdout', '--base', base, '--cartella', cartella], CHIAVE);
    assert.equal(r.codice, 0, r.err);
    for (const [p, v] of Object.entries(ORIGINALI)) {
      assert.ok(r.out.includes('=== ' + p + ' ===\n' + JSON.stringify(v, null, 2) + '\n'), p);
    }
    assert.ok(!r.out.includes('"enc"'), 'niente resta cifrato');
    assert.equal(existsSync(cartella), false);
  } finally { await rm(radice, { recursive: true, force: true }); }
});

test('chiave sbagliata: codice 2, messaggio, nessun file scritto', async () => {
  const { radice, cartella } = await cartellaProva();
  try {
    const r = await lancia(['--stdin', '--base', base, '--cartella', cartella], 'chiave-sbagliata');
    assert.equal(r.codice, 2);
    assert.match(r.err, /La chiave non apre i file/);
    assert.equal(existsSync(cartella), false);
    assert.equal(r.out, '');
  } finally { await rm(radice, { recursive: true, force: true }); }
});

test('backup/ e i file fuori lista non si prendono', async () => {
  const { radice, cartella } = await cartellaProva();
  try {
    const r = await lancia(['--stdin', '--base', base, '--cartella', cartella], CHIAVE);
    assert.equal(r.codice, 0, r.err);
    assert.equal(existsSync(path.join(cartella, 'backup')), false);
    assert.equal(existsSync(path.join(cartella, 'logs', 'sotto')), false);
    assert.equal(existsSync(path.join(cartella, 'README.md')), false);
    const s = await lancia(['--stdin', '--stdout', '--base', base], CHIAVE);
    assert.ok(!s.out.includes('backup/'));
  } finally { await rm(radice, { recursive: true, force: true }); }
});

test('un file gia\' in chiaro passa com\'e\'', async () => {
  const r = await lancia(['--stdin', '--stdout', '--base', base], CHIAVE);
  assert.equal(r.codice, 0, r.err);
  assert.ok(!sulServer[CHIARO].includes('"enc"'));
  assert.ok(r.out.includes('=== ' + CHIARO + ' ===\n' + JSON.stringify(ORIGINALI[CHIARO], null, 2) + '\n'));
});

test('senza --stdin e senza terminale: esce con un messaggio chiaro', async () => {
  const r = await lancia(['--base', base], CHIAVE);
  assert.equal(r.codice, 1);
  assert.match(r.err, /Manca la chiave.*--stdin/s);
  assert.equal(r.out, '');
});

test('chiave vuota da stdin: esce con codice 1', async () => {
  const r = await lancia(['--stdin', '--stdout', '--base', base], ' \n');
  assert.equal(r.codice, 1);
  assert.match(r.err, /vuota/);
});
