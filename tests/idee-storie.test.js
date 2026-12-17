// Le prove di Idee, Storie e Storico (Rilascio B, passi B2-B4). Uso: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const C = require('../gw-cifra.js');
const F = require('../gw-file.js');
const I = require('../gw-idee.js');
const S = require('../gw-storie.js');
const ST = require('../gw-storico.js');
const R = require('../gw-registro.js');

test('idee: crea, aggiungi senza perdere l\'originale, cerca senza accenti nel titolo e nel testo', () => {
  const d = new Date(2026, 11, 16, 15, 10);
  const a = I.crea({ titolo: 'Sito personale', testo_ordinato: 'Voglio un sito mio.', progetto: 'Sito', tag: ['web', '#Web', 'brand'], punti: ['Comprare il dominio'] }, 'voglio un sito mio eh', d);
  assert.ok(a.id.startsWith('2026-12-16-'));
  assert.ok(!('tag' in a) && !('progetto' in a), 'progetto e tag non si creano piu\'');
  assert.equal(a.punti[0].testo, 'Comprare il dominio');
  const b = I.aggiungi(a, { aggiunta_ordinata: 'Con una pagina per la città.', punti: ['Scrivere la pagina'] }, 'con una pagina per la citta', d);
  assert.match(b.testo_originale, /voglio un sito mio eh\n\ncon una pagina/);
  assert.equal(b.punti.length, 2);
  const c = I.crea({ titolo: 'Libro', testo_ordinato: 'Un libro sulla città', progetto: 'Scrittura', tag: ['brand'] }, '', d);
  const m = {}; m[b.id] = b; m[c.id] = c; m.x = { id: 'x', tolto: true, agg: '' };
  const l = I.vive(m);
  assert.equal(l.length, 2);
  assert.equal(I.cerca(l, 'CITTA').length, 2);
  assert.equal(I.cerca(l, '').length, 2);
  assert.equal(I.cerca(l, 'libro').length, 1);
  assert.equal(I.cerca(l, 'Scrittura').length, 0, 'il progetto non si cerca piu\'');
  assert.equal(typeof I.filtri, 'undefined');
  const vecchia = Object.assign({}, b, { progetto: 'Sito', tag: ['web'] });
  const md = I.perClaude([vecchia]);
  assert.match(md, /## Sito personale[\s\S]*- Scrivere la pagina/);
  assert.ok(!/progetto|tag:/.test(md), '«Copia per Claude» non stampa progetto e tag');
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

test('storico: la ricerca guarda punti, nota del workout, testo e cose fatte; il nome della settimana', () => {
  const rapporti = {
    '2026-12-14': [{ id: 'r1', testo: 'fatti 40 outreach e il Loom', fatto: [{ nome: 'Outreach', q: 40 }, { nome: 'Loom', q: 1 }] }],
    '2026-12-16': [{ id: 'r2', testo: 'follow up', fatto: [{ nome: 'Outreach', q: 100 }, { nome: 'Loom', q: 8 }] },
                   { id: 'r4', testo: 'frase grezza', punti: ['Microaudit per il dentista', 'Fattura fatta'], fatto: [] },
                   { id: 'r5', testo: 'ho fatto la scheda ma', fatto: [], workout: { scheda: 'Gambe', seguita: false, nota: 'Squat: solo 3 serie. Affondi saltati', esercizi: [] } }],
    '2026-12-22': [{ id: 'r3', testo: 'altra settimana', fatto: [{ nome: 'Outreach', q: 5 }] }]
  };
  const h = ST.cerca(rapporti, 'OUTREACH');
  assert.deepEqual(h.map(x => x.k), ['2026-12-22', '2026-12-16', '2026-12-14']);
  assert.deepEqual(h[2].pezzi.filter(p => p.si).map(p => p.t), ['outreach']);
  /* nei punti */
  const p = ST.cerca(rapporti, 'microaudit');
  assert.equal(p.length, 1);
  assert.equal(p[0].r.id, 'r4');
  assert.equal(p[0].dove, 'punto');
  assert.deepEqual(p[0].pezzi.filter(x => x.si).map(x => x.t), ['Microaudit']);
  /* nella nota del workout (qui e' anche un punto: la nota divisa a frasi) */
  const w = ST.cerca(rapporti, 'affondi');
  assert.equal(w.length, 1);
  assert.equal(w[0].r.id, 'r5');
  assert.equal(w[0].pezzi.map(x => x.t).join(''), 'Affondi saltati');
  /* la data di partenza */
  assert.deepEqual(ST.cerca(rapporti, 'outreach', '2026-12-20').map(x => x.k), ['2026-12-22']);
  assert.equal(ST.cerca(rapporti, '  ').length, 0);
  /* il nome della settimana, senza la parola «Settimana» */
  assert.equal(ST.titolo('2026-12-17'), '14–20 dic');
  assert.equal(ST.titolo('2026-12-14'), '14–20 dic');
  assert.equal(ST.titolo('2026-12-02'), '30 nov–6 dic');
  assert.equal(ST.giornoBreve('2026-12-16'), 'mer 16 dic');
  assert.equal(typeof ST.settimana, 'undefined');
  assert.equal(typeof ST.riga, 'undefined');
});

test('rapporto: i punti da una fonte sola (GWRegistro.puntiDi), al massimo 5', () => {
  /* 1. i punti scritti dal modello, puliti */
  assert.deepEqual(R.puntiDi({ punti: [' 2 follow up fatti ', '', '40 outreach'], testo: 'frase grezza' }), ['2 follow up fatti', '40 outreach']);
  /* 1b. senza punti: il testo diviso a frasi, senza il punto in fondo */
  assert.deepEqual(R.puntiDi({ testo: 'Fatti 40 outreach. Poi il Loom; niente altro.\nFine.' }), ['Fatti 40 outreach', 'Poi il Loom', 'niente altro', 'Fine']);
  /* 2. workout con la scheda seguita: «Scheda seguita» in testa, una volta sola */
  assert.deepEqual(R.puntiDi({ testo: 'ho seguito la scheda', workout: { seguita: true, nota: '' } }), ['Scheda seguita']);
  assert.deepEqual(R.puntiDi({ workout: { seguita: true, nota: 'Gambe pesanti.' } }), ['Scheda seguita', 'Gambe pesanti']);
  assert.deepEqual(R.puntiDi({ punti: ['Scheda seguita tutta'], workout: { seguita: true } }), ['Scheda seguita tutta']);
  /* 3. workout con la scheda non seguita: quello che e' cambiato, o «Scheda non seguita» */
  assert.deepEqual(R.puntiDi({ testo: 'x', workout: { seguita: false, nota: 'Squat: solo 3 serie.' } }), ['Squat: solo 3 serie']);
  assert.deepEqual(R.puntiDi({ testo: 'x', workout: { seguita: false, nota: '' } }), ['Scheda non seguita']);
  /* la nota scritta senza chiavi (seguita non si sa) */
  assert.deepEqual(R.puntiDi({ testo: 'gambe pesanti oggi', workout: { seguita: null, nota: 'gambe pesanti oggi' } }), ['gambe pesanti oggi']);
  /* 4. al massimo 5 */
  assert.equal(R.puntiDi({ punti: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }).length, 5);
  assert.deepEqual(R.puntiDi({ punti: ['a', 'b', 'c', 'd', 'e'], workout: { seguita: true } }), ['Scheda seguita', 'a', 'b', 'c', 'd']);
  /* 5. senza il modello (il testo diviso a frasi) niente si perde: oltre 5, i primi 4 e il resto nel quinto, unito con « · » */
  assert.deepEqual(R.puntiDi({ testo: 'uno. due. tre. quattro. cinque. sei. sette.' }), ['uno', 'due', 'tre', 'quattro', 'cinque · sei · sette']);
  assert.deepEqual(R.puntiDi({ testo: 'uno\ndue\ntre\nquattro\ncinque' }), ['uno', 'due', 'tre', 'quattro', 'cinque']);
  assert.deepEqual(R.puntiDi({ testo: 'x', workout: { seguita: true, nota: 'a. b. c. d. e.' } }), ['Scheda seguita', 'a', 'b', 'c', 'd · e']);
  assert.deepEqual(R.puntiDi({ testo: 'x', workout: { seguita: null, nota: 'a; b; c; d; e; f' } }), ['a', 'b', 'c', 'd', 'e · f']);
  assert.deepEqual(R.puntiDi(null), []);
  assert.deepEqual(R.puntiDi({}), []);
});

test('storico: la ricerca trova anche nel nome della scheda del workout e nel nome della sessione', () => {
  const rapporti = {
    '2026-12-15': [{ id: 'a', tappe: ['o'], testo: '', punti: ['30 contatti', '3 follow up'], fatto: [] }],
    '2026-12-16': [{ id: 'b', testo: 'ho seguito la scheda', fatto: [], workout: { scheda: 'Gambe', seguita: true, nota: '', esercizi: [] } }]
  };
  /* «gambe» non sta in nessun punto: si trova nel nome della scheda */
  const g = ST.cerca(rapporti, 'gambe');
  assert.equal(g.length, 1);
  assert.equal(g[0].r.id, 'b');
  assert.equal(g[0].dove, 'scheda');
  assert.deepEqual(g[0].nome.filter(p => p.si).map(p => p.t), ['Gambe']);
  assert.deepEqual(g[0].pezzi, [{ t: 'Scheda seguita', si: false }], 'sotto si legge il primo punto, senza segni');
  /* il nome della sessione lo da' l'app (nomeRapporto) */
  const nomeDi = (r, k) => (r.tappe || []).indexOf('o') >= 0 ? 'Outreach / Loom' : '';
  assert.equal(ST.cerca(rapporti, 'outreach').length, 0, 'senza il nome non si trova');
  const o = ST.cerca(rapporti, 'outreach', null, nomeDi);
  assert.equal(o.length, 1);
  assert.equal(o[0].dove, 'nome');
  assert.equal(o[0].nome.map(p => p.t).join(''), 'Outreach / Loom');
  assert.deepEqual(o[0].pezzi, [{ t: '30 contatti', si: false }]);
  /* trovato in un punto: resta la riga del punto, il nome non serve */
  const c = ST.cerca(rapporti, 'contatti', null, nomeDi);
  assert.equal(c[0].dove, 'punto');
  assert.equal(c[0].nome, undefined);
});

test('storico a settimane intere: la settimana a cavallo di due mesi sta intera in tutte e due le pagine', () => {
  /* lunedi' 30 novembre e martedi' 1 dicembre 2026: stessa settimana, in novembre e in dicembre */
  for (const k of ['2026-11-30', '2026-12-01', '2026-12-06']) {
    assert.ok(ST.inPagina(k, '2026-11'), k + ' in novembre');
    assert.ok(ST.inPagina(k, '2026-12'), k + ' in dicembre');
  }
  assert.ok(ST.inPagina('2026-11-29', '2026-11') && !ST.inPagina('2026-11-29', '2026-12'));
  assert.ok(ST.inPagina('2026-12-07', '2026-12') && !ST.inPagina('2026-12-07', '2026-11'));
  /* da lunedi' 28 dicembre a domenica 3 gennaio: il mese di oggi ha sempre la settimana di adesso
     (prima il 28 dicembre stava solo in «Gennaio 2027») */
  for (const k of ['2026-12-28', '2026-12-31', '2027-01-01', '2027-01-03']) {
    assert.ok(ST.inPagina(k, '2026-12'), k + ' in dicembre');
    assert.ok(ST.inPagina(k, '2027-01'), k + ' in gennaio');
  }
  assert.ok(!ST.inPagina('2026-12-27', '2027-01') && !ST.inPagina('2027-01-04', '2026-12'));
  /* una settimana tutta dentro un mese sta solo li' */
  assert.ok(ST.inPagina('2026-12-16', '2026-12') && !ST.inPagina('2026-12-16', '2026-11') && !ST.inPagina('2026-12-16', '2027-01'));
  /* i mesi da leggere: il mese prima se il giorno 1 non e' lunedi', il mese dopo se l'ultimo non e' domenica */
  assert.deepEqual(ST.mesiPagina('2026-12'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(ST.mesiPagina('2027-01'), ['2026-12', '2027-01'], 'il 31 gennaio 2027 e\' domenica');
  assert.deepEqual(ST.mesiPagina('2027-02'), ['2027-02'], 'il 1 febbraio 2027 e\' lunedi\', il 28 domenica');
  assert.deepEqual(ST.mesiPagina('2026-11'), ['2026-10', '2026-11', '2026-12']);
});
