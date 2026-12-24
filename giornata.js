'use strict';
/* G Work: la giornata a checklist, la voce, storico, storie, settimana e widget.
   Gira dopo app.js e ne sostituisce i pezzi della giornata. La comprensione della voce qui e' a regole fisse:
   nell'app vera la fanno Groq (trascrizione) e un modello di Anthropic. */

/* ---------------------------------------------------------------- memoria --- */
const PVK = window.PROVA ? 'prova-pv' : 'gwork-pv-v1', BOZZAK = window.PROVA ? 'prova-bozza' : 'gwork-bozza-v1';
function normaPV(p) {
  for (const k of ['date', 'giovedi', 'rapporti', 'esiti', 'tolte', 'orari', 'piani', 'spenti', 'evst', 'chiusi', 'ordine', 'dal', 'auto']) p[k] = p[k] || {};
  for (const k of ['eventi', 'storie', 'gioWC']) p[k] = p[k] || [];
  p.mod = p.mod || {};                 /* le scelte delle Impostazioni */
  /* le due versioni di un giorno: `ver` ha il nome della seconda per giorno della settimana, `gioWC` i suoi punti (con `day`),
     `giovedi` le date in cui vale. La prima e' stata il giovedi' con Wing Chun, senza terza sessione */
  if (!p.ver) {
    p.ver = { 4: { nome: 'Wing Chun' } };
    if (!p.mod.vera && p.gioWC.some(x => x.tid === 's3')) { p.gioWC = p.gioWC.filter(x => x.tid !== 's3'); for (const x of p.gioWC) if (x.tid === 's2') x.a = 1050; }
  }
  for (const x of p.gioWC) if (!Number.isInteger(x.day)) x.day = 4;
  return p;
}
let PV = normaPV(readStore(PVK));
const salvaPV = () => { writeStore(PVK, PV); prCache = {}; };
const foto = () => JSON.stringify({ t: tstore, c: checks, p: PV, a: archivio, m: mancate });
const salvaArch = () => { writeStore(ARCHIVIO_KEY, archivio); writeStore(MANCATE_KEY, mancate); };
function rimetti(f) {
  const v = JSON.parse(f);
  tstore = v.t; checks = v.c; PV = v.p; archivio = v.a; mancate = v.m; applicaClienti(tstore.clienti);
  saveLocal(); salvaArch(); writeStore(CHECKS_KEY, checks); salvaPV(); settimanaCambiata(); caricaEventi(); tutto(); wkRicarica();
}
function annullabile(t, f) { mostraUndo(t, () => rimetti(f)); $('undo').querySelector('.undob').textContent = 'Annulla'; }
/* mentre si trascina una riga non si ridisegna: si aspetta che finisca */
let tirando = false, rimandato = false;
function tutto() { if (tirando || (document.activeElement && document.activeElement.closest('.chv'))) { rimandato = true; return; } render(); paintDrawer(); if ($('wdrawer').classList.contains('open')) paintW(); if (pagina) PAGINE[pagina.n](pagina.a); if (stb) disSotto(); }
const suPC = matchMedia('(min-width:1000px)');   /* sul PC: giornata a sinistra, pannello accanto */
const oggiK = () => dayKey(today());
const kPiu = (k, n) => dayKey(shift(new Date(k + 'T00:00:00'), n));
const fG = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const fGc = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const lungo = k => fG.format(new Date(k + 'T00:00:00'));
const IC = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  wo: '<path d="M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10"/>', st: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  li: '<path d="M5 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-4a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h4z"/>',
  pe: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', pi: '<path d="M12 5v14M5 12h14"/>',
  lu: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', pa: '<path d="M8 5v14M16 5v14"/>',
  ta: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'
};
const ico = n => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>';
function bt(cls, txt, fn, ic, lab) {
  const b = el('button', cls); b.type = 'button';
  if (ic) b.innerHTML = ico(ic);
  if (txt) b.appendChild(document.createTextNode(txt));
  if (lab) b.setAttribute('aria-label', lab);
  if (fn) b.addEventListener('click', e => { e.stopPropagation(); fn(e); });
  return b;
}

/* ------------------------------------------------- la routine di una data --- */
let prCache = {};
const haWC = k => !!PV.ver[new Date(k + 'T00:00:00').getDay()] && !!PV.giovedi[k], seconda = wd => PV.gioWC.filter(x => x.day === wd);
function reportClienti(k) {
  const n = Math.round((new Date(k + 'T12:00:00') - new Date('2026-12-25T12:00:00')) / 86400000);
  return n >= 0 && n % 14 === 0;
}
routineFor = function (k) {
  const w = settimana();
  if (prCache.w !== w) prCache = { w: w, g: {} };
  if (prCache.g[k]) return prCache.g[k];
  const wd = new Date(k + 'T00:00:00').getDay(), d = PV.date[k] || {};
  let l = (haWC(k) ? seconda(wd) : w.sess.filter(x => x.day === wd)).filter(x => (d.via || []).indexOf(x.tid || x.id) < 0 && !(k < PV.dal[x.tid || x.id]))   /* PV.dal: un punto nuovo non tocca i giorni prima */
    .map(x => Object.assign({}, x, (d.cam || {})[x.tid || x.id]));
  l = l.concat((d.agg || []).map(x => Object.assign({ day: wd, cat: '', nota: '' }, x, { day: wd })));
  if (reportClienti(k)) for (const x of l) if (x.tid === 'golden') x.nota = ['Report per i clienti', x.nota].filter(Boolean).join('\n');
  return (prCache.g[k] = tappeDaSettimana({ cats: w.cats, sess: l, settings: w.settings }, wd));
};
const puntoDi = (k, id) => routineFor(k).find(t => t.id === id);
const lavoro = t => t.gws != null;
const allena = t => t.slot != null || t.id === 'wc';
/* dove si puo' dettare il resoconto: sessioni, workout e i punti con le loro righe (le routine) */
const conRap = t => lavoro(t) || allena(t) || !!t.nota;
/* MED (Minimum Effective Dose): quando manca il tempo o si e' stanchi prende il posto del workout, solo per quel giorno.
   PV.med[giorno][0] il primo workout, [1] il secondo. Sono solo nomi: non hanno esercizi loro. */
const MED = [[['No time', ['Roll', 'Fast walk']]], [['No time', ['Turkish Get Up']], ['Tired', ['Specific Roll + Basic 7 + Stretch']]]];
const medDi = (k, slot) => (slot != null && ((PV.med || {})[k] || {})[slot ? 1 : 0]) || '';
/* Il workout di quel punto. Senza Wing Chun, il giovedi' non prende il nome «Wing chun» dal piano. */
function workoutQui(k, t) {
  const med = medDi(k, t.slot); if (med) return med;
  const w0 = PV.mod.wkPrima, n = t.slot != null ? (w0 && k < w0.al ? WK.workoutDi(w0, k, t.slot) : workoutDi(k, t.slot)) || '' : '';   /* i giorni prima della settimana nuova tengono i nomi di allora */
  /* un nome scritto da lui nell'editor vale piu' di quello del piano */
  return (/wing\s*chun/i.test(n) && t.id !== 'wc') || !/^((primo|secondo|terzo|first|second)\s+)?(workout|allenamento)( \d)?$/i.test(nomeTappa(t).trim()) ? '' : n;
}
/* Con la spunta accesa («Nome del workout nella giornata») il punto si chiama come il workout. */
/* Lo stesso con la dieta («Mostra nella giornata»): al posto di «Pranzo» si legge cosa si mangia. */
/* La dieta puo' avere un giorno diverso (il martedi'): PV.dietaG[giorno della settimana][pasto]. Quello che li' non c'e' vale
   come gli altri giorni; vuoto = quel giorno quel pasto non c'e'. */
const dietaG = wd => (PV.dietaG && PV.dietaG[wd]) || null;
const cibo = (id, wd) => { const v = dietaG(wd); return v && id in v ? v[id] : tstore.dieta[id] || ''; };
const mettiCibo = (id, v, wd) => { const d = dietaG(wd); if (d && id in d) d[id] = v; else tstore.dieta[id] = v; };
infoDi = function (t, k) { const p = t.pasto && mostra.d && tuttiPasti().find(v => v.pasto === t.pasto); return p ? cibo(p.id, wdDi(k || viewKey)) : ''; };
Object.assign(PASTI[0], { nome: 'Snack', t: '11:15 | Morning snack' }); Object.assign(PASTI[2], { nome: 'Snack 2', t: '17:15 | Afternoon snack' });
const visto = (k, t) => medDi(k, t.slot) || (mostra.w && t.id !== 'wc' && workoutQui(k, t)) || infoDi(t, k).replace(/\s*\n\s*/g, ', ').trim() || nomeTappa(t);
schedaDi = (t, k) => medDi(k || viewKey, t.slot) || (t.slot != null && mostra.w && t.id !== 'wc' ? workoutQui(k || viewKey, t) : '');
/* quale versione vale quel giorno. Se manca una sessione, le sue task passano a quella prima */
function giovediWC(k, si) {
  PV.giovedi[k] = si; prCache = {};
  const c = routineFor(k).map(t => t.gws).filter(g => g != null).sort((a, b) => a - b);
  if (si && c.length) for (const x of tstore.tasks) if (x.giorno === k && !x.evento && gwsDi(x.gws).some(g => c.indexOf(g) < 0)) x.gws = [...new Set(gwsDi(x.gws).map(g => c.indexOf(g) >= 0 ? g : c.filter(y => y < g).pop() ?? c[0]))];
}
tappaState = (t, c) => ({ total: 1, done: c[t.id] ? 1 : 0 });
/* Ora i giorni passati si leggono dalle spunte; un evento sta solo sotto il punto in cui comincia. */
const _gruppi = groupEvents;
groupEvents = k => _gruppi(k).map((l, i) => l.filter(e => e.fascia === i).map(e => Object.assign({}, e, { id: e.evId })));

/* il punto di adesso: quello in corso, o il prossimo se si e' in un'ora libera */
function adesso() {
  const k = oggiK(), l = routineFor(k), d = new Date(), m = d.getHours() * 60 + d.getMinutes();
  let i = l.findIndex((t, j) => !t.linea && m >= t.da && m < fineTappa(l, j));
  if (i < 0) i = l.findIndex(t => !t.linea && t.da > m);
  return i < 0 ? null : l[i].id;
}

/* ------------------------------------------------------------ la checklist --- */
let aperti = {}, stb = null;
const eAperto = (k, id) => (k + id in aperti ? aperti[k + id] : k === oggiK() && id === adesso());
/* spuntare a mano una sessione o una routine vuol dire «ho fatto tutto»: si barra tutto quello che ha dentro, senza resoconto.
   Togliendo la spunta torna com'era prima. Un appuntamento segnato saltato resta saltato */
function spuntaPunto(k, t, on) {
  const l = routineFor(k), i = l.findIndex(x => x.id === t.id); setCheck(k, t.id, on); if (i < 0 || allena(t) || !isEditable(k)) return;
  const d = PV.auto[k] = PV.auto[k] || {};
  if (on) {
    const c = dayChecks(k), ch = childrenOf(k)[i], v = inVista(k, t).map(r => chiaveNota(t.id, r)).concat(ch.filter(e => e.task).map(e => e.id)).filter(q => !c[q]), ev = ch.filter(e => !e.task && !e.mancata && !statoEv(e.evId));
    for (const q of v) setCheck(k, q, true); for (const e of ev) PV.evst[e.evId] = { s: 'ok', min: durataEv(e) || 60 };
    const era = d[t.id] || { c: [], e: [] }; d[t.id] = { c: [...new Set(era.c.concat(v))], e: [...new Set(era.e.concat(ev.map(e => e.evId)))] };
  } else if (d[t.id]) { for (const q of d[t.id].c) setCheck(k, q, false); for (const e of d[t.id].e) if ((PV.evst[e] || {}).s === 'ok' && !PV.esiti[e]) delete PV.evst[e]; delete d[t.id]; }
  salvaPV();
}
/* la stessa regola per la spunta dentro «Routine fissa» */
$('sesFatto').addEventListener('click', e => { const t = sesId && puntoDi(viewKey, sesId); if (!t || !isEditable(viewKey)) return; e.stopImmediatePropagation(); spuntaPunto(viewKey, t, !dayChecks(viewKey)[t.id]); tutto(); }, true);
function casella(k, t, ro) {
  const on = !!dayChecks(k)[t.id];
  const b = el('button', 'cas'); b.type = 'button';
  b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', on); b.setAttribute('aria-label', visto(k, t));
  b.appendChild(el('i', null, '✓')); b.disabled = !!ro;
  b.addEventListener('click', e => { e.stopPropagation(); spuntaPunto(k, t, !on); tutto(); });
  return b;
}
/* gli orari corti: «17», e i minuti solo se ci sono, «17:30» */
const oraB = m => (m % 60 ? oraDa(m) : String(m / 60)), txtB = s => s.replace(/\b0?(\d{1,2}):(\d\d)\b/g, (x, h, m) => (m === '00' ? h : h + ':' + m));
function orario(l, i) { const t = l[i]; return t.linea ? oraB(t.da) : oraB(t.da) + '–' + oraB(fineTappa(l, i)); }
/* l'orario di una sotto-task: vale solo se cade dentro la sua sessione. In PV.orari, per id della task */
function oraDi(x, l, i) { const o = PV.orari[x.id]; return o && o.da < fineTappa(l, i) && (o.a || o.da + 1) > l[i].da ? o : null; }
const oraT = o => oraB(o.da) + (o.a ? '–' + oraB(o.a) : '');
/* prima quello che ha un'ora, in ordine; poi il resto come stava */
function inOrdine(ch, l, i) {
  const q = e => e.task ? (oraDi(e.task, l, i) || {}).da : e.mancata ? undefined : minutesOf(e.txt.split('–')[0]);
  const po = e => e.task && PV.ordine[e.task.id] != null ? PV.ordine[e.task.id] : 999;   /* l'ordine messo a mano */
  return ch.some(e => e.task && (oraDi(e.task, l, i) || po(e) < 999)) ? ch.map((e, n) => [q(e), n, e]).sort((a, b) => (a[0] == null ? 9999 : a[0]) - (b[0] == null ? 9999 : b[0]) || po(a[2]) - po(b[2]) || a[1] - b[1]).map(x => x[2]) : ch;
}
/* la striscia: la sessione da capo a fondo, coi pezzi che hanno un orario */
function striscia(k, l, i, ch) {
  const v = ch.filter(e => e.task && oraDi(e.task, l, i)); if (!v.length) return null;
  const da = l[i].da, a = fineTappa(l, i), li = el('li', 'str'), z = el('span'), d = new Date(), m = d.getHours() * 60 + d.getMinutes(), pos = x => Math.max(0, Math.min(100, (x - da) / (a - da) * 100));
  li.setAttribute('aria-hidden', 'true');
  v.forEach(e => { const o = oraDi(e.task, l, i), p = el('i'); p.style.left = pos(o.da) + '%'; p.style.width = 'calc(' + (pos(o.a || Math.min(a, o.da + 15)) - pos(o.da)) + '% - 2px)'; z.appendChild(p); });
  if (k === oggiK() && m >= da && m < a) { const u = el('u'); u.style.left = pos(m) + '%'; z.appendChild(u); }
  li.appendChild(z); return li;
}
/* com'e' andato un appuntamento: { s: 'ok' | 'no', min }. Un esito scritto senza altro vuol dire fatto */
const statoEv = id => PV.evst[id] || (PV.esiti[id] ? { s: 'ok' } : null);
const durataEv = e => { const [a, b] = e.txt.split('–'); return b ? minutesOf(b) - minutesOf(a) : 0; };
const chiaveNota = (id, r) => 'nota:' + id + ':' + norma(r);
/* la descrizione di una sessione di lavoro (Golden Hour, G-Work Session) si legge solo nella sua finestra; nelle routine le righe sono
   le sotto-task e si vedono. Il report ai clienti lo mette l'app, non e' una descrizione: si vede sempre */
const REPORT = 'Report per i clienti', righeN = t => (t.nota || '').split('\n').filter(Boolean);
const inVista = (k, t) => (lavoro(t) ? righeN(t).filter(r => r === REPORT && reportClienti(k)) : righeN(t)), descr = (k, t) => lavoro(t) && righeN(t).length > inVista(k, t).length;
/* il punto di adesso e' sempre aperto, anche se la sessione era stata chiusa un altro giorno: lo chiude «Chiudi tutto» (o un
   tocco, fino al punto dopo) */
const diAdesso = (k, id) => k === oggiK() && id === adesso(), chiusaS = (k, t) => (diAdesso(k, t.id) ? !eAperto(k, t.id) : !!PV.chiusi[t.id]);
/* nella checklist la descrizione non si vede mai, nemmeno a sessione aperta: si legge nella finestra della sessione */
const apertaS = (k, t) => !chiusaS(k, t);
let tuttoChiuso = false, apertoAdesso = null;
/* le sotto-task: quelle fisse del punto, gli eventi e le task. Mai una casella. */
function sotto(k, i, tutte, azioni) {
  const l = routineFor(k), t = l[i], c = dayChecks(k), ul = el('ul', 'bul' + (c[t.id] ? ' spenta' : ''));
  const riga = (cls, txt) => { const li = el('li', cls); li.appendChild(el('span', 'x', txt)); ul.appendChild(li); return li; };
  if (tutte || lavoro(t)) for (const r of tutte ? righeN(t) : inVista(k, t)) {
    const li = riga(c[chiaveNota(t.id, r)] ? 'barrata' : '', r);
    if (azioni && /weekly review/i.test(r)) li.appendChild(bt('apri', 'Apri ›', () => { revPasso = 0; vai('review'); }));
  }
  /* un tocco su una sotto-task apre la vista di tutte, non quella sola */
  if (azioni) ul.addEventListener('click', ev => { if (ev.target.closest('.ev,button')) return; ev.stopPropagation(); apriSotto(k, t.id); });
  const figli = inOrdine(childrenOf(k)[i], l, i), st = striscia(k, l, i, figli);
  if (st) ul.appendChild(st);
  for (const e of figli) {
    if (e.task) {
      const li = riga(c[e.id] ? 'barrata' : '', (clienteCorto(e.task.cliente) ? clienteCorto(e.task.cliente) + ' | ' : '') + e.task.nome);
      const o = oraDi(e.task, l, i);
      if (o) { li.classList.add('co'); li.appendChild(el('b', 'ptime', oraT(o))); }
    } else if (e.mancata) riga('', e.mancata.nome + ' (non fatta)');
    else {
      const se = statoEv(e.evId), li = el('li', 'ev' + (e.alarm ? ' alarm' : '') + (!se ? '' : se.s === 'no' ? ' saltato' : ' evfatto')), x = el('span', 'x'); x.appendChild(el('span', 'evn', e.title)); li.appendChild(x);
      if (azioni && k <= oggiK()) x.addEventListener('click', ev => { ev.stopPropagation(); avantiVoce({ tipo: 'esito', ev: e.evId, nome: e.title, k: k }, ''); });
      if (PV.esiti[e.evId]) x.appendChild(el('span', 'esito', PV.esiti[e.evId]));
      li.appendChild(el('b', 'ptime', se && se.s === 'no' ? 'saltato' : txtB(e.txt.split('–')[0]) + (se && se.min ? ' · ' + durataP(se.min) : '')));
      if (azioni && k <= oggiK()) li.appendChild(bt('tk', '', () => apriVoce({ tipo: 'esito', ev: e.evId, nome: e.title, k: k }), 'mic', 'Detta l\'esito di ' + e.title));
      ul.appendChild(li);
    }
  }
  return ul;
}
/* i tastini di un punto: si vedono sempre, senza aprirlo */
function tastini(k, t) {
  const z = el('span', 'tks'), wn = workoutQui(k, t), n = nomeTappa(t);
  if (conRap(t) && k <= oggiK()) z.appendChild(bt('tk', '', () => apriVoce({ tipo: 'rapporto', k: k, id: t.id }), 'mic', 'Detta il resoconto di ' + n));
  if (lavoro(t)) {
    if (canSchedule(k)) z.appendChild(bt('tk', '', () => openPesca(t.gws, k), 'pi', 'Aggiungi una task a ' + n));
  } else if (wn) z.appendChild(bt('tk', '', () => apriWorkout(wn), 'wo', 'Apri il workout ' + wn));
  z.appendChild(bt('tk', '', () => apriSotto(k, t.id, canSchedule(k)), 'pe', 'Modifica ' + n));
  return z;
}
/* l'orario nella finestra della task: due caselle, solo se la task sta in una sessione */
{
  const z = el('div', 'orari'); z.id = 'tOrari'; z.appendChild(el('p', 'commento-lab', 'Orario'));
  const r = el('div', 'oraz'), mk = (id, lab) => { const i = el('input', 'campo'); i.type = 'time'; i.id = id; i.step = 300; i.setAttribute('aria-label', lab); r.appendChild(i); return i; };
  const da = mk('tDa', 'Dalle'); r.appendChild(el('span', null, '–')); const a = mk('tA', 'Alle'); r.appendChild(bt('tk', '×', () => { da.value = a.value = ''; }, null, 'Togli l\'orario')); z.appendChild(r); $('tCampiGiorno').appendChild(z);
  const h = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), min = v => { const m = /^(\d+):(\d+)/.exec(v); return m ? +m[1] * 60 + +m[2] : null; };
  const _open = openEditor, _paint = paintEditor, F = $('editorForm'); let chi = null;
  openEditor = (id, p) => { const o = id && PV.orari[id] || {}; da.value = h(o.da); a.value = h(o.a); _open(id, p); };
  paintEditor = () => { _paint(); z.hidden = !ed || !!ed.evento || !ed.giorno; };
  F.addEventListener('submit', () => { chi = ed && !ed.evento ? { id: ed.id, prima: tstore.tasks.length } : null; }, true);
  F.addEventListener('submit', () => {
    if (!chi || ed) return; const x = chi.id ? findTask(chi.id) : tstore.tasks.length > chi.prima ? tstore.tasks[tstore.tasks.length - 1] : null; if (!x) return;
    const d = min(da.value), f = min(a.value); if (x.giorno && d != null) PV.orari[x.id] = f != null && f > d ? { da: d, a: f } : { da: d }; else delete PV.orari[x.id];
    salvaPV(); tutto();
  });
}
/* i giorni con due versioni: un tasto solo, acceso o spento */
function tastoWC(k) {
  const si = haWC(k), b = bt('vgb' + (si ? ' on' : ''), PV.ver[wdDi(k)].nome, () => { giovediWC(k, !si); saveLocal(); salvaPV(); tutto(); }); b.setAttribute('aria-pressed', si); return b;
}
/* due modi di vedere la giornata: la checklist, e il calendario di prima («Routine fissa») */
const _render = render, _apri = openSessione, _adesso = paintAdesso, _vai = vaiAdesso;
let fissa = false;
function modoFissa(on, v) {
  fissa = on; vista = on && v === 'week' ? 'week' : 'day'; document.body.classList.toggle('fissa', on); chiudiTutto();
  $('list').style.height = ''; render(); paintVista(); window.scrollTo(0, 0); if (vista === 'day') vaiAdesso();
}
misuraSett = () => { const f = $('settFrame'); if (f) f.style.height = Math.max(240, innerHeight - $('top').offsetHeight - (suPC.matches ? 0 : $('pnav').offsetHeight)) + 'px'; };
/* dalla vista fissa si apre l'editor su quel blocco, nella versione di quel giorno */
let vedeDopo = null;
function modificaFisso(k, sid) {
  const wd = wdDi(k), due = haWC(k), x = (due ? seconda(wd) : settimana().sess).find(v => v.id === sid);
  if (!x) { modoFissa(false); view = new Date(k + 'T00:00:00'); viewKey = k; render(); return cambia('modifica'); }
  vedeDopo = due ? { [wd]: true } : null; apriRoutine({ day: x.day, sid: sid });
}
window.RoutineWeek.modifica = modificaFisso;
/* una scritta breve in basso, senza bottoni */
function avvisa(t) { let a = $('avvisa'); if (a) a.remove(); a = el('div', 'avvisa', t); a.id = 'avvisa'; a.setAttribute('role', 'status'); document.body.appendChild(a); setTimeout(() => a.remove(), 2600); }
/* i cambi fatti a mano nella checklist per quel giorno coprono la base: si dice, e con un tocco si torna alla base */
const aMano = k => { const d = PV.date[k] || {}; return Object.keys(d.cam || {}).length + (d.via || []).length + (d.agg || []).length; };
function rigaAMano(k) {
  const a = el('li', 'avviso amano'); a.appendChild(el('span', null, 'Cambiata a mano'));
  a.appendChild(bt('pb', 'Torna alla base', () => { const f = JSON.stringify(PV.date[k]); for (const n of ['cam', 'via', 'agg']) delete PV.date[k][n]; salvaPV(); prCache = {}; tutto(); mostraUndo('Tornata alla base', () => { PV.date[k] = JSON.parse(f); salvaPV(); prCache = {}; tutto(); }); $('undo').querySelector('.undob').textContent = 'Annulla'; }));
  return a;
}
/* una volta sola: i cambi fatti alla settimana quando l'editor non toccava ancora la seconda versione del giovedi' passano
   anche li', dove il punto era rimasto com'era all'inizio */
function allineaSeconda(prima) {
  if (PV.mod.allineata || !prima) return false; PV.mod.allineata = 1; const w = settimana(), base = w.sess.filter(x => x.day === 4), o = prima.week.sess.filter(x => x.day === 4), B = PV.gioWC, copia = x => JSON.parse(JSON.stringify(x));
  if (!PV.ver[4]) return true;
  for (const x of o) {
    const id = idS(x), ora = base.find(y => idS(y) === id), b = B.find(y => y.day === 4 && idS(y) === id); if (!b) continue; const pari = b.da === x.da && b.a === x.a;
    if (!ora) { if (pari) PV.gioWC = PV.gioWC.filter(y => y !== b); continue; }
    if (pari) { b.da = ora.da; b.a = ora.a; } for (const n of ['t', 'nota', 'cat', 'pasto']) if ((b[n] || '') === (x[n] || '') && (ora[n] || '') !== (x[n] || '')) b[n] = ora[n];
  }
  const note = new Set(prima.week.sess.concat(prima.gioWC).map(idS));
  for (const x of base) if (!note.has(idS(x)) && !B.some(y => y.day === 4 && idS(y) === idS(x)) && w.sess.some(y => y.day !== 4 && (idS(y) === idS(x) || (x.group && y.group === x.group)))
    && (x.linea || !PV.gioWC.some(y => y.day === 4 && !y.linea && y.da < x.a && x.da < y.a))) PV.gioWC.push(Object.assign(copia(x), { id: 'v' + x.id, tid: idS(x) }));
  prCache = {}; return true;
}
/* L'editor e' la settimana base: la checklist la segue dove non e' stata toccata a mano (PV.date resta com'e').
   Un giorno puo' avere due versioni; `vede` dice quale si sta guardando. Un cambio fatto su piu' giorni collegati passa
   anche alla seconda versione, dove era uguale; quello che si cambia guardando la seconda versione resta li'. */
{ const RW = window.RoutineWeek, _metti = RW.set, copia = x => JSON.parse(JSON.stringify(x)), CAMPI = ['t', 'da', 'a', 'nota', 'cat', 'linea', 'pasto']; let vede = {};
  const ug = (x, y, n) => (x[n] || '') === (y[n] || ''), inB = x => !!vede[x.day] && !!PV.ver[x.day];
  const vista7 = () => { const w = copia(settimana()); w.sess = w.sess.filter(x => !inB(x)).concat(copia(PV.gioWC.filter(inB))); return w; };
  const leg = (x, y) => idS(x) === idS(y) || (!!x.group && x.group === y.group), conta = (l, o) => new Set(l.filter(x => leg(x, o)).map(x => x.day)).size;
  const fatto = () => { prCache = {}; salvaPV(); touch(); tutto(); };
  /* si apre sulla versione che vale davvero: quella del giorno che si guarda, o del prossimo con quel nome. Se no si
     cambiava la Base mentre la checklist mostrava l'altra */
  const prossimo = d => { if (wdDi(viewKey) === d && viewKey >= oggiK()) return viewKey; let k = oggiK(); while (wdDi(k) !== d) k = kPiu(k, 1); return k; };
  RW.inizio = () => { vede = {}; for (const d in PV.ver) vede[d] = haWC(prossimo(+d)); Object.assign(vede, vedeDopo || {}); vedeDopo = null; };
  RW.salva = () => { RW.chiudi(); if (window.salvaOra) salvaOra().then(() => avvisa(gwStato() || 'Salvato')); else avvisa('Salvato'); };
  RW.versioneDi = k => PV.ver[wdDi(k)] ? { nome: PV.ver[wdDi(k)].nome, si: haWC(k) } : null;
  RW.scegli = (k, si) => { giovediWC(k, si); saveLocal(); salvaPV(); tutto(); };
  RW.nuovaV = k => { RW.creaV(wdDi(k)); vedeDopo = { [wdDi(k)]: true }; apriRoutine({ day: wdDi(k), sid: null }); };
  RW.get = () => { const w = vista7(); for (const x of w.sess) if (inB(x)) x.group = ''; return w; };   /* nella seconda versione niente e' collegato agli altri giorni */
  RW.versioni = () => { const o = {}; for (const d in PV.ver) o[d] = { nome: PV.ver[d].nome, vede: !!vede[d] }; return o; };
  RW.guarda = (d, b) => { vede[d] = b; };
  RW.creaV = d => { PV.ver[d] = { nome: 'Versione 2' }; PV.gioWC = PV.gioWC.filter(x => x.day !== d).concat(settimana().sess.filter(x => x.day === d).map(x => Object.assign(copia(x), { id: newId(), tid: idS(x) }))); for (const k in PV.giovedi) if (wdDi(k) === d) delete PV.giovedi[k]; vede[d] = true; fatto(); };
  RW.nomeV = (d, n) => { if (PV.ver[d]) { PV.ver[d].nome = String(n).trim().slice(0, 24) || 'Versione 2'; fatto(); } };
  RW.togliV = d => { const p = copia([PV.ver, PV.gioWC, PV.giovedi]); delete PV.ver[d]; PV.gioWC = PV.gioWC.filter(x => x.day !== d); vede[d] = false; fatto(); return () => { [PV.ver, PV.gioWC, PV.giovedi] = p; vede[d] = true; fatto(); }; };
  RW.set = w => {
    const v = validWeek(w); if (!v) return;
    const era = vista7().sess, prima = new Map(era.map(x => [x.id, x])), nasc = x => !!PV.ver[x.day];
    let altro = copia(settimana().sess.filter(inB).concat(PV.gioWC.filter(x => !inB(x))));      /* le versioni che non si vedono */
    const cambi = [], nuovi = new Map();
    for (const x of v.sess) {
      const o = prima.get(x.id), id = idS(x); if (o && inB(x) && !x.group) x.group = o.group;
      if (!o) { PV.dal[id] = PV.dal[id] || oggiK(); if (x.group) nuovi.set(x.group, (nuovi.get(x.group) || []).concat(x)); continue; }
      if (x.day !== o.day) continue; const d = CAMPI.filter(n => !ug(x, o, n)); if (d.length) if (!inB(x)) cambi.push({ x: x, o: o, d: d });
    }
    for (const c of cambi) {
      if (new Set(cambi.filter(y => leg(y.o, c.o)).map(y => y.x.day)).size < 2) continue; const ore = c.d.indexOf('da') >= 0 || c.d.indexOf('a') >= 0;
      for (const y of altro) if (y.day === c.x.day && leg(y, c.o)) { if (ore && y.da === c.o.da && y.a === c.o.a) { y.da = c.x.da; y.a = c.x.a; } for (const n of c.d) if (n !== 'da' && n !== 'a' && ug(y, c.o, n)) y[n] = c.x[n]; }
    }
    for (const l of nuovi.values()) if (new Set(l.map(x => x.day)).size > 1) for (const x of l) if (nasc(x) && !altro.some(y => y.day === x.day && y.group === x.group)) altro.push(Object.assign(copia(x), { id: newId(), tid: idS(x) }));
    for (const o of era) if (conta(era, o) > 1 && !conta(v.sess, o)) altro = altro.filter(y => !leg(y, o));
    const A = v.sess.filter(x => !inB(x)), ids = new Set(A.map(x => x.id)), B = v.sess.filter(inB);
    PV.gioWC = B.concat(altro.filter(x => !inB(x))); for (const y of altro.filter(inB)) { if (ids.has(y.id)) y.id = newId(); A.push(y); }
    v.sess = A; salvaPV(); _metti(v);
  };
}
/* la dieta: la tabella dei pasti e' come Supplements e Info: titolo e «edit» nella testata, i campi nello stesso
   riquadro, e solo li' si aggiunge o si toglie un pasto. Se ne modifica una alla volta. */
{ const _paintD = paintD, _switch = paintSwitch, _apre = openW, _tab = setTab, altri = () => (tstore.dieta.altri = tstore.dieta.altri || []);
  const dopo = () => { settimanaCambiata(); prCache = {}; touch(); render(); };
  let gD = null; const oggiD = () => { const w = wdDi(oggiK()); gD = dietaG(w) ? w : null; };   /* il giorno diverso che si sta guardando; null = gli altri */
  const smette = () => { if (mostra.md) { mostra.md = false; salvaMostra(); } };
  openW = function (on) { if (!on || !$('wdrawer').classList.contains('open')) { smette(); oggiD(); } _apre(on); };
  setTab = function (t) { smette(); oggiD(); _tab(t); };
  paintSwitch = function () { _switch(); $('wMod').style.display = wTab === 'd' ? 'none' : ''; };
  const campo = (cls, v, nome, max, fn) => { const n = el('input', 'wcampo ' + cls); n.type = 'text'; n.value = v; n.maxLength = max; n.setAttribute('aria-label', nome); if (fn) n.addEventListener('change', () => fn(n)); return n; };
  paintD = function () {
    if (scheda) smette(); _paintD(); const tab = $('wlist').querySelector('.tab-d'), mod = modifica(); if (!tab) return;
    const capo = tabScheda('Meals', { es: [], rec: '' }, bt('schbtn', mod ? 'done' : 'edit', () => { mostra.md = !mod; if (!mod) scheda = null; salvaMostra(); paintW(); }, null, mod ? 'Fine: pasti' : 'Modifica i pasti')).firstChild;
    if (gD != null && !dietaG(gD)) gD = null; const quali = Object.keys(PV.dietaG || {}).filter(dietaG).map(Number);
    if (quali.length) { const z = el('span', 'dgio'); for (const w of [null].concat(quali)) { const b = bt(gD === w ? 'on' : '', w == null ? 'Tutti' : ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'][w], () => { gD = w; paintW(); }); b.setAttribute('aria-pressed', gD === w); z.appendChild(b); } capo.classList.add('congio'); capo.querySelector('.schbtn').before(z); }
    if (!mod) { tab.firstChild.replaceWith(capo); if (gD != null) tuttiPasti().map((t, i) => [t, tab.children[i + 1]]).forEach(([t, riga]) => { const v = cibo(t.id, gD), c = riga.children[2]; if (!v) return riga.remove(); c.textContent = v; c.classList.remove('vuota'); }); return; }
    const box = el('div', 'schapri mangia'), t0 = el('div', 'tab tab-i'), r = routineFor(oggiK()); t0.appendChild(capo); box.appendChild(t0);
    for (const t of tuttiPasti()) {
      const x = gD == null && t.mio && altri().find(y => y.id === t.id), qui = r.find(v => v.pasto === t.pasto), ora = (qui || t).t.split('|')[0].trim(), nome = t.nome || t.pasto.split(' ')[0], riga = el('div', 'wrow');
      riga.appendChild(x ? campo('pnn', x.nome, 'Nome del pasto', 40, n => { x.nome = n.value.trim() || 'Pasto'; dopo(); }) : el('span', 'pfn', nome));
      if (x && !qui) { const o = campo('pno', x.da == null ? '' : oraDa(x.da), 'Ora del pasto', 5, o => { x.da = minV(o.value); o.value = x.da == null ? '' : oraDa(x.da); dopo(); }); o.inputMode = 'numeric'; o.placeholder = '--:--'; riga.appendChild(o); } else riga.appendChild(el('span', 'pfo', ora));
      const w = campo('pnw', gD == null ? tstore.dieta[t.id] || '' : cibo(t.id, gD), nome + ': cosa mangi', 120, gD == null ? null : n => { dietaG(gD)[t.id] = n.value.trim(); salvaPV(); dopo(); }); if (gD == null) w.dataset.pasto = t.id; w.placeholder = 'what'; riga.appendChild(w);
      if (x) riga.appendChild(bt('schx pvia', '×', () => {
        const f = [JSON.stringify(tstore.dieta), JSON.stringify(settimana()), JSON.stringify(PV.gioWC)]; tstore.dieta.altri = altri().filter(y => y !== x); delete tstore.dieta[x.id];
        for (const y of settimanaDaScrivere().sess.concat(PV.gioWC)) if (y.pasto === x.id) delete y.pasto; salvaPV(); dopo(); paintD();
        mostraUndo('Tolto ' + x.nome, () => { tstore.dieta = JSON.parse(f[0]); tstore.routine.week = JSON.parse(f[1]); PV.gioWC = JSON.parse(f[2]); salvaPV(); dopo(); paintD(); }); $('undo').querySelector('.undob').textContent = 'Annulla';
      }, null, 'Togli ' + x.nome)); else if (gD == null && altri().length) riga.appendChild(el('span', 'pfx'));
      box.appendChild(riga);
    }
    if (gD == null) box.appendChild(bt('lpiu', '+  Add a meal', () => {
      const x = { id: 'p-' + newId(), nome: 'Pasto', da: null }; altri().push(x); dopo(); paintD();
      const n = $('wlist').querySelector('[data-pasto="' + x.id + '"]').closest('.wrow').querySelector('.pnn'); n.focus(); n.select();
    }));
    tab.replaceWith(box);
  };
}
{ const m = bt('btn', 'Modifica', () => { const t = routineFor(viewKey).find(x => x.id === sesId), k = viewKey; dlgSes.close(); if (t) modificaFisso(k, t.sid); }); m.id = 'sesModifica'; $('sesChiudi').before(m); }
render = function () {
  $('vgio').textContent = ''; paintRosse();
  if (fissa) {
    _render(); if (vista === 'day') $('vgio').appendChild(PV.ver[wdDi(viewKey)] ? tastoWC(viewKey) : bt('vgb', '+ Versione', () => window.RoutineWeek.nuovaV(viewKey)));
    for (const r of rows) if (lavoro(r.t)) for (const n of r.el.querySelectorAll('.bnota,.bi')) { const v = inVista(viewKey, r.t).join('\n'); if (v) n.textContent = v; else n.remove(); }   /* le sessioni di lavoro non hanno altro li' */
    paintNav(); return;
  }
  const t0 = oggiK();
  if (renderedDay && t0 !== renderedDay && viewKey === renderedDay) { view = today(); viewKey = t0; }
  renderedDay = t0; tidyTasks();
  { const a = adesso(); if (a !== apertoAdesso) { apertoAdesso = a; if (!tuttoChiuso) delete aperti[t0 + a]; } }   /* comincia un punto nuovo: si apre */
  const k = viewKey, l = routineFor(k), g = childrenOf(k), c = dayChecks(k), ro = !isEditable(k), list = $('list');
  list.className = 'list cal'; list.textContent = ''; rows = [];
  const wd = new Date(k + 'T00:00:00').getDay();
  if (reportClienti(k)) { const a = el('li', 'avviso'); a.appendChild(el('span', null, 'Giorno del report ai clienti')); list.appendChild(a); }
  if (PV.ver[wd]) $('vgio').appendChild(tastoWC(k));
  if (!ro && aMano(k)) list.appendChild(rigaAMano(k));
  l.forEach((t, i) => {
    const on = !!c[t.id], ap = eAperto(k, t.id), li = el('li', 'blk pt' + (on ? ' fatto' : '')); li.dataset.tappa = t.id;
    const r = el('div', 'pr'); r.appendChild(casella(k, t, ro)); const pn = el('span', 'pn'); pn.appendChild(el('span', 'pnome' + (infoDi(t, k) ? ' cibo' : ''), visto(k, t))); pn.appendChild(el('span', 'ptime', orario(l, i))); r.appendChild(pn);
    if (!ro) r.appendChild(tastini(k, t));
    li.appendChild(r);
    const b = sotto(k, i, !lavoro(t) && ap, !ro), chiu = lavoro(t) && chiusaS(k, t), nn = b.querySelectorAll('li:not(.str)').length;
    if (lavoro(t) && (nn || descr(k, t))) { li.classList.add(chiu && nn ? 'chiusa' : 'aperta'); r.querySelector('.ptime').dataset.n = nn; const q = r.querySelector('.pnome'); q.setAttribute('role', 'button'); if (nn) q.setAttribute('aria-expanded', apertaS(k, t)); }
    if (b.childNodes.length && !chiu) li.appendChild(b);
    const rap = (PV.rapporti[k] || {})[t.id];
    if (rap && !chiu && (ap || allena(t))) li.appendChild(el('p', 'rap' + (ap ? '' : ' corto'), rap));
    list.appendChild(li); rows.push({ t: t, el: li, evs: g[i] });
  });
  paintDate(); syncDerived(); paintAdesso(); paintNav(); paintApriTutto();
  const f = $('widget-vivo'); if (f) disegnaWidget(f);
  for (const fn of rtAscolta) { try { fn(); } catch (e) { rtAscolta.delete(fn); } }
};
/* in fondo alla giornata, un bottone solo: apre tutte le sotto-task, o le chiude tutte se sono gia' aperte */
const conSotto = k => { const ch = childrenOf(k); return routineFor(k).filter((t, i) => (lavoro(t) ? ch[i].length || inVista(k, t).length : t.nota)); };
const tuttoAperto = k => conSotto(k).every(t => (lavoro(t) ? apertaS(k, t) : eAperto(k, t.id)));
const bApri = bt('apritutto', '', () => {
  const k = viewKey, apri = !tuttoAperto(k); tuttoChiuso = !apri; for (const t of conSotto(k)) { if (lavoro(t)) { if (apri) delete PV.chiusi[t.id]; else PV.chiusi[t.id] = 1; } aperti[k + t.id] = apri; }
  salvaPV(); render();
});
document.querySelector('.redlines').after(bApri);
/* le Red Lines si cambiano con la matita: stanno in PV.rosse; finche' non si toccano valgono quelle scritte nella pagina */
const boxR = document.querySelector('.redlines'), ROSSE = [...boxR.querySelectorAll('.red-list li')].map(x => x.textContent.trim()); let modR = false;
const rosse = () => (Array.isArray(PV.rosse) ? PV.rosse : ROSSE);
function paintRosse(forza) {
  if (!forza && boxR.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   /* si sta scrivendo */
  let m = boxR.querySelector('.tk'); if (!m || !m.classList.contains('rmat')) { m = bt('tk rmat', '', () => { modR = !modR; paintRosse(true); }, 'pe', 'Modifica le Red Lines'); boxR.querySelector('.red-tit').after(m); }
  m.classList.toggle('acceso', modR); m.setAttribute('aria-pressed', modR); boxR.classList.toggle('mod', modR);
  const u = boxR.querySelector('.red-list'); u.textContent = ''; const metti = l => { PV.rosse = l; salvaPV(); };
  rosse().forEach((r, i) => {
    const li = el('li', null, modR ? '' : r); u.appendChild(li); if (!modR) return;
    li.appendChild(campoE('en', r, 'Red line', x => metti(rosse().map((y, j) => (j === i ? x : y)))));
    li.appendChild(bt('tk', '×', () => { const f = foto(); metti(rosse().filter((y, j) => j !== i)); paintRosse(true); annullabile('Tolta', f); }, null, 'Togli ' + r));
  });
  if (!modR) return;
  const li = el('li', 'rnuova'), q = el('input', 'en'); q.placeholder = 'Aggiungi'; q.maxLength = 200; q.setAttribute('aria-label', 'Nuova red line');
  const ag = () => { const x = q.value.trim(); if (!x) return q.focus(); metti(rosse().concat(maiu(x))); paintRosse(true); boxR.querySelector('.rnuova input').focus(); };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); li.appendChild(q); li.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); u.appendChild(li);
}
function paintApriTutto() { bApri.hidden = !conSotto(viewKey).length; bApri.textContent = tuttoAperto(viewKey) ? 'Chiudi tutto' : 'Apri tutto'; }
openSessione = id => { if (fissa) return _apri(id); const t = puntoDi(viewKey, id);
  if (t && lavoro(t) && !conSotto(viewKey).some(x => x.id === id)) { if (descr(viewKey, t)) apriSotto(viewKey, id); return; }   /* niente task: il tocco apre la finestra, li' c'e' la descrizione */
  if (t && lavoro(t)) { const apri = !apertaS(viewKey, t); if (apri) delete PV.chiusi[id]; else PV.chiusi[id] = 1; aperti[viewKey + id] = apri; salvaPV(); return render(); }   /* le sessioni si chiudono e restano chiuse */
  aperti[viewKey + id] = !eAperto(viewKey, id); render(); };
paintAdesso = () => { if (fissa) return _adesso(); const a = viewKey === oggiK() ? adesso() : null; for (const r of rows) r.el.classList.toggle('ora-qui', r.t.id === a); };
vaiAdesso = () => { if (fissa) return _vai(); const n = $('list').querySelector('.ora-qui'); if (n) n.scrollIntoView({ block: 'center' }); };
paintDate = () => {
  const n = fraQuanti(viewKey);
  $('dateMain').textContent = fGc.format(view);
  $('dateRel').textContent = n === 0 ? 'oggi' : n === 1 ? 'domani' : n === -1 ? 'ieri' : n > 0 ? 'fra ' + n + ' giorni' : '';
};
syncDerived = () => {
  const y = tally(viewKey); $('pconta').textContent = y.done + '/' + y.total;
  $('progFill').style.width = (y.total ? y.done / y.total * 100 : 0) + '%';
};
/* la spunta al minuto: quando cambia il punto di adesso, si ridisegna */
let ultimoAdesso = null;
setInterval(() => { const a = adesso(); if (a !== ultimoAdesso) { ultimoAdesso = a; tutto(); } }, 20000);

/* Porta proprio a quel workout. La cornice dei workout la prima volta ci mette un attimo a caricarsi. */
function apriWorkout(nome) {
  chiudiTutto(); setTab('w'); openW(true); paintNav();
  let n = 0;
  (function prova() { const f = $('wframe').contentWindow; if (f && f.vaiWorkout) f.vaiWorkout(nome); else if (n++ < 60) setTimeout(prova, 50); })();
}
/* la scritta della spunta: per i workout dice cosa fa */
{ const a = paintSwitch; paintSwitch = () => { a(); $('wMostra').parentElement.querySelector('span').textContent = wTab === 'w' ? 'Nome del workout nella giornata' : 'Mostra nella giornata'; }; }

/* ------------------------------------------------------ il colore dei dettagli --- */
/* Un colore solo per tutta l'app: orari, pulsanti, testate, workout, dieta, editor. PV.mod.tinta = '#rrggbb', vuoto = verde.
   Se sul fondo non si leggerebbe, si schiarisce (tema scuro) o si scurisce (tema chiaro) quanto basta. */
const VERDE = '#6fae8e';
const inRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), inHex = a => '#' + a.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const luce = a => { const [r, g, b] = a.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const stacco = (a, b) => { const x = luce(a), y = luce(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function leggibile(h, chiaro) {
  const fondo = chiaro ? [234, 238, 242] : [28, 33, 42], verso = chiaro ? 0 : 255, a = inRgb(h);
  for (let q = 0; q <= 1; q += .02) { const v = a.map(x => x + (verso - x) * q); const x = inHex(v); if (stacco(inRgb(x), fondo) >= 4.5) return x; }
  return inHex([verso, verso, verso]);
}
const chiaroOra = () => document.documentElement.dataset.theme === 'light';
function tingi(doc, editor) {
  const st = doc.documentElement.style, t = PV.mod.tinta, v = t && leggibile(t, chiaroOra());
  const metti = (k, x) => (v ? st.setProperty(k, x) : st.removeProperty(k));
  metti('--accent', v);
  if (editor) { metti('--accent-fg', chiaroOra() ? '#ffffff' : '#0e1116'); metti('--accent-soft', 'color-mix(in srgb,' + v + ' 20%,' + (chiaroOra() ? '#ffffff' : '#14171c') + ')'); }
  else if (doc === document) metti('--accent-scuro', t && leggibile(t, false));
}
function tingiCornice(f) { try { if (f.contentDocument && f.contentDocument.documentElement) tingi(f.contentDocument, f.id !== 'wframe'); } catch (e) { /* non ancora pronta: ci pensa il suo load */ } }
function paintTinta() { tingi(document); for (const f of document.querySelectorAll('iframe')) tingiCornice(f); }
document.addEventListener('load', e => { if (e.target.tagName === 'IFRAME') tingiCornice(e.target); }, true);
new MutationObserver(paintTinta).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
/* tinta (0-360), forza (0-1), luce (0-1) */
function daHsv(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return inHex([f(5), f(3), f(1)]); }
function inHsv(x) { const [r, g, b] = inRgb(x).map(y => y / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, v ? d / v : 0, v]; }
let rotella = false;
function sceltaTinta(c) {
  const r = el('div', 'imp tinta'), z = el('div', 'tinte'), ora = PV.mod.tinta || VERDE; r.appendChild(el('span', null, 'Colore dei dettagli')); r.appendChild(z); c.appendChild(r);
  const pronti = [['Verde', VERDE], ['Smeraldo', '#35c98a'], ['Acqua', '#45c1c9'], ['Azzurro', '#7fb2e6'], ['Blu', '#5b8def'], ['Viola', '#a78bfa'], ['Rosa', '#f08fb8'],
    ['Rosso', '#f0716a'], ['Arancio', '#f0954a'], ['Giallo', '#e6c04a'], ['Lime', '#a9c75a'], ['Sabbia', '#cdb08a'], ['Grigio', '#98a1ae']];
  for (const [n, x] of pronti) { const b = bt('tin' + (x === ora ? ' on' : ''), '', () => { PV.mod.tinta = x === VERDE ? '' : x; salvaPV(); paintMod(); tutto(); }, null, n); b.setAttribute('aria-pressed', x === ora); b.style.background = x; z.appendChild(b); }
  const suo = !pronti.some(p => p[1] === ora), b = bt('tin arco' + (suo ? ' on' : ''), '', () => { rotella = !rotella; tutto(); }, null, 'Scegli un colore dalla rotella'); b.setAttribute('aria-expanded', rotella); z.appendChild(b);
  if (!rotella) return;
  const L = 220, q = el('div', 'rota'), d = el('div', 'disco'), cv = el('canvas'), p = el('i'), lu = el('input'), sotto = el('div', 'rotas'), prova = el('b', 'rotac'), nt = el('p', 'nt');
  let [h, s, v] = inHsv(ora);
  cv.width = cv.height = L; const g = cv.getContext('2d'), im = g.createImageData(L, L), R = L / 2;
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const X = x + .5 - R, Y = y + .5 - R, k = Math.hypot(X, Y) / R; if (k > 1) continue; const a = inRgb(daHsv((Math.atan2(Y, X) * 180 / Math.PI + 360) % 360, k, 1)), i = (y * L + x) * 4; im.data.set([a[0], a[1], a[2], 255], i); }
  g.putImageData(im, 0, 0);
  lu.type = 'range'; lu.min = 20; lu.max = 100; lu.setAttribute('aria-label', 'Più scuro o più chiaro'); lu.value = Math.round(v * 100);
  const mostraT = () => {
    const x = daHsv(h, s, v), y = leggibile(x, chiaroOra()), a = h * Math.PI / 180; p.style.left = 50 + Math.cos(a) * s * 50 + '%'; p.style.top = 50 + Math.sin(a) * s * 50 + '%'; p.style.background = x;
    lu.style.background = 'linear-gradient(90deg,' + daHsv(h, s, .2) + ',' + daHsv(h, s, 1) + ')'; prova.style.background = y;
    nt.textContent = x === y ? '' : 'Così com\'è si leggerebbe male: nell\'app è un po\' più ' + (chiaroOra() ? 'scuro.' : 'chiaro.');
  };
  const cambiaT = () => { PV.mod.tinta = daHsv(h, s, v); mostraT(); paintTinta(); b.classList.add('on'); for (const o of z.children) if (o !== b) { o.classList.remove('on'); o.setAttribute('aria-pressed', false); } };
  const tocca = e => { const o = d.getBoundingClientRect(), X = (e.clientX - o.left) / o.width * 2 - 1, Y = (e.clientY - o.top) / o.height * 2 - 1; h = (Math.atan2(Y, X) * 180 / Math.PI + 360) % 360; s = Math.min(1, Math.hypot(X, Y)); if (v < .35) { v = .85; lu.value = 85; } cambiaT(); };
  let giu = false;
  d.addEventListener('pointerdown', e => { giu = true; try { d.setPointerCapture(e.pointerId); } catch (x) { /* va lo stesso */ } tocca(e); e.preventDefault(); });
  d.addEventListener('pointermove', e => { if (giu) tocca(e); });
  for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, () => { if (giu) { giu = false; salvaPV(); } });
  lu.addEventListener('input', () => { v = lu.value / 100; cambiaT(); }); lu.addEventListener('change', salvaPV);
  d.appendChild(cv); d.appendChild(p); q.appendChild(d); sotto.appendChild(lu); sotto.appendChild(prova); q.appendChild(sotto); q.appendChild(nt); c.appendChild(q); mostraT();
}
if (PV.mod.col) { PV.mod.tinta = PV.mod.col === 'blu' ? '#7fb2e6' : '#98a1ae'; delete PV.mod.col; salvaPV(); }

/* ------------------------------------------------------ la pool e i clienti --- */
for (const r of RADICI) r.nome = r.mie ? 'My Companies' : 'Clients';
/* Di base la pool mostra solo le task senza cliente. Col pulsante Client, prima delle mie, quelle divise
   cliente per cliente. Le due tendine My companies e Clients restano come sono. */
{
  const v = $('tutte').closest('.switch'), n = v.cloneNode(true); v.replaceWith(n);     /* via il vecchio Scheduled */
  const i = n.querySelector('input'); n.querySelector('span').textContent = 'Client'; vedeSchedulate = false; i.checked = !!PV.mod.cli;
  i.addEventListener('change', () => { PV.mod.cli = i.checked; salvaPV(); paintDrawer(); $('drawerList').scrollTop = 0; });
}
const _pool = paintDrawer;
paintDrawer = () => {
  _pool(); const box = $('drawerList'), per = new Map();
  for (const h of [...box.querySelectorAll('.grpsub')]) {
    const u = h.nextElementSibling;
    for (const li of [...u.children]) { const x = findTask(li.dataset.task), k = x && !x.evento && x.cliente; if (!k) continue; if (!per.has(k)) per.set(k, []); per.get(k).push(li); li.remove(); }
    if (!u.children.length) { h.remove(); u.remove(); }
  }
  /* le linee rimaste senza niente sotto */
  for (const g of [...box.querySelectorAll('.rankgap')]) if (!g.nextElementSibling || g.nextElementSibling.classList.contains('rankgap')) g.remove();
  const primo = box.querySelector('.rankgap');
  if (!PV.mod.cli) { if (!primo && !box.querySelector('.vuoto:not(.vuotocli)')) box.appendChild(el('p', 'vuoto', 'Nessuna task tua nella pool')); return; }
  const z = el('div', 'percli');
  for (const cl of CLIENTI.filter(x => !x.mia).concat(CLIENTI.filter(x => x.mia))) {
    const l = per.get(cl.id); if (!l) continue;
    const h = el('div', 'clin'); h.appendChild(el('b', null, cl.nome)); z.appendChild(h);
    const u = el('ul', 'trows'); for (const li of l) u.appendChild(li); z.appendChild(u);
  }
  if (!z.childNodes.length) z.appendChild(el('p', 'vuoto', 'Nessuna task dei clienti nella pool'));
  if (primo) { z.appendChild(el('div', 'clin mie')).appendChild(el('b', null, 'Le mie task')); primo.replaceWith(z); } else box.appendChild(z);
};

/* ------------------------------------------------- calendario, per finta --- */
function caricaEventi() {
  if (!window.PROVA) {                 /* gli appuntamenti scritti qui si uniscono a quelli di Google */
    if (!cal || !cal.days) return;
    for (const k in cal.days) if (Array.isArray(cal.days[k])) cal.days[k] = cal.days[k].filter(e => !e.mio);
    for (const e of PV.eventi) (cal.days[e.k] = cal.days[e.k] || []).push(Object.assign({ mio: true }, e));
    for (const k in cal.days) if (Array.isArray(cal.days[k])) cal.days[k].sort((a, b) => String(a.start).localeCompare(String(b.start)));
    return;
  }
  const days = {};
  for (let n = -30; n <= 30; n++) days[dayKey(shift(today(), n))] = [];
  for (const e of PV.eventi) if (days[e.k]) days[e.k].push(e);
  for (const k in days) days[k].sort((a, b) => a.start.localeCompare(b.start));
  cal = { generatedAt: 'prova', days: days }; calAt = Date.now(); calErr = false; loaded = true;
}
if (window.PROVA) { loadCalendar = async () => {}; pullTasks = async () => {}; pushTasks = async () => {}; loadBeat = async () => {}; }

/* ------------------------------------------------- testata e barra bassa --- */
(() => {
  const d = document.querySelector('.daybar');
  const n = el('span', 'pconta'); n.id = 'pconta'; d.insertBefore(n, $('next')); const g = el('span'); g.id = 'vgio'; d.insertBefore(g, n);
  /* sul PC le viste stanno in riga, senza passare dai tre puntini */
  const z = el('div', 'vpc'); z.id = 'vpc';
  for (const [m, t, f] of [['lista', 'Checklist', () => modoFissa(false)], ['day', 'Giorno', () => modoFissa(true, 'day')], ['week', 'Settimana', () => modoFissa(true, 'week')], ['ed', 'Editor', () => apriRoutine(null)]]) { const b = bt('', t, f); b.dataset.m = m; z.appendChild(b); }
  d.appendChild(z);
  d.appendChild(bt('menu', '⋯', apriMenu, null, 'Altro'));
  $('prev').setAttribute('aria-label', 'Giorno prima'); $('next').setAttribute('aria-label', 'Giorno dopo');

  const nav = el('nav', 'pnav'); nav.id = 'pnav';
  const v = (id, t, i, fn) => { const b = bt('', t, fn, i); b.dataset.v = id; nav.appendChild(b); return b; };
  v('wo', 'Workout', 'wo', () => { const on = !$('wdrawer').classList.contains('open'); chiudiTutto(); if (on) openW(true); paintNav(); });
  v('storico', 'Storico', 'st', () => cambia('storico'));
  const c = bt('grande', '', () => apriVoce({ tipo: 'centrale' }), null, 'Microfono centrale');
  const i = el('i'); i.innerHTML = ico('mic'); c.appendChild(i); nav.appendChild(c);
  v('storie', 'Storie', 'li', () => cambia('storie'));
  v('ta', 'Task', 'ta', () => { const on = !$('drawer').classList.contains('open'); chiudiTutto(); if (on) openMenu(true); paintNav(); });
  document.body.appendChild(nav);
  $('nuova').before(bt('mic', '', () => apriVoce({ tipo: 'task' }), 'mic', 'Detta una task'));
  $('wMod').before(bt('mic', '', () => apriVoce({ tipo: wTab === 'w' ? 'workout' : 'dieta' }), 'mic', 'Detta una modifica'));
})();
const cambia = n => { const era = pagina && pagina.n === n; chiudiTutto(); if (!era) vai(n); };
function paintNav() {
  const q = pagina ? pagina.n : $('wdrawer').classList.contains('open') ? 'wo' : $('drawer').classList.contains('open') ? 'ta' : '';
  for (const b of document.querySelectorAll('#pnav [data-v]')) b.classList.toggle('on', b.dataset.v === q);
  const m = $('vpc'); if (m) for (const b of m.children) b.setAttribute('aria-pressed', b.dataset.m === (!fissa ? 'lista' : vista));
  document.body.classList.toggle('pan', !!q);
  if (!q) riempi();
}
/* sul PC accanto alla giornata c'e' sempre qualcosa: se non si e' scelto altro, le task */
let riempiT = 0;
function riempi() { clearTimeout(riempiT); if (!suPC.matches) return; riempiT = setTimeout(() => { if (suPC.matches && !(fissa && vista === 'week') && !pagina && !$('drawer').classList.contains('open') && !$('wdrawer').classList.contains('open')) openMenu(true); }); }
suPC.addEventListener('change', () => { chiudiTutto(); render(); });
{ const a = openMenu, b = openW; openMenu = on => { a(on); paintNav(); }; openW = on => { b(on); paintNav(); }; }
function chiudiTutto() { chiudiSotto(); openMenu(false); openW(false); $('velo').hidden = true; chiudiPagina(); }
function apriMenu() {
  const g = $('pmenu'); if (g) { g.remove(); return; }
  const m = el('div', 'pmenu'); m.id = 'pmenu';
  const v = (t, f) => m.appendChild(bt('', t, () => { m.remove(); f(); }));
  /* in cima le due visuali, staccate dal resto da una linea spessa */
  const vis = (n, on, f) => { const b = v(n, f); b.setAttribute('aria-pressed', on); if (on) b.appendChild(el('em', null, '✓')); return b; };
  vis('Checklist', !fissa, () => { if (fissa) modoFissa(false); }); const rf = vis('Routine fissa', fissa, () => { if (!fissa) modoFissa(true); });
  if (!fissa) rf.classList.add('ultimo'); else {
    for (const [k, n] of [['day', 'Giorno'], ['week', 'Settimana']]) vis(n, vista === k, () => modoFissa(true, k)).classList.add('vsub');
    v('Editor', () => apriRoutine(null)).classList.add('vsub', 'ultimo');
  }
  if (!fissa) v('Modifica la giornata', () => cambia('modifica'));
  v('Task per domani', () => cambia('domani')); v('La settimana', () => cambia('settimana')); v('Weekly Review', () => cambia('review'));
  v('Clienti', () => cambia('clienti'));
  v('Impostazioni', () => cambia('impostazioni'));
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }));
}

const cambiaTema = chiaro => { document.querySelector('#temaScelta [data-tema=' + (chiaro ? 'light' : 'dark') + ']').click(); tutto(); };

/* ---------------------------------------------------------------- pagine --- */
let pagina = null;
function vai(n, a) { chiudiSotto(); openMenu(false); openW(false); pagina = { n: n, a: a }; PAGINE[n](a); paintNav(); }
function chiudiPagina() { Object.assign(vale, { k: '', v: 'g', n: 2 }); pagina = null; const p = $('pag'); if (p) p.remove(); paintNav(); }
function foglio(tit, indietro, destra) {
  let p = $('pag'); const y = p && p.dataset.t === tit ? p.querySelector('.pagc').scrollTop : 0;
  if (!p) { p = el('section', 'pag'); p.id = 'pag'; document.body.appendChild(p); }
  p.textContent = ''; p.dataset.t = tit;
  const h = el('div', 'pagt'); h.appendChild(bt('ind', '‹', indietro || chiudiPagina, null, 'Indietro')); h.appendChild(el('h2', null, tit));
  if (destra) h.appendChild(destra);
  p.appendChild(h); const c = el('div', 'pagc'); p.appendChild(c); setTimeout(() => { c.scrollTop = y; });
  return c;
}
const apertiSt = {};
const durataP = m => m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min';
/* Un giorno, punto per punto in ordine di ora. Di oggi solo quello che e' gia' passato. */
function puntiDel(k) {
  const l = routineFor(k), c = dayChecks(k), ch = childrenOf(k), posti = {}, d = new Date(), ora = d.getHours() * 60 + d.getMinutes();
  l.forEach((t, i) => { if (t.gws != null) posti[t.gws] = i; });
  return l.map((t, i) => ({
    t: t, i: i, ora: orario(l, i), nome: t.pasto ? nomeTappa(t) : visto(k, t), fatto: !!c[t.id], futuro: k === oggiK() && fineTappa(l, i) > ora,
    task: ch[i].filter(e => e.task || e.mancata).map(e => ({ nome: (e.task || e.mancata).nome, fatto: !!(e.task && c[e.id]) }))
      .concat((archivio[k] || []).filter(x => gwsDi(x.gws).some(g => posti[g] === i)).map(x => ({ nome: x.nome, fatto: true })))
      .concat(lavoro(t) ? inVista(k, t).filter(r => c[chiaveNota(t.id, r)]).map(r => ({ nome: r, fatto: true })) : (PV.rapporti[k] || {})[t.id] && !allena(t) ? (t.nota || '').split('\n').filter(Boolean).map(r => ({ nome: r, fatto: !!c[chiaveNota(t.id, r)] })) : [])
      .concat(((PV.tolte[k] || {})[t.id] || []).map(n => ({ nome: n, tolta: true }))),
    eventi: ch[i].filter(e => !e.task && !e.mancata), rap: (PV.rapporti[k] || {})[t.id]
  })).filter(p => !p.futuro || p.fatto);
}
const traccia = k => routineFor(k).length > 0 && (!!(checks[k] && Object.keys(checks[k]).length));
const completo = k => { const y = tally(k); return y.total > 0 && y.done === y.total; };
/* chiuso: data e conto. Un tocco e si apre, ora per ora. */
function giornoPassato(k) {
  const box = el('div', 'gio'), ap = !!apertiSt[k], y = tally(k), h = bt('giot', '', () => { apertiSt[k] = !ap; tutto(); });
  box.dataset.k = k; h.setAttribute('aria-expanded', ap);
  h.appendChild(el('span', null, lungo(k) + (k === oggiK() ? ' · oggi' : ''))); h.appendChild(el('em', null, y.done + '/' + y.total + (ap ? '  ▴' : '  ▾'))); box.appendChild(h);
  if (!ap) return box;
  const u = el('ul', 'ore');
  for (const p of puntiDel(k)) {
    const li = el('li', p.fatto ? 'f' : 'n'); li.appendChild(el('i', null, p.fatto ? '✓' : '○'));
    const d = el('div'), h = el('p', 'oh'); h.appendChild(el('b', null, p.nome)); h.appendChild(el('span', 'ptime', p.ora)); d.appendChild(h);
    /* le sotto-task in fila, una di fianco all'altra */
    if (p.task.length) { const f = el('p', 'fila'); for (const x of p.task) f.appendChild(el('span', x.tolta ? 'tol' : x.fatto ? '' : 'no', (x.tolta ? '– ' : x.fatto ? '✓ ' : '○ ') + x.nome)); d.appendChild(f); }
    for (const e of p.eventi) {
      const [a, b] = txtB(e.txt).split('–'), se = statoEv(e.evId), v = el('p', 'oh ev' + (se && se.s === 'no' ? ' saltato' : '')); v.appendChild(el('span', 'evn', (!se ? '○ ' : se.s === 'no' ? '✕ ' : '✓ ') + e.title)); v.appendChild(el('span', 'ptime', a + ' · ' + (se && se.s === 'no' ? 'saltato' : durataP(se && se.min || minutesOf(b) - minutesOf(a))))); d.appendChild(v);
      if (PV.esiti[e.evId]) d.appendChild(testoLungo(PV.esiti[e.evId]));
    }
    if (p.rap) d.appendChild(testoLungo(p.rap));
    li.appendChild(d); u.appendChild(li);
  }
  if (!u.childNodes.length) u.appendChild(el('li', '', 'Ancora niente'));
  box.appendChild(u); return box;
}
/* un resoconto lungo: tre righe, un tocco e si legge tutto */
function testoLungo(t) {
  const p = el('p', 'lungo', t); p.addEventListener('click', () => p.classList.toggle('tutto'));
  setTimeout(() => { if (p.scrollHeight > p.clientHeight + 2) p.classList.add('taglia'); }); return p;
}
const lunediDi = k => kPiu(k, -((new Date(k + 'T00:00:00').getDay() + 6) % 7));
const fMese = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const corto = k => fGc.format(new Date(k + 'T00:00:00'));
let stVista = 'giorni', stSett = 0, stMese = 0, stQuanti = 14;
/* ‹ periodo › : avanti solo fino ad adesso */
function sceltaPeriodo(txt, n, set) {
  const d = el('div', 'peri'); d.appendChild(bt('ind', '‹', () => { set(n - 1); tutto(); }, null, 'Prima')); d.appendChild(el('b', null, txt));
  const a = bt('ind', '›', () => { set(n + 1); tutto(); }, null, 'Dopo'); a.disabled = n >= 0; d.appendChild(a); return d;
}
/* la settimana: per ogni giorno, solo quello che ho mancato */
function vistaSettimana(c) {
  const lun = kPiu(lunediDi(oggiK()), stSett * 7), gg = [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(lun, n)).filter(k => k <= oggiK() && traccia(k));
  c.appendChild(sceltaPeriodo(corto(lun).replace(/^\S+ /, '') + ' – ' + corto(kPiu(lun, 6)).replace(/^\S+ /, ''), stSett, v => { stSett = v; }));
  if (!gg.length) { c.appendChild(el('p', 'nt', 'Nessun dato in questa settimana')); return; }
  const chiusi = gg.filter(k => k < oggiK() || completo(k)), si = chiusi.filter(completo).length;
  /* in alto l'anello e i sette giorni; sotto, un riquadro per ogni giorno con quello che manca */
  const t = el('div', 'settv'), an = el('div', 'anello'), gz = el('div', 'settg'); an.style.setProperty('--q', (chiusi.length ? si / chiusi.length * 100 : 0) + '%'); an.appendChild(el('b', null, si + '/' + chiusi.length)); an.setAttribute('role', 'img'); an.setAttribute('aria-label', 'Checklist completa ' + si + ' giorni su ' + chiusi.length); t.appendChild(an);
  for (let n = 0; n < 7; n++) { const k = kPiu(lun, n), c1 = gg.indexOf(k) >= 0, y = c1 && tally(k), d = el('span', c1 && completo(k) ? 'pieno' : c1 ? '' : 'spento'); d.appendChild(el('small', null, 'LMMGVSD'[n])); d.appendChild(el('i', null, !c1 ? '' : completo(k) ? '✓' : String(y.total - y.done))); gz.appendChild(d); }
  t.appendChild(gz); c.appendChild(t);
  for (const k of gg) {
    const u = el('ul', 'no'), y = tally(k);
    for (const p of puntiDel(k)) { if (!p.fatto) u.appendChild(el('li', '', p.nome)); for (const x of p.task) if (!x.fatto && !x.tolta) u.appendChild(el('li', p.fatto ? '' : 'so', x.nome + (p.fatto ? ' · ' + p.nome : '')));
      for (const e of p.eventi) { const se = statoEv(e.evId); if (!se || se.s === 'no') u.appendChild(el('li', (p.fatto ? '' : 'so') + (se ? ' saltato' : ''), e.title + (se ? ' · saltato' : ''))); } }
    const b = el('div', 'gio riq' + (u.childNodes.length ? '' : ' tuttook')), h = bt('giot', '', () => vaiGiorno(k)); h.appendChild(el('span', null, lungo(k) + (k === oggiK() ? ' · oggi' : ''))); h.appendChild(el('em', null, completo(k) ? '✓' : y.done + '/' + y.total)); b.appendChild(h);
    if (u.childNodes.length) b.appendChild(u); c.appendChild(b);
  }
}
/* il mese: quante volte tutta la checklist, e il calendario dei giorni */
function vistaMese(c) {
  const o = today(), m = new Date(o.getFullYear(), o.getMonth() + stMese, 1), gg = [];
  for (let d = new Date(m); d.getMonth() === m.getMonth(); d = shift(d, 1)) gg.push(dayKey(d));
  c.appendChild(sceltaPeriodo(fMese.format(m), stMese, v => { stMese = v; }));
  const con = gg.filter(k => traccia(k) && (k < oggiK() || (k === oggiK() && completo(k)))), si = con.filter(completo).length;
  const b = el('div', 'mesen'); b.appendChild(el('b', null, String(si))); b.appendChild(el('span', null, (si === 1 ? 'volta' : 'volte') + ' ho rispettato tutta la checklist, su ' + con.length + ' giorni')); c.appendChild(b);
  const g = el('div', 'cale'); for (const x of ['L', 'M', 'M', 'G', 'V', 'S', 'D']) g.appendChild(el('em', null, x));
  for (let n = (m.getDay() + 6) % 7; n > 0; n--) g.appendChild(el('span'));
  for (const k of gg) {
    const dati = k <= oggiK() && traccia(k), y = dati ? tally(k) : null, x = bt('cg' + (dati && completo(k) ? ' pieno' : ''), '', dati ? () => vaiGiorno(k) : null, null, lungo(k) + (y ? ', ' + y.done + ' su ' + y.total : ''));
    x.disabled = !dati; x.appendChild(el('b', null, String(+k.slice(8)))); x.appendChild(el('small', null, !dati ? '' : completo(k) ? '✓' : y.done + '/' + y.total)); g.appendChild(x);
  }
  c.appendChild(g); 
}
function vaiGiorno(k) {
  stVista = 'giorni'; apertiSt[k] = true; stQuanti = Math.max(stQuanti, Math.round((today() - new Date(k + 'T00:00:00')) / 86400000) + 3);
  vai('storico'); setTimeout(() => { const n = document.querySelector('.gio[data-k="' + k + '"]'); if (n) n.scrollIntoView({ block: 'start' }); }, 20);
}
let cerca = '';
const PAGINE = {
  storico() {
    const c = foglio('Storico'), z = el('div', 'viste');
    for (const [v, n] of [['giorni', 'Giorni'], ['sett', 'Settimana'], ['mese', 'Mese']]) { const b = bt(stVista === v ? 'on' : '', n, () => { stVista = v; tutto(); $('pag').querySelector('.pagc').scrollTop = 0; }); b.setAttribute('aria-pressed', stVista === v); z.appendChild(b); }
    c.appendChild(z);
    if (stVista === 'sett') vistaSettimana(c); else if (stVista === 'mese') vistaMese(c);
    else {
      let resta = false;
      for (let n = 0; n < 60; n++) { const k = kPiu(oggiK(), -n); if (n && !traccia(k)) continue; if (n >= stQuanti) { resta = true; break; } c.appendChild(giornoPassato(k)); }
      if (resta) c.appendChild(bt('pb', 'Giorni prima', () => { stQuanti += 14; tutto(); }));
    }
    
  },
  storie() {
    const c = foglio('Storie'), r = el('div', 'cerca'), i = el('input', 'campo'); i.type = 'search'; i.placeholder = 'Cerca il nome della storia'; i.value = cerca;
    r.appendChild(i); c.appendChild(r);
    const a = el('div', 'azs'), f = (acc, cap, fn) => { const x = el('input'); x.type = 'file'; x.accept = acc; if (cap) x.setAttribute('capture', 'environment'); x.addEventListener('change', () => x.files[0] && fn(x.files[0])); x.click(); };
    a.appendChild(bt('pb', 'Scrivi', () => nuovaStoria('', 'scritta')));
    a.appendChild(bt('pb', 'Detta', () => apriVoce({ tipo: 'storia' }), 'mic'));
    a.appendChild(bt('pb', 'Foto', () => f('image/*', true, x => leggiFile(x, 'readAsDataURL', u => nuovaStoria('', 'foto', u)))));
    a.appendChild(bt('pb', 'File', () => f('.txt,.md,text/plain', false, x => leggiFile(x, 'readAsText', u => nuovaStoria(u, 'file')))));
    c.appendChild(a); const box = el('div'); c.appendChild(box);
    const dis = () => { box.textContent = ''; const q = norma(cerca); const v = PV.storie.filter(s => norma(s.titolo).includes(q));
      for (const s of v) { const b = bt('storia', '', () => vai('storia', s.id)); b.appendChild(el('b', null, s.titolo || 'Senza titolo')); b.appendChild(el('p', null, s.testo || 'Foto')); box.appendChild(b); }
      if (!v.length) box.appendChild(el('p', 'nt', 'Nessuna storia con questo nome')); };
    i.addEventListener('input', () => { cerca = i.value; dis(); }); dis();
  },
  storia(id) {
    const s = PV.storie.find(x => x.id === id); if (!s) return vai('storie');
    const c = foglio('Storia', () => vai('storie'), bt('pb', 'Elimina', () => { const f = foto(); PV.storie = PV.storie.filter(x => x !== s); salvaPV(); vai('storie'); annullabile('Storia eliminata', f); }));
    const t = el('input', 'campo'); t.value = s.titolo; t.placeholder = 'Titolo'; t.setAttribute('aria-label', 'Titolo');
    const rt = el('div', 'titolo'), sp = el('div', 'chips spunti'); rt.appendChild(t);
    rt.appendChild(bt('tk', '', () => {
      if (sp.childNodes.length) { sp.textContent = ''; return; }
      const v = spuntiTitolo(x.value);
      for (const q of v) sp.appendChild(bt('chip', q, () => { t.value = q; sv(); sp.textContent = ''; }));
      if (!v.length) sp.appendChild(el('p', 'nt', 'La storia è vuota'));
    }, 'lu', 'Spunti per il titolo')); c.appendChild(rt); c.appendChild(sp);
    if (s.img) { const g = el('img'); g.src = s.img; g.alt = 'Foto della storia'; c.appendChild(g);  }
    const x = el('textarea', 'commento'); x.value = s.testo; x.setAttribute('aria-label', 'Testo'); c.appendChild(x);
    c.appendChild(bt('pb', 'Continua a dettare', () => apriVoce({ tipo: 'storia', id: id }), 'mic'));
    const sv = () => { if (t.value !== s.titolo) s.proposto = false; s.titolo = t.value; s.testo = x.value; salvaPV(); };
    t.addEventListener('input', sv); x.addEventListener('input', sv);
  },
  domani() {
    const k = kPiu(oggiK(), 1), c = foglio('Task per domani', null, bt('tk grandino', '', () => apriVoce({ tipo: 'domani' }), 'mic', 'Detta le task per domani'));
    const n = contoG(k); c.appendChild(numeri([[n.task, 'task'], [n.a, 'importanti (A)'], [n.ev, n.ev === 1 ? 'incontro' : 'incontri']]));
    const q = el('p', 'nt vgr', lungo(k)); if (PV.ver[wdDi(k)]) q.appendChild(tastoWC(k)); c.appendChild(q);
    c.appendChild(sessGiorno(k));
  },
  settimana() { const c = foglio('La settimana', null, bt('tk grandino', '', () => apriVoce({ tipo: 'settimana' }), 'mic', 'Detta la settimana')); griglia(c); },
  review() {
    const c = foglio('Weekly Review'), nomi = ['Com\'è andata', 'Clienti'], z = el('div', 'viste due');
    nomi.forEach((n, i) => { const b = bt(revPasso === i ? 'on' : '', n, () => { revPasso = i; tutto(); }); b.setAttribute('aria-pressed', revPasso === i); z.appendChild(b); });
    c.appendChild(z); [revAndata, revClienti][revPasso](c);
  },
  clienti() {
    const c = foglio('Clienti');
    const scrivi = () => { tstore.clienti = CLIENTI.map(x => Object.assign({}, x)); touch(); saveLocal(); tutto(); };
    for (const [mia, tit, nuovo] of [[false, 'Clienti', 'Nuovo cliente'], [true, 'Le mie attività', 'Nuova attività']]) {
      c.appendChild(el('h3', null, tit));
      for (const x of CLIENTI.filter(y => !!y.mia === mia && (mia || attivo(y)))) {
        const r = el('div', 'cli'), n = el('input'), g = el('input', 'tag'); n.value = x.nome; g.value = x.tag || ''; g.placeholder = 'tipo'; n.maxLength = 60; g.maxLength = 30;
        n.setAttribute('aria-label', 'Nome'); g.setAttribute('aria-label', 'Tipo di lavoro di ' + x.nome);
        n.addEventListener('change', () => { const v = n.value.trim(); if (v) { x.nome = v; scrivi(); } else n.value = x.nome; });
        g.addEventListener('change', () => { const v = g.value.trim(); if (v) x.tag = v; else delete x.tag; scrivi(); });
        for (const i of [n, g]) i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
        r.appendChild(n); r.appendChild(g); r.appendChild(bt('tk', '×', () => { const f = foto(); togliCliente(x.id); scrivi(); annullabile(x.nome + ' tolto', f); }, null, 'Togli ' + x.nome)); c.appendChild(r);
      }
      const r = el('div', 'cli nuovo'), n = el('input'); n.placeholder = nuovo; n.maxLength = 60; n.setAttribute('aria-label', nuovo);
      const ag = () => { const v = n.value.trim(); if (!v) return n.focus(); nuovoCliente(v, mia); scrivi(); };
      n.addEventListener('keydown', e => { if (e.key === 'Enter') ag(); }); r.appendChild(n); r.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); c.appendChild(r);
    }
    c.classList.add('conbolla'); const v = CLIENTI.filter(x => !x.mia), bo = bt('bolla', 'Attivi', scegliAttivi); bo.appendChild(el('b', null, v.filter(attivo).length + '/' + v.length)); $('pag').appendChild(bo);
  },
  impostazioni() {
    const c = foglio('Impostazioni'), html = document.documentElement;
    const scelta = (t, v, ora, f) => { const r = el('div', 'imp'); r.appendChild(el('span', null, t)); const z = el('div', 'seg'); for (const [n, x] of v) { const b = bt(x === ora ? 'on' : '', n, () => { f(x); tutto(); }); b.setAttribute('aria-pressed', x === ora); z.appendChild(b); } r.appendChild(z); c.appendChild(r); };
    scelta('Tema', [['Scuro', false], ['Chiaro', true]], html.dataset.theme === 'light', x => cambiaTema(x));
    scelta('Orario dei punti', [['A destra', ''], ['Sotto il nome', 'sotto']], PV.mod.ora || '', x => { PV.mod.ora = x; salvaPV(); paintMod(); });
    sceltaTinta(c);
    scelta('Scala di grigi', [['Sì', true], ['No', false]], html.classList.contains('grigio'), x => html.classList.toggle('grigio', x));
    const riga = (t, f) => { const b = bt('imp', '', f); b.appendChild(el('span', null, t)); b.appendChild(el('em', null, '›')); c.appendChild(b); };
    chiaviImp(c);
    riga('Guarda il widget', () => vai('widget'));
    if (window.PROVA) riga('Ricomincia la prova da capo', () => { localStorage.removeItem('prova-ver'); localStorage.removeItem('prova-bozza'); location.reload(); });
    
  },
  widget() {
    const c = foglio('Il widget', () => vai('impostazioni')); 
    const t = el('div', 'tel'), w = el('div', 'wid'); w.id = 'widget-vivo'; t.appendChild(w); c.appendChild(t); disegnaWidget(w, true);
  }
};
/* le chiavi: Groq, Anthropic, GitHub e quella che cifra i dati. Nella prova si salvano soltanto, a parte: l'app non le legge e non esce niente */
const CHIAVI_KEY = 'prova-chiavi';
function chiaviImp(c) {
  const leggi = () => { try { return JSON.parse(localStorage.getItem(CHIAVI_KEY)) || {}; } catch (e) { return {}; } };
  const V = window.chiaviVere, tit = el('p', 'grp chvt', 'Chiavi'); c.appendChild(tit); if (V) { const s = el('em', null, gwStato()); s.id = 'chvStato'; tit.appendChild(s); }
  for (const [id, nome, ph] of [['groq', 'Groq', 'gsk_…'], ['anthropic', 'Anthropic', 'sk-ant-…'], ['github', 'GitHub', 'github_pat_…'], ['dati', 'Crittografia', 'DATA_KEY']]) {
    const r = el('div', 'imp chv'), q = el('input', 'campo'), b = bt('pb', 'Copia', async () => {
      try { await navigator.clipboard.writeText(q.value); b.textContent = 'Copiata'; } catch (e) { q.type = 'text'; q.focus(); q.select(); let si = false; try { si = document.execCommand('copy'); } catch (e2) { /* si copia a mano */ } b.textContent = si ? 'Copiata' : 'Copia a mano'; }
      setTimeout(() => { b.textContent = 'Copia'; q.type = 'password'; }, 2500);
    });
    q.type = 'password'; q.autocomplete = 'off'; q.spellcheck = false; q.placeholder = ph; q.value = (V ? V.leggi(id) : leggi()[id]) || ''; q.setAttribute('aria-label', 'Chiave ' + nome); b.hidden = !q.value;
    if (V) { q.addEventListener('input', () => { b.hidden = !q.value.trim(); }); q.addEventListener('change', () => V.scrivi(id, q.value.trim())); } else q.addEventListener('input', () => { const x = leggi(), v = q.value.trim(); if (v) x[id] = v; else delete x[id]; localStorage.setItem(CHIAVI_KEY, JSON.stringify(x)); b.hidden = !v; });
    r.appendChild(el('span', null, nome)); r.appendChild(q); r.appendChild(b); c.appendChild(r);
  }
}
/* ---- quello che viene: si capisce a colpo d'occhio, numeri prima e parole dopo ---- */
let revPasso = 0, settAperto = null;
function paintMod() { document.body.dataset.ora = PV.mod.ora || ''; paintTinta(); }
function nuovoCliente(nome, mia) { const x = { id: 'c' + newId(), nome: maiu(nome) }; if (mia) x.mia = true; CLIENTI.push(x); tstore.clienti = CLIENTI.map(y => Object.assign({}, y)); }
function togliCliente(id) {
  CLIENTI.splice(CLIENTI.findIndex(x => x.id === id), 1); tstore.clienti = CLIENTI.map(y => Object.assign({}, y));
  tstore.tasks = tstore.tasks.filter(t => !(t.evento && t.cliente === id)); for (const t of tstore.tasks) if (t.cliente === id) t.cliente = null;
}
function contoG(k) { const l = childrenOf(k).flat(), t = l.filter(e => e.task); return { task: t.length, a: t.filter(e => e.task.rank === 'A').length, ev: l.filter(e => !e.task && !e.mancata).length }; }
function numeri(l) { const d = el('div', 'numeri'); for (const [n, t] of l) { const x = el('div', n ? '' : 'zero'); x.appendChild(el('b', null, String(n))); x.appendChild(el('span', null, t)); d.appendChild(x); } return d; }
const rango = r => el('span', 'rank r' + r, r);
/* le sessioni di un giorno, con lo stile della checklist */
function sessGiorno(k) {
  const l = routineFor(k), ch = childrenOf(k), box = el('div', 'sess');
  l.forEach((t, i) => {
    if (!lavoro(t) && !ch[i].length) return;
    const n = ch[i].filter(e => e.task).length, d = el('div', 'se' + (ch[i].length ? '' : ' vuota')), r = el('div', 'pr');
    r.appendChild(el('b', 'nq', lavoro(t) ? String(n) : '')); r.appendChild(el('span', 'pnome', visto(k, t))); r.appendChild(el('span', 'ptime', orario(l, i)));
    if (lavoro(t)) { const z = el('span', 'tks'); z.appendChild(bt('tk', '', () => apriVoce({ tipo: 'programma', k: k, id: t.id }), 'mic', 'Detta le task di ' + nomeTappa(t))); z.appendChild(bt('tk', '', () => openPesca(t.gws, k), 'pi', 'Aggiungi una task a ' + nomeTappa(t))); r.appendChild(z); }
    d.appendChild(r); const u = el('ul', 'bul');
    if (lavoro(t)) for (const x of inVista(k, t)) { const li = el('li'); li.appendChild(el('span', 'x', x)); u.appendChild(li); }
    for (const e of inOrdine(ch[i], l, i)) {
      const li = el('li', e.task ? 'tt' : 'ev'), o = e.task && oraDi(e.task, l, i); if (e.task) li.appendChild(rango(e.task.rank));
      li.appendChild(el('span', 'x', e.task ? e.task.nome : e.mancata ? e.mancata.nome : e.title)); if (!e.task && !e.mancata) li.appendChild(el('b', 'ptime', txtB(e.txt.split('–')[0])));
      if (o) li.appendChild(el('b', 'ptime', oraT(o)));
      if (e.task) li.addEventListener('click', () => apriSotto(k, t.id)); u.appendChild(li);
    }
    if (u.childNodes.length) d.appendChild(u); box.appendChild(d);
  });
  return box;
}
/* sette giorni per quattro sessioni: in ogni quadretto, quante task */
function griglia(c) {
  const gg = [1, 2, 3, 4, 5, 6, 7].map(n => kPiu(oggiK(), n)), tot = gg.map(contoG), z = el('div', 'gri');
  c.appendChild(numeri([[tot.reduce((a, x) => a + x.task, 0), 'task'], [tot.reduce((a, x) => a + x.ev, 0), tot.reduce((a, x) => a + x.ev, 0) === 1 ? 'incontro' : 'incontri'], [tot.filter(x => !x.task).length, 'giorni senza task']]));
  const h = el('div', 'gr gt'); for (const x of ['', 'Golden', '2', '3', 'Easiest']) h.appendChild(el('span', null, x)); z.appendChild(h);
  gg.forEach(k => {
    const l = routineFor(k), ch = childrenOf(k), r = bt('gr' + (settAperto === k ? ' on' : ''), '', () => { settAperto = settAperto === k ? null : k; tutto(); }), ev = ch.flat().filter(e => !e.task && !e.mancata), w = el('span', 'gg');
    r.setAttribute('aria-expanded', settAperto === k); r.dataset.k = k; w.appendChild(el('b', null, corto(k).split(' ')[0])); w.appendChild(document.createTextNode(' ' + +k.slice(8))); r.appendChild(w);
    for (let g = 0; g < 4; g++) { const i = l.findIndex(t => t.gws === g), n = i < 0 ? 0 : ch[i].filter(e => e.task).length; r.appendChild(el('span', 'gq' + (i < 0 ? ' manca' : n ? ' p' + Math.min(3, n) : ''), i < 0 ? '' : n ? String(n) : '·')); }
    z.appendChild(r);
    for (const e of ev) { const p = el('p', 'gev'); p.appendChild(el('b', null, txtB(e.txt.split('–')[0]))); p.appendChild(document.createTextNode(' ' + e.title)); z.appendChild(p); }
    if (settAperto === k) { const d = el('div', 'gap'); if (PV.ver[wdDi(k)]) { const q = el('div', 'vgr'); q.appendChild(tastoWC(k)); d.appendChild(q); } d.appendChild(sessGiorno(k)); d.appendChild(bt('apri', 'Vai al giorno ›', () => { chiudiTutto(); goTo(new Date(k + 'T00:00:00')); window.scrollTo(0, 0); })); z.appendChild(d); }
  });
  c.appendChild(z); 
}
/* com'e' andata: i sette giorni, cosa e' saltato piu' spesso, le task non fatte */
function revAndata(c) {
  const gg = [7, 6, 5, 4, 3, 2, 1].map(n => kPiu(oggiK(), -n)).filter(traccia), si = gg.filter(completo).length, m = {}, t = [];
  const b = el('div', 'mesen'); b.appendChild(el('b', null, si + '/' + gg.length)); b.appendChild(el('span', null, 'giorni con tutta la checklist')); c.appendChild(b);
  const g = el('div', 'cale'); for (const k of gg) { const y = tally(k), x = bt('cg' + (completo(k) ? ' pieno' : ''), '', () => vaiGiorno(k), null, lungo(k) + ', ' + y.done + ' su ' + y.total); x.appendChild(el('b', null, corto(k).split(' ')[0])); x.appendChild(el('small', null, completo(k) ? '✓' : y.done + '/' + y.total)); g.appendChild(x); } c.appendChild(g);
  for (const k of gg) for (const p of puntiDel(k)) { if (!p.fatto) { const n = nomeTappa(p.t); m[n] = (m[n] || 0) + 1; } for (const x of p.task.filter(y => !y.tolta).concat(p.eventi.filter(e => (statoEv(e.evId) || {}).s !== 'ok').map(e => ({ nome: e.title + (statoEv(e.evId) ? ' (saltato)' : '') })))) if (!x.fatto) { const v = t.find(y => y[0] === x.nome); if (v) v[1] += ', ' + corto(k).split(' ')[0]; else t.push([x.nome, corto(k).split(' ')[0]]); } }
  const l = Object.entries(m).sort((x, y) => y[1] - x[1]);
  c.appendChild(el('h3', null, 'Punti mancati')); if (!l.length) c.appendChild(el('p', 'nt', 'Nessuno'));
  for (const [n, q] of l) { const r = el('div', 'manc'); r.appendChild(el('span', null, n)); const z = el('i'); z.style.width = q * 22 + 'px'; r.appendChild(z); r.appendChild(el('b', null, q === 1 ? '1 volta' : q + ' volte')); c.appendChild(r); }
  c.appendChild(el('h3', null, 'Task non fatte')); if (!t.length) c.appendChild(el('p', 'nt', 'Nessuna'));
  for (const [n, q] of t) { const r = el('div', 'manc'); r.appendChild(el('span', null, n)); r.appendChild(el('b', null, q)); c.appendChild(r); }
}
/* ---- tutte le sotto-task di un punto, in una bolla nella parte alta dello schermo, alta quanto serve:
   una riga a testa, e la riga toccata mostra i suoi comandi ---- */
/* la descrizione di una sessione di lavoro non e' una task: sta dietro un tasto in cima, chiuso ogni volta che si apre la
   finestra. Con la matita si puo' anche scrivere */
const descAperte = new Set();
function rigaDescr(k, t, scrivi) {
  const b = el('div', 'dsc'), ap = descAperte.has(k + t.id), x = righeN(t).filter(q => !inVista(k, t).includes(q)).join('\n');
  const q = bt('dscb', 'Descrizione', () => { if (ap) descAperte.delete(k + t.id); else descAperte.add(k + t.id); tutto(); }); q.setAttribute('aria-expanded', ap); b.appendChild(q); if (!ap) return b;
  if (!scrivi) { b.appendChild(el('p', 'dsct', x)); return b; }
  const a = el('textarea', 'estx'); a.value = x; a.rows = 1; a.setAttribute('aria-label', 'Descrizione di ' + nomeTappa(t)); a.addEventListener('input', postoSotto); a.addEventListener('change', () => scrivi(a.value.split('\n').map(y => y.trim()).filter(Boolean))); b.appendChild(a); return b;
}
function apriSotto(k, id, mod) { chiudiSotto(); descAperte.clear(); stb = { k: k, id: id, mod: !!mod }; disSotto(); }
function chiudiSotto() { Object.assign(vale, { k: '', v: 'g', n: 2 }); const f = document.activeElement; if (f && f.closest && f.closest('#stbv')) f.blur(); stb = null; const v = $('stbv'); if (v) v.remove(); }
/* a meta' dello schermo (Simone, 24 dicembre 2026), sempre tutta dentro, anche con la tastiera aperta */
function postoSotto() {
  const b = document.querySelector('.stb'), q = window.visualViewport, h = q ? q.height : innerHeight, su = q ? q.offsetTop : 0; if (!b) return;
  b.style.maxHeight = h - 20 + 'px'; b.style.top = su + Math.max(10, Math.round((h - b.offsetHeight) / 2)) + 'px';
}
if (window.visualViewport) for (const n of ['resize', 'scroll']) visualViewport.addEventListener(n, postoSotto);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stb && !document.querySelector('dialog[open]')) chiudiSotto(); });
/* i comandi di una sotto-task: importanza, cliente, sessione, orario. Nell'editor (ed0) l'ordine e la × ci sono gia' */
function comandi(k, t, l, i, e, a, mie, salva, ed0) {
    const x = e.task, o = PV.orari[x.id];
    const g = el('div', 'srd'), sel = (lab, gruppi, val, fn) => { const s = el('select'); s.setAttribute('aria-label', lab); const met = (p, [v, n]) => { const q = el('option', null, n); q.value = v; q.selected = v === val; p.appendChild(q); }; for (const y of gruppi) if (y.g) { const q = el('optgroup'); q.label = y.g; y.v.forEach(z => met(q, z)); s.appendChild(q); } else met(s, y); s.addEventListener('change', () => fn(s.value)); return s; };
    g.appendChild(sel('Importanza', ['A', 'B', 'C'].map(y => [y, y]), x.rank, v => { x.rank = v; salva(); }));
    g.appendChild(sel('Cliente', [['', 'Nessun cliente']].concat(CLIENTI.filter(y => attivo(y) || y.mia || y.id === x.cliente).map(y => [y.id, y.nome])), x.cliente || '', v => { x.cliente = v || null; salva(); }));
    const gg = [k].concat([0, 1, 2, 3, 4, 5, 6, 7].map(n => kPiu(oggiK(), n)).filter(y => y !== k)).filter(y => y === k || canSchedule(y));
    g.appendChild(sel('Sessione', [['', 'Pool, senza data']].concat(gg.map(y => ({ g: y === oggiK() ? 'Oggi' : lungo(y), v: sessioniDi(y).map(z => [y + '|' + z.g, z.nome]) }))), k + '|' + t.gws, v => {
      const f = foto(), [kk, gn] = v.split('|'); setCheck(k, e.id, false); delete PV.ordine[x.id];
      if (!v) { x.giorno = null; x.gws = null; } else if (kk === k) x.gws = gwsDi(x.gws).filter(y => y !== t.gws && y !== +gn).concat(+gn); else { x.giorno = kk; x.gws = [+gn]; }
      a.ap = null; salva(); annullabile(v ? 'Spostata' : 'Rimessa nella pool', f);
    }));
    const u = el('div', 'srd due'), h = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), mi = v => { const m = /^(\d+):(\d+)/.exec(v); return m ? +m[1] * 60 + +m[2] : null; };
    const ora = (lab, v) => { const q = el('input'); q.type = 'time'; q.step = 300; q.value = h(v); q.setAttribute('aria-label', lab); q.addEventListener('change', () => { const s = mi(da.value), f = mi(al.value); if (s == null) delete PV.orari[x.id]; else PV.orari[x.id] = f != null && f > s ? { da: s, a: f } : { da: s }; salva(true); }); return q; }, da = ora('Dalle', o && o.da), al = ora('Alle', o && o.a);
    u.appendChild(da); u.appendChild(el('span', null, '–')); u.appendChild(al); u.appendChild(el('span', 'sp'));
    const p = mie.indexOf(e), sposta = q => () => { const y = mie.map(z => z.task.id); y.splice(p, 1); y.splice(p + q, 0, x.id); y.forEach((z, n) => { PV.ordine[z] = n; }); salva(); };
    const su = bt('tk', '↑', sposta(-1), null, 'Più su'), giu = bt('tk', '↓', sposta(1), null, 'Più giù'), conOra = !!oraDi(x, l, i); su.disabled = conOra || p < 1; giu.disabled = conOra || p > mie.length - 2; if (!ed0) { u.appendChild(su); u.appendChild(giu); }
    u.appendChild(bt('pb', 'Altro', () => openEditor(x.id)));
    if (!ed0) u.appendChild(bt('tk', '×', () => { const f = foto(); togliSpunte(x); tstore.tasks = tstore.tasks.filter(y => y !== x); a.ap = null; salva(); annullabile('Eliminata', f); }, null, 'Elimina ' + x.nome));
    const w = el('div', 'srb'); w.appendChild(g); w.appendChild(u); return w;
}
/* il resoconto si legge e si scrive anche a mano */
function resoconto(k, t) {
  const q = el('textarea', 'rap'); q.rows = 1; q.value = (PV.rapporti[k] || {})[t.id] || ''; q.placeholder = 'Resoconto'; q.setAttribute('aria-label', 'Resoconto di ' + nomeTappa(t));
  q.addEventListener('input', () => { const r = PV.rapporti[k] = PV.rapporti[k] || {}, v = q.value.trim(); if (v) r[t.id] = v; else delete r[t.id]; salvaPV(); postoSotto(); }); q.addEventListener('change', () => render()); return q;
}
function disSotto() {
  const a = stb, k = a.k, l = routineFor(k), i = l.findIndex(t => t.id === a.id); if (i < 0) return chiudiSotto();
  const t = l[i], c0 = dayChecks(k), puo = canSchedule(k) && lavoro(t), spunta = k <= oggiK() && isEditable(k), dx = el('span', 'tks');
  if (a.mod) {
    dx.appendChild(bt('tk', '', () => apriVoce({ tipo: 'punto', k: k, id: t.id }), 'mic', 'Modifica a voce ' + nomeTappa(t)));
    dx.appendChild(bt('pb', 'Giornata', () => { if (viewKey !== k) goTo(new Date(k + 'T00:00:00')); vai('modifica'); }));
  } else if (puo) { dx.appendChild(bt('tk', '', () => apriVoce({ tipo: 'programma', k: k, id: t.id }), 'mic', 'Detta altre task')); dx.appendChild(bt('pb', 'Dalla pool', () => openPesca(t.gws, k))); }
  if (canSchedule(k) && (lavoro(t) || t.nota)) { const m = bt('tk' + (a.mod ? ' acceso' : ''), '', () => { a.mod = !a.mod; a.ap = null; tutto(); }, 'pe', a.mod ? 'Torna alle spunte' : 'Modifica'); m.setAttribute('aria-pressed', !!a.mod); dx.appendChild(m); }
  let v = $('stbv'); if (!v) { v = el('div'); v.id = 'stbv'; v.addEventListener('click', ev => { if (ev.target === v) chiudiSotto(); }); document.body.appendChild(v); }
  const vecchia = v.querySelector('.stc'), y0 = vecchia ? vecchia.scrollTop : 0, b0 = el('div', 'stb'), h0 = el('div', 'sth'), c = el('div', 'stc'), n0 = el('h2', null, visto(k, t)); b0.setAttribute('role', 'dialog'); b0.setAttribute('aria-label', visto(k, t));
  n0.appendChild(el('small', null, (k === oggiK() ? '' : lungo(k) + ' · ') + orario(l, i))); dx.appendChild(bt('tk chiu', '×', chiudiSotto, null, 'Chiudi la bolla')); h0.appendChild(n0); h0.appendChild(dx); b0.appendChild(h0); b0.appendChild(c); v.textContent = ''; v.appendChild(b0);
  if (a.mod) { c.appendChild(valePer(k)); c.appendChild(blocco(k, i, a, c, true)); if (allena(t) && k <= oggiK()) c.appendChild(resoconto(k, t)); postoSotto(); c.scrollTop = y0; return; }
  const figli = inOrdine(childrenOf(k)[i], l, i), box = el('div', 'stv');
  const salva = (muto) => { touch(); saveLocal(); salvaPV(); if (muto) { render(); paintDrawer(); } else tutto(); };
  const cas = (key, nome) => { const on = !!c0[key], b = bt('scas' + (on ? ' si' : ''), '✓', () => { riconta(k, (ch, q) => q.id === t.id, () => setCheck(k, key, !on)); salva(); }, null, nome); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', on); b.disabled = !spunta; return b; };
  if (descr(k, t)) c.appendChild(rigaDescr(k, t));
  for (const r of inVista(k, t)) { const d = el('div', 'sr'); d.appendChild(cas(chiaveNota(t.id, r), r)); d.appendChild(el('span', 'sn', r)); box.appendChild(d); }
  const mie = figli.filter(e => e.task);
  for (const e of figli) {
    const d = el('div', 'sr'); box.appendChild(d);
    if (e.mancata) { d.appendChild(el('span', 'scas')); d.appendChild(el('span', 'sn', e.mancata.nome)); d.appendChild(el('span', 'sm', 'non fatta')); continue; }
    if (!e.task) { const se = statoEv(e.evId); d.appendChild(el('span', 'scas' + (se && se.s === 'ok' ? ' si' : ''), '✓')); const n = bt('sn', e.title, () => { if (k <= oggiK()) avantiVoce({ tipo: 'esito', ev: e.evId, nome: e.title, k: k }, ''); }); d.appendChild(n); if (se && se.s === 'no') d.classList.add('salt'); d.appendChild(el('span', 'sm', se && se.s === 'no' ? 'saltato' : txtB(e.txt))); continue; }
    const x = e.task, o = PV.orari[x.id], ap = a.ap === x.id; d.appendChild(cas(e.id, x.nome));
    const apri = () => { a.ap = ap ? null : x.id; tutto(); };
    if (!ap) {
      const n = bt('sn', x.nome, apri); n.setAttribute('aria-expanded', false); if (c0[e.id]) d.classList.add('fatta'); d.appendChild(n);
      const m = [clienteCorto(x.cliente), oraDi(x, l, i) && oraT(o)].filter(Boolean).join(' · '); if (m) d.appendChild(el('span', 'sm', m)); d.appendChild(rango(x.rank)); continue;
    }
    d.classList.add('ap'); const nm = el('input', 'sn'); nm.value = x.nome; nm.maxLength = 200; nm.setAttribute('aria-label', 'Nome'); nm.addEventListener('keydown', ev => { if (ev.key === 'Enter') nm.blur(); });
    nm.addEventListener('change', () => { const v = nm.value.trim(); if (!v) { nm.value = x.nome; return; } x.nome = v; salva(true); }); d.appendChild(nm); d.appendChild(bt('tk', '▴', apri, null, 'Chiudi'));
    box.appendChild(comandi(k, t, l, i, e, a, mie, salva, false));
  }
  if (puo) {
    const d = el('div', 'sr nuova'), n = el('input', 'sn'); n.placeholder = 'Nuova sotto-task'; n.maxLength = 200; n.setAttribute('aria-label', 'Nuova sotto-task');
    const ag = () => { const v = n.value.trim(); if (!v) return n.focus(); tstore.tasks.push({ id: newId(), nome: maiu(v), desc: '', rank: 'B', cliente: null, giorno: k, gws: [t.gws], creata: new Date().toISOString() }); salva(); const q = document.querySelector('.stv .nuova input'); if (q) q.focus(); };
    n.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ag(); } }); d.appendChild(n); d.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); box.appendChild(d);
  }
  c.appendChild(box); if (conRap(t) && k <= oggiK()) c.appendChild(resoconto(k, t));
  postoSotto(); c.scrollTop = y0;
}
/* ---- l'editor a mano ----
   Lo stesso blocco sta nella bolla della matita (un punto solo) e in «Modifica la giornata» (tutti i punti in fila).
   Si scrive sul nome, si trascina dalla maniglia, si toglie con la ×. Orari, nomi e righe della routine valgono
   solo per le date scelte: quel giorno, quella settimana, o quel giorno per N settimane. Da qui la base non si tocca
   mai: quella si cambia solo nell'editor. Le task sono sempre di quel giorno. */
const vale = { k: '', v: 'g', n: 2 };      /* riparte sempre da «solo quel giorno» */
const quale = k => vale.k === k ? vale.v : 'g';
/* le date che un cambio tocca: 'g' quel giorno, 'w' quella settimana (da oggi alla domenica), 'n' quel giorno per N settimane */
function quando(k, v) {
  if (v === 'n') return Array.from({ length: vale.n }, (_, i) => kPiu(k, 7 * i)); if (v !== 'w') return [k];
  const lun = kPiu(k, -((wdDi(k) + 6) % 7)); return [0, 1, 2, 3, 4, 5, 6].map(i => kPiu(lun, i)).filter(d => d === k || d >= oggiK());
}
const conPunto = (k, id, v) => quando(k, v).filter(d => d === k || puntoDi(d, id));
const idS = x => x.tid || x.id, wdDi = k => new Date(k + 'T00:00:00').getDay();
const cambiaV = (k, id, c, v) => cambiaPunto(k, id, c, v), togliV = (k, id, v) => togliPunto(k, id, v);
/* le righe: si cambia ogni giorno la sua lista, cosi' «Weekly Review» della domenica non sparisce */
function cambiaRighe(k, id, fn, v) { for (const d of conPunto(k, id, v)) cambiaUno(d, id, { nota: fn(righeP(d, id)).join('\n') }); }
/* sposta un punto subito dopo un altro: quelli in mezzo scorrono, ognuno tiene la sua durata */
function scorri(l, id, dopo) {
  l = l.slice().sort((a, b) => a.da - b.da || (a.linea ? 0 : 1) - (b.linea ? 0 : 1)); const i = l.findIndex(x => x.id === id); if (i < 0) return [];
  const io = l[i], casa = x => x.linea && l.find(y => !y.linea && y.da < x.da && x.da < y.a);
  /* una linea non dura: si sposta da sola, senza muovere gli altri */
  if (io.linea) { const r = l.filter(x => x !== io), q = dopo == null ? -1 : r.findIndex(x => x.id === dopo); if ((dopo != null && q < 0) || q === i - 1) return []; const p = r[q], s = r[q + 1], v = p ? (p.linea ? p.da : p.a) : s.da, da = s ? Math.min(v, s.da) : v; return [{ x: io, da: da, a: da }]; }
  /* una linea dentro una sessione resta alla sua ora */
  const dd = l.find(x => x.id === dopo), cc = dd && casa(dd); if (cc) { if (cc === io) return []; dopo = cc.id; }
  if (l.some(casa)) return scorri(l.filter(x => !casa(x)), id, dopo);
  const n = l.slice(), p = n.splice(i, 1)[0], j = dopo == null ? 0 : n.findIndex(x => x.id === dopo) + 1; if ((dopo != null && !j) || i === j) return [];
  n.splice(j, 0, p); const lo = Math.min(i, j), hi = Math.max(i, j), fin = x => x.linea ? x.da : x.a, v = l.slice(lo, hi + 1), du = new Map(v.map(x => [x, fin(x) - x.da])), vu = v.slice(1).map((x, q) => x.da - fin(v[q]));
  let ora = v[0].da; return n.slice(lo, hi + 1).map((x, q) => { const o = { x: x, da: ora, a: ora + du.get(x) }; ora = o.a + (vu[q] || 0); return o; });
}
function spostaPunto(k, id, dopo, v) {
  for (const d of conPunto(k, id, v)) { const r = routineFor(d); for (const o of scorri(r.map((t, i) => ({ id: t.id, da: t.da, a: fineTappa(r, i), linea: t.linea })), id, dopo)) cambiaUno(d, o.x.id, { da: o.da, a: o.a }); }
}
function nuovoPunto(k, t, da, a, v) {
  const id = newId(); for (const g of quando(k, v)) { const d = diData(g); (d.agg = d.agg || []).push({ id: id, da: da, a: a || da, t: t, g: null, linea: !a, nota: '' }); }
}
/* salva; con «zitto» non ridisegna l'editor, cosi' non si perde il tocco dopo una scritta */
function salvaEd(zitto) {
  prCache = {}; settimanaCambiata();
  /* le task di una sessione tolta tornano nella pool, non spariscono */
  for (const x of tstore.tasks) if (!x.evento && x.giorno && x.giorno >= oggiK() && x.gws != null && !gwsDi(x.gws).some(g => routineFor(x.giorno).some(t => t.gws === g))) { togliSpunte(x); x.giorno = null; x.gws = null; }
  touch(); saveLocal(); salvaPV(); if (zitto) { render(); paintDrawer(); } else tutto();
}
const piuGiorni = k => { const g = lungo(k).split(' ')[0]; return g === 'sabato' ? 'sabati' : g === 'domenica' ? 'domeniche' : g; };
function valePer(k) {
  const box = el('div'), z = el('div', 'vale'), io = quale(k), n = [['g', k === oggiK() ? 'Solo oggi' : 'Solo ' + corto(k)]]; z.setAttribute('role', 'group'); z.setAttribute('aria-label', 'Il cambio vale');
  if (quando(k, 'w').length > 1) n.push(['w', kPiu(k, -((wdDi(k) + 6) % 7)) <= oggiK() ? 'Questa settimana' : 'Quella settimana']); n.push(['n', 'Più ' + piuGiorni(k)]);
  for (const [v, t] of n) { const b = bt(io === v ? 'on' : '', t, () => { Object.assign(vale, { k: k, v: v }); tutto(); }); b.setAttribute('aria-pressed', io === v); z.appendChild(b); } box.appendChild(z);
  if (io === 'n') {
    const r = el('div', 'volte'), piu = q => () => { vale.n = Math.max(2, Math.min(26, vale.n + q)); tutto(); }; r.appendChild(bt('tk', '−', piu(-1), null, 'Una settimana in meno')); r.appendChild(el('b', null, vale.n + ' settimane')); r.appendChild(bt('tk', '+', piu(1), null, 'Una settimana in più'));
    r.appendChild(el('span', null, 'fino a ' + corto(kPiu(k, 7 * (vale.n - 1))))); box.appendChild(r);
  }
  return box;
}
/* trascinare: la riga segue il dito, una linea dice dove va a finire. «dove(y)» da' [contenitore, elemento dopo] */
function maniglia(riga, rad, dove, fine, prima) {
  const h = bt('man', '≡', null, null, 'Trascina'); h.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); h.addEventListener('pointerdown', e => {
    if (e.button || tirando) return; e.preventDefault(); tirando = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (prima) prima(true); const qui = el('div', 'quii'), y0 = e.clientY, r0 = riga.getBoundingClientRect(); if (prima) rad.scrollTop += r0.top + 18 - y0;
    const s0 = rad.scrollTop, off = prima ? riga.getBoundingClientRect().top + 18 - y0 : 0; let y = y0, d = null, vivo = true; riga.classList.add('tira');
    const segui = () => { riga.style.transform = 'translateY(' + (y - y0 - off + rad.scrollTop - s0) + 'px)'; d = dove(y); if (d) d[0].insertBefore(qui, d[1]); else qui.remove(); };
    const giro = () => { if (!vivo) return; const q = rad.getBoundingClientRect(), v = y < q.top + 44 ? -7 : y > q.bottom - 44 ? 7 : 0; if (v) { const p = rad.scrollTop; rad.scrollTop += v; if (rad.scrollTop !== p) segui(); } requestAnimationFrame(giro); };
    const muovi = ev => { if (ev.pointerId !== e.pointerId) return; y = ev.clientY; segui(); };
    const via = ev => { if (ev.pointerId !== e.pointerId) return; vivo = false; for (const [n, f] of [['pointermove', muovi], ['pointerup', via], ['pointercancel', via]]) document.removeEventListener(n, f); tirando = false; riga.classList.remove('tira'); riga.style.transform = ''; if (prima) prima(false); const buono = ev.type === 'pointerup' && d && Math.abs(y - y0) > 4; if (buono) fine(d[0], qui); qui.remove(); if (rimandato) { rimandato = false; if (!buono) tutto(); } };
    for (const [n, f] of [['pointermove', muovi], ['pointerup', via], ['pointercancel', via]]) document.addEventListener(n, f); giro();
  }); return h;
}
const dopoY = (l, y, meno) => l.filter(x => x !== meno).find(x => { const q = x.getBoundingClientRect(); return y < q.top + q.height / 2; }) || null;
const oreV = m => m == null ? '' : pad(Math.floor(m / 60)) + ':' + pad(m % 60), minV = v => { const m = /^(\d+):(\d+)/.exec(v); return m ? +m[1] * 60 + +m[2] : null; };
/* l'orario si legge sempre in 24 ore, anche col telefono in inglese: il campo vero sta sopra, trasparente */
function oraE(lab, m) {
  const w = el('span', 'eo'), b = el('b'), q = el('input'), dis = () => { b.textContent = q.value || '–'; }; q.type = 'time'; q.step = 300; q.value = oreV(m); q.setAttribute('aria-label', lab);
  for (const n of ['input', 'change']) q.addEventListener(n, dis); q.addEventListener('click', () => { try { q.showPicker(); } catch (e) {} }); dis(); w.appendChild(b); w.appendChild(q); w.campo = q; w.dis = dis; return w;
}
function campoE(cls, val, lab, fn) {
  const i = el('input', cls); i.value = val; i.maxLength = 200; i.setAttribute('aria-label', lab); let era = val;
  i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); i.addEventListener('change', () => { const v = i.value.trim(); if (!v) { i.value = era; return; } fn(v, era); era = v; }); return i;
}
function blocco(k, i, st, rad, solo) {
  const l = routineFor(k), t = l[i], b = el('div', 'eb'), h = el('div', 'eh'), z = el('div', 'elis'), v = () => quale(k), n = nomeTappa(t); b._t = t;
  if (!solo) h.appendChild(maniglia(b, rad, y => [b.parentElement, dopoY([...b.parentElement.querySelectorAll(':scope>.eb')], y, b) || b.parentElement.querySelector(':scope>.enp')], (c, qui) => {
    let p = qui.previousElementSibling; while (p && (p === b || !p._t)) p = p.previousElementSibling; const f = foto(); spostaPunto(k, t.id, p ? p._t.id : null, v()); salvaEd(); annullabile('Spostato', f);
  }, si => rad.classList.toggle('corti', si)));
  h.appendChild(campoE('en', n, 'Nome del punto', x => { cambiaV(k, t.id, { t: x }, v()); salvaEd(true); }));
  const ora = (lab, m) => { const w = oraE(lab + ' ' + n, m), q = w.campo; q.addEventListener('change', () => {
    const s = minV(da.value); let e = minV(al.value); if (s == null) { da.value = oreV(t.da); wa.dis(); return; } if (q === da && !t.linea && e != null && e <= s) e = Math.min(1439, s + fineTappa(l, i) - t.da); if (e != null && e <= s) e = null;
    cambiaV(k, t.id, { da: s, a: e || s, linea: !e }, v()); salvaEd(true); setTimeout(() => { if ($('stbv') || pagina) tutto(); }, 260); }); return w; };
  const wa = ora('Inizio', t.da), wb = ora('Fine', t.linea ? null : fineTappa(l, i)), da = wa.campo, al = wb.campo; h.appendChild(wa); h.appendChild(wb);
  if (!solo && !allena(t)) h.appendChild(bt('tk', '', () => { st.agg = st.agg === t.id ? null : t.id; tutto(); const q = document.querySelector('.agg input'); if (q) q.focus(); }, 'pi', 'Aggiungi in ' + n));
  h.appendChild(bt('tk', '×', () => { const f = foto(), q = v(); togliV(k, t.id, q); if (stb) chiudiSotto(); salvaEd(); annullabile(n + ': tolto ' + dettoP(k, q), f); }, null, 'Togli il punto ' + n)); b.appendChild(h);
  if (descr(k, t)) b.appendChild(rigaDescr(k, t, r => { cambiaRighe(k, t.id, () => r, v()); salvaEd(true); }));
  const voci = (lavoro(t) ? [] : righeP(k, t.id)).map(x => ({ r: x })).concat(inOrdine(childrenOf(k)[i], l, i).filter(e => !e.mancata).map(e => (e.task ? { x: e.task, key: e.id, e: e } : { ev: e })));
  for (const o of voci) {
    const d = el('div', 'er'); d._o = o; z.appendChild(d);
    if (o.ev && PV.eventi.some(y => y.id === o.ev.evId)) { rigaEv(d, o.ev.evId, k); continue; }
    if (o.ev) { d.appendChild(el('span', 'man')); d.appendChild(el('span', 'en', o.ev.title)); d.appendChild(el('span', 'sm', txtB(o.ev.txt))); continue; }
    d.appendChild(maniglia(d, rad, y => {
      /* una task sta solo in una sessione; una riga solo nelle routine */
      const bb = [...rad.querySelectorAll('.eb')].filter(q => o.x ? lavoro(q._t) : !allena(q._t) && !lavoro(q._t)), c = bb.find(q => { const g = q.getBoundingClientRect(); return y >= g.top && y <= g.bottom; }) || bb.map(q => { const g = q.getBoundingClientRect(); return [Math.min(Math.abs(y - g.top), Math.abs(y - g.bottom)), q]; }).sort((p, q) => p[0] - q[0]).map(q => q[1])[0]; if (!c) return null;
      const e = c.querySelector('.elis'); return [e, dopoY([...e.querySelectorAll('.er')], y, d) || e.querySelector('.agg')];
    }, (c, qui) => {
      const t2 = c.parentElement._t, f = foto(), prima = []; for (let p = c.firstChild; p && p !== qui; p = p.nextSibling) if (p !== d && p._o) prima.push(p._o); const vv = v();
      if (o.x) {
        const y = [...c.querySelectorAll('.er')].filter(q => q !== d && q._o && q._o.x).map(q => q._o.x.id); y.splice(prima.filter(q => q.x).length, 0, o.x.id);
        if (t2.id !== t.id) { setCheck(k, o.key, false); o.x.gws = gwsDi(o.x.gws).filter(g => g !== t.gws && g !== t2.gws).concat(t2.gws); } y.forEach((q, m) => { PV.ordine[q] = m; });
      } else {
        const pr = prima.filter(q => q.r).map(q => q.r).pop(), metti = r => { r = r.filter(q => q !== o.r); r.splice(pr == null ? 0 : (r.indexOf(pr) + 1 || r.length), 0, o.r); return r; };
        if (t2.id !== t.id) cambiaRighe(k, t.id, r => r.filter(q => q !== o.r), vv); cambiaRighe(k, t2.id, metti, vv);
      }
      salvaEd(); annullabile('Spostata', f);
    }));
    d.appendChild(campoE('en', o.x ? o.x.nome : o.r, 'Nome', (x, era) => {
      if (o.x) o.x.nome = x; else { cambiaRighe(k, t.id, r => r.map(q => (q === era ? x : q)), v()); if (dayChecks(k)[chiaveNota(t.id, era)]) { setCheck(k, chiaveNota(t.id, era), false); setCheck(k, chiaveNota(t.id, x), true); } o.r = x; } salvaEd(true); }));
    if (o.x && clienteCorto(o.x.cliente)) d.appendChild(el('span', 'sm', clienteCorto(o.x.cliente)));
    if (o.x) { const q = bt('rk', '', () => { st.ap = st.ap === o.x.id ? null : o.x.id; tutto(); }, null, 'Importanza, cliente, sessione e orario di ' + o.x.nome); q.setAttribute('aria-expanded', st.ap === o.x.id); q.appendChild(rango(o.x.rank)); d.appendChild(q); }
    d.appendChild(bt('tk', '×', () => { const f = foto(); if (o.x) { togliSpunte(o.x); tstore.tasks = tstore.tasks.filter(y => y !== o.x); } else cambiaRighe(k, t.id, r => r.filter(q => q !== o.r), v()); salvaEd(); annullabile('Tolta', f); }, null, 'Togli ' + (o.x ? o.x.nome : o.r)));
    if (o.x && st.ap === o.x.id) z.appendChild(comandi(k, t, l, i, o.e, st, [o.e], salvaEd, true));
  }
  if (!allena(t) && (solo || st.agg === t.id)) {
    /* in una sessione e' una task, una per ogni giorno scelto; altrove una riga della routine */
    const d = el('div', 'er agg'), q = el('input', 'en'); q.placeholder = 'Aggiungi'; q.maxLength = 200; q.setAttribute('aria-label', 'Aggiungi in ' + n);
    const ag = () => { const x = q.value.trim(); if (!x) return q.focus(); if (lavoro(t)) for (const g of conPunto(k, t.id, v())) tstore.tasks.push({ id: newId(), nome: maiu(x), desc: '', rank: 'B', cliente: null, giorno: g, gws: [t.gws], creata: new Date().toISOString() }); else cambiaRighe(k, t.id, r => r.concat(maiu(x)), v()); salvaEd(); const m = document.querySelector('.agg input'); if (m) m.focus(); };
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); d.appendChild(el('span', 'man')); d.appendChild(q); d.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); z.appendChild(d);
  }
  b.appendChild(z); return b;
}
/* un appuntamento: nome, inizio, fine, via */
const inizioFine = (k, s, e) => ({ start: k + 'T' + oreV(s), end: k + 'T' + oreV(e > s ? e : Math.min(1439, s + 60)) });
function rigaEv(d, id, k) {
  const y = PV.eventi.find(q => q.id === id), wa = oraE('Inizio di ' + y.title, minV(y.start.slice(11))), wb = oraE('Fine di ' + y.title, minV(y.end.slice(11))); d.classList.add('app');
  const ora = q => () => { const s = minV(wa.campo.value); let e = minV(wb.campo.value); if (s == null) { wa.campo.value = y.start.slice(11, 16); wa.dis(); return; } if (q === wa && e != null && e <= s) e = s + minV(y.end.slice(11)) - minV(y.start.slice(11)); Object.assign(y, inizioFine(k, s, Math.min(1439, e))); caricaEventi(); salvaEd(true); setTimeout(() => { if ($('stbv') || pagina) tutto(); }, 260); };
  wa.campo.addEventListener('change', ora(wa)); wb.campo.addEventListener('change', ora(wb));
  d.appendChild(el('span', 'man')); d.appendChild(campoE('en', y.title, 'Nome dell\'appuntamento', v => { y.title = v; caricaEventi(); salvaEd(true); })); d.appendChild(wa); d.appendChild(wb);
  d.appendChild(bt('tk', '×', () => { const f = foto(); PV.eventi = PV.eventi.filter(q => q !== y); caricaEventi(); salvaEd(); annullabile('Appuntamento tolto', f); }, null, 'Togli ' + y.title));
}
const stEd = {};
PAGINE.modifica = () => {
  const k = canSchedule(viewKey) ? viewKey : oggiK(), c = foglio('Modifica ' + (k === oggiK() ? 'oggi' : lungo(k)), chiudiPagina, bt('tk', '', () => apriVoce({ tipo: 'centrale' }), 'mic', 'Modifica a voce')), w = el('div', 'edg'); c.appendChild(valePer(k));
  routineFor(k).forEach((t, i) => w.appendChild(blocco(k, i, stEd, c, false)));
  for (const [nome, del, metti] of [['Nuovo punto', 'del nuovo punto', (x, s, e) => nuovoPunto(k, x, s, e > s ? e : null, quale(k))], ['Nuovo appuntamento', 'del nuovo appuntamento', (x, s, e) => { PV.eventi.push(Object.assign({ k: k, id: newId(), title: x }, inizioFine(k, s, e))); caricaEventi(); }]]) {
  const d = el('div', 'eh enp'), n = el('input', 'en'), wa = oraE('Inizio ' + del), wb = oraE('Fine ' + del), da = wa.campo, al = wb.campo; n.placeholder = nome; n.maxLength = 80; n.setAttribute('aria-label', nome);
  const ag = () => { const x = n.value.trim(), s = minV(da.value), e = minV(al.value); if (!x) return n.focus(); if (s == null) return da.focus(); const f = foto(); metti(maiu(x), s, e); salvaEd(); annullabile('Aggiunto', f); };
  n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); d.appendChild(n); d.appendChild(wa); d.appendChild(wb); d.appendChild(bt('tk', '', ag, 'pi', nome === 'Nuovo punto' ? 'Aggiungi il punto' : 'Aggiungi l\'appuntamento')); w.appendChild(d); }
  c.appendChild(w);
};
for (const n of ['editor', 'pesca']) $(n).addEventListener('close', () => { if (stb) tutto(); });
/* i clienti all'attivo: PV.spenti tiene quelli che non lo sono, cosi' un cliente nuovo e' attivo da solo */
const attivo = x => !x.mia && !PV.spenti[x.id];
const dlgA = (() => { const d = el('dialog', 'chiusura voce'); d.id = 'attivi'; document.body.appendChild(d); d.addEventListener('close', () => tutto()); return d; })();
function scegliAttivi() {
  const box = el('div', 'chiusura-box'), h = el('div', 'rtit'), n = el('b'), ul = el('ul', 'vaz rvoci'), v = CLIENTI.filter(x => !x.mia); h.appendChild(el('h2', 'chiusura-tit', 'Clienti attivi')); h.appendChild(n); box.appendChild(h);
  const conta = () => { n.textContent = v.filter(attivo).length + ' su ' + v.length; };
  for (const x of v) {
    const li = el('li'), b = bt('rv', '', () => { if (attivo(x)) PV.spenti[x.id] = 1; else delete PV.spenti[x.id]; salvaPV(); dis(); }); b.setAttribute('role', 'checkbox'); b.appendChild(el('i', null, '✓')); b.appendChild(el('span', null, x.nome));
    const dis = () => { li.className = attivo(x) ? 'si' : ''; b.setAttribute('aria-checked', attivo(x)); conta(); }; dis(); li.appendChild(b); ul.appendChild(li);
  }
  box.appendChild(ul); const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn btn-ok', 'Fine', () => dlgA.close())); box.appendChild(z); dlgA.textContent = ''; dlgA.appendChild(box); dlgA.showModal();
}
/* ---- il piano di due settimane di ogni cliente ----
   PV.piani[cliente] = [{ dal, ob, cose: [{ id, t, ok, task }], vis, prob, probT }]. Un piano dura circa due settimane e si chiude
   il venerdi' del report ai clienti piu' vicino: da li' diventa «le scorse due settimane» e se ne apre uno nuovo. */
const giorniTra = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const finePiano = dal => kPiu('2026-12-25', 14 * Math.round((giorniTra('2026-12-25', dal) + 14) / 14));
const pianiDi = id => PV.piani[id] || [];
const pianoOra = id => pianiDi(id).find(p => finePiano(p.dal) > oggiK()) || null;
const pianoPrima = id => pianiDi(id).filter(p => finePiano(p.dal) <= oggiK()).pop() || null;
function apriPiano(id) { let p = pianoOra(id); if (!p) { p = { dal: oggiK(), ob: '', cose: [] }; (PV.piani[id] = pianiDi(id)).push(p); } return p; }
/* fatta: lo dico io; se non l'ho detto, vale la spunta della task che ne ho tirato fuori */
function cosaFatta(x) {
  if (x.ok != null) return x.ok; if (!x.task) return false; const t = findTask(x.task);
  return t ? fattaMenu(t) || !!(t.giorno && taskFatta(t, dayChecks(t.giorno))) : Object.values(archivio).some(l => l.some(y => y.nome === x.t));
}
function testoReport(cl) {
  const p = pianoPrima(cl.id), o = pianoOra(cl.id) || { cose: [] }, r = [cl.nome], punti = l => l.map(x => '- ' + x.t);
  if (p) { const si = p.cose.filter(cosaFatta), no = p.cose.filter(x => !cosaFatta(x)); r.push('', 'Ultime due settimane' + (p.ob ? ': ' + p.ob : '')); if (si.length) r.push('Fatto:', ...punti(si)); if (no.length) r.push('Non fatto:', ...punti(no)); }
  if (o.ob || o.cose.length) r.push('', 'Prossime due settimane' + (o.ob ? ': ' + o.ob : ''), ...punti(o.cose));
  r.push('', 'Report visibilità: ' + (o.vis ? 'fatto' : 'da fare')); if (o.prob) r.push('Problema' + (o.probT ? ': ' + o.probT : ''));
  return r.join('\n');
}
function copia(t) {
  const vecchio = () => { const a = el('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } finally { a.remove(); } };
  if (navigator.clipboard) navigator.clipboard.writeText(t).catch(vecchio); else vecchio();
}
let revCli = null;
function revClienti(c) {
  const tc = CLIENTI.filter(x => !x.mia), sc = bt('pb scegli', 'Scegli i clienti', scegliAttivi); sc.appendChild(el('b', null, tc.filter(attivo).length + '/' + tc.length));
  const v = CLIENTI.filter(attivo); if (!v.length) c.appendChild(el('p', 'nt', 'Nessun cliente attivo'));
  for (const cl of v) {
    const ap = revCli === cl.id, p = pianoPrima(cl.id), o = pianoOra(cl.id), box = el('div', 'rc' + (ap ? ' ap' : '')), h = bt('rcl', '', () => { revCli = ap ? null : cl.id; tutto(); }); box.dataset.cl = cl.id;
    h.setAttribute('aria-expanded', ap); h.appendChild(el('span', 'pnome', cl.nome));
    if (o && o.prob) h.appendChild(el('span', 'rcp', 'problema'));
    if (o && o.vis) h.appendChild(el('span', 'rcv', 'report ✓'));
    if (p) h.appendChild(el('span', 'rcn', p.cose.filter(cosaFatta).length + '/' + p.cose.length)); h.appendChild(el('em', null, ap ? '▴' : o && (o.ob || o.cose.length) ? '●' : '○')); box.appendChild(h); c.appendChild(box);
    if (!ap) continue;
    const d = el('div', 'rcd'), tit = (t, q) => { const x = el('p', 'rct'); x.appendChild(el('b', null, t)); x.appendChild(el('span', null, q)); d.appendChild(x); return x; }, salva = () => salvaPV();
    if (p) {
      tit('Scorse due settimane', dCorta(p.dal) + ' – ' + dCorta(finePiano(p.dal))); if (p.ob) d.appendChild(el('p', 'rco', p.ob));
      const u = el('ul', 'rvoci piani'); for (const x of p.cose) { const li = el('li', cosaFatta(x) ? 'si' : ''), b = bt('rv', '', () => { x.ok = !cosaFatta(x); salva(); tutto(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', cosaFatta(x)); b.appendChild(el('i', null, '✓')); b.appendChild(el('span', null, x.t)); li.appendChild(b); u.appendChild(li); } d.appendChild(u);
    }
    const q = o || { ob: '', cose: [], dal: oggiK() };
    tit('Prossime due settimane', dCorta(q.dal) + ' – ' + dCorta(finePiano(q.dal))).appendChild(bt('tk', '', () => apriVoce({ tipo: 'piano', id: cl.id, nome: cl.nome }), 'mic', 'Detta il piano di ' + cl.nome));
    const campo = (cls, val, ph, fn) => { const i = el('input', cls); i.value = val; i.placeholder = ph; i.maxLength = 160; i.setAttribute('aria-label', ph); i.addEventListener('change', () => fn(i.value.trim(), i)); return i; };
    const ob = campo('rcob', q.ob, 'Obiettivo', t => { apriPiano(cl.id).ob = t; salva(); }); ob.addEventListener('keydown', e => { if (e.key === 'Enter') ob.blur(); }); d.appendChild(ob);
    for (const x of q.cose) {
      const r = el('div', 'cli cosa'), i = campo('', x.t, 'Da fare', (t, n) => { if (!t) { n.value = x.t; return; } x.t = t; const y = x.task && findTask(x.task); if (y) { y.nome = t; touch(); saveLocal(); } salva(); }); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); r.appendChild(i);
      const g = bt('pb' + (x.task ? ' fatta' : ''), x.task ? '✓ task' : '+ task', () => { const f = foto(); x.task = newId(); tstore.tasks.push({ id: x.task, nome: x.t, desc: '', rank: 'B', cliente: cl.id, giorno: null, gws: null, creata: new Date().toISOString() }); touch(); saveLocal(); salva(); tutto(); annullabile('Task nella pool', f); }, null, (x.task ? 'Già nella pool: ' : 'Metti nella pool: ') + x.t); g.disabled = !!x.task; r.appendChild(g);
      r.appendChild(bt('tk', '×', () => { const f = foto(); q.cose = q.cose.filter(y => y !== x); salva(); tutto(); annullabile('Tolta', f); }, null, 'Togli ' + x.t)); d.appendChild(r);
    }
    const r = el('div', 'cli cosa nuovo'), n = el('input'); n.placeholder = 'Da fare'; n.maxLength = 160; n.setAttribute('aria-label', 'Nuova cosa da fare');
    const ag = () => { const t = n.value.trim(); if (!t) return n.focus(); apriPiano(cl.id).cose.push({ id: newId(), t: maiu(t) }); salva(); tutto(); const m = document.querySelector('.rc.ap .cosa.nuovo input'); if (m) m.focus(); };
    n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); r.appendChild(n); r.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); d.appendChild(r);
    const due = el('div', 'rcs'), sp = (t, k, cls) => { const b = bt('chk ' + cls + (q[k] ? ' si' : ''), '', () => { const y = apriPiano(cl.id); y[k] = !y[k]; salva(); tutto(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !!q[k]); b.appendChild(el('i', null, k === 'prob' ? '!' : '✓')); b.appendChild(el('span', null, t)); due.appendChild(b); }; sp('Report visibilità', 'vis', ''); sp('C\'è un problema', 'prob', 'ros'); d.appendChild(due);
    if (q.prob) { const i = campo('rcob', q.probT || '', 'Quale problema', t => { apriPiano(cl.id).probT = t; salva(); }); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); d.appendChild(i); }
    if (p || q.ob || q.cose.length) d.appendChild(bt('pb rcc', 'Copia il report', e => { copia(testoReport(cl)); e.currentTarget.textContent = 'Copiato ✓'; }));
    box.appendChild(d);
  }
  c.appendChild(sc);   /* in basso a destra, sotto l'ultimo cliente */
}
/* il foglio dopo un appuntamento: fatto o saltato, e quanto e' durato */
function foglioEsito(ctx, t) {
  const e = childrenOf(ctx.k).flat().find(x => x.evId === ctx.ev), se = statoEv(ctx.ev), det = SALTATO.test(t) ? 'no' : t ? 'ok' : se ? se.s : null, a = { s: det, min: durataDetta(t) || (se && se.min) || (e ? durataEv(e) : 0) || 30 };
  const box = el('div', 'chiusura-box'), h = el('div', 'rtit'), due = el('div', 'esdue'), du = el('div', 'esdur'), ok = bt('btn btn-ok', 'Conferma', () => esegui([{ fai: () => {
    ricontaEv(ctx.k, ctx.ev, () => { PV.evst[ctx.ev] = a.s === 'ok' ? { s: 'ok', min: a.min } : { s: 'no' }; }); const w = q.value.trim(); if (w) PV.esiti[ctx.ev] = w; else delete PV.esiti[ctx.ev]; } }], a.s === 'ok' ? 'Esito salvato' : 'Segnato saltato'));
  box.tabIndex = -1; box.autofocus = true; box.style.outline = 'none';
  h.appendChild(el('h2', 'chiusura-tit', e ? e.title : ctx.nome)); if (e) h.appendChild(el('b', null, txtB(e.txt))); box.appendChild(h);
  const q = el('textarea', 'estx'); q.rows = 1; q.placeholder = 'Com\'è andato'; q.setAttribute('aria-label', 'Com\'è andato'); q.value = [PV.esiti[ctx.ev], t && maiu(t)].filter(Boolean).join(' ');
  const n = el('b'), passo = q => () => { a.min = Math.max(5, Math.min(600, (Math.round(a.min / 5) + q) * 5)); dis(); };
  const f = bt('esb', 'Fatto', () => { a.s = 'ok'; dis(); }), s = bt('esb no', 'Saltato', () => { a.s = 'no'; dis(); }); due.appendChild(f); due.appendChild(s); due.appendChild(du); box.appendChild(due);
  du.appendChild(bt('tk', '−', passo(-1), null, 'Meno')); du.appendChild(n); du.appendChild(bt('tk', '+', passo(1), null, 'Più'));
  const dis = () => { f.classList.toggle('on', a.s === 'ok'); s.classList.toggle('on', a.s === 'no'); f.setAttribute('aria-pressed', a.s === 'ok'); s.setAttribute('aria-pressed', a.s === 'no'); du.style.visibility = a.s === 'ok' ? '' : 'hidden'; n.textContent = durataP(a.min); ok.disabled = !a.s; }; dis();
  box.appendChild(q);
  const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn', 'Annulla', () => { scriviB(ctx, ''); dlgV.close(); })); z.appendChild(bt('btn', t ? 'Correggi' : 'Detta', () => apriVoce(ctx, t || undefined))); z.appendChild(ok); box.appendChild(z);
  dlgV.textContent = ''; dlgV.appendChild(box); if (!dlgV.open) dlgV.showModal();
}
/* «l'obiettivo e' X. Devo fare A, B e C» */
function azPianoCl(t, ctx) {
  const m = /\b(?:l'|il\s+)?obiettivo(?:\s+(?:è|e'|sarà)(?:\s+(?:di|che))?)?[\s,:]+(.+?)(?=[.;\n]|,?\s+(?:e\s+)?(?:poi\s+)?(?:devo|dobbiamo|da fare|faccio|farò)\b|$)/i.exec(t), out = [];
  if (m) { const o = maiu(m[1].trim()); out.push({ txt: 'Obiettivo: ' + o, fai: () => { apriPiano(ctx.id).ob = o; } }); t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  t = t.replace(/\b(?:devo|dobbiamo)\s+(?:fare\s+)?|\bda fare\b[\s:]*|\b(?:faccio|farò)\b/gi, ' ');
  for (const x of voci(t)) out.push({ txt: 'Da fare: ' + x, fai: () => { apriPiano(ctx.id).cose.push({ id: newId(), t: x }); } });
  return out;
}
function disegnaWidget(w, primo) {
  const y = w.scrollTop, k = oggiK(), l = routineFor(k), a = adesso(), c = dayChecks(k); w.textContent = '';
  l.forEach((t, i) => {
    const q = t.id === a, b = el('div', (q ? 'qui' : '') + (c[t.id] ? ' fatto' : '')), r = el('div', 'wr');
    r.appendChild(casella(k, t)); const wn = el('span', 'wn', visto(k, t)), wo = el('span', 'ptime', q ? orario(l, i) : oraB(t.da)); r.appendChild(wn); (q ? wn : r).appendChild(wo); b.appendChild(r);
    if (q) { const s = sotto(k, i, true); if (s.childNodes.length) b.appendChild(s); }
    w.appendChild(b);
  });
  if (primo) setTimeout(() => { const q = w.querySelector('.qui'); if (q) w.scrollTop = q.offsetTop - w.offsetTop - 60; }); else w.scrollTop = y;
}
function leggiFile(f, come, fn) { const r = new FileReader(); r.onload = () => fn(r.result); r[come](f); }
function nuovaStoria(testo, da, img) {
  const s = { id: newId(), titolo: titoloDa(testo), testo: testo, da: da, q: oggiK(), proposto: !!testo }; if (img) s.img = img;
  PV.storie.unshift(s); salvaPV(); vai('storia', s.id);
}
/* spunti per il titolo, presi solo dalle parole della storia */
function spuntiTitolo(t) {
  const fr = (t || '').split(/[.\n!?]+/).map(x => x.trim()).filter(x => x.split(/\s+/).length > 2), out = [], taglia = f => maiu(f.split(/,/)[0].split(/\s+/).slice(0, 7).join(' ').replace(/(?:\s+(?:e|di|a|da|in|con|su|per|il|lo|la|i|gli|le|un|una|che|del|della|al|alla|era))+$/i, ''));
  if (!fr.length) return out;
  out.push(taglia(fr[0])); if (fr.length > 1) out.push(taglia(fr[fr.length - 1])); if (fr.length > 2) out.push(taglia(fr.slice(1, -1).sort((a, b) => b.length - a.length)[0]));
  const m = /\b((?:l'|(?:il|lo|la|i|gli|le|un|una)\s+)[a-zà-ú]{4,}(?:\s+(?:di|del|della|al|alla|dei|delle)\s+[a-zà-ú]{3,})?)/gi, n = [...new Set((t.match(m) || []).map(x => x.toLowerCase()))].sort((a, b) => b.length - a.length);
  for (const x of n.slice(0, 2)) out.push(maiu(x));
  const nomi = [...new Set((t.match(/[a-zà-ú,]\s+([A-ZÀ-Ú][a-zà-ú]{2,})/g) || []).map(x => x.replace(/^.\s+/, '')))].slice(0, 2); if (nomi.length) out.push(nomi.join(' e '));
  return [...new Set(out)].filter(x => x.length > 3).slice(0, 5);
}
const titoloDa = t => maiu((t || '').trim().split(/[.\n!?]/)[0].split(/\s+/).slice(0, 6).join(' '));

/* ------------------------------------------------------ capire una frase --- */
const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9:]+/g, ' ').trim();
const maiu = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const GG = ['domenica', 'luned[iì]', 'marted[iì]', 'mercoled[iì]', 'gioved[iì]', 'venerd[iì]', 'sabato'];
const VUOTE = new Set('una uno gli per con del dei della delle nel nella dal dalla sul sulla che non poi questo questa quello cosa fare fatto ho task'.split(' '));
const parole = s => norma(s).split(' ').filter(x => x.length > 2 && !VUOTE.has(x) && !/^\d+$/.test(x)).map(x => x.length > 4 ? x.slice(0, -1) : x);
function simile(nome, frase) { const a = parole(nome), b = new Set(parole(frase)); return a.length ? a.filter(x => b.has(x)).length / a.length : 0; }
function giornoIn(s) {
  let m;
  if ((m = /\bdopodomani\b/i.exec(s))) return { k: kPiu(oggiK(), 2), m: m[0] };
  if ((m = /\b(per |di )?domani\b/i.exec(s))) return { k: kPiu(oggiK(), 1), m: m[0] };
  if ((m = /\b(per |di )?oggi\b/i.exec(s))) return { k: oggiK(), m: m[0] };
  if ((m = /\b(di )?ieri\b/i.exec(s))) return { k: kPiu(oggiK(), -1), m: m[0] };
  for (let i = 0; i < 7; i++) if ((m = new RegExp('(^|[\\s,])(per |di |al |ogni )?(' + GG[i] + ')(?![a-zà-ú])( prossim[ao])?', 'i').exec(s)))
    return { k: kPiu(oggiK(), (i - today().getDay() + 7) % 7), m: m[0], wd: i };
  return null;
}
const minu = (h, m, x, pom) => { let n = +h * 60 + (m ? +m : x && /mezz/i.test(x) ? 30 : x && /quarto/i.test(x) ? 15 : 0); return pom && n < 420 ? n + 720 : n; };
const ORA = '(\\d{1,2})(?:[:.](\\d{2}))?( e mezz[ao]| e un quarto)?';
function oreIn(s) {
  let m = new RegExp('\\bdall[ea]\\s+' + ORA + '\\s*(?:fino\\s+)?all[ea]\\s+' + ORA, 'i').exec(s);
  if (m) return { da: minu(m[1], m[2], m[3], true), a: minu(m[4], m[5], m[6], true), m: m[0] };
  m = new RegExp('\\b(?:all[ea]|ore)\\s+(?:ore\\s+)?' + ORA, 'i').exec(s);
  return m && +m[1] < 24 ? { da: minu(m[1], m[2], m[3], true), m: m[0] } : null;
}
const ALIAS = [['golden', 'golden\\s*hours?|prima\\s+g[- ]?work\\s+session\\w*|g[- ]?work\\s+session\\w*\\s+(?:1|uno)\\b'], ['s2', 'seconda\\s+(?:g[- ]?(?:work\\s+)?)?session\\w*(?:\\s+work)?|(?:g[- ]?work\\s+)?session\\w*\\s+(?:2|due)\\b|prima (?:sessione )?del pomeriggio'],
  ['s3', 'terza\\s+(?:g[- ]?(?:work\\s+)?)?session\\w*(?:\\s+work)?|(?:g[- ]?work\\s+)?session\\w*\\s+(?:3|tre)\\b'], ['s4', 'easiest(?:\\s+g(?:[- ]?work)?)?(?:\\s+session\\w*)?(?:\\s+work)?|quarta sessione|sessione (?:pi[uù] )?facile'],
  ['mattina', 'routine (?:mattutina|del mattino)|morning routine'], ['sera', 'evening routine|routine (?:serale|della sera)'], ['wo1', 'primo workout'], ['wo2', 'secondo workout'],
  ['pranzo', 'pranzo'], ['merenda', 'merenda'], ['wc', 'wing\\s*ch[uo]n'], ['denti', 'lavar\\w* i denti|i denti'], ['immondizia', 'immondizia'], ['cena', 'cena']];
const RIP = new RegExp('(?:\\b(?:nell[ao]|nel|nell\'|in|all[ao]|al|dall[ao]|dal|per|l[ao]|il|i)\\s+)?\\b(' + ALIAS.map(a => a[1]).join('|') + ')', 'ig');
function puntiIn(s, k) {
  const out = []; let m; RIP.lastIndex = 0;
  while ((m = RIP.exec(s))) out.push({ id: ALIAS.find(a => new RegExp('^(?:' + a[1] + ')$', 'i').test(m[1]))[0], i: m.index, f: m.index + m[0].length, m: m[0] });
  for (const t of routineFor(k)) { const n = nomeTappa(t); if (!out.some(o => o.id === t.id) && !ALIAS.some(a => a[0] === t.id) && n.length > 3) { const j = s.toLowerCase().indexOf(n.toLowerCase()); if (j >= 0) out.push({ id: t.id, i: j, f: j + n.length, m: n }); } }
  return out.sort((a, b) => a.i - b.i);
}
const PRE = /^(?:[\s,:;.\-]|(?:e|poi|allora|guarda|ok|devo|voglio|metti(?:ci)?|mettimi|inserisci|aggiungi|segna|fare|faccio|ci|la|le|una|queste|questa|quest'altra|task|come task|che|di)(?=[\s,:]|$))+/i;
const pul = s => maiu(s.replace(PRE, '').replace(/[\s,;:.]+$/, '').replace(/\s+(e|poi|e poi|in|nel|nella|per)$/i, '').trim());
function voci(s) {
  return s.split(/\s*[,;\n]\s*|\.\s+|\s+e poi\s+|\s+poi\s+|\s+e\s+(?=\d|[a-zà-ú]+(?:are|ere|ire|arci|armi)\b|(?:la|il|le|i|un|una)\s)/i)
    .reduce((a, x, i, l) => a.concat(i === l.length - 1 && l.length > 1 ? x.split(/\s+e\s+/) : [x]), []).map(pul).filter(x => x.length > 1);
}
const nomeP = (k, id) => { const t = puntoDi(k, id); return t ? nomeTappa(t) : ''; };
const dettoP = (k, v) => v === 'w' ? 'per la settimana' : v === 'n' ? 'per ' + vale.n + ' settimane' : quandoP(k);
const quandoP = k => k === oggiK() ? 'oggi' : k === kPiu(oggiK(), 1) ? 'domani' : lungo(k);
const ko = t => ({ ko: true, txt: t });

/* una task: quello che non e' detto non si inventa. Se manca il punto, lo chiede. */
function azTask(nome, k, id, rank) {
  const m = /[,\s]*(?:con )?(?:importanza|priorit[aà]|rank)\s+([abc])\b/i.exec(nome);
  if (m) { rank = m[1].toUpperCase(); nome = nome.replace(m[0], ''); }
  /* «client work dalle 14 alle 15:30»: l'orario vale solo dentro una sessione */
  let ore = null; const P0 = k && id && puntoDi(k, id);
  if (P0 && lavoro(P0) && (ore = oreIn(nome))) { const i = routineFor(k).indexOf(P0), f = fineTappa(routineFor(k), i); if (ore.da >= 720 && ore.da - 720 >= P0.da && ore.da >= f) { ore.da -= 720; if (ore.a > 720) ore.a -= 720; } nome = nome.replace(ore.m, ' ').replace(/\s+/g, ' ');
    if (ore.da < P0.da || ore.da >= f || (ore.a && ore.a > f)) return ko('«' + pul(nome) + '»: ' + oraT(ore) + ' è fuori da ' + nomeTappa(P0) + ' (' + orario(routineFor(k), i) + ')');
    const x = tstore.tasks.find(y => y.giorno === k && gwsDi(y.gws).indexOf(P0.gws) >= 0 && norma(y.nome) === norma(pul(nome))), o = ore.a > ore.da ? { da: ore.da, a: ore.a } : { da: ore.da };
    if (x) return { txt: 'Orario: ' + x.nome + ' · ' + oraT(o), fai: () => { PV.orari[x.id] = o; } }; ore = o; }
  const cl = /\bcliente\b/i.test(nome) && CLIENTI.filter(x => norma(nome).includes('cliente ' + norma(x.nome))).sort((x, y) => y.nome.length - x.nome.length)[0];
  if (cl) nome = nome.replace(new RegExp('[,\\s]*(?:per |del |di )?(?:il )?cliente\\s+' + cl.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  nome = pul(nome); if (!nome) return null;
  const a = { txt: 'Task: ' + nome + (rank ? ' · importanza ' + rank : '') + (cl ? ' · ' + cl.nome : '') + (ore ? ' · ' + oraT(ore) : ''), sel: null };
  if (k && !canSchedule(k)) return ko('«' + nome + '»: in quel giorno non si possono mettere task');
  if (k && id && puntoDi(k, id) && lavoro(puntoDi(k, id))) a.txt += ' → ' + nomeP(k, id) + ', ' + quandoP(k);
  else if (k) { a.txt += ' → ' + quandoP(k) + ', in quale punto?'; a.scelte = routineFor(k).filter(lavoro).map(t => [nomeTappa(t), t.id]); }
  else a.txt += ' → nella pool, senza data';
  a.fai = () => { const p = k && puntoDi(k, a.scelte ? a.sel : id);
    const nid = newId(); if (ore) PV.orari[nid] = ore;
    tstore.tasks.push({ id: nid, nome: nome, desc: '', rank: rank || 'B', cliente: cl ? cl.id : null, giorno: p ? k : null, gws: p ? [p.gws] : null, creata: new Date().toISOString() }); };
  return a;
}
function elencoTask(s, k0, id0) {
  s = s.replace(/\b(\d{1,2}) e mezz[ao]\b/gi, '$1:30').replace(/\b(\d{1,2}) e un quarto\b/gi, '$1:15')
    .replace(/(all[ea]\s+\d{1,2}(?:[:.]\d{2})?)\s+e\s+(?=[a-zà-ú])/gi, '$1, ').replace(/\s+e\s+(?=dall[ea]\s+\d)/gi, ', ');
  s = s.replace(/\s*,\s*(?=(?:con |per il |del )?(?:importanza|priorit[aà]|rank|cliente)\b)/gi, ' ');
  const g = giornoIn(s), k = g ? g.k : k0; if (g) s = s.replace(g.m, ' ');
  const p = puntiIn(s, k).filter(x => { const t = puntoDi(k, x.id); return t && lavoro(t); }), out = [];
  const met = (t, id) => { for (const v of voci(t)) { const a = azTask(v, k, id); if (a) out.push(a); } };
  if (!p.length) met(s, id0);
  /* «nella golden hour X» oppure «X nella golden hour» */
  else if (pul(s.slice(0, p[0].i)) && !pul(s.slice(p[p.length - 1].f))) { let da = 0; for (const x of p) { met(s.slice(da, x.i), x.id); da = x.f; } }
  else { met(s.slice(0, p[0].i), id0); p.forEach((x, i) => met(s.slice(x.f, i + 1 < p.length ? p[i + 1].i : s.length), x.id)); }
  return out;
}

/* cambi alla checklist a voce: solo quel giorno, quella settimana o per N settimane; mai la base */
const PERSEMPRE = /\b(sempre|da ora in poi|d'ora in poi|da l[iì] a seguire|da qui in poi|tutti i giorni|ogni giorno|ogni|fiss[ao])\b/i;
const NUMS = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8 }, TEMPO = /\b(?:solo )?(?:per )?(?:tutta )?questa settimana\b|\bper (?:le prossime )?(\d{1,2}|due|tre|quattro|cinque|sei|sette|otto) settimane\b/i;
function azCambio(txt, k, detto, frase, fn) {
  const a = { txt: txt, sel: null }, m = TEMPO.exec(frase), n = m && m[1] ? Math.max(2, Math.min(26, NUMS[m[1].toLowerCase()] || +m[1])) : 0; let v = m ? (n ? 'n' : 'w') : detto && !PERSEMPRE.test(frase) ? 'g' : '';
  if (v) a.txt += ' · ' + (v === 'g' ? 'solo ' + quandoP(k) : v === 'n' ? 'per ' + n + ' settimane' : 'questa settimana');
  else a.scelte = [['Solo ' + quandoP(k), 'g'], ['Questa settimana', 'w']].concat([2, 3, 4].map(q => [q + ' ' + piuGiorni(k), 'n' + q]));
  a.fai = () => { const x = v || a.sel, era = vale.n; if (x[0] === 'n') vale.n = n || +x.slice(1); try { fn(x[0]); } finally { vale.n = era; } prCache = {}; };
  return a;
}
const diData = k => PV.date[k] = PV.date[k] || {};
function togliPunto(k, id, v) {
  for (const g of conPunto(k, id, v)) { const d = diData(g); if ((d.agg || []).some(x => x.id === id)) d.agg = d.agg.filter(x => x.id !== id); else (d.via = d.via || []).push(id); }
}
function cambiaUno(k, id, c) {
  const d = diData(k), a = (d.agg || []).find(x => x.id === id); if (a) Object.assign(a, c); else { d.cam = d.cam || {}; d.cam[id] = Object.assign(d.cam[id] || {}, c); }
}
/* le righe cambiate in un giorno si riportano sugli altri senza perdere quelle che ha solo quel giorno */
function cambiaPunto(k, id, c, v) {
  const era = c.nota != null ? righeP(k, id) : null, ora = era && c.nota.split('\n').filter(Boolean), via = era && era.filter(r => !ora.includes(r)), nuove = era && ora.filter(r => !era.includes(r));
  for (const d of conPunto(k, id, v)) {
    if (!era || d === k) { cambiaUno(d, id, c); continue; }
    const r = righeP(d, id); let i = 0; const q = r.map(x => via.includes(x) ? nuove[i++] : x).filter(x => x != null); cambiaUno(d, id, Object.assign({}, c, { nota: q.concat(nuove.slice(i).filter(x => !q.includes(x))).join('\n') }));
  }
}
/* la nota scritta nella routine, senza la riga del report che si aggiunge da sola */
const righeP = (k, id) => (puntoDi(k, id).nota || '').split('\n').filter(x => x && !(x === 'Report per i clienti' && reportClienti(k)));

const SOLO_GG = new RegExp('^(?:(?:e|il|la|di|per|ogni|,|' + GG.join('|') + ')\\s*)+$', 'i');
function spezza(s) {
  /* «nella golden hour metti X»: il punto e il verbo restano insieme */
  s = s.replace(new RegExp('(' + RIP.source + ')\\s+(?:metti(?:ci)?|aggiungi|inserisci)\\s+', 'ig'), '$1: ');
  return s.split(/[;\n]+|\.\s+|[,\s]+(?:e\s+)?(?:poi\s+)?(?=(?:aggiungi|inserisci|metti|togli|elimina|cancella|sposta|cambia|modifica|sostituisci|segna(?:mi)?|rimuovi|salta)\s)/i).map(x => x.trim().replace(/[.,]$/, '')).filter(x => x && !/^(e|poi|ok|guarda)$/i.test(x))
    /* «lunedì e giovedì» da solo va col pezzo dopo */
    .reduce((a, x) => { if (a.length && (SOLO_GG.test(a[a.length - 1]) || /^(?:nell[ao]|per l[ao])\s+preparazione\b/i.test(a[a.length - 1]))) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
}
const VERBO = /^(?:e\s+|poi\s+|ok\s+|guarda\s+|allora\s+)*/i;
function capisci(frase, ctx) {
  const out = []; let kD = ctx.k || null, detto = !!ctx.k && ctx.tipo !== 'punto', tolti = [];
  for (let s of spezza(frase)) {
    if (ctx.tipo === 'centrale' || ctx.tipo === 'workout') { const p = !(/wing\s*ch[uo]n/i.test(s) && ctx.tipo === 'centrale') && azPiano(s, ctx); if (p) { out.push(p); continue; } }
    const g = giornoIn(s); if (g) { kD = g.k; detto = true; s = s.replace(g.m, ' ').replace(/^[\s,]+/, '').trim(); }
    const cosa = frase, k = kD || oggiK(), c = s.replace(VERBO, ''), P = puntiIn(c, k), ore = oreIn(c); let m;
    if (!c) continue;
    /* giovedi': wing chun si' o no */
    if (/wing\s*ch[uo]n/i.test(c) && new Date(k + 'T00:00:00').getDay() === 4 && PV.ver[4] && !/^(sposta|aggiungi)/i.test(c)) {
      const si = !/\b(non|no|niente|senza|togli|elimina|salta)\b/i.test(c);
      out.push({ txt: lungo(k) + ': ' + (si ? 'con' : 'senza') + ' Wing Chun', fai: () => giovediWC(k, si) }); continue;
    }
    /* calendario */
    if (/\b(incontro|appuntamento|chiamata|call|riunione|visita)\b/i.test(c) && (/^(aggiungi|segna|metti|inserisci|ho|c'è)/i.test(c) || ore) && !/\btask\b/i.test(c)) {
      const t = pul((ore ? c.replace(ore.m, ' ') : c).replace(/\b(sul|nel|al) calendario\b/i, ' ').replace(/\s+/g, ' '));
      if (!detto) { out.push(ko('«' + t + '»: che giorno?')); continue; }
      if (!ore) { out.push(ko('«' + t + '»: a che ora?')); continue; }
      const f = ore.a || ore.da + 60, h = n => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
      out.push({ txt: 'Calendario: ' + t + ', ' + quandoP(k) + ' alle ' + oraDa(ore.da) + (ore.a ? '' : ' (durata non detta: un\'ora)'), fai: () => { PV.eventi.push({ k: k, id: newId(), title: t, start: k + 'T' + h(ore.da), end: k + 'T' + h(Math.min(1439, f)) }); caricaEventi(); } }); continue;
    }
    /* sono a una cena per tutto questo tempo */
    if ((m = /\b(?:che )?(?:sono|sar[oò]|vado|sto)\s+(?:a|al|alla|in|ad|da|fuori)?\s*(.+)/i.exec(c)) && !/^(sposta|cambia)/i.test(c)) {
      const t = pul((ore ? m[1].replace(ore.m, '') : m[1]).replace(/\bper tutto (?:questo|quel) tempo\b.*/i, '').replace(/^un[ao]?\s+/i, ''));
      let da, a; if (ore) { da = ore.da; a = ore.a || da + 60; } else if (tolti.length) { const l = routineFor(k), x = tolti.map(i => l.findIndex(z => z.id === i)); da = Math.min(...x.map(i => l[i].da)); a = Math.max(...x.map(i => fineTappa(l, i))); }
      if (da == null) { out.push(ko('«' + t + '»: da che ora a che ora?')); continue; }
      out.push(azCambio('Nuovo punto: ' + t + ', ' + oraDa(da) + '–' + oraDa(a), k, true, '', () => { const d = diData(k); (d.agg = d.agg || []).push({ id: newId(), da: da, a: a, t: t, g: null, linea: false }); })); continue;
    }
    /* workout: riga di una scheda */
    const wk = azWorkout(c, ctx); if (wk) { out.push(wk); continue; }
    if (ctx.tipo === 'workout') { out.push(ko('Non ho trovato l\'esercizio o la scheda: «' + c + '»')); continue; }
    /* cambi al punto aperto (o nominato): ora, durata, nome, via */
    const qui = ctx.tipo === 'punto' && !P.length ? ctx.id : P.length === 1 && puntoDi(k, P[0].id) ? P[0].id : null;
    if (qui && puntoDi(k, qui)) {
      const l = routineFor(k), i = l.findIndex(x => x.id === qui), n = nomeP(k, qui), du = l[i].linea ? 0 : fineTappa(l, i) - l[i].da;
      if ((m = new RegExp('^(?!dall)(?:.*?\\b)?(?:fino|finisc\\w*|allunga\\w*|accorcia\\w*)\\b.*?\\ball[ea]\\s+' + ORA, 'i').exec(c)) && !l[i].linea) {
        const a = minu(m[1], m[2], m[3], true); out.push(a > l[i].da ? azCambio(n + ' fino alle ' + oraDa(a), k, detto, cosa, f => cambiaPunto(k, qui, { a: a }, f)) : ko(n + ' comincia alle ' + oraDa(l[i].da) + ': non può finire alle ' + oraDa(a))); continue;
      }
      if (ctx.tipo === 'punto' && !P.length && ore && /^(?:sposta\w*|metti\w*|fall[oa]|dall|all|ore|inizia|comincia)/i.test(c)) { out.push(azCambio(n + (ore.a ? ' ' + oraDa(ore.da) + '–' + oraDa(ore.a) : ' alle ' + oraDa(ore.da)), k, detto, cosa, f => cambiaPunto(k, qui, { da: ore.da, a: ore.a || ore.da + du }, f))); continue; }
      if (ctx.tipo === 'punto' && !P.length && /^(?:(?:togli|elimina|salta)(?:l[oa])?(?: (?:questo|il) punto)?|non (?:si fa|l[oa] faccio|c'è))$/i.test(c)) { out.push(azCambio('Tolgo il punto ' + n, k, detto, cosa, f => togliPunto(k, qui, f))); continue; }
      if (ctx.tipo === 'punto' && (m = /^(?:chiamal[oa]|rinominal[oa](?: in)?|cambia (?:il )?nome in)\s+(.+)/i.exec(c))) { const nu = pul(m[1]); out.push(azCambio('«' + n + '» diventa «' + nu + '»', k, detto, cosa, f => cambiaPunto(k, qui, { t: nu }, f))); continue; }
    }
    /* togliere */
    if ((m = /^(?:togli|elimina|cancella|salta|rimuovi)\s+(.+)/i.exec(c)) || (m = /^(.+?)\s+non (?:si fa|c'è|lo faccio|la faccio)/i.exec(c)) || (m = /^(?:non (?:si fa|c'è|faccio|ho)|niente|senza)\s+(.+)/i.exec(c))) {
      const fr = P.find(p => /^(dall|dal|nell|nel)/i.test(p.m)) || (ctx.tipo === 'punto' && !P.length ? { id: ctx.id, i: c.length } : null);
      if (fr && puntoDi(k, fr.id)) {
        const q = pul(m[1].slice(0, Math.max(0, fr.i - (c.length - m[1].length)))) || pul(m[1]), r = righeP(k, fr.id).map(x => [simile(x, q), x]).sort((a, b) => b[0] - a[0])[0];
        if (r && r[0] >= .5) { out.push(azCambio('Tolgo «' + r[1] + '» da ' + nomeP(k, fr.id), k, detto, cosa, f => cambiaPunto(k, fr.id, { nota: righeP(k, fr.id).filter(x => x !== r[1]).join('\n') }, f))); continue; }
      }
      const l = P.filter(p => puntoDi(k, p.id));
      if (l.length) { for (const p of l) { tolti.push(p.id); out.push(azCambio('Tolgo il punto ' + nomeP(k, p.id), k, detto, cosa, f => togliPunto(k, p.id, f))); } continue; }
      const t = trovaTask(m[1]); if (t) { out.push({ txt: 'Elimino la task: ' + t.nome, fai: () => { tstore.tasks = tstore.tasks.filter(x => x.id !== t.id); } }); continue; }
      out.push(ko('Non trovo cosa togliere: «' + m[1] + '»')); continue;
    }
    /* spostare: una task in un punto, o un punto a un'altra ora */
    if ((m = /^sposta\s+(.+)/i.exec(c))) {
      const dest = P.length ? P[P.length - 1] : null, t = trovaTask(dest && dest.i > 8 ? c.slice(6, dest.i) : m[1]);
      if (t && !(ore && dest)) {
        const kk = detto ? k : t.giorno || oggiK(), p = dest && puntoDi(kk, dest.id), a = { txt: 'Sposto «' + t.nome + '» → ' + (p ? nomeTappa(p) + ', ' : '') + quandoP(kk) };
        if (!p || !lavoro(p)) { a.txt += ', in quale punto?'; a.scelte = routineFor(kk).filter(lavoro).map(x => [nomeTappa(x), x.id]); }
        a.fai = () => { togliSpunte(t); const x = findTask(t.id); x.giorno = kk; x.gws = [puntoDi(kk, a.scelte ? a.sel : p.id).gws]; delete x.fatta; }; out.push(a); continue;
      }
      if (dest && ore && puntoDi(k, dest.id)) {
        const l = routineFor(k), i = l.findIndex(x => x.id === dest.id), du = l[i].linea ? 0 : fineTappa(l, i) - l[i].da;
        out.push(azCambio(nomeP(k, dest.id) + ' alle ' + oraDa(ore.da), k, detto, cosa, f => cambiaPunto(k, dest.id, { da: ore.da, a: ore.a || ore.da + du }, f))); continue;
      }
      out.push(ko('Non trovo cosa spostare, o dove: «' + m[1] + '»')); continue;
    }
    /* cambiare un elemento o il nome di un punto */
    if ((m = /^(?:cambia|sostituisci|modifica)\s+(.+?)\s+(?:con|in)\s+(.+)/i.exec(c))) {
      const dove = ctx.tipo === 'punto' ? [ctx.id] : routineFor(k).filter(t => !lavoro(t) && t.nota).map(t => t.id); let b = [0];
      for (const id of dove) for (const r of righeP(k, id)) { const v = simile(r, m[1]); if (v > b[0]) b = [v, id, r]; }
      if (b[0] >= .5) { const nu = pul(m[2]); out.push(azCambio(nomeP(k, b[1]) + ': «' + b[2] + '» diventa «' + nu + '»', k, detto, cosa, f => cambiaPunto(k, b[1], { nota: righeP(k, b[1]).map(x => x === b[2] ? nu : x).join('\n') }, f))); continue; }
      if (P.length && puntoDi(k, P[0].id)) { const nu = pul(m[2]); out.push(azCambio('«' + nomeP(k, P[0].id) + '» diventa «' + nu + '»', k, detto, cosa, f => cambiaPunto(k, P[0].id, { t: nu }, f))); continue; }
      out.push(ko('Non trovo «' + m[1] + '»')); continue;
    }
    /* aggiungere un elemento a una routine, o un punto nuovo */
    const rou = P.find(p => { const t = puntoDi(k, p.id); return t && !lavoro(t); }) || (ctx.tipo === 'punto' && !P.length ? { id: ctx.id, m: '' } : null);
    if ((m = /^(?:aggiungi|inserisci|metti)\s+(?:un )?(?:nuovo )?punto\s+(.+)/i.exec(c))) {
      const t = pul(ore ? m[1].replace(ore.m, '') : m[1]); if (!ore) { out.push(ko('Il punto «' + t + '»: a che ora?')); continue; }
      out.push(azCambio('Nuovo punto: ' + t + ', ' + oraDa(ore.da), k, detto, cosa, f => nuovoPunto(k, t, ore.da, ore.a || ore.da + 30, f))); continue;
    }
    if (rou && (/^(aggiungi|inserisci|metti)/i.test(c) || (rou.i === 0 && c[rou.f] === ':'))) {
      const t = pul(c.replace(rou.m, ' ').replace(/^\s*(?::|aggiungi|inserisci|metti)\s*/i, '').replace(TEMPO, ' ').replace(PERSEMPRE, ' ')); out.push(azCambio('Aggiungo «' + t + '» a ' + nomeP(k, rou.id), k, detto, cosa, f => cambiaPunto(k, rou.id, { nota: righeP(k, rou.id).concat(t).join('\n') }, f))); continue;
    }
    if (/^(aggiungi|inserisci|metti|segna|crea)|\btask\b/i.test(c) || P.length) { const e = elencoTask(c, detto ? k : P.some(p => { const t = puntoDi(k, p.id); return t && lavoro(t); }) ? k : null); if (e.length) { out.push(...e); continue; } }
    out.push(ko('Non ho capito: «' + s + '»'));
  }
  return out;
}
function trovaTask(q) { let b = [0]; for (const x of tstore.tasks) if (!x.evento) { const v = simile(x.nome, q); if (v > b[0]) b = [v, x]; } return b[0] >= .6 ? b[1] : null; }
function azWorkout(c, ctx) {
  const F = fonteWk(c), sc = F.o.schede; if (F.via) c = c.replace(F.via, '').trim();
  const nomi = nomiSch(sc), giu = s => norma(s).replace(/\s+/g, ' ');
  const cercaEs = q => { const b = []; for (const n of nomi) sc[n].es.forEach((r, i) => { if (r[0] && giu(r[0]) === giu(q)) b.push([n, i, r]); }); return b; };
  let dove = nomi.filter(n => giu(c).includes(giu(n))).sort((a, b) => b.length - a.length)[0], cc = c;
  if (dove) cc = c.replace(new RegExp('\\s*(?:nell[ao]|nel|in|all[ao]|al|a|dall[ao]|dal|di)?\\s*(?:scheda\\s+)?' + dove.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim();
  let m, l;
  const conf = (v, f) => { let q = dove ? v.filter(x => x[0] === dove) : v; if (!q.length) return null; const a = { sel: null };
    const uno = q.filter((x, i) => q.findIndex(y => y[0] === x[0]) === i); if (uno.length > 1) a.scelte = uno.map(x => [x[0], x[0]]);
    a.txt = 'Workout' + (uno.length > 1 ? ', in quale scheda?' : ' ' + uno[0][0]) + F.eti + ': '; f(a, () => { const n = a.scelte ? a.sel : uno[0][0]; return [sc[n], q.find(x => x[0] === n)[1]]; }, q[0][2]); return a; };
  if ((m = /^(?:cambia|sostituisci|modifica)\s+(.+?)\s+(?:con|in|a|da|:)\s+(.+)/i.exec(cc)) && (l = cercaEs(m[1])).length) {
    const nu = m[2].trim(), qta = /^\d/.test(nu); return conf(l, (a, tr, r) => { a.txt += '«' + r[0] + '» ' + (qta ? 'da ' + (r[1] || '—') + ' a ' + nu : 'diventa «' + maiu(nu) + '»'); a.wk = true; a.fai = (() => { const [s, i] = tr(); s.es[i][qta ? 1 : 0] = qta ? nu : maiu(nu); }); });
  }
  if ((m = /^(?:togli|elimina|rimuovi)\s+(.+)/i.exec(cc)) && (l = cercaEs(m[1])).length) return conf(l, (a, tr, r) => { a.txt += 'tolgo «' + r[0] + '»'; a.wk = true; a.fai = (() => { const [s, i] = tr(); s.es.splice(i, 1); }); });
  if (dove && !/wing chun/i.test(dove) && (m = /^(?:aggiungi|inserisci|metti)\s+(.+)/i.exec(cc))) {
    const q = /\s+(\d.*)$/.exec(m[1]), n = maiu(q ? m[1].slice(0, q.index) : m[1]);
    return { txt: 'Workout ' + dove + ': aggiungo «' + n + '»' + (q ? ' ' + q[1] : ''), wk: true, fai: (() => sc[dove].es.push([n, q ? q[1] : '', [], '', ''])) };
  }
  return null;
}
/* il resoconto: solo le cose dette come fatte si barrano */
/* ---- il resoconto: cosa ho fatto, cosa no, cosa ho fatto al posto di altro ---- */
const QUOTA = .75;                     /* da qui in su il punto della checklist e' preso */
const soglia = tot => tot === 3 ? 2 / 3 : QUOTA;      /* eccezione: 2 su 3 va bene uguale */
const FATTO = 'fatt[oaie]|finit[oaie]|completat[oaie]|chius[oaie]|mandat[oaie]|inviat[oaie]|sistemat[oaie]|preparat[oaie]|chiamat[oaie]|scritt[oaie]|registrat[oaie]|montat[oaie]|creat[oaie]|pubblicat[oaie]|rispost[oaie]|contattat[oaie]|consegnat[oaie]|aggiornat[oaie]|corrett[oaie]|lavorato|incontrat[oaie]|vist[oaie]|andat[oaie]';
const HOFATTO = new RegExp('^(?:(?:e|poi|anche|pero|però|allora|oggi|stamattina|prima|dopo)\\s+)*(?:(?:ho|abbiamo|sono)\\s+)?(?:(?:anche|poi|invece|solo|già|gia)\\s+)*(' + FATTO + ')(?![a-zà-ú])\\s*(.*)$', 'i');
const VAGO = /^(?:tutt[oaie]\b.*|niente|nulla|bene|male|meglio|poco|molto|tanto|qualcosa|cos[iì]|il resto|un po.*|fatica.*|tardi|presto|prima|dopo|quasi.*|quell[oaie]\b.*|quest[oaie]\b.*|in tempo.*|solo)$/i;
/* il nome di una cosa fatta che non era prevista; niente se e' solo un commento */
function nomeNuovo(p, segue) {
  p = p.replace(/^[\s,;:.]+|[\s,;:.]+$/g, ''); const m = HOFATTO.exec(p); let n;
  if (m) n = /^(?:fatt|finit|completat)/i.test(m[1]) ? m[2] : m[1] + ' ' + m[2];
  else if (segue && /^(?:anche\s+)?(?:un[oa]?\s|un'|il |lo |la |l'|i |gli |le |\d+\s|[a-zà-ú]+(?:are|ere|ire)\b)/i.test(p) && !/\b(?:ha|hanno|era|erano|è|sono|mi|si|ci|c'era)\b/i.test(p)) n = p;
  if (!n) return '';
  n = n.replace(/^(?:anche|invece|solo|pure)\s+/i, '').replace(/^(?:un[oa]?\s+|un'|il\s+|lo\s+|la\s+|l'|i\s+|gli\s+|le\s+|del\s+|della\s+|dei\s+|degli\s+|delle\s+)/i, '').trim();
  return !n || VAGO.test(n) || n.length < 3 || n.split(/\s+/).length > 12 || !parole(n).length ? '' : maiu(n);
}
/* le cose previste in una sessione: task del giorno, task non fatte dei giorni chiusi, righe fisse */
function previste(k, i) {
  const t = routineFor(k)[i], c = dayChecks(k), out = [];
  for (const r of inVista(k, t)) out.push({ nome: r, on: !!c[chiaveNota(t.id, r)], fissa: true, scrivi: a => setCheck(k, chiaveNota(t.id, r), a.on) });
  for (const e of childrenOf(k)[i]) {
    if (e.task) { const x = e.task; out.push({ nome: x.nome, on: !!c[e.id], scrivi: a => {
      if (!a.via) return setCheck(k, e.id, a.on);
      setCheck(k, e.id, false); const g = gwsDi(x.gws).filter(y => y !== t.gws);
      if (g.length) x.gws = g; else if (x.cliente) { x.giorno = null; x.gws = null; } else tstore.tasks = tstore.tasks.filter(y => y !== x);
    } }); }
    else if (e.mancata) { const x = e.mancata; out.push({ nome: x.nome, on: false, scrivi: a => {
      if (!a.on && !a.via) return;
      mancate[k] = (mancate[k] || []).filter(y => y !== x); const q = tstore.tasks.find(y => !y.evento && !y.giorno && y.nome === x.nome);
      if (a.on) (archivio[k] = archivio[k] || []).push({ nome: x.nome, rank: x.rank, gws: [t.gws] });
      if (q && (a.on || !q.cliente)) tstore.tasks = tstore.tasks.filter(y => y !== q);
    } }); }
  }
  for (const e of childrenOf(k)[i]) if (!e.task && !e.mancata) {
    const se = statoEv(e.evId); out.push({ nome: e.title, ev: e, on: !!se && se.s === 'ok', salt: !!se && se.s === 'no', min: se && se.min || durataEv(e), scrivi: a => {
      if (a.on) PV.evst[e.evId] = { s: 'ok', min: a.min }; else if (a.salt) PV.evst[e.evId] = { s: 'no' }; else { delete PV.evst[e.evId]; if (se && se.s === 'ok') delete PV.esiti[e.evId]; }
    } });
  }
  for (const x of archivio[k] || []) if (gwsDi(x.gws).indexOf(t.gws) >= 0) out.push({ nome: x.nome, on: true, fissa: true, ferma: true, scrivi: () => {} });
  return out;
}
/* «l'incontro» e' quello del calendario; «un incontro di persona» no, e' una cosa nuova */
function parlaDi(r, p) {
  const s = simile(r.nome, p); if (!r.ev || s < .5 || s >= .75) return s >= .5;
  /* «cliente» da solo non basta: «le modifiche al sito del cliente» non e' l'incontro col cliente */
  const w = parole(r.nome).find(x => !/^client/.test(x) && parole(p).indexOf(x) >= 0); if (!w) return false; return !new RegExp('\\bun[oa]?\\s+' + w).test(norma(p));
}
const SALTATO = /\b(?:saltat[oaie]|annullat[oaie]|disdett[oaie]|rimandat[oaie]|spostat[oaie]|no show|non\s+(?:si\s+è|è|sono|ha|hanno|c'è|si\s+sono)\s+(?:\S+\s+)?(?:presentat[oaie]|venut[oaie]|fatt[oaie]|rispost[oaie]|stat[oaie]))(?![a-zà-ú])/i;
/* «è durato un'ora e mezza», «45 minuti», «mezz'ora»: in minuti */
function durataDetta(t) {
  const N = '(\\d+|un|una|uno|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|quaranta|cinquanta)', v = x => /^\d/.test(x) ? +x : ({ quindici: 15, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50 })[x.toLowerCase()] || NUM[x.toLowerCase()] || 0; let m;
  if (/\btre quarti d'ora\b/i.test(t)) return 45; if (/\bun quarto d'ora\b/i.test(t)) return 15;
  if ((m = new RegExp("(?:\\b" + N + "\\s+or[ae]|\\bun'ora)\\b(?:\\s+e\\s+(?:(mezz[ao])|(un quarto)|" + N + "(?:\\s+minuti)?(?![a-zà-ú])))?", 'i').exec(t))) return (m[1] ? v(m[1]) : 1) * 60 + (m[2] ? 30 : m[3] ? 15 : m[4] ? v(m[4]) : 0);
  if (/\bmezz'?\s?ora\b/i.test(t)) return 30;
  return (m = new RegExp('\\b' + N + '\\s+minut[io]\\b', 'i').exec(t)) ? v(m[1]) : 0;
}
/* «tutto fatto», «le ho fatte tutte», «ho fatto tutte le sottotask», «tutto il resto». «Tutti gli outreach» no: e' una cosa sola */
const GENER = "(?!\\s+(?:gli|i|le|la|il|l')\\s*(?!(?:altr[oaie]|mi[eo]i?|su[eo]i?)?\\s*(?:sotto[ -]?task|sotto[ -]?attività|task|cose|attività|punti|resto|routine|sessione|lista|checklist|programma|previst\\w*)(?![a-zà-ú])))";
const TUTTO = new RegExp("\\b(?:fatt|finit|completat|spuntat|chius)[oaie]\\s+(?:proprio\\s+|praticamente\\s+)?tutt[oaie]\\b" + GENER + "|\\btutt[oaie]\\b" + GENER + "(?:\\s+[a-zà-ú'-]+){0,4}?\\s+(?:fatt|finit|completat|spuntat)[oaie]\\b|\\b(?:tutto\\s+)?il resto\\b|\\b(?:fatt|finit|completat)[oaie]\\s+ogni cosa\\b", 'i');
const dettoTutto = s => TUTTO.test(s) && !/\bquasi\b/i.test(s);
/* le righe di una routine si riconoscono da una parola che sta solo in quella riga, anche coniugata: «alzo» e «alzato» */
function righeDette(righe, p) {
  const w = s => parole(s).filter(x => !/^routin/.test(x)), u = (a, b) => { const n = Math.min(4, a.length > 4 ? 4 : a.length - 1); return b.length >= n && a.slice(0, n) === b.slice(0, n); }, d = w(p);
  return righe.filter(r => w(r.nome).some(x => d.some(y => u(x, y)) && !righe.some(z => z !== r && w(z.nome).some(q => u(x, q)))));
}
/* il workout: si scrivono le sensazioni e si spunta, a meno che non dica che e' saltato */
function azSensazioni(testo, k, t) {
  const W = "(?:\\s+(?:il\\s+|l')?(?:workout|allenamento|wing chun|palestra))?\\s*(?:[.,;]|$|perch|oggi|\\bma\\b)", no = new RegExp("(?:\\b(?:è|e')\\s+saltat[oa]\\b|\\b(?:saltat[oa]|annullat[oa]|non\\s+(?:l'ho|ho)\\s+(?:proprio\\s+)?fatto)" + W + "|\\bnon\\s+(?:mi\\s+sono\\s+allenat|sono\\s+andat)[oa]\\b)", 'i').test(testo);
  const az = [{ txt: 'Salvo il resoconto di ' + visto(k, t), fai: () => { const r = PV.rapporti[k] = PV.rapporti[k] || {}; r[t.id] = [r[t.id], testo.trim()].filter(Boolean).join('\n'); } },
    { txt: no ? 'Non fatto' : 'Fatto', fai: () => setCheck(k, t.id, !no) }]; az.diretto = true; return az;
}
function azRapporto(testo, ctx, det) {
  const k = ctx.k, l = routineFor(k), i = l.findIndex(t => t.id === ctx.id), t = l[i], righe = previste(k, i), nuove = []; if (allena(t)) return azSensazioni(testo, k, t);
  const parla = (r, p) => lavoro(t) ? parlaDi(r, p) : righeDette(righe, p).indexOf(r) >= 0;
  /* «al posto di X», «invece di X»: X non l'ho fatta, e' stata sostituita */
  const s = det ? '' : testo.replace(/\b(?:al posto|invece)\s+(?:d(?:i|el|ello|ella|ei|egli|elle)\s+|dell')/gi, '; sostituendo ').replace(/\b(?:tranne|eccetto|a parte|salvo)\b/gi, '; niente ');
  const nuovaFatta = (n, sc) => ({ nome: n, on: true, nuova: true, scambio: sc, scrivi: a => {
    if (a.via || !a.on) return; const x = { id: newId(), nome: n, desc: '', rank: 'B', cliente: null, giorno: k, gws: [t.gws], creata: new Date().toISOString() };
    tstore.tasks.push(x); setCheck(k, chiaveTask(x, t.gws), true);
  } });
  const pezzi = []; let no = false, ma = false, segue = false, tutte = false, prec = '';
  for (const p of s.split(/([.,;\n]|\bma\b|\bper[oò]\b|\binvece\b|\be\s+(?=non\b)|\bmentre\b|(?=\bnon\s+(?:ho|sono|abbiamo)\b)|(?<!\bnon\s+)(?=\bho\b))/i)) {
    if (!p || !p.trim()) continue;
    if (/^\s*(\.|\n|ma|però|pero|invece|mentre)\s*$/i.test(p)) { no = false; if (/[a-z]/i.test(p)) ma = true; else { ma = false; segue = false; } continue; }
    if (/^[\s,;]*$/.test(p)) continue;
    const sost = /\bsostituendo\b/i.test(p);
    if (sost || SALTATO.test(p) || /\b(non|niente|manca\w*)\b/i.test(p)) no = true; else if (/\b(ho|fatt[oaie]|finit[oaie]|completat[oaie]|mandat[oaie])\b/i.test(p)) no = false;
    pezzi.push({ p: p, no: no, sost: sost, ma: ma });
    if (no) { segue = true; ma = false; continue; }
    if (dettoTutto(p) || (/^\s*ho\b/i.test(p) && dettoTutto(prec + p))) tutte = true; prec = p; if (!lavoro(t)) continue;
    /* quello che non somiglia a niente di previsto e' una cosa nuova */
    const note = righe.filter(r => parla(r, p)).map(r => r.nome);
    for (const q of p.split(/\s+e\s+(?:poi\s+)?|\s+poi\s+/i)) {
      if (note.some(n => simile(n, q) >= .5 || simile(q, n) >= .5)) { segue = true; continue; }
      const n = nomeNuovo(q, segue || ma); if (HOFATTO.test(q.trim())) segue = true;
      if (n && !nuove.some(x => simile(x.nome, n) >= .8)) nuove.push(nuovaFatta(n, ma));
    }
    ma = false;
  }
  const scambio = nuove.some(x => x.scambio);
  for (const r of righe) {
    if (r.ferma) continue;
    const v = pezzi.filter(p => parla(r, p.p));
    if (r.ev) {
      if (v.some(p => p.no)) { r.on = false; r.salt = true; } else if (v.length || (tutte && !r.salt)) { r.on = true; r.salt = false; const j = pezzi.indexOf(v[0]), d = v.length && (durataDetta(v[0].p) || (pezzi[j + 1] && /\bdurat/i.test(pezzi[j + 1].p) && durataDetta(pezzi[j + 1].p))); if (d) r.min = d; }
      continue;
    }
    if (!r.on) r.on = v.length ? !v.some(p => p.no) : tutte;
    /* tolta solo se al suo posto c'e' una cosa nuova */
    if (!r.on && !r.fissa && nuove.length && v.some(p => p.sost || (p.no && scambio))) r.via = true;
  }
  if (det) {
    const c = (l, r) => l.some(n => norma(n) === norma(r.nome));
    for (const r of righe) { if (r.ferma) continue; if (c(det.fatte, r)) { r.on = true; r.salt = false; if (r.ev) r.min = durataDetta(testo) || r.min; } else if (c(det.tolte, r)) { if (r.ev) { r.on = false; r.salt = true; } else if (!r.fissa && !r.on) r.via = true; } }
    if (lavoro(t)) for (const n of det.nuove) { const m = maiu(String(n).trim().slice(0, 200)); if (m && !righe.concat(nuove).some(r => norma(r.nome) === norma(m))) nuove.push(nuovaFatta(m, false)); }
  }
  const tg = righe.concat(nuove).sort((a, b) => (a.via ? 2 : a.on ? 0 : 1) - (b.via ? 2 : b.on ? 0 : 1)).map(r => Object.assign(r, { txt: r.nome, tg: true, fai: () => {
    if (r.via && !r.nuova) { const z = PV.tolte[k] = PV.tolte[k] || {}; (z[ctx.id] = z[ctx.id] || []).push(r.nome); } r.scrivi(r); } }));
  const out = [{ txt: 'Salvo il resoconto di ' + nomeTappa(t), fai: () => { const r = PV.rapporti[k] = PV.rapporti[k] || {}; r[ctx.id] = [r[ctx.id], testo.trim()].filter(Boolean).join('\n'); } }].concat(tg);
  if (tg.length) { out.rap = { k: k, id: ctx.id }; out.push({ muta: true, fai: () => { if (contoRap(tg).preso) setCheck(k, ctx.id, true); } }); }
  return out;
}
/* quante ne ho fatte: quelle tolte non contano, quelle nuove si' */
function contoRap(l) { const v = l.filter(r => r.tg && !r.via), f = v.filter(r => r.on).length; return { fatte: f, tot: v.length, q: v.length ? f / v.length : 0, preso: v.length > 0 && f / v.length >= soglia(v.length) - 1e-9 }; }
/* dopo l'esito di un appuntamento si rifa' il conto della sua sessione */
function ricontaEv(k, ev, cambia) { riconta(k, (ch, t) => lavoro(t) && ch.some(e => e.evId === ev), cambia); }
function riconta(k, quale, cambia) {
  const l = routineFor(k), pr = () => childrenOf(k).map((ch, i) => quale(ch, l[i]) && contoRap(previste(k, i).map(r => Object.assign(r, { tg: true }))).preso);
  prCache = {}; const prima = pr(); cambia(); prCache = {};
  /* si toglie solo la spunta che dipendeva da questo cambio */
  pr().forEach((si, i) => { if (si) setCheck(k, l[i].id, true); else if (prima[i]) setCheck(k, l[i].id, false); });
}
/* il foglio del resoconto: caselle grandi, il conto in alto, nessuna spiegazione */
function foglioRapporto(az, box, agg) {
  /* solo scritte, senza caselle, barra o colori: un tocco cambia la riga (Simone: «lo preferivo come era prima») */
  const { k } = az.rap, h = el('h2', 'chiusura-tit', 'Ho capito così'), ul = el('ul', 'vaz rsem'); box.appendChild(h); box.appendChild(ul);
  const conta = () => { const y = contoRap(az); ul.dataset.conto = y.fatte + ' su ' + y.tot; ul.classList.toggle('preso', y.preso); agg(); };
  for (const a of az) if (a.tg || a.txt) {
    const li = el('li'); ul.appendChild(li); if (!a.tg) { li.textContent = a.txt + (k === oggiK() ? '' : ' · ' + quandoP(k)); continue; }
    const b = bt('tg', '', () => { if (a.via) a.via = false; else a.on = !a.on; if (a.on) a.salt = false; dis(); }), x = bt('tk', '', () => { if (a.ev) { a.salt = !a.salt; if (a.salt) a.on = false; } else a.via = !a.via; dis(); });
    b.setAttribute('role', 'checkbox'); b.disabled = !!a.ferma; const o = a.ev ? 'o' : 'a';
    const dis = () => { li.className = a.via ? 'via' : a.on ? 'si' : a.salt ? 'salt' : ''; b.setAttribute('aria-checked', !a.via && !!a.on); b.textContent = (a.via ? '– tolta: ' : a.salt ? '– saltato: ' : a.on ? (a.nuova ? '✓ nuova: ' : '✓ fatt' + o + ': ') : '○ non fatt' + o + ': ') + a.txt + (a.ev && a.on && !a.via ? ' · ' + durataP(a.min) : ''); x.textContent = a.via || a.salt ? '↺' : '×'; x.setAttribute('aria-label', (a.via || a.salt ? 'Rimetti ' : a.ev ? 'Saltato: ' : 'Togli ') + a.txt); conta(); };
    li.appendChild(b); if (!a.fissa) li.appendChild(x); dis();
  }
}

/* ---- date, durate e numeri detti a voce ---- */
const MESI_IT = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const NUM = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12 };
const DATA = '(?:(primo|\\d{1,2})[°º]?\\s+(?:di\\s+)?(' + MESI_IT.join('|') + ')(?:\\s+(20\\d{2}))?|(\\d{1,2})[/.](\\d{1,2})(?:[/.](20\\d{2}))?|(oggi|domani|dopodomani|' + GG.join('|') + ')(?:\\s+prossim[ao])?)';
/* una data detta: senza anno e' la prossima che viene, dopo «min» */
function dataDa(m, min) {
  if (m[7]) return giornoIn(m[7]).k;
  const g = m[1] ? (/primo/i.test(m[1]) ? 1 : +m[1]) : +m[4], me = m[2] ? MESI_IT.indexOf(m[2].toLowerCase()) : +m[5] - 1; let a = +(m[3] || m[6]) || +(min || oggiK()).slice(0, 4);
  const k = () => { const d = new Date(a, me, g); return d.getMonth() === me && d.getDate() === g ? dayKey(d) : null; };
  if (!k()) return null; if (!(m[3] || m[6]) && k() < (min || oggiK())) a++; return k();
}
function periodo(s) {
  let m = new RegExp('\\b(?:dal(?:l\')?|da|a partire da(?:l)?|inizia(?:ndo)?(?: il)?)\\s*' + DATA, 'i').exec(s), dal = null, al = null, r = s;
  if (m) { dal = dataDa(m); r = r.replace(m[0], ' '); }
  m = new RegExp('\\b(?:fino a(?:l)?(?:l\')?|al(?:l\')?|a)\\s*' + DATA, 'i').exec(r); if (m) { al = dataDa(m, dal); r = r.replace(m[0], ' '); }
  m = new RegExp('\\b(?:per|di|lunga|dura)\\s+(\\d+|' + Object.keys(NUM).join('|') + ')\\s+(giorn[io]|settiman[ae]|mes[ei])', 'i').exec(r); let dur = null;
  if (m) { const n = +m[1] || NUM[m[1].toLowerCase()]; dur = [n, m[2][0].toLowerCase()]; r = r.replace(m[0], ' '); }
  const fine = d => { if (!dur) return null; if (dur[1] === 'm') { const x = new Date(d + 'T00:00:00'); x.setMonth(x.getMonth() + dur[0]); return kPiu(dayKey(x), -1); } return kPiu(d, dur[0] * (dur[1] === 's' ? 7 : 1) - 1); };
  if (dal && !al) al = fine(dal);
  return { dal: dal, al: al, fine: fine, dur: dur, resto: r.replace(/\s+/g, ' ').trim() };
}
const dCorta = k => +k.slice(8) + ' ' + MESI_IT[+k.slice(5, 7) - 1] + (k.slice(0, 4) !== oggiK().slice(0, 4) ? ' ' + k.slice(0, 4) : '');

/* ---- il piano dei workout: quello che fa l'editor, detto a voce ---- */
const nomiSch = sc => Object.keys(sc).filter(n => n.indexOf('__') !== 0);
/* dove si scrive: la preparazione nominata, quella in corso, o il piano di sempre */
function fonteWk(c) {
  const w = tstore.wk, o = oggiK(), n = norma(c), p = w.prep.filter(x => x.nome && n.includes(norma(x.nome))).sort((a, b) => b.nome.length - a.nome.length)[0], q = p || w.prep.find(x => x.dal <= o && o <= x.al);
  return q ? { o: q, sett: q.settimane, eti: ' · preparazione ' + (q.nome || dCorta(q.dal)), via: p ? new RegExp('\\s*(?:nell[ao]|dell[ao]|per l[ao]|all[ao])?\\s*preparazione\\s+' + p.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null } : { o: w, sett: [w], eti: '' };
}
const esercizi = s => s.replace(/(\d+)\s+(?:per|x)\s+(\d+)/gi, '$1x$2').split(/\s*[,;]\s*|\s+e\s+(?:poi\s+)?/i).map(x => pul(x)).filter(Boolean).map(x => { const q = /\s+(\d.*)$/.exec(x); return [q ? x.slice(0, q.index) : x, q ? q[1] : '', [], '', '']; });
const wkAz = (txt, f) => ({ txt: txt, wk: true, fai: f });
const VCREA = '^(?:crea(?:mi)?|aggiungi|nuov[ao]|fa(?:i|mmi)|inserisci|metti|prepara(?:mi)?|voglio)\\s+(?:(?:un[ao]?|la|il)\\s+)?(?:nuov[ao]\\s+)?';
function azPiano(c, ctx) {
  const w = tstore.wk; let m;
  c = c.replace(VERBO, '').trim();
  /* --- preparazioni --- */
  if (/\bpreparazion[ei]\b/i.test(c)) {
    const trova = () => w.prep.filter(p => p.nome && norma(c).includes(norma(p.nome))).sort((a, b) => b.nome.length - a.nome.length)[0] || (w.prep.length === 1 ? w.prep[0] : null);
    if (/^(?:togli|elimina|cancella|rimuovi)\s+(?:la |una )?preparazione/i.test(c)) { const p = trova(); return p ? wkAz('Elimino la preparazione ' + p.nome + ' (' + dCorta(p.dal) + ' – ' + dCorta(p.al) + ')', () => { w.prep = w.prep.filter(x => x.id !== p.id); }) : ko('Quale preparazione elimino?'); }
    if ((m = /^(?:rinomina|cambia (?:il )?nome (?:a|al)?l?la)\s+(?:la )?preparazione\s+.+?\s+(?:in|con)\s+(.+)/i.exec(c))) { const p = trova(), n = pul(m[1]); return p ? wkAz('Preparazione ' + p.nome + ' → «' + n + '»', () => { w.prep.find(x => x.id === p.id).nome = n; }) : ko('Quale preparazione?'); }
    if (/^(?:allunga|accorcia|sposta|cambia)\s+(?:le date (?:del)?la |la )?preparazione/i.test(c)) {
      const p = trova(), q = periodo(c); if (!p) return ko('Quale preparazione?'); const dal = q.dal || p.dal, al = q.al || (q.dur ? kPiu(q.fine(kPiu(p.al, 1)), 0) : null) || p.al;
      const e = dateNo(dal, al, p.id); return e ? ko(e) : wkAz('Preparazione ' + p.nome + ': dal ' + dCorta(dal) + ' al ' + dCorta(al), () => { const x = w.prep.find(y => y.id === p.id); x.dal = dal; x.al = al; });
    }
    if (new RegExp(VCREA + 'preparazione', 'i').test(c) || /^preparazione\b/i.test(c)) {
      const q = periodo(c), n = maiu(pul(q.resto.replace(new RegExp(VCREA, 'i'), '').replace(/^preparazione\b/i, '').replace(/^\s*(?:che si chiama|chiamata|per|di|:)\s+/i, '').replace(/^(?:la|il|lo|l'|una?)\s+/i, '')));
      if (!q.dal && !q.dur) return ko('Preparazione ' + n + ': da che giorno a che giorno?');
      if (q.dal && !q.al) return ko('Preparazione ' + n + ': fino a quando?');
      const a = wkAz('Nuova preparazione' + (n ? ' «' + n + '»' : ''), null), dal = () => (a.scelte ? a.sel : q.dal), al = d => q.al || q.fine(d);
      if (q.dal) { const e = dateNo(q.dal, q.al); if (e) return ko(e); a.txt += ': dal ' + dCorta(q.dal) + ' al ' + dCorta(q.al); }
      else { const lun = kPiu(lunediDi(oggiK()), 7), v = [['Da oggi', oggiK()], ['Da lunedì ' + dCorta(lun), lun]].filter(x => !dateNo(x[1], al(x[1]))); if (!v.length) return ko('In quelle date c\'è già un\'altra preparazione'); a.sel = null; a.scelte = v; a.txt += ', ' + q.dur[0] + ' ' + ({ g: ['giorno', 'giorni'], s: ['settimana', 'settimane'], m: ['mese', 'mesi'] })[q.dur[1]][q.dur[0] === 1 ? 0 : 1] + '. Da quando?'; }
      a.nota = 'Parte come copia del piano di sempre: poi la cambi a voce o dall\'editor.';
      a.fai = () => { const d = dal(), C = x => JSON.parse(JSON.stringify(x));
        w.prep.push({ id: 'p' + newId(), nome: n.slice(0, 50), dal: d, al: al(d), settimane: [{ workout: C(w.workout), conti: C(w.conti) }], schede: C(w.schede), mattina: w.mattina, mattinaVia: w.mattinaVia, mattinaQuando: C(w.mattinaQuando), altre: C(w.altre) });
        w.prep.sort((x, y) => x.dal < y.dal ? -1 : 1); };
      return a;
    }
  }
  const F = fonteWk(c), sc = F.o.schede; if (F.via) c = c.replace(F.via, ' ').replace(/\s+/g, ' ').trim();
  const esiste = n => nomiSch(sc).find(x => norma(x) === norma(n));
  /* --- una lista di tutti i giorni --- */
  if ((m = new RegExp(VCREA + '(?:lista|routine)\\s+(?:di |per )?(?:tutti i giorni|ogni giorno|quotidiana|giornaliera)\\s*(?:chiamata|che si chiama|:)?\\s*(.*)', 'i').exec(c))) {
    const [n, r] = m[1].split(/\s+con\s+(.+)/i), nome = pul(n || '') || 'Lista'; if (F.o.altre.length >= 10) return ko('Ci sono già 10 liste');
    const es = r ? esercizi(r) : []; return wkAz('Nuova lista di tutti i giorni «' + nome + '»' + (es.length ? ': ' + es.map(x => (x[0] + ' ' + x[1]).trim()).join(', ') : '') + F.eti, () => { const id = newId().slice(-9); F.o.altre.push({ id: id, nome: nome.slice(0, 40), via: false, quando: { modo: 'sempre' } }); sc[WK.EV(id)] = { es: es, rec: '' }; });
  }
  /* --- un workout nuovo, con i suoi esercizi --- */
  if ((m = new RegExp(VCREA + '(?:workout|scheda|allenamento)\\s+(?:chiamat[oa]\\s+|che si chiama\\s+)?(.+)', 'i').exec(c)) && !/^(?:primo|secondo)\b/i.test(m[1])) {
    const [n, r] = m[1].split(/\s+con\s+(.+)/i), nome = pul(n); if (esiste(nome)) return ko('C\'è già un workout che si chiama «' + esiste(nome) + '»');
    const es = r ? esercizi(r) : []; return wkAz('Nuovo workout «' + nome + '»' + (es.length ? ': ' + es.map(x => (x[0] + ' ' + x[1]).trim()).join(', ') : ', ancora senza esercizi') + F.eti, () => { sc[nome.slice(0, 60)] = { es: es.length ? es : [['', '', [], '', '']], rec: '' }; });
  }
  if ((m = /^(?:togli|elimina|cancella|rimuovi)\s+(?:il |la )?(?:workout|scheda|allenamento)\s+(.+)/i.exec(c))) {
    const n = esiste(m[1]); return n ? wkAz('Elimino il workout ' + n + F.eti, () => { delete sc[n]; for (const s of F.sett) for (const g in s.workout) s.workout[g] = s.workout[g].map(x => (x === n ? '' : x)); }) : ko('Non trovo il workout «' + m[1] + '»');
  }
  if ((m = /^(?:rinomina|chiama)\s+(?:il |la )?(?:workout |scheda )?(.+?)\s+in\s+(.+)/i.exec(c)) && esiste(m[1])) {
    const n = esiste(m[1]), nu = pul(m[2]); return esiste(nu) ? ko('C\'è già «' + nu + '»') : wkAz('Workout ' + n + ' → «' + nu + '»' + F.eti, () => { sc[nu] = sc[n]; delete sc[n]; for (const s of F.sett) for (const g in s.workout) s.workout[g] = s.workout[g].map(x => (x === n ? nu : x)); });
  }
  if (/\brecupero\b/i.test(c)) { const n = nomiSch(sc).filter(x => norma(c).includes(norma(x))).sort((a, b) => b.length - a.length)[0], q = n && /(\d[\d:.,]*\s*(?:'|"|minut\w*|second\w*|min|sec)?)\s*$/i.exec(c.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ')); if (q) return wkAz('Workout ' + n + ': recupero ' + q[1].trim() + F.eti, () => { sc[n].rec = q[1].trim(); }); }
  /* --- che workout in che giorno, o riposo --- */
  const gg = []; let r = c; for (let i = 0; i < 7; i++) { const x = new RegExp('(^|[\\s,])(?:e\\s+)?(?:il |la |di |al |ogni )?' + GG[i] + '(?![a-zà-ú])', 'i'); if (x.test(r)) { gg.push(i); r = r.replace(x, ' '); } }
  if (gg.length && !/\bnon\b/i.test(r)) {
    const dd = gg.sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(i => GG[i].replace('[iì]', 'ì')).join(' e ');
    if (ctx.tipo === 'workout' && /^\W*(?:faccio |metti |c'è )?(?:giorno di )?riposo\W*$/i.test(r)) return wkAz(maiu(dd) + ': riposo' + F.eti, () => { for (const s of F.sett) for (const g of gg) s.conti[g] = 0; });
    const n = nomiSch(sc).concat(ctx.tipo === 'workout' ? ['Wing chun'] : []).filter(x => (' ' + norma(r) + ' ').includes(' ' + norma(x) + ' ')).sort((a, b) => b.length - a.length)[0];
    if (n) {
      const po = /\bprim[oa]\b/i.test(r) ? 0 : /\bsecond[oa]\b/i.test(r) ? 1 : /\bterz[oa]\b/i.test(r) ? 2 : null;
      const resto = (' ' + norma(r) + ' ').replace(' ' + norma(n) + ' ', ' ').split(' ').filter(x => x && !/^(?:prim[oa]|second[oa]|terz[oa]|come|workout|allenamento|metti|metto|fai|faccio|assegna|inserisci|aggiungi|il|la|al|a|e|c|al posto|di|del|sessione|ogni|sempre)$/.test(x));
      if (!resto.length) {
        const a = wkAz(maiu(dd) + ': ' + n + (po == null ? '' : ' come ' + ['primo', 'secondo', 'terzo'][po] + ' workout') + F.eti, null); if (po == null) { a.sel = null; a.scelte = [['Primo workout', 0], ['Secondo workout', 1]]; }
        a.fai = () => { const p = po == null ? a.sel : po; for (const s of F.sett) for (const g of gg) { const l = (s.workout[g] || []).slice(); while (l.length <= p) l.push(''); l[p] = n; s.workout[g] = l; s.conti[g] = Math.max(s.conti[g] || 0, p + 1); } }; return a;
      }
    }
  }
  return null;
}
function dateNo(dal, al, id) {
  if (!dal || !al) return 'Mancano le date'; if (al < dal) return 'La fine viene prima dell\'inizio';
  const p = tstore.wk.prep.find(x => x.id !== id && x.dal <= al && dal <= x.al); return p ? 'In quelle date c\'è già la preparazione ' + (p.nome || '') + ' (' + dCorta(p.dal) + ' – ' + dCorta(p.al) + ')' : '';
}

/* ---- le frasi intere del microfono centrale: resoconto, esito, storia, dieta, clienti ---- */
const dettaCibo = (id, v, wd) => { if (id === 'p-colazione') { const c = tuttiPasti().find(x => x.mio && /colaz|breakf/i.test(x.nome)); if (!c) return ko('Nella dieta non c\'è la colazione'); id = c.id; } const d = dietaG(wd), suo = d && id in d; return { txt: 'Dieta, ' + (suo ? new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(new Date(2026, 10, 1 + wd)) + ', ' : '') + (/^p-/.test(id) ? 'colazione' : id.replace('-', ' ')) + ': ' + v, fai: () => mettiCibo(id, v, wd) }; };
function azDieta(t) {
  const P = [['pranzo', 'pranzo'], ['cena', 'cena'], ['p-colazione', 'colazione'], ['snack-mattina', '(?:merenda|snack|spuntino) (?:di |del(?:la)? )?mattin\\w*'], ['snack-pomeriggio', '(?:merenda|snack|spuntino)(?: del pomeriggio)?']], p = P.find(x => new RegExp(x[1], 'i').test(t));
  const v = p && pul(t.replace(new RegExp('.*?\\b' + p[1] + '\\s*', 'i'), ''));
  const gg = t.match(/\b(domenica|luned|marted|mercoled|gioved|venerd|sabato)/i), wd = gg ? ['domenica', 'luned', 'marted', 'mercoled', 'gioved', 'venerd', 'sabato'].indexOf(gg[1].toLowerCase()) : wdDi(oggiK());
  return p && v ? dettaCibo(p[0], v, wd) : ko('Di quale pasto? Dì «a pranzo…», «a cena…» o «a merenda…»');
}
function fraseIntera(t) {
  const s = t.replace(/^(?:allora|ok|ecco|guarda|senti)[\s,]+/i, '').trim(); let m;
  if ((m = /^(?:(?:fai|fammi|segna|scrivi|aggiungi|metti|ti faccio|faccio)\s+)?(?:il |un )?(?:resoconto|rapporto|report)\s+(?!per i clienti|ai clienti)(.+)/is.exec(s))) {
    let r = m[1], g = new RegExp('^.{0,60}').exec(r)[0], k = oggiK(); const y = giornoIn(g); if (y) { k = y.k > oggiK() ? kPiu(y.k, -7) : y.k; r = r.replace(y.m, ' '); }
    const P = puntiIn(r, k).filter(p => p.i < 45 && puntoDi(k, p.id) && conRap(puntoDi(k, p.id)))[0];
    if (!P) return [ko('Il resoconto di quale sessione? Dì per esempio «resoconto della Golden Hour»')];
    r = (r.slice(0, P.i) + ' ' + r.slice(P.f)).replace(/^\s*(?:dell[ao]|del|di|sull[ao])?[\s,:.]+/i, '').trim(); if (!isEditable(k)) return [ko('Quel giorno è troppo lontano per cambiarlo')];
    if (!r) return [ko('Il resoconto è vuoto')]; const az = azRapporto(maiu(r), { k: k, id: P.id }); az[0].txt += ', ' + quandoP(k); return az;
  }
  if (/\bdurat[oa]\b/i.test(s) || SALTATO.test(s)) {
    const y = giornoIn(s), k = y && y.k <= oggiK() ? y.k : oggiK(), e = childrenOf(k).flat().filter(x => x.evId && simile(x.title, s) >= .5).sort((a, b) => simile(b.title, s) - simile(a.title, s))[0];
    if (e) { const az = [{ txt: e.title }]; az.esi = { ctx: { tipo: 'esito', ev: e.evId, k: k, nome: e.title }, t: s }; return az; }
  }
  if ((m = /^(?:(?:segna|scrivi|metti|aggiungi)\s+)?(?:l')?esito\s+(?:(?:dell[ao']?|del|di)\s*)?(.+)/is.exec(s))) {
    const l = PV.eventi.filter(e => e.k <= oggiK() && e.k >= kPiu(oggiK(), -14)).map(e => [simile(e.title, m[1].slice(0, 80)), e]).sort((a, b) => b[0] - a[0] || (a[1].start < b[1].start ? 1 : -1))[0];
    if (!l || l[0] < .5) return [ko('L\'esito di quale incontro? Non lo trovo nel calendario degli ultimi giorni')];
    const e = l[1], ti = new Set(norma(e.title).split(' ').concat(['di', 'oggi', 'ieri', 'delle', 'con', 'il', 'la'])), w = m[1].split(/\s+/); while (w.length && ti.has(norma(w[0]))) { const f = /[:.,]$/.test(w[0]); w.shift(); if (f) break; }
    const v = maiu(w.join(' ')), az = [{ txt: e.title }]; if (!v) return [ko('L\'esito è vuoto')]; az.esi = { ctx: { tipo: 'esito', ev: e.id, k: e.k, nome: e.title }, t: v }; return az;
  }
  if ((m = /^(?:(?:scrivi|segna|aggiungi|salva|racconto|ti racconto|crea)\s+)?(?:una |la |nuova )*storia\s*[:,.]?\s+(.+)/is.exec(s))) { const v = frasi(m[1]); return [{ txt: 'Nuova storia «' + titoloDa(v) + '»', fai: () => { PV.storie.unshift({ id: newId(), titolo: titoloDa(v), testo: v, da: 'dettata', q: oggiK(), proposto: true }); } }]; }
  if (/^(?:nella )?dieta\b/i.test(s) || (/^(?:a|per)\s+(?:colazione|pranzo|cena|merenda|spuntino)\b/i.test(s) && !oreIn(s) && !/\b(?:sono|vado|task)\b/i.test(s))) return [azDieta(s)];
  if ((m = /^(?:aggiungi|crea|nuovo|inserisci)\s+(?:il |un )?(?:nuovo )?cliente\s+(.+)/i.exec(s))) { const n = pul(m[1]); return [{ txt: 'Nuovo cliente: ' + n, fai: () => nuovoCliente(n) }]; }
  if ((m = /^(?:togli|elimina|rimuovi)\s+(?:il )?cliente\s+(.+)/i.exec(s))) { const x = CLIENTI.find(y => simile(y.nome, m[1]) >= .6 || norma(y.nome) === norma(m[1])); return [x ? { txt: 'Tolgo il cliente ' + x.nome + ' (le sue task restano)', fai: () => togliCliente(x.id) } : ko('Non trovo il cliente «' + m[1] + '»')]; }
  return null;
}
const frasi = t => t.trim().split(/(?<=[.!?])\s+/).map(maiu).join(' ').replace(/([^.!?…])$/, '$1.');

/* ------------------------------------------------------- il foglio voce --- */
const CTX = { centrale: 'Dimmi tutto', programma: 'In programma', rapporto: 'Resoconto', esito: 'Esito', piano: 'Prossime due settimane', workout: 'Workout', dieta: 'Dieta', task: 'Nuova task',
  domani: 'Task per domani', settimana: 'La settimana', punto: 'Modifica', storia: 'Detta la storia' };
const dlgV = (() => { const d = el('dialog', 'chiusura voce'); d.id = 'voce'; document.body.appendChild(d); d.addEventListener('close', () => zitto()); return d; })();
/* la bozza: ogni pezzo detto si salva subito, anche se l'app si chiude a meta' */
const chiaveB = c => [c.tipo, c.k, c.id, c.ev].filter(Boolean).join('|');
const leggiB = c => { const b = readStore(BOZZAK); return b.c === chiaveB(c) ? b.t || '' : ''; };
const scriviB = (c, t) => writeStore(BOZZAK, t ? { c: chiaveB(c), t: t } : {});
/* i pezzi del riconoscimento. Sul telefono certi pezzi ripetono quello di prima, allungato: li' si sostituisce. */
function unisci(ris) {
  const l = [];
  for (let i = 0; i < ris.length; i++) { const t = ris[i][0].transcript.trim(), u = l[l.length - 1]; if (!t) continue; if (u && norma(t).startsWith(norma(u))) l[l.length - 1] = t; else l.push(t); }
  return l.join(' ');
}
let orecchio = null;
function zitto() { const s = orecchio; orecchio = null; if (s) { clearTimeout(s.t); try { s.r.stop(); } catch (e) { /* gia' fermo */ } s.stato(false); } }
/* con la chiave di Groq si registra e scrive lui (voce.js); se no scrive il browser */
const conGroq = () => !!window.VoceIA && VoceIA.orecchie(), pausa = v => (conGroq() ? VoceIA.ferma(v) : (zitto(), Promise.resolve(true)));
/* Parte subito, dentro il primo clic. Se il telefono si ferma a una pausa, riparte da solo. */
function ascolta(v) {
  if (conGroq()) return VoceIA.ascolta(v);
  zitto();
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return v.muto('Qui il microfono non si può usare. Apri la prova con Chrome, oppure scrivi.');
  const s = orecchio = { base: v.leggi(), stato: v.stato, giri: 0 };
  const parti = () => {
    const r = s.r = new R(); r.lang = 'it-IT'; r.continuous = true; r.interimResults = true;
    r.onstart = () => { if (orecchio === s) v.stato(true); };
    r.onresult = e => { if (orecchio !== s) return; s.giri = 0; v.scrivi([s.base, unisci(e.results)].filter(Boolean).join(' ')); };
    r.onerror = e => { if (orecchio !== s || e.error === 'no-speech' || e.error === 'aborted') return; orecchio = null; v.stato(false);
      v.muto(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Il microfono non ha il permesso. Dallo dal lucchetto di Chrome, oppure scrivi.' : e.error === 'network' ? 'Manca la rete: quello che hai detto è salvato.' : 'Il microfono non parte. Riprova, oppure scrivi.'); };
    r.onend = () => { if (orecchio !== s) return; s.base = v.leggi(); if (++s.giri > 12) { zitto(); return; } s.t = setTimeout(() => { if (orecchio === s) parti(); }, 120); };
    try { r.start(); } catch (e) { orecchio = null; v.stato(false); v.muto('Il microfono non parte. Riprova, oppure scrivi.'); }
  };
  parti();
}
function apriVoce(ctx, testo) {
  const box = el('div', 'chiusura-box'), t0 = testo || leggiB(ctx);
  const ta = el('textarea', 'commento'), st = el('p', 'vst'), m = bt('btn', 'Pausa', () => (orecchio ? pausa(v) : ascolta(v))), avanti = () => { const t = ta.value.trim(); if (t || ctx.tipo === 'esito') avantiVoce(ctx, t); else dlgV.close(); },
    ok = bt('btn btn-ok', 'Fine', () => { if (!conGroq()) { zitto(); return avanti(); } ok.disabled = m.disabled = true; pausa(v).then(si => { ok.disabled = m.disabled = false; if (si && dlgV.open && ta.isConnected) avanti(); }); });
  const v = {
    k: chiaveB(ctx), dice: (t, on) => { st.className = 'vst' + (on ? ' on' : ''); st.textContent = t; },
    leggi: () => ta.value.trim(), scrivi: t => { ta.value = t; ta.scrollTop = ta.scrollHeight; scriviB(ctx, t); },
    stato: on => { st.className = 'vst' + (on ? ' on' : ''); st.textContent = on ? 'Ti ascolto' : ta.value.trim() ? 'In pausa' : ''; m.textContent = on ? 'Pausa' : 'Riprendi'; },
    muto: t => { st.className = 'vst'; st.textContent = t; m.textContent = 'Riprova'; }
  };
  ta.value = t0; if (!testo) ascolta(v); else v.stato(false);          /* prima il microfono, poi il foglio */
  dlgV.textContent = ''; dlgV.appendChild(box);
  const h = el('div', 'vtit'); h.appendChild(el('h2', 'chiusura-tit', CTX[ctx.tipo])); const s = ctx.id && ctx.k ? nomeP(ctx.k, ctx.id) + ' · ' + quandoP(ctx.k) : ctx.nome || ''; if (s) h.appendChild(el('span', null, s)); box.appendChild(h);
  ta.placeholder = 'Parla: si scrive da solo'; ta.setAttribute('aria-label', 'Testo dettato'); box.appendChild(ta); box.appendChild(st);
  ta.addEventListener('pointerdown', () => { if (orecchio) pausa(v); }); ta.addEventListener('input', () => scriviB(ctx, ta.value.trim()));
  if (t0 && !testo) box.appendChild(bt('apri', 'Ripreso da dove eri. Ricomincia da vuoto', e => { if (window.VoceIA) VoceIA.butta(v.k); ta.value = ''; scriviB(ctx, ''); e.target.remove(); ascolta(v); }));
  const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn', 'Annulla', () => { const t = ta.value.trim(); if (window.VoceIA) VoceIA.butta(v.k); zitto(); scriviB(ctx, ''); dlgV.close(); if (t && !testo) { mostraUndo('Dettato tolto', () => apriVoce(ctx, t)); $('undo').querySelector('.undob').textContent = 'Riprendi'; } }));
  z.appendChild(m); z.appendChild(ok); box.appendChild(z);
  if (!dlgV.open) dlgV.showModal(); ok.focus();                         /* il fuoco non va sul testo: niente tastiera */
}
function esegui(az, txt) {
  const f = foto(); for (const a of az) if (!a.ko) a.fai();
  prCache = {}; settimanaCambiata(); if (az.some(a => a.wk)) { tstore.wk = WK.valida(tstore.wk); wkRicarica(); }
  saveLocal(); salvaArch(); salvaPV(); scriviB({}, ''); dlgV.close(); tutto(); annullabile(txt || 'Fatto', f);
}
/* «pronte»: le azioni preparate da Claude; vuote = capiscono le regole qui sotto */
function avantiVoce(ctx, t, pronte, nota) {
  if (!pronte && t && window.VoceIA && VoceIA.capisce(ctx)) return VoceIA.chiedi(ctx, t);
  let az;
  if (ctx.tipo === 'storia') {
    const p = frasi(t); scriviB(ctx, ''); dlgV.close(); const s = ctx.id && PV.storie.find(x => x.id === ctx.id);
    if (s) { s.testo = [s.testo, p].filter(Boolean).join('\n'); salvaPV(); vai('storia', s.id); } else nuovaStoria(p, 'dettata'); return;
  }
  if (ctx.tipo === 'esito') return foglioEsito(ctx, t);
  if (pronte && pronte.length) { az = pronte; if (ctx.tipo === 'rapporto' && az.diretto) return esegui(az, 'Resoconto salvato'); }
  else if (ctx.tipo === 'rapporto') { az = azRapporto(t, ctx); if (az.length === 1 || az.diretto) return esegui(az, 'Resoconto salvato'); }
  else if (ctx.tipo === 'piano') az = azPianoCl(t, ctx);
  else if (ctx.tipo === 'programma') az = elencoTask(t, ctx.k, ctx.id);
  else if (ctx.tipo === 'domani') az = elencoTask(t, kPiu(oggiK(), 1));
  else if (ctx.tipo === 'task') az = [azTask(t, giornoIn(t) ? giornoIn(t).k : null)].filter(Boolean);
  else if (ctx.tipo === 'dieta') az = [azDieta(t)];
  else if (ctx.tipo === 'punto' && lavoro(puntoDi(ctx.k, ctx.id)) && !/^\s*(?:sposta|alle|dalle|fino|cambia|togli|elimina|salta|allunga|accorcia|finisc|rinomina|chiamala|non|oggi non|domani non)/i.test(t)) az = elencoTask(t, ctx.k, ctx.id);
  else az = (ctx.tipo === 'centrale' && fraseIntera(t)) || capisci(t, ctx);
  if (az.esi) return foglioEsito(az.esi.ctx, az.esi.t);
  if (!az.length) az = [ko('Non ho capito.')];
  const box = el('div', 'chiusura-box'); dlgV.textContent = ''; dlgV.appendChild(box); const ul = el('ul', 'vaz'), ok = bt('btn btn-ok', 'Conferma', () => esegui(az));
  const agg = () => { ok.disabled = az.every(a => a.ko) || az.some(a => a.scelte && a.sel == null); };
  if (nota) box.appendChild(el('p', 'nt', nota));
  if (az.rap) foglioRapporto(az, box, agg);
  else { box.appendChild(el('h2', 'chiusura-tit', 'Ho capito così')); if (az.some(a => a.ko)) box.appendChild(el('p', 'nt vdetto', '«' + t + '»')); box.appendChild(ul); }
  if (!az.rap) for (const a of az) {
    const li = el('li', a.ko ? 'ko' : '');
    li.appendChild(document.createTextNode(a.txt));
    if (a.nota) li.appendChild(el('p', 'nt', a.nota));
    if (a.scelte) { const v = el('div', 'chips'); for (const [n, x] of a.scelte) { const b = bt('chip', n, () => { a.sel = x; for (const y of v.children) y.classList.toggle('sel', y === b); agg(); }); v.appendChild(b); } li.appendChild(v); }
    ul.appendChild(li);
  }
  const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn', 'Annulla', () => { scriviB(ctx, ''); dlgV.close(); })); z.appendChild(bt('btn', 'Correggi', () => apriVoce(ctx, t))); z.appendChild(ok); box.appendChild(z); agg();
}

/* ------------------------------------------------------------------ MED --- */
const dlgM = (() => { const d = el('dialog', 'chiusura voce'); d.id = 'med'; document.body.appendChild(d); return d; })();
/* la scelta di un giorno, senza domande: la usa anche il widget (collega.js). v vuoto = torna il workout */
const mettiMed = (k, slot, v) => {
  const s = slot ? 1 : 0, m = PV.med = PV.med || {}, g = m[k] = m[k] || {}; if (v && !MED[s].some(x => x[1].includes(v))) return false;
  if (v) g[s] = v; else delete g[s]; if (!Object.keys(g).length) delete m[k]; prCache = {};
  (PV.sts = PV.sts || {})[k + '|med:' + s] = Date.now(); salvaPV(); return true;   /* l'ora: fra app e widget vince la scelta piu' nuova */
};
window.medOggi = slot => medDi(oggiK(), slot);
window.apriMed = (slot, nome) => {
  const k = oggiK(), s = slot ? 1 : 0, ora = medDi(k, s), box = el('div', 'chiusura-box'), z = el('div', 'chiusura-btn'); dlgM.textContent = ''; dlgM.appendChild(box);
  const metti = v => {
    const f = foto(); mettiMed(k, s, v); dlgM.close(); tutto(); paintW(); annullabile(v ? 'Oggi: ' + v : 'Torna il workout di oggi', f);
  };
  const h = el('div', 'vtit'); h.appendChild(el('h2', 'chiusura-tit', 'MED ' + (s + 1))); h.appendChild(el('span', null, 'solo oggi, al posto di ' + (WK.workoutDi(tstore.wk, k, slot) || nome))); box.appendChild(h);
  for (const [q, l] of MED[s]) { box.appendChild(el('p', 'commento-lab', q)); const c = el('div', 'chips'); for (const v of l) { const b = bt('chip' + (v === ora ? ' sel' : ''), v, () => metti(v)); b.setAttribute('aria-pressed', v === ora); c.appendChild(b); } box.appendChild(c); }
  z.appendChild(bt('btn', 'Annulla', () => dlgM.close())); if (ora) z.appendChild(bt('btn', 'Torna al workout', () => metti(''))); box.appendChild(z); dlgM.showModal();
};

/* ---- la settimana dei workout scritta da Simone (giovedi' 24 dicembre 2026): si mette una volta sola, poi si cambia
   dall'editor. I workout di prima restano nell'editor. Il secondo workout da martedi' a venerdi' resta com'e'. */
function programmaWk(w) {
  const sc = w.schede, trova = n => Object.keys(sc).find(x => norma(x) === norma(n)) || n, in_ = (g, l) => l.map(r => [r[0], r[1] || '', g.concat(r[2] || [])]);
  const st = Object.keys(sc).flatMap(n => sc[n].es.filter(r => r[0] && (r[2] || []).length === 1 && norma(r[2][0]) === 'stretch').map(r => [n, r])), str = st.filter(x => x[0] === (st[0] || [])[0]).map(x => x[1].slice());
  const CORE = [['Turkish get up', '2x3 16 kg + 2x6 10 kg'], ['One arm rack hold', '60" + 30" + 15" + 15" alternando braccia']], TAB = ['Tabata 20"/10" x4'];
  const RISC = [['Hurdle swing', "2' + 2'"], ['Gait cycle x corsa', "2' + 2'"], ['Big toe press', "1' + 1'"]], KM = ['3 km corsa progressiva'];
  const nuove = {
    "10' Roll + Cali 1": [['Roll', "10'", []]].concat(in_(['Cali 1 – H.S.'], [['Handstand libera', "5'"], ['HS push up libero', "15'"], ['Max hold', '1 tentativo buono']])),
    "10' Roll + Cali 2": [['Roll', "10'", []]].concat(in_(['Cali 2 – Tirata'], [['Hand curl'], ['Pull up', '2x8'], ['Pull up + 16 kg', '3x5'], ['Australian + 20 kg', '3x10'], ['Pull up', '4x8']])),
    "10' Roll + Cali 3": [['Roll', "10'", []]].concat(in_(['Cali 3 – Spinta'], [['Hand curl', "2'"], ['Dip', '2x16'], ['Dip + 16 kg', '3x12'], ['Push up + 20 kg', '3x10'], ['Dip', '4x16']])),
    "Corsa 1h + (Core 15')": in_(['Corsa 1h'], RISC.concat([['Sprint 60 m', '3 serie, R 1\'30"'], ['Sprint graduale', '2x20", R 1\'20"'], ['400 m + full sprint 100 m'], ['Walk']])).concat(in_(["Core 15' (facoltativo)"], CORE)),
    "Corsa 30' + Core 30'": in_(["Corsa 30'"], RISC.concat([['1° km', '6:00 min/km', KM], ['2° km', '5:00 min/km', KM], ['3° km', 'meno di 5:00 min/km', KM], ['Sprint tutta finale', '20"'], ['Walk']])).concat(in_(["Core 30'"], CORE.concat([['Starfish side plank', '1 + 1', TAB], ['Glute bridge one leg', '1 + 1', TAB], ['Clamshell plank', '1 + 1', TAB]]))),
    "30' Roll + 45' Walk": [['Roll', "30'", []], ['Walk', "45'", []]],
    "30' Stretch + 30' Walk": (str.length ? str.map(r => [r[0], r[1] || '', ["Stretch 30'"], r[3] || '', r[4] || '']) : [['Stretch', "30'", []]]).concat([['Walk', "30'", []]])
  };
  const N = Object.keys(nuove); if (N.some(n => sc[n])) return null;   /* gia' messa dall'altro apparecchio */
  for (const n of N) if (!sc[n]) sc[n] = { es: nuove[n], rec: '' };
  const S = { 1: [N[0], N[3]], 2: [trova('Fascia 1')], 3: [N[1]], 4: [trova('Fascia 2')], 5: [N[2]], 6: [trova('Fascia 3'), N[4]], 0: [N[5], N[6]] };
  for (const g in S) { const l = (w.workout[g] || []).slice(); l[0] = S[g][0]; l[1] = S[g][1] || l[1] || trova('Wing chun'); w.workout[g] = l; w.conti[g] = 2; }
  return WK.valida(w);
}
/* la dieta del foglio di Simone (giovedi' 24 dicembre 2026), una volta sola. Le porzioni sono quelle scritte nella dieta di prima,
   che resta in PV.mod.dietaPrima. Gli orari di pranzo e cena restano quelli della routine. */
function mettiDieta() {
  if (PV.mod.dieta1) return false; PV.mod.dieta1 = 1; const D = tstore.dieta, C = x => JSON.parse(JSON.stringify(x)); PV.mod.dietaPrima = { dieta: C(D), schede: C(tstore.schede) };
  const pezzi = ['pranzo', 'cena', 'snack-mattina', 'snack-pomeriggio'].map(x => D[x] || '').join('+').split(/\s*[+,\n]\s*/), c = (re, x) => pezzi.find(y => re.test(y)) || x;
  const uova = c(/\begg|\buov/i, '4 eggs'), form = c(/cheese|formagg/i, '60g goat/sheep cheese'), carne = c(/meat|carne/i, 'Loads of meat'), frutta = c(/fruit|frutt/i, 'Fruits'), gr = /\d+\s*gr?\b/i.exec(c(/carb|rice|riso/i, '100g')), riso = (gr ? gr[0] : '100g') + ' rice';
  const altri = D.altri = D.altri || []; let col = altri.find(x => /colaz|breakf/i.test(x.nome)); if (!col) altri.unshift(col = { id: 'p-colazione', nome: 'Breakfast', da: 450 });
  Object.assign(D, { [col.id]: '1 orange', 'snack-mattina': frutta, pranzo: [riso, uova, form].join(' + '), 'snack-pomeriggio': frutta, cena: carne });
  PV.dietaG = Object.assign(PV.dietaG || {}, { 2: { pranzo: carne + ' + ' + form, 'snack-pomeriggio': '', cena: riso + ' + ' + uova } });
  const riga = (n, re, nome, v) => { const q = tstore.schede[n] = tstore.schede[n] || { es: [], rec: '' }, r = q.es.find(y => re.test(y[0])); if (r) r[1] = v; else q.es.push([nome, v, [], '']); };
  riga('Supplements', /fire ?blood/i, 'Fireblood', '7:30'); riga('Info', /eating/i, 'Eating window', '7:00/7:30 - 20:30'); riga('Info', /coff|caff/i, 'Coffee', '9:00 - 17:00');
  riga('Info', /^meat$/i, 'Meat', 'Beef - veal - horse - no pork'); riga('Info', /^other food$/i, 'Other food', 'Fish - chicken - fruit - eggs - cheese - rice/pasta');
  settimanaCambiata(); prCache = {}; touch(); salvaPV(); return true;
}
/* con Cali 1, 2 e 3 il roll e' di 10', non di 40' (Simone, giovedi' 24 dicembre 2026): una volta sola cambia il nome e la riga
   del roll dove la settimana era gia' entrata. Il resto della scheda resta com'e', anche se l'ha cambiata lui */
function correggiRoll() {
  if (PV.mod.roll10) return false; PV.mod.roll10 = 1; const nuovo = n => String(n).replace(/^40(' Roll \+ Cali [123])$/, '10$1'); let fatto = false;
  const piano = w => { for (const g in w || {}) w[g] = w[g].map(n => { const q = nuovo(n); if (q !== n) fatto = true; return q; }); };
  const schede = sc => { const o = {}; for (const n in sc || {}) { const q = nuovo(n); if (q === n) { o[n] = sc[n]; continue; } fatto = true; if (sc[q]) continue; o[q] = Object.assign({}, sc[n], { es: sc[n].es.map(r => (norma(r[0]) === 'roll' && r[1] === "40'" ? [r[0], "10'"].concat(r.slice(2)) : r)) }); } return o; };
  const uno = w => { w = JSON.parse(JSON.stringify(w)); w.schede = schede(w.schede); piano(w.workout); for (const p of w.prep || []) { p.schede = schede(p.schede); for (const x of p.settimane) piano(x.workout); } return WK.valida(w); };
  const a = uno(tstore.wkPub || tstore.wk), b = uno(tstore.wk); if (!fatto) { salvaPV(); return false; }
  tstore.wkPub = a; tstore.wk = b; settimanaCambiata(); prCache = {}; touch(); salvaPV(); wkRicarica(); return true;
}
function mettiProgramma() {
  if (PV.mod.prog1) return false; PV.mod.prog1 = 1; const C = x => WK.valida(JSON.parse(JSON.stringify(x)));
  try { localStorage.setItem('gwork-workout-prima', JSON.stringify({ q: new Date().toISOString(), wk: tstore.wk })); } catch (e) { /* resta la copia nella storia del ramo task */ }
  /* un piano non ancora pubblicato dall'editor resta non pubblicato: la settimana entra in tutti e due */
  const pub = programmaWk(C(tstore.wkPub || tstore.wk)), mio = programmaWk(C(tstore.wk)); if (!pub && !mio) { salvaPV(); return false; }
  const p0 = C(tstore.wkPub || tstore.wk); PV.mod.wkPrima = { al: oggiK(), workout: p0.workout, conti: p0.conti, mattina: p0.mattina, altre: p0.altre, prep: p0.prep.map(x => Object.assign(x, { schede: {} })) };
  if (pub) tstore.wkPub = pub; if (mio) tstore.wk = mio; settimanaCambiata(); prCache = {}; touch(); salvaPV(); wkRicarica(); return true;
}

/* ------------------------------------------------------------ si parte --- */
vista = 'day'; paintVista(); paintMod();
/* i nomi nuovi delle sessioni (Simone, 24 dicembre 2026). Una volta sola, e solo dove il nome era ancora quello di prima */
if (window.PROVA && !PV.mod.nomiGW) {
  const N = { 'Seconda G Session Work': 'G-Work Session 2', 'Terza G Session Work': 'G-Work Session 3', 'Easiest G Session Work': 'Easiest G-Work Session' }, cambia = x => { if (x && N[x.t]) x.t = N[x.t]; }, w = settimanaDaScrivere();
  w.sess.forEach(cambia); PV.gioWC.forEach(cambia);
  for (const k in PV.date) { const d = PV.date[k]; Object.values(d.cam || {}).forEach(cambia); (d.agg || []).forEach(cambia); }
  PV.mod.nomiGW = 1; settimanaCambiata(); saveLocal(); salvaPV();
}
/* via anche la merenda delle 17 (Simone, 24 dicembre 2026). Una volta sola: se la rimette lui, resta */
if (window.PROVA && !PV.mod.noMer) {
  const via = x => idS(x) !== 'merenda', w = settimanaDaScrivere(); w.sess = w.sess.filter(via); PV.gioWC = PV.gioWC.filter(via);
  for (const k in PV.date) if (PV.date[k].cam) delete PV.date[k].cam.merenda;
  PV.mod.noMer = 1; settimanaCambiata(); saveLocal(); salvaPV();
}
/* la merenda delle 10 non c'e' piu' (Simone, 24 dicembre 2026): si toglie da dove era gia' stata messa */
if (PV.mod.sp10) {
  const via = x => idS(x) !== 'spuntino', w = settimanaDaScrivere(); w.sess = w.sess.filter(via); PV.gioWC = PV.gioWC.filter(via);
  for (const k in PV.date) if (PV.date[k].cam) delete PV.date[k].cam.spuntino;
  delete PV.dal.spuntino; delete PV.mod.sp10; settimanaCambiata(); saveLocal(); salvaPV();
}
if (window.PROVA) { mettiProgramma(); correggiRoll(); mettiDieta(); }
caricaEventi(); aperti = {}; ultimoAdesso = adesso(); if (!PV.mod.visto) { mostra.w = true; PV.mod.visto = 1; salvaPV(); }
render(); paintDrawer(); vaiAdesso();
