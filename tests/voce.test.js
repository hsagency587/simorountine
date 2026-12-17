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
