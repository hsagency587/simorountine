// Le prove dei moduli dei dati (Rilascio A, passo A1). Uso: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const C = require('../gw-cifra.js');
const U = require('../gw-unisci.js');
const Q = require('../gw-quantita.js');
const D = require('../gw-date.js');
const R = require('../gw-registro.js');
const F = require('../gw-file.js');

/* ------------------------------------------------ un GitHub finto ------- */
function finto(opt) {
  opt = opt || {};
  const file = {};            // path → { sha, content(b64) }
  const log = [];
  let n = 0;
  const api = 'https://finto/contents/';
  const risposta = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  async function fetch(url, o) {
    if (opt.offline && opt.offline()) throw new Error('offline');
    const path = url.slice(api.length).split('?')[0];
    const metodo = (o && o.method) || 'GET';
    log.push(metodo + ' ' + path);
    if (metodo === 'GET') {
      const f = file[path];
      return f ? risposta(200, { sha: f.sha, content: f.content }) : risposta(404, {});
    }
    const p = JSON.parse(o.body);
    const f = file[path];
    if (f && p.sha !== f.sha) return risposta(409, {});
    if (!f && p.sha) return risposta(422, {});
    const sha = 's' + (++n);
    file[path] = { sha, content: p.content };
    return risposta(201, { content: { sha } });
  }
  return { api, fetch, file, log, leggi: path => JSON.parse(Buffer.from(file[path].content, 'base64').toString('utf8')) };
}

function deposito() { const m = {}; return { prendi: k => m[k], metti: (k, v) => { if (v === undefined) delete m[k]; else m[k] = v; }, chiavi: () => Object.keys(m) }; }

/* i dati del registro, come in app.js */
const vuoti = () => ({ checks: {}, records: {}, diario: {}, archivio: {}, mancate: {}, rapporti: {}, agg: {} });

function mensile(gh, s, prefisso, radice) {
  F.configura({ api: gh.api, fetch: gh.fetch, chiave: () => '' });
  return new F.Mensile({
    prefisso, radice, deposito: deposito(),
    locale: m => R.mese(s, m),
    applica: (k, g) => R.applica(s, k, g)
  });
}

/* ------------------------------------------------------------ cifra ----- */
test('cifra e decifra: andata e ritorno, e la chiave sbagliata lancia', async () => {
  const t = JSON.stringify({ a: 'àèì perché', n: 1 });
  const p = await C.cifra(t, 'parola');
  assert.equal(JSON.parse(p).enc, 1);
  assert.equal(await C.decifra(p, 'parola'), t);
  await assert.rejects(() => C.decifra(p, 'altra'));
  assert.equal(await C.cifra(t, ''), t);
  assert.equal(await C.decifra(t, ''), t);
});

/* ------------------------------------------------------------ unione ---- */
test('unione di due copie: vince agg piu recente, i tolti restano 30 giorni', () => {
  const ora = Date.parse('2026-12-16T12:00:00Z');
  const L = { tasks: [{ id: 'a', nome: 'A tel', agg: '2026-12-16T10:00:00Z' }, { id: 'b', nome: 'B', agg: '2026-12-16T09:00:00Z' }],
              tolti: [{ id: 'c', tolto: true, agg: '2026-12-16T11:00:00Z' }],
              agg: { routine: '2026-12-16T08:00:00Z', dieta: '2026-12-16T11:00:00Z' },
              routine: 'tel', dieta: 'tel' };
  const Rm = { tasks: [{ id: 'a', nome: 'A pc', agg: '2026-12-16T09:00:00Z' }, { id: 'c', nome: 'C', agg: '2026-12-15T09:00:00Z' },
                       { id: 'd', nome: 'D pc', agg: '2026-12-16T11:30:00Z' }],
               tolti: [{ id: 'vecchio', tolto: true, agg: '2026-10-01T00:00:00Z' }],
               agg: { routine: '2026-12-16T09:00:00Z', dieta: '2026-12-15T00:00:00Z' },
               routine: 'pc', dieta: 'pc' };
  const u = U.unisciTasks(L, Rm, ora);
  assert.deepEqual(u.tasks.map(x => x.nome), ['A tel', 'B', 'D pc']);
  assert.deepEqual(u.tolti.map(x => x.id), ['c']);          // la cancellazione non torna indietro; il vecchio sparisce
  assert.equal(u.routine, 'pc');                              // sezione piu' nuova fuori
  assert.equal(u.dieta, 'tel');
});

test('unione dei giorni: vince il giorno con agg piu recente', () => {
  const u = U.unisciGiorni({ '2026-12-16': { agg: '2026-12-16T10:00:00Z', x: 1 }, '2026-12-15': { agg: '2026-12-15T10:00:00Z', x: 1 } },
                           { '2026-12-16': { agg: '2026-12-16T09:00:00Z', x: 2 }, '2026-12-15': { agg: '2026-12-15T11:00:00Z', x: 2 },
                             '2026-12-14': { agg: '2026-12-14T11:00:00Z', x: 2 } });
  assert.equal(u['2026-12-16'].x, 1);
  assert.equal(u['2026-12-15'].x, 2);
  assert.equal(u['2026-12-14'].x, 2);
});

/* -------------------------------------------------------- conflitto ----- */
test('conflitto 409: si rilegge, si unisce, si riprova; niente si perde', async () => {
  const gh = finto();
  const tel = vuoti(), pc = vuoti();
  const mt = mensile(gh, tel, 'logs/', 'giorni');
  // il PC scrive per primo il 15
  pc.checks['2026-12-15'] = { a: 1 }; pc.agg['2026-12-15'] = '2026-12-15T20:00:00Z';
  const mp = mensile(gh, pc, 'logs/', 'giorni');
  mp.segna('2026-12-15'); await mp.salva();
  // il telefono aveva letto prima (sha vecchia: file assente) e scrive il 16
  mt.letto['2026-12'] = true; mt.sha['2026-12'] = null;
  tel.checks['2026-12-16'] = { b: 1 }; tel.agg['2026-12-16'] = '2026-12-16T20:00:00Z';
  mt.segna('2026-12-16');
  F.configura({ api: gh.api, fetch: gh.fetch });
  await mt.salva();
  assert.equal(mt.inCoda(), 0);
  const f = gh.leggi('logs/2026-12.json');
  assert.deepEqual(Object.keys(f.giorni).sort(), ['2026-12-15', '2026-12-16']);
  assert.deepEqual(tel.checks['2026-12-15'], { a: 1 });     // il giorno del PC e' entrato nel telefono
});

/* ------------------------------------------------------- senza rete ----- */
test('senza rete: resta in coda, poi parte quando la rete torna', async () => {
  let giu = true;
  const gh = finto({ offline: () => giu });
  const s = vuoti();
  const m = mensile(gh, s, 'logs/', 'giorni');
  s.diario['2026-12-16'] = { voto: 7.5, commento: 'ok' }; s.agg['2026-12-16'] = '2026-12-16T21:00:00Z';
  m.segna('2026-12-16');
  await m.salva();
  assert.equal(m.inCoda(), 1);
  assert.equal(m.giri(), 1);
  giu = false;
  await m.salva();
  assert.equal(m.inCoda(), 0);
  assert.equal(gh.leggi('logs/2026-12.json').giorni['2026-12-16'].voto, 7.5);
});

/* ----------------------------------------------- 1 del mese, mesi ------- */
test('cambio al 1 del mese: va nel file del mese di quel giorno; all avvio si legge anche il mese dopo', async () => {
  assert.deepEqual(D.mesiAvvio('2026-12-31'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(D.mesiAvvio('2026-12-16'), ['2026-11', '2026-12']);
  const gh = finto();
  const s = vuoti();
  const m = mensile(gh, s, 'overrides/', 'date');
  const ov = { '2027-01-01': { agg: '2026-12-31T22:00:00Z', sess: { x: { via: true } } } };
  m.opt.locale = mm => Object.fromEntries(Object.entries(ov).filter(([k]) => k.slice(0, 7) === mm));
  m.segna('2027-01-01');
  await m.salva();
  assert.ok(gh.file['overrides/2027-01.json']);
  assert.ok(!gh.file['overrides/2026-12.json']);
});

/* ------------------------------------------------------- quantita ------- */
test('lettura del numero di una task', () => {
  const eq = (t, nome, q) => assert.deepEqual(Q.leggi(t), { nome, q }, t);
  eq('20 outreach', 'Outreach', 20);
  eq('2 Loom', 'Loom', 2);
  eq('20.000 outreach', 'Outreach', 20000);
  eq('outreach x20', 'Outreach', 20);
  eq('outreach ×20', 'Outreach', 20);
  eq('10:00 chiamata', '10:00 chiamata', null);
  eq('10.30 chiamata', '10.30 chiamata', null);
  eq('3D render', '3D render', null);
  eq('v2 sito', 'V2 sito', null);
  eq('2026 piano', '2026 piano', null);
  eq('chiama commercialista', 'Chiama commercialista', null);
  eq('0 outreach', '0 outreach', null);
  eq('100000 outreach', '100000 outreach', null);
  assert.deepEqual(Q.leggiFatto('ho fatto 2 follow up e 40 outreach'),
                   [{ nome: 'Follow up', q: 2 }, { nome: 'Outreach', q: 40 }]);
});

/* ------------------------------------------------------ migrazione ------ */
test('migrazione: copia di sicurezza, poi andata e ritorno con gli stessi numeri', () => {
  const mem = {};
  const ls = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
               key: i => Object.keys(mem)[i], get length() { return Object.keys(mem).length; } };
  const s = vuoti();
  s.checks = { '2026-11-30': { sveglia: 1, 't1@3': 1 }, '2026-12-16': { serale: 1 } };
  s.records = { '2026-11-30': { fatte: 2, totale: 9, percentuale: 22, completo: false }, '2026-12-16': { fatte: 1, totale: 9, percentuale: 11, completo: false } };
  s.diario = { '2026-12-16': { voto: 7.5, commento: 'bene' } };
  s.archivio = { '2026-11-30': [{ nome: 'Fattura', rank: 'B', gws: [3] }] };
  s.mancate = { '2026-12-16': [{ nome: 'Loom', rank: 'A', gws: [1] }] };
  for (const k of ['checks', 'records', 'diario']) mem['gwork-' + k + '-v1'] = JSON.stringify(s[k]);
  const prima = R.conta(s);
  const giorni = R.migra(ls, s, '2026-12-16T22:00:00Z');
  assert.deepEqual(giorni, ['2026-11-30', '2026-12-16']);
  assert.ok(JSON.parse(mem['gwork-backup-v55'])['gwork-checks-v1']);
  assert.equal(R.migra(ls, s, 'x'), null);                  // una volta sola
  // ritorno: i file mensili, letti in un telefono vuoto
  const nuovo = vuoti();
  for (const m of R.mesi(s)) { const g = R.mese(s, m); for (const k of Object.keys(g)) R.applica(nuovo, k, JSON.parse(JSON.stringify(g[k]))); }
  assert.deepEqual(R.conta(nuovo), prima);
  assert.deepEqual(nuovo.records, s.records);
  assert.deepEqual(nuovo.diario, s.diario);
});

/* --------------------------------------------- date e dieta di un giorno - */
test('la dieta di una data sola: cambia solo quel giorno', () => {
  const ov = { '2026-12-17': { dieta: { cena: 'Salmone e patate' } } };
  assert.deepEqual(D.pastoDel(ov['2026-12-17'], 'cena', 'Pollo'), { testo: 'Salmone e patate', soloOggi: true });
  assert.deepEqual(D.pastoDel(ov['2026-12-18'], 'cena', 'Pollo'), { testo: 'Pollo', soloOggi: false });
  assert.deepEqual(D.pastoDel({ dieta: { cena: '' } }, 'cena', 'Pollo'), { testo: 'Pollo', soloOggi: false });
});

test('finestre: programma fino a +60, spunte da ieri a +7', () => {
  const oggi = '2026-12-16';
  assert.ok(D.inProgramma(D.sposta(oggi, 60), oggi));
  assert.ok(!D.inProgramma(D.sposta(oggi, 61), oggi));
  assert.ok(D.inProgramma(D.sposta(oggi, -1), oggi));
  assert.ok(!D.inProgramma(D.sposta(oggi, -2), oggi));
  assert.ok(D.inSpunte(D.sposta(oggi, 7), oggi));
  assert.ok(!D.inSpunte(D.sposta(oggi, 8), oggi));
  assert.equal(D.finestra(oggi, 7).length, 9);
});

test('una cosa a +45 giorni, nel mese dopo: prima si legge quel file, poi si scrive', async () => {
  const gh = finto();
  // sul PC c'era gia' un cambio a gennaio
  gh.file['overrides/2027-01.json'] = { sha: 'x1', content: Buffer.from(JSON.stringify({ v: 1, date: { '2027-01-05': { agg: '2026-12-01T00:00:00Z', nota: 'pc' } } })).toString('base64') };
  const ov = {};
  const m = mensile(gh, null, 'overrides/', 'date');
  m.opt.locale = mm => Object.fromEntries(Object.entries(ov).filter(([k]) => k.slice(0, 7) === mm));
  m.opt.applica = (k, g) => { ov[k] = g; };
  const k = D.sposta('2026-12-16', 45);
  assert.equal(k, '2027-01-30');
  ov[k] = { agg: '2026-12-16T10:00:00Z', sess: { s1: { via: true } } };
  m.segna(k);
  await m.salva();
  const get = gh.log.indexOf('GET overrides/2027-01.json'), put = gh.log.indexOf('PUT overrides/2027-01.json');
  assert.ok(get >= 0 && put > get);
  const f = gh.leggi('overrides/2027-01.json');
  assert.equal(f.date['2027-01-05'].nota, 'pc');            // il cambio del PC non si perde
  assert.ok(f.date[k]);
});

test('i cambi di una data sulla settimana: via, cambiata, nuova', () => {
  const w = { cats: [], sess: [
    { id: 'a', day: 3, da: 480, a: 690, t: 'Outreach / Loom', g: 0 },
    { id: 'b', day: 3, da: 840, a: 960, t: 'Client Work', g: 1 },
    { id: 'c', day: 4, da: 840, a: 960, t: 'Giovedi', g: 0 }] };
  const out = D.applicaCambi(w, { sess: { a: { via: true }, b: { t: 'Incontro col cliente' }, c: { via: true },
                                          n: { nuova: true, t: 'Dentista', da: 720, a: 780 } } }, 3);
  assert.deepEqual(out.sess.map(s => s.t), ['Client Work'.replace('Client Work', 'Incontro col cliente'), 'Giovedi', 'Dentista']);
  assert.equal(out.saltate[0].id, 'a');
  assert.equal(out.sess[2].g, 0);                           // il numero libero lasciato da "a"? no: a e' saltata, 0 e' libero
  assert.equal(w.sess.length, 3);                           // la settimana vera non si tocca
  assert.equal(D.applicaCambi(w, null, 3), w);
});

test('le chiavi dei giorni sono locali, non UTC', () => {
  const d = new Date(2026, 11, 17, 0, 30);                  // 00:30 del 17 in ora locale
  assert.equal(D.chiave(d), '2026-12-17');
});
