// Le prove di Idee, Storie e Storico (Rilascio B, passi B2-B4). Uso: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const C = require('../gw-cifra.js');
const F = require('../gw-file.js');
const I = require('../gw-idee.js');
const S = require('../gw-storie.js');
const ST = require('../gw-storico.js');

test('idee: crea, aggiungi senza perdere l\'originale, cerca senza accenti, filtri per uso', () => {
  const d = new Date(2026, 11, 16, 15, 10);
  const a = I.crea({ titolo: 'Sito personale', testo_ordinato: 'Voglio un sito mio.', progetto: 'Sito', tag: ['web', '#Web', 'brand'], punti: ['Comprare il dominio'] }, 'voglio un sito mio eh', d);
  assert.ok(a.id.startsWith('2026-12-16-'));
  assert.deepEqual(a.tag, ['web', 'brand']);
  assert.equal(a.punti[0].testo, 'Comprare il dominio');
  const b = I.aggiungi(a, { aggiunta_ordinata: 'Con una pagina per la città.', punti: ['Scrivere la pagina'] }, 'con una pagina per la citta', d);
  assert.match(b.testo_originale, /voglio un sito mio eh\n\ncon una pagina/);
  assert.equal(b.punti.length, 2);
  const c = I.crea({ titolo: 'Libro', testo_ordinato: 'Un libro sulla città', progetto: 'Scrittura', tag: ['brand'] }, '', d);
  const m = {}; m[b.id] = b; m[c.id] = c; m.x = { id: 'x', tolto: true, agg: '' };
  const l = I.vive(m);
  assert.equal(l.length, 2);
  assert.equal(I.cerca(l, 'CITTA').length, 2);
  assert.equal(I.cerca(l, '', [{ tipo: 'progetto', nome: 'sito' }]).length, 1);
  assert.equal(I.cerca(l, '', [{ tipo: 'tag', nome: 'brand' }, { tipo: 'progetto', nome: 'Scrittura' }]).length, 1);
  const f = I.filtri(l, d);
  assert.equal(f[0].tipo, 'progetto');
  assert.equal(f.find(x => x.tipo === 'tag').nome, 'brand');   // usato 2 volte
  assert.match(I.perClaude([b]), /## Sito personale[\s\S]*- Scrivere la pagina/);
});

test('storie: pagine in fondo con il segno, parole, filtri', () => {
  assert.equal(S.aggiungiPagina('', 'Prima pagina', 1), 'Prima pagina');
  assert.equal(S.aggiungiPagina('Prima pagina\n', 'Seconda', 2), 'Prima pagina\n\n— pag. 2 —\nSeconda');
  assert.equal(S.parole("C'era una volta l'uomo"), 4);
  const voci = [{ id: 'a', titolo: 'Mare', stato: 'bozza', origine: 'foto', agg: '2' },
                { id: 'b', titolo: 'Monte', stato: 'finita', origine: 'dettata', agg: '3' },
                { id: 'c', titolo: 'Via', tolto: true, agg: '4' }];
  const testi = id => ({ a: { testo: 'onde' }, b: { testo: 'neve città' } })[id];
  assert.deepEqual(S.filtra(voci, 'tutte', '', testi).map(v => v.id), ['b', 'a']);
  assert.deepEqual(S.filtra(voci, 'bozze', '', testi).map(v => v.id), ['a']);
  assert.deepEqual(S.filtra(voci, 'dettate', '', testi).map(v => v.id), ['b']);
  assert.deepEqual(S.filtra(voci, 'tutte', 'CITTA', testi).map(v => v.id), ['b']);
});

/* un GitHub finto, come in dati.test.js */
function finto() {
  const file = {}; let n = 0;
  const api = 'https://finto/contents/';
  const risposta = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  async function fetch(url, o) {
    const path = url.slice(api.length).split('?')[0];
    const metodo = (o && o.method) || 'GET';
    if (metodo === 'GET') { const f = file[path]; return f ? risposta(200, { sha: f.sha, content: f.content }) : risposta(404, {}); }
    const p = JSON.parse(o.body);
    const f = file[path];
    if (f && p.sha !== f.sha) return risposta(409, {});
    if (!f && p.sha) return risposta(422, {});
    file[path] = { sha: 's' + (++n), content: p.content };
    return risposta(201, { content: { sha: 's' + n } });
  }
  return { api, fetch, file, leggi: path => JSON.parse(Buffer.from(file[path].content, 'base64').toString('utf8')) };
}

test('storie: salvate cifrate, unite con l\'altra copia, la piu\' recente vince', async () => {
  const g = finto();
  F.configura({ api: g.api, fetch: g.fetch, chiave: () => 'prova', intestazioni: () => ({}) });
  const mk = () => {
    const st = { indice: [], testi: {} };
    const s = new S.Storie({ indice: () => st.indice, metti_indice: l => { st.indice = l; },
      testo: id => st.testi[id] || null, metti_testo: (id, t) => { st.testi[id] = t; } });
    return { st, s };
  };
  const A = mk(), B = mk();
  A.st.indice = [{ id: 's1', titolo: 'Uno', agg: '2026-12-16T10:00:00Z', stato: 'bozza', origine: 'scritta', parole: 1 }];
  A.st.testi.s1 = { titolo: 'Uno', testo: 'ciao', agg: '2026-12-16T10:00:00Z' };
  A.s.segna('s1');
  await A.s.salva();
  assert.equal(A.s.inCoda(), 0);
  assert.equal(JSON.parse(g.file['stories/s1.json'].content ? Buffer.from(g.file['stories/s1.json'].content, 'base64').toString() : '{}').enc, 1);
  B.st.indice = [{ id: 's2', titolo: 'Due', agg: '2026-12-16T11:00:00Z', stato: 'bozza', origine: 'foto', parole: 1 }];
  B.st.testi.s2 = { titolo: 'Due', testo: 'x', agg: '2026-12-16T11:00:00Z' };
  B.s.segna('s2');
  await B.s.salva();
  assert.deepEqual(B.st.indice.map(v => v.id).sort(), ['s1', 's2']);
  await A.s.caricaIndice();
  assert.deepEqual(A.st.indice.map(v => v.id).sort(), ['s1', 's2']);
  await A.s.caricaTesto('s2');
  assert.equal(A.st.testi.s2.testo, 'x');
  const dec = JSON.parse(await C.decifra(C.b64dec(g.file['stories/index.json'].content), 'prova'));
  assert.equal(dec.storie.length, 2);
});

test('storico: ricerca nei rapporti e totali della settimana', () => {
  const rapporti = {
    '2026-12-14': [{ id: 'r1', testo: 'fatti 40 outreach e il Loom', fatto: [{ nome: 'Outreach', q: 40 }, { nome: 'Loom', q: 1 }] }],
    '2026-12-16': [{ id: 'r2', testo: 'follow up', fatto: [{ nome: 'Outreach', q: 100 }, { nome: 'Loom', q: 8 }] }],
    '2026-12-22': [{ id: 'r3', testo: 'altra settimana', fatto: [{ nome: 'Outreach', q: 5 }] }]
  };
  const h = ST.cerca(rapporti, 'OUTREACH');
  assert.deepEqual(h.map(x => x.k), ['2026-12-22', '2026-12-16', '2026-12-14']);
  assert.deepEqual(h[2].pezzi.filter(p => p.si).map(p => p.t), ['outreach']);
  const s = ST.settimana({
    diario: { '2026-12-14': { voto: 7 }, '2026-12-15': { voto: 7.4 }, '2026-12-16': { voto: 9 } },
    records: { '2026-12-14': { fatte: 8, totale: 10 }, '2026-12-15': { fatte: 5, totale: 6 } },
    rapporti: rapporti, chiuso: k => k !== '2026-12-16'
  }, '2026-12-17');
  assert.equal(s.da, '2026-12-14');
  assert.equal(s.a, '2026-12-20');
  assert.equal(s.voto, 7.2);                 // solo i giorni chiusi
  assert.equal(s.percentuale, 81);           // 13/16
  assert.deepEqual(s.numeri, [{ nome: 'Outreach', q: 140 }, { nome: 'Loom', q: 9 }]);
  assert.deepEqual(ST.riga(s), { titolo: 'Settimana 14–20 dic', testo: 'voto 7,2 · 81% · Outreach 140 · Loom 9' });
});
