// Le prove della voce (Rilascio B, passo B1). Uso: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../gw-voce.js');

const OGGI = '2026-12-16';   // mercoledi'

test('giorni nominati: oggi e domani sempre, poi ieri, i giorni della settimana, le date', () => {
  assert.deepEqual(V.giorniNominati('metti una task', OGGI), ['2026-12-16', '2026-12-17']);
  const g = V.giorniNominati('ieri ho fatto, lunedì metti, il 20 gennaio e il 3/1', OGGI);
  assert.ok(g.includes('2026-12-15'));          // ieri
  assert.ok(g.includes('2026-12-21'));          // lunedi' prossimo
  assert.ok(g.includes('2027-01-20'));          // 20 gennaio, anno dopo
  assert.ok(g.includes('2027-01-03'));          // 3/1
  // mercoledi' detto di mercoledi': oggi e fra 7 giorni
  const m = V.giorniNominati('mercoledì', OGGI);
  assert.ok(m.includes('2026-12-16') && m.includes('2026-12-23'));
  // oltre 60 giorni non entra
  assert.ok(!V.giorniNominati('il 30 marzo', OGGI).includes('2027-03-30'));
  assert.ok(V.giorniNominati('fra 45 giorni', OGGI).includes('2027-01-30'));
});

test('Raccolta: con 200 task ne arrivano 30, prima le rimaste indietro e le A; una nominata fuori si trova (E5)', () => {
  const tasks = [];
  for (let i = 0; i < 200; i++) tasks.push({ id: 't' + i, nome: 'Task numero ' + i, rank: i % 3 === 0 ? 'C' : 'B', creata: new Date(2026, 0, 1 + i).toISOString() });
  tasks.push({ id: 'ind', nome: 'Rimasta', rank: 'C', indietro: true, creata: '2025-01-01T00:00:00Z' });
  tasks.push({ id: 'aa', nome: 'Urgente', rank: 'A', creata: '2025-01-01T00:00:00Z' });
  tasks.push({ id: 'pre', nome: 'Preventivo idraulico Rossi', rank: 'C', creata: '2020-01-01T00:00:00Z' });
  const l = V.scegliRaccolta(tasks, 'oggi metti il preventivo idraulico nel blocco power up');
  assert.equal(l[0].id, 'ind');
  assert.equal(l[1].id, 'aa');
  assert.equal(l.slice(0, 30).length, 30);
  assert.ok(!l.slice(0, 30).some(x => x.id === 'pre'));
  assert.ok(l.some(x => x.id === 'pre'), 'la task nominata si aggiunge');
  assert.ok(l.length <= 35);
});

test('contesto: pasti ed esercizi di oggi sempre (E5), altri giorni solo se la frase parla di corpo', () => {
  const fonte = {
    oggi: OGGI, ora: '15:10',
    blocchi: k => [{ id: 's1', nome: 'Outreach / Loom', da: 540, a: 660, task: true }],
    taskDi: () => [], raccolta: () => [], clienti: [], categorie: [], routine: [], idee: [],
    pasti: k => [{ id: 'cena', nome: 'Cena', testo: 'Pollo ' + k }],
    esercizi: k => [{ scheda_id: 'Fascia 1', nome: 'Fascia 1', esercizi: [{ id: 'e0', nome: 'Squat', q: '4x8' }] }]
  };
  const c1 = V.contesto(fonte, 'stasera mangio salmone');
  assert.equal(c1.giorni[0].data, OGGI);
  assert.ok(c1.giorni[0].pasti[0].includes('cena'));
  assert.ok(c1.giorni[0].workout[0].esercizi[0].startsWith('e0'));
  const c2 = V.contesto(fonte, 'domani metti una task nel blocco outreach');
  assert.ok(!('pasti' in c2.giorni[1]));
  const c3 = V.contesto(fonte, 'domani a cena mangio pesce');
  assert.ok('pasti' in c3.giorni[1]);
  assert.ok(JSON.stringify(c1).length < 20000);
});

test('controlli: id che non esistono e giorni fuori finestra si scartano', () => {
  const ctx = {
    oggi: OGGI,
    blocchi: k => k === OGGI ? [{ id: 's1', da: 540, a: 660, task: true }, { id: 'pr', da: 780, a: 840, task: false }] : [],
    task: new Set(['t1']), sess: new Set(['w1']), categorie: new Set(['c1']), clienti: new Set(),
    idee: new Set(), pasti: new Set(['cena']), schede: { 'Fascia 1': new Set(['e0']) }
  };
  const r = V.controlla([
    { tipo: 'aggiungi_task', giorno: OGGI, tappa_id: 's1', nome: 'Loom' },
    { tipo: 'aggiungi_task', giorno: OGGI, tappa_id: 'pr', nome: 'No' },
    { tipo: 'aggiungi_task', giorno: '2027-03-30', tappa_id: 's1', nome: 'Lontana' },
    { tipo: 'aggiungi_task', nome: 'Nella raccolta' },
    { tipo: 'sposta_task', task_id: 'zz', giorno: OGGI, tappa_id: 's1' },
    { tipo: 'metti_tappa_giorno', giorno: OGGI, nome: 'Incontro', sostituisce_id: 's1' },
    { tipo: 'cambia_dieta', pasto_id: 'cena', testo: 'Salmone', giorno: OGGI },
    { tipo: 'cambia_esercizio', scheda_id: 'Fascia 1', esercizio_id: 'e0', con: 'Leg press', giorno: OGGI },
    { tipo: 'cambia_esercizio', scheda_id: 'Fascia 1', esercizio_id: 'e9', con: 'X', giorno: OGGI },
    { tipo: 'rapporto', fatto: [{ nome: 'Outreach', q: 40 }] },
    { tipo: 'inventata' }
  ], ctx);
  assert.deepEqual(r.buone.map(a => a.nome || a.tipo),
    ['Loom', 'Nella raccolta', 'Incontro', 'cambia_dieta', 'cambia_esercizio', 'rapporto']);
  assert.equal(r.scartate.length, 5);
});

test('audio oltre 24 MB: non parte (E6)', () => {
  assert.deepEqual(V.controllaAudio(30 * 1024 * 1024), { ok: false, mb: 30 });
  assert.deepEqual(V.controllaAudio(5 * 1024 * 1024), { ok: true });
});

test('Anthropic: gli header per il browser e lo strumento obbligato; Groq: whisper-large-v3 in italiano', async () => {
  let visto = null;
  const fetch = async (url, o) => {
    visto = { url, o };
    if (url === V.ANTHROPIC_URL) return { ok: true, status: 200, json: async () => ({ content: [{ type: 'tool_use', name: 'azioni', input: { azioni: [{ tipo: 'domanda', testo: 'Quale?' }] } }] }) };
    return { ok: true, status: 200, json: async () => ({ text: ' ciao ' }) };
  };
  const r = await V.capisci({ chiave: 'k', modello: 'm', contesto: {}, frase: 'x', fetch });
  assert.deepEqual(r, { ok: true, azioni: [{ tipo: 'domanda', testo: 'Quale?' }] });
  assert.equal(visto.o.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(visto.o.headers['anthropic-version'], '2023-06-01');
  const corpo = JSON.parse(visto.o.body);
  assert.deepEqual(corpo.tool_choice, { type: 'tool', name: 'azioni' });
  const t = await V.trascrivi({ chiave: 'g', audio: new Blob(['a'], { type: 'audio/webm' }), prompt: 'Outreach / Loom', fetch });
  assert.deepEqual(t, { ok: true, testo: 'ciao' });
  assert.equal(visto.o.body.get('model'), 'whisper-large-v3');
  assert.equal(visto.o.body.get('language'), 'it');
  const ko = await V.capisci({ chiave: 'k', contesto: {}, frase: 'x', fetch: async () => ({ ok: false, status: 401 }) });
  assert.deepEqual(ko, { ok: false, errore: 'chiave' });
  const rete = await V.trascrivi({ chiave: 'g', audio: new Blob(['a']), fetch: async () => { throw new Error('giu'); } });
  assert.deepEqual(rete, { ok: false, errore: 'rete' });
});

/* ---- i microfoni delle sezioni ---- */

const fonteSez = {
  oggi: OGGI, ora: '15:10',
  blocchi: k => [{ id: 'w', nome: 'Workout', da: 420, a: 480, slot: 0 }],
  taskDi: () => [{ id: 't1', nome: 'Loom', tappa_id: 'w' }], raccolta: () => [{ id: 'r1', nome: 'Fattura' }],
  clienti: [], categorie: [{ id: 'c1', nome: 'Lavoro' }], routine: [{ id: 'w', nome: 'Workout' }],
  idee: [{ id: 'i1', titolo: 'Video 60s', minuti_fa: 10 }],
  pasti: k => [{ id: 'cena', nome: 'Cena', testo: 'Pollo' }],
  esercizi: k => [{ scheda_id: 'Fascia 1', nome: 'Fascia 1', esercizi: [{ id: 'e0', nome: 'Squat', q: '4x8' }] }]
};

test('contesto dei microfoni: ognuno riceve solo la sua parte', () => {
  const w = V.contesto(fonteSez, 'fatta tutta', { tipo: 'workout', giorno: '2026-12-15', scheda_id: 'Fascia 1' });
  assert.ok(w.microfono.includes('Workout'));
  assert.deepEqual(w.workout_aperto, { giorno: '2026-12-15', scheda_id: 'Fascia 1' });
  assert.ok(w.giorni.some(g => g.data === '2026-12-15'), 'il giorno del blocco aperto entra');
  assert.ok(w.giorni.every(g => !('task' in g) && !('pasti' in g)));
  assert.ok(!('raccolta' in w) && !('routine' in w));
  const s = V.contesto(fonteSez, 'aggiungi che pioveva', { tipo: 'storie', storia: { id: 's1', titolo: 'Parco', testo: 'Faceva freddo.' } });
  assert.deepEqual(s.aperta, { id: 's1', titolo: 'Parco', testo: 'Faceva freddo.' });
  assert.ok(!('giorni' in s) && !('raccolta' in s));
  const i = V.contesto(fonteSez, 'nuova idea', { tipo: 'idee', idea: null });
  assert.ok(i.idee[0].startsWith('i1'));
  assert.ok(!('aperta' in i));
  const r = V.contesto(fonteSez, 'metti la fattura domani', { tipo: 'raccolta' });
  assert.ok(r.raccolta.length && !('idee' in r) && !('routine' in r));
  const c = V.contesto(fonteSez, 'metti la fattura domani');
  assert.ok(!('microfono' in c) && 'routine' in c, 'il centrale come prima');
});

test('controlli dei microfoni: fuori dalla sezione si scarta; rapporto_workout e aggiorna_storia', () => {
  const ctx = {
    oggi: OGGI,
    blocchi: k => [{ id: 'w', da: 420, a: 480, task: true }],
    task: new Set(['t1']), sess: new Set(['w']), categorie: new Set(), clienti: new Set(),
    idee: new Set(['i1']), pasti: new Set(['cena']), schede: { 'Fascia 1': new Set(['e0']) },
    storie: new Set(['s1'])
  };
  const tutte = [
    { tipo: 'aggiungi_task', nome: 'Fattura' },
    { tipo: 'idea', titolo: 'T', testo_ordinato: 'T' },
    { tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Fascia 1', seguita: true },
    { tipo: 'aggiorna_storia', storia_id: 's1', aggiunta_ordinata: 'Pioveva.' }
  ];
  const tipi = amb => V.controlla(tutte, Object.assign({}, ctx, { ambito: amb })).buone.map(a => a.tipo);
  assert.deepEqual(tipi('raccolta'), ['aggiungi_task']);
  assert.deepEqual(tipi('idee'), ['idea']);
  assert.deepEqual(tipi('workout'), ['rapporto_workout']);
  assert.deepEqual(tipi('storie'), ['aggiorna_storia']);
  assert.equal(tipi(null).length, 4, 'il centrale fa tutto');
  const no = V.controlla([
    { tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Fascia 9', seguita: true },
    { tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Fascia 1', seguita: false },
    { tipo: 'rapporto_workout', giorno: '2027-05-01', scheda_id: 'Fascia 1', seguita: true },
    { tipo: 'aggiorna_storia', storia_id: 'zz', testo: 'X' },
    { tipo: 'aggiorna_storia', storia_id: 's1' }
  ], ctx);
  assert.equal(no.buone.length, 0);
  assert.equal(no.scartate.length, 5);
  assert.ok(V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'Fascia 1', seguita: false, testo: 'solo 3 serie' }], ctx).buone.length === 1);
});

test('rapporto in un blocco senza task: bastano i punti; senza cose fatte e senza punti si scarta', () => {
  const ctx = {
    oggi: OGGI,
    blocchi: k => k === OGGI ? [{ id: 's1', da: 540, a: 660, task: true }, { id: 'mr', da: 405, a: 450, task: false }] : [],
    task: new Set(['t1']), sess: new Set(), categorie: new Set(), clienti: new Set(),
    idee: new Set(), pasti: new Set(), schede: {}
  };
  const r = V.controlla([
    { tipo: 'rapporto', giorno: OGGI, tappe_id: ['mr'], fatto: [], punti: ['Meditazione 10 minuti', 'Niente doccia fredda'] },
    { tipo: 'rapporto', giorno: OGGI, tappe_id: ['mr'], punti: ['Stretching'] },
    { tipo: 'rapporto', giorno: OGGI, tappe_id: ['mr'], fatto: [], punti: ['  ', ''] },
    { tipo: 'rapporto', giorno: OGGI, tappe_id: ['mr'] }
  ], ctx);
  assert.equal(r.buone.length, 2, 'con i punti vale anche senza cose fatte');
  assert.deepEqual(r.buone[1].fatto, [], 'fatto diventa una lista vuota, non manca');
  assert.deepEqual(r.scartate.map(s => s.motivo), ['niente di fatto', 'niente di fatto']);
});

test('rapporto dalla sessione aperta: senza giorno e senza blocco valgono quelli della sessione, non oggi', () => {
  const IERI = '2026-12-15';
  const ctx = {
    oggi: OGGI,
    blocchi: k => k === IERI ? [{ id: 'cw', da: 840, a: 960, task: true }] : [{ id: 's1', da: 540, a: 660, task: true }],
    task: new Set(), sess: new Set(), categorie: new Set(), clienti: new Set(),
    idee: new Set(), pasti: new Set(), schede: {},
    sessione: { giorno: IERI, tappa_id: 'cw' }
  };
  const r = V.controlla([{ tipo: 'rapporto', fatto: [{ nome: 'Preventivo' }] }], ctx);
  assert.equal(r.buone.length, 1);
  assert.equal(r.buone[0].giorno, IERI);
  assert.deepEqual(r.buone[0].tappe_id, ['cw']);
  /* il giorno e il blocco detti dal modello restano */
  const d = V.controlla([{ tipo: 'rapporto', giorno: OGGI, tappe_id: ['s1'], fatto: [{ nome: 'Outreach' }] }], ctx);
  assert.equal(d.buone[0].giorno, OGGI);
  assert.deepEqual(d.buone[0].tappe_id, ['s1']);
  /* il modello mette «oggi» col blocco della sessione di ieri: vale il giorno della sessione */
  const o = V.controlla([{ tipo: 'rapporto', giorno: OGGI, tappe_id: ['cw'], fatto: [{ nome: 'Preventivo' }] }], ctx);
  assert.equal(o.buone.length, 1, 'non si scarta («blocco che non c\'e\'»)');
  assert.equal(o.buone[0].giorno, IERI);
  /* «oggi» senza blocco: giorno e blocco della sessione */
  const v = V.controlla([{ tipo: 'rapporto', giorno: OGGI, fatto: [{ nome: 'Preventivo' }] }], ctx);
  assert.equal(v.buone[0].giorno, IERI);
  assert.deepEqual(v.buone[0].tappe_id, ['cw']);
  /* stesso id di blocco in tutti e due i giorni (la routine di ogni giorno): «oggi» + il blocco della sessione = il giorno della sessione */
  const uguali = Object.assign({}, ctx, { blocchi: () => [{ id: 'cw', da: 840, a: 960, task: true }, { id: 's1', da: 540, a: 660, task: true }] });
  assert.equal(V.controlla([{ tipo: 'rapporto', giorno: OGGI, tappe_id: ['cw'], fatto: [{ nome: 'Preventivo' }] }], uguali).buone[0].giorno, IERI);
  assert.equal(V.controlla([{ tipo: 'rapporto', giorno: OGGI, tappe_id: ['s1'], fatto: [{ nome: 'Outreach' }] }], uguali).buone[0].giorno, OGGI, 'un altro blocco detto resta di oggi');
  assert.match(V.ISTRUZIONI || '', /con rapporto_della_sessione sempre il giorno della sessione/);
  /* senza sessione resta com'era: niente giorno, vale oggi (lo decide l'app) */
  const s = V.controlla([{ tipo: 'rapporto', fatto: [{ nome: 'Outreach' }] }], Object.assign({}, ctx, { sessione: null }));
  assert.equal(s.buone[0].giorno, undefined);
});

test('idea → task dal microfono delle Idee: va sempre nella Raccolta; dal centrale resta il blocco', () => {
  const ctx = {
    oggi: OGGI,
    blocchi: k => [{ id: 's1', da: 540, a: 660, task: true }],
    task: new Set(), sess: new Set(), categorie: new Set(), clienti: new Set(),
    idee: new Set(['i1']), pasti: new Set(), schede: {}
  };
  const az = () => [{ tipo: 'idea_task', idea_id: 'i1', giorno: OGGI, tappa_id: 's1' }];
  const idee = V.controlla(az(), Object.assign({}, ctx, { ambito: 'idee' }));
  assert.equal(idee.buone.length, 1);
  assert.ok(!('giorno' in idee.buone[0]) && !('tappa_id' in idee.buone[0]), 'niente giorno e niente blocco');
  /* anche con un blocco inventato: non si scarta, va nella Raccolta */
  const inv = V.controlla([{ tipo: 'idea_task', idea_id: 'i1', giorno: OGGI, tappa_id: 'zz' }], Object.assign({}, ctx, { ambito: 'idee' }));
  assert.equal(inv.buone.length, 1);
  const centro = V.controlla(az(), ctx);
  assert.equal(centro.buone[0].tappa_id, 's1');
  assert.match(V.DESCR_AMBITO.idee, /la task va nella Raccolta/);
});

test('il modello non crea piu\' progetto e tag; le istruzioni chiedono punti senza ripetizioni', () => {
  const campi = V.STRUMENTO.input_schema.properties.azioni.items.properties;
  assert.ok(!('progetto' in campi) && !('tag' in campi));
  assert.ok('punti' in campi);
  assert.ok(!/progetto se|tag al massimo/.test(V.ISTRUZIONI));
  assert.match(V.ISTRUZIONI, /Niente ripetizioni: una cosa, una riga\./);
  assert.match(V.ISTRUZIONI, /al massimo 4 righe corte/);
  assert.match(V.ISTRUZIONI, /«\(senza task\)»/);
});

test('rapporto del workout dal suo blocco: senza giorno (o con «oggi») vale il giorno del blocco aperto, non oggi', () => {
  const IERI = '2026-12-15';
  const ctx = {
    oggi: OGGI,
    blocchi: k => [],
    task: new Set(), sess: new Set(), categorie: new Set(), clienti: new Set(),
    idee: new Set(), pasti: new Set(), schede: { Gambe: new Set(['e0']) },
    ambito: 'workout', workout: { giorno: IERI, scheda_id: 'Gambe' }
  };
  /* il modello non mette il giorno: quello del blocco */
  const a = V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'Gambe', seguita: true }], ctx);
  assert.equal(a.buone.length, 1);
  assert.equal(a.buone[0].giorno, IERI);
  /* il modello mette «oggi» perche' non e' stato detto un giorno: quello del blocco */
  const b = V.controlla([{ tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Gambe', seguita: true }], ctx);
  assert.equal(b.buone[0].giorno, IERI);
  /* una scheda che non c'e' diventa quella del blocco aperto */
  const c = V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'gambe di ieri', seguita: true }], ctx);
  assert.equal(c.buone.length, 1);
  assert.equal(c.buone[0].scheda_id, 'Gambe');
  /* un dettato rimasto in attesa e ripreso il giorno dopo: il giorno resta quello del blocco */
  const dopo = V.controlla([{ tipo: 'rapporto_workout', giorno: '2026-12-17', scheda_id: 'Gambe', seguita: true }],
    Object.assign({}, ctx, { oggi: '2026-12-17', workout: { giorno: OGGI, scheda_id: 'Gambe' } }));
  assert.equal(dopo.buone[0].giorno, OGGI);
  /* senza un blocco aperto resta com'era */
  const s = V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'Gambe', seguita: true }], Object.assign({}, ctx, { workout: null }));
  assert.equal(s.buone[0].giorno, undefined);
  assert.match(V.ISTRUZIONI, /giorno: quello di workout_aperto se c'e'/);
});

test('secondo rapporto sulla stessa task: il modello vede quanti ne erano gia\' fatti («fatti 40») e sa sommare «altri 10»', () => {
  const fonte = {
    oggi: OGGI, ora: '15:10',
    blocchi: () => [{ id: 's1', nome: 'Outreach / Loom', da: 540, a: 660, task: true }],
    taskDi: () => [{ id: 't1', nome: 'Outreach', q: 20, qFatto: 40, blocco: 's1', fatta: true }, { id: 't2', nome: 'Loom', q: 2, blocco: 's1', fatta: false }],
    raccolta: () => [], clienti: [], categorie: [], routine: [], idee: [], pasti: () => [], esercizi: () => []
  };
  const c = V.contesto(fonte, 'altri 10 outreach', { sessione: { giorno: OGGI, tappa_id: 's1', nome: 'Outreach / Loom' } });
  assert.equal(c.giorni[0].task[0], 't1 · Outreach · q 20 · fatti 40 · blocco s1 · fatta');
  assert.equal(c.giorni[0].task[1], 't2 · Loom · q 2 · blocco s1');
  assert.match(V.ISTRUZIONI, /«fatti N».*«altri M», q = N \+ M/);
});

test('le istruzioni chiedono righe che stanno in una riga del telefono (40 caratteri)', () => {
  assert.match(V.ISTRUZIONI, /Ogni riga al massimo 40 caratteri/);
  assert.match(V.ISTRUZIONI, /al massimo 4 righe corte, ognuna al massimo 40 caratteri/);
});

test('microfono centrale con una sessione davanti (sessione_aperta): il rapporto senza blocco va li\', il comando resta generale', () => {
  const fonte = {
    oggi: OGGI, ora: '15:10',
    blocchi: k => [{ id: 's1', nome: 'Outreach / Loom', da: 480, a: 690, task: true }, { id: 'cw', nome: 'Client Work', da: 840, a: 960, task: true }],
    taskDi: () => [], raccolta: () => [], clienti: [], categorie: [], routine: [], idee: [],
    pasti: () => [], esercizi: () => []
  };
  const aperta = V.contesto(fonte, 'ho fatto i due follow up e 40 outreach', { sessione: { aperta: true, giorno: OGGI, tappa_id: 's1', nome: 'Outreach / Loom' } });
  assert.deepEqual(aperta.sessione_aperta, { giorno: OGGI, tappa_id: 's1', nome: 'Outreach / Loom' });
  assert.ok(!('rapporto_della_sessione' in aperta), 'non e\' il rapporto dettato dentro la sessione: la testata resta «FRASE DETTATA»');
  const sua = V.contesto(fonte, 'ho fatto i due follow up', { sessione: { giorno: OGGI, tappa_id: 's1', nome: 'Outreach / Loom' } });
  assert.ok('rapporto_della_sessione' in sua && !('sessione_aperta' in sua));
  assert.match(V.ISTRUZIONI, /Se il contesto ha sessione_aperta .* un rapporto che non nomina un altro blocco: quel blocco e quel giorno\./);
  /* il controllo: senza blocco detto, il rapporto prende il blocco e il giorno della sessione davanti */
  const ctx = {
    oggi: OGGI, blocchi: fonte.blocchi,
    task: new Set(), sess: new Set(), categorie: new Set(), clienti: new Set(), idee: new Set(), pasti: new Set(), schede: {},
    sessione: { aperta: true, giorno: OGGI, tappa_id: 's1' }
  };
  const r = V.controlla([{ tipo: 'rapporto', fatto: [{ nome: 'Follow up', q: 2 }] }], ctx);
  assert.deepEqual([r.buone[0].giorno, r.buone[0].tappe_id], [OGGI, ['s1']]);
  /* un altro blocco nominato resta quello */
  const altro = V.controlla([{ tipo: 'rapporto', giorno: OGGI, tappe_id: ['cw'], fatto: [{ nome: 'Preventivo' }] }], ctx);
  assert.deepEqual(altro.buone[0].tappe_id, ['cw']);
  /* una task nuova resta un comando generale: niente blocco aggiunto */
  const task = V.controlla([{ tipo: 'aggiungi_task', nome: 'Compra il latte' }], ctx);
  assert.ok(task.buone.length === 1 && !('giorno' in task.buone[0]) && !('tappa_id' in task.buone[0]));
});

test('rapporto_workout dettato dentro una sessione (blocco senza scheda): diventa il rapporto a punti di quella sessione', () => {
  const ctx = {
    oggi: OGGI,
    blocchi: k => [{ id: 'wc', da: 750, a: 780, task: false }, { id: 'gm', da: 1080, a: 1140, task: false }],
    task: new Set(), sess: new Set(), categorie: new Set(), clienti: new Set(), idee: new Set(), pasti: new Set(),
    schede: { Gambe: new Set(['e0', 'e1']) },
    sessione: { giorno: OGGI, tappa_id: 'wc' }
  };
  const r = V.controlla([{ tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Gambe', seguita: false, testo: 'Forme e sacco' }], ctx);
  assert.equal(r.buone.length, 1);
  assert.deepEqual([r.buone[0].tipo, r.buone[0].giorno, r.buone[0].tappe_id, r.buone[0].fatto, r.buone[0].punti], ['rapporto', OGGI, ['wc'], [], ['Forme e sacco']]);
  assert.ok(!('scheda_id' in r.buone[0]) && !('seguita' in r.buone[0]), 'non resta niente della scheda sbagliata');
  /* coi punti del modello: restano quelli */
  const p = V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'Gambe', seguita: false, testo: 'x', punti: ['Forme', 'Sacco 3 round'] }], ctx);
  assert.deepEqual(p.buone[0].punti, ['Forme', 'Sacco 3 round']);
  /* senza niente da dire non vale */
  const v = V.controlla([{ tipo: 'rapporto_workout', scheda_id: 'Gambe', seguita: false }], ctx);
  assert.equal(v.buone.length, 0);
  /* dal comando generale con una sessione davanti (aperta) il rapporto del workout resta del workout */
  const g = V.controlla([{ tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Gambe', seguita: true }], Object.assign({}, ctx, { sessione: { aperta: true, giorno: OGGI, tappa_id: 'wc' } }));
  assert.deepEqual([g.buone[0].tipo, g.buone[0].scheda_id], ['rapporto_workout', 'Gambe']);
  /* dal microfono del workout con la scheda (nessuna sessione) resta com'era */
  const w = V.controlla([{ tipo: 'rapporto_workout', giorno: OGGI, scheda_id: 'Gambe', seguita: true }], Object.assign({}, ctx, { sessione: null, ambito: 'workout', workout: { giorno: OGGI, scheda_id: 'Gambe' } }));
  assert.equal(w.buone[0].tipo, 'rapporto_workout');
});
