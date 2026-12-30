'use strict';
/* G Work: la giornata a checklist, il campo unico, storico, storie, settimana e widget.
   Gira dopo app.js e ne sostituisce i pezzi della giornata. Qui le frasi si capiscono a regole fisse:
   nell'app vera, con la chiave, le capisce un modello di Anthropic (voce.js). */

/* il Check visibilita' nella scheda del cliente: qui e' spento, nell'app di Gabriele si mette true. Vale per tutto: la scheda, il
   report da copiare e la procedura. Quello gia' scritto resta e si legge nello Storico (Simone, 27 dicembre 2026) */
const CHECK_VIS = false;

/* ---------------------------------------------------------------- memoria --- */
const PVK = window.PROVA ? 'prova-pv' : 'gwork-pv-v1', BOZZAK = window.PROVA ? 'prova-bozza' : 'gwork-bozza-v1';
function normaPV(p) {
  for (const k of ['date', 'giovedi', 'rapporti', 'esiti', 'tolte', 'orari', 'piani', 'spenti', 'fermi', 'serie', 'evst', 'chiusi', 'ordine', 'dal', 'auto', 'pareri', 'pareriS', 'revDom', 'nomiO', 'speciali', 'cancl', 'giornate', 'forme', 'baseG', 'impG', 'mieRev', 'rosseG', 'rosseL', 'rosseV']) p[k] = p[k] || {};
  for (const k of ['eventi', 'storie', 'gioWC']) p[k] = p[k] || [];
  p.mod = p.mod || {};                 /* le scelte delle Impostazioni */
  /* le due versioni di un giorno: `ver` ha il nome della seconda per giorno della settimana, `gioWC` i suoi punti (con `day`),
     `giovedi` le date in cui vale. La prima e' stata il giovedi' con Wing Chun, senza terza sessione */
  if (!p.ver) {
    p.ver = window.GW_OSPITE ? {} : { 4: { nome: 'Wing Chun' } };
    if (!p.mod.vera && p.gioWC.some(x => x.tid === 's3')) { p.gioWC = p.gioWC.filter(x => x.tid !== 's3'); for (const x of p.gioWC) if (x.tid === 's2') x.a = 1050; }
  }
  for (const x of p.gioWC) if (!Number.isInteger(x.day)) x.day = 4;
  return p;
}
let PV = normaPV(readStore(PVK));
const salvaPV = () => { writeStore(PVK, PV); prCache = {}; };
/* quello che scrivo a mano in un campo che si salva da solo resta, anche se poi annullo una cosa fatta prima di scriverlo */
let manoN = 0; const mano = new Map();
const foto = () => JSON.stringify({ t: tstore, c: checks, p: PV, a: archivio, m: mancate, h: chiaroOra() ? 'light' : 'dark', n: manoN });
const salvaArch = () => { writeStore(ARCHIVIO_KEY, archivio); writeStore(MANCATE_KEY, mancate); };
/* tornando indietro, quello che so del file online resta quello di adesso: se le task non sono piu' quelle gia' mandate, si rimandano */
function statoDa(f) {
  const v = JSON.parse(f), ora = tstore; repVisti.clear();
  tstore = v.t; checks = v.c; PV = v.p; archivio = v.a; mancate = v.m; for (const x of mano.values()) if (x.n > (v.n || 0)) x.fai(); applicaClienti(tstore.clienti);
  tstore.sha = ora.sha; tstore.known = ora.known; tstore.dirty = !!ora.dirty || !sameDati(ora, tstore); prCache = {}; settimanaCambiata(); caricaEventi();
  if (v.h && (v.h === 'light') !== chiaroOra()) FAI.tema(v.h === 'light');
}
/* le task cambiate vanno online, non solo su questo apparecchio: si confronta con l'ultima copia salvata qui */
const salvaT = () => (tstore.dirty || !sameDati(readStore(TASKS_KEY), tstore) ? touch() : saveLocal());
function rimetti(f) { statoDa(f); paintMod(); salvaT(); salvaArch(); writeStore(CHECKS_KEY, checks); salvaPV(); tutto(); wkRicarica(); }
function annullabile(t, f) { mostraUndo(t, () => rimetti(f)); $('undo').querySelector('.undob').textContent = 'Annulla'; }
/* mentre si trascina una riga non si ridisegna: si aspetta che finisca */
let tirando = false, rimandato = false, progT = 0;
function tutto() {
  if (tirando || (document.activeElement && document.activeElement.closest('.chv'))) { rimandato = true; return; }
  render(); clearTimeout(progT); paintDrawer(); if ($('wdrawer').classList.contains('open')) paintW(); if (pagina) { if (scrivo()) { fermo = true; allinea(); } else { fermo = false; PAGINE[pagina.n](pagina.a); } } if (stb) disSotto();
}
/* mentre scrivo in un campo che si salva da solo la pagina non si ridisegna sotto le mani: lo fa appena ne esco, e mai fra
   quando premo un tasto e quando lo lascio. Se intanto quel testo e' cambiato da un'altra parte, il campo si aggiorna */
let fermo = false, giu = false;
const scrivo = () => !!(document.activeElement && document.activeElement.closest('[data-scrive]'));
function allinea() {
  for (const x of document.querySelectorAll('[data-scrive]')) {
    const v = x.leggi(); if ((x.value.trim() ? x.value : '') === v) continue;
    const a = x.selectionStart, z = x === document.activeElement; x.value = v; if (z) x.setSelectionRange(Math.min(a, v.length), Math.min(a, v.length));
  }
}
function riprendi() { if (fermo && !giu && !scrivo()) { fermo = false; tutto(); } }
for (const [e, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) window.addEventListener(e, () => { if (v) giu = true; else setTimeout(() => { giu = false; riprendi(); }); }, true);
document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('[data-scrive]')) setTimeout(riprendi); });
/* un campo che si salva a ogni lettera, com'e' scritto. `chi` e' il suo nome: serve ad Annulla per non cancellarlo */
function campoLibero(cls, lab, segna, chi, leggi, metti) {
  const x = el('textarea', cls); x.rows = 1; x.dataset.scrive = chi; x.placeholder = segna; x.setAttribute('aria-label', lab); x.value = leggi(); x.leggi = leggi;
  x.addEventListener('input', () => { const v = x.value.trim() ? x.value : ''; metti(v); mano.set(chi, { n: ++manoN, fai: () => metti(v) }); salvaPV(); });
  return x;
}
/* i miei pareri: `pareri` per giorno, `pareriS` per settimana (sul suo lunedi'). Vuoto = non c'e' */
const mettiPar = (g, k, t) => { if (t.trim()) PV[g][k] = t; else delete PV[g][k]; };
const campoPar = (cls, lab, segna, g, k) => campoLibero(cls, lab, segna, g + k, () => PV[g][k] || '', v => mettiPar(g, k, v));
const suPC = matchMedia('(min-width:1000px)');   /* sul PC: giornata a sinistra, pannello accanto */
const oggiK = () => dayKey(today());
const kPiu = (k, n) => dayKey(shift(new Date(k + 'T00:00:00'), n));
/* le task si mettono fino a due settimane avanti: quanto dura il programma di un cliente (canSchedule, in ritocchi.py) */
const AVANTI = 14, giorniAv = () => Array.from({ length: AVANTI + 1 }, (_, n) => kPiu(oggiK(), n));
const fG = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const fGc = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const lungo = k => fG.format(new Date(k + 'T00:00:00'));
const IC = {
  su: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  wo: '<path d="M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10"/>', gr: '<path d="M3.5 19.5v-4.6h5.7v-4.7h5.6V5.5h5.7v14z"/>', st: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  li: '<path d="M5 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-4a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h4z"/>',
  es: '<path d="M12 4.5v10M12 19.2v.1"/>',
  pe: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', re: '<path d="M6 3.5h8.5L19 8v12.5H6zM9 10h5M9 13.5h7M9 17h7"/>', pi: '<path d="M12 5v14M5 12h14"/>',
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
/* Il report ai clienti e' una task come le altre: nasce nella Golden Hour di quel venerdi' e il momento glielo da' lui (Simone,
   25 dicembre 2026: niente avviso in alto). Il nome fisso `report-<giorno>` la fa uguale su telefono e PC; si crea in memoria e
   parte col primo salvataggio, senza accenderne uno. PV.rep ricorda quelle tolte, che non devono tornare. Sparita perche' sono
   arrivati i dati di un altro apparecchio (tstore.sha cambia) non vuol dire tolta: rinasce. In r125 contava come tolta. */
const REPORT = 'Report per i clienti', idRep = k => 'report-' + k, repVisti = new Set(), repNati = new Set(); let repSha;
function guardaReport() { const s = tstore.sha || ''; if (s !== repSha) { repVisti.clear(); repSha = s; } for (const x of tstore.tasks) if (/^report-\d{4}/.test(x.id)) repVisti.add(x.id); }
function mettiReport() {
  if (PV.rep && !PV.rep.v) { for (const k in PV.rep) if (k >= oggiK()) delete PV.rep[k]; PV.rep.v = 1; salvaPV(); }   /* una volta sola: i segni sbagliati di r125 */
  for (const k of giorniAv()) {
    const id = idRep(k); if (!reportClienti(k)) continue;
    if ((PV.rep || {})[k]) { if (repNati.has(id) && findTask(id)) { tstore.tasks = tstore.tasks.filter(x => x.id !== id); repVisti.delete(id); } continue; }   /* tolta sull'altro apparecchio */
    if (findTask(id)) continue;
    if (repVisti.has(id)) { (PV.rep = PV.rep || { v: 1 })[k] = 1; salvaPV(); continue; }
    const l = routineFor(k), t = l.find(x => x.id === 'golden' && lavoro(x)) || l.find(lavoro); if (!t) continue;
    tstore.tasks.unshift({ id: id, nome: REPORT, desc: '', rank: 'A', cliente: null, giorno: k, gws: [t.gws], creata: k + 'T00:00:00.000Z' }); repVisti.add(id); repNati.add(id);
    const v = chiaveNota('golden', REPORT); if (dayChecks(k)[v]) { setCheck(k, id + '@' + t.gws, true); setCheck(k, v, false); }   /* la riga di prima, se era gia' spuntata */
  }
}
/* il primo report era una riga della Golden Hour: nello storico di quel giorno resta cosi' */
const repRiga = k => k === '2026-12-25' && k < oggiK() && !(PV.rep || {})[k] && !findTask(idRep(k)) && ![].concat(archivio[k] || [], mancate[k] || []).some(x => x.nome === REPORT);
/* «report ai clienti nella sessione 2», «sposta il report alle 15»: si sposta quello che c'e', non ne nasce un altro */
const REPDI = /^(?:(?:aggiungi|inserisci|metti|segna|programma|sposta|anticipa|posticipa|rimanda|devo|voglio|fare|faccio|fai|preparo|preparare|mando|mandare|invio|inviare|scrivo|scrivere)\s+)*(?:(?:il|i|un)\s+)?report\s*(?:mensil[ei]\s+)?(?:(?:per\s+i|per|ai|a|dei|di)\s+(?:miei\s+|nostri\s+)?clienti)?$/i;
const eReport = n => REPDI.test(n.trim()) && (/clienti$/i.test(n.trim()) || /^(?:programma|sposta|anticipa|posticipa|rimanda)\s/i.test(n.trim()));
const reportDa = k => { const c = tstore.tasks.filter(x => /^report-\d{4}/.test(x.id) && !x.fatta && !(x.giorno && taskFatta(x, dayChecks(x.giorno)))); return c.find(x => k && x.giorno === k) || c.find(x => !x.giorno) || c.sort((a, b) => (a.giorno < b.giorno ? -1 : 1))[0] || null; };
function azReport(k, pid, ore) {
  const t = reportDa(k); if (!t) return null; const kk = k || t.giorno || oggiK(); if (!canSchedule(kk)) return fuori(t.nome, kk);
  const l = routineFor(kk), dentro = y => lavoro(y) && y.da <= ore.da && ore.da < fineTappa(l, l.indexOf(y)), p = pid ? l.find(y => y.id === pid) : ore ? l.find(dentro) : null, o = ore && (ore.a > ore.da ? { da: ore.da, a: ore.a } : { da: ore.da });
  if (p && lavoro(p) && ore && !dentro(p)) return ko('«' + t.nome + '»: ' + oraT(o) + ' è fuori da ' + nomeTappa(p) + ' (' + orario(l, l.indexOf(p)) + ')');
  const a = { txt: 'Sposto «' + t.nome + '» → ' + (p && lavoro(p) ? nomeTappa(p) + ', ' : '') + quandoP(kk) + (o && p ? ' · ' + oraT(o) : '') };
  if (!p || !lavoro(p)) { a.sel = null; a.kk = k; a.txt += (o && !pid ? ': alle ' + oraDa(o.da) + ' non c\'è una sessione' : '') + ', in quale punto?'; a.scelte = l.filter(lavoro).map(x => [nomeTappa(x), x.id]); }
  a.fai = () => { const x = findTask(t.id), q = puntoDi(kk, a.scelte ? a.sel : p.id); if (!x || !q) return; togliSpunte(x); x.giorno = kk; x.gws = [q.gws]; delete x.fatta; delete PV.ordine[x.id]; if (o && p) PV.orari[x.id] = o; else delete PV.orari[x.id]; };
  return a;
}
/* Un allenamento col solo orario di inizio resta un allenamento, e il primo resta il primo (Simone, 29 dicembre 2026). Lo dice il nome,
   o l'essere un workout della Routine fissa col suo nome di sempre: la categoria da sola non basta. La durata non si inventa */
const NOMEWK = /workout|wing ?chun|allenamento/i, INTORNO = /\b(?:pre|post|prima|dopo)[\s-]*(?:(?:il|del|dell|l)[\s'’]+)?(?:primo |secondo )?(?:workout|wing|allenamento)/i;
function slotSoli(k, l, v) {
  const cat = (baseIeri(k) || { c: settimana().cats }).c, wkFisso = b => !!b && !b.linea && (NOMEWK.test(b.t) || /workout|allen|sport/i.test((cat.find(c => c.id === b.cat) || {}).name || ''));
  const solo = t => { const x = t.linea && !t.pasto && l.find(y => y.id === t.sid); if (!x || INTORNO.test(x.t)) return false; const b = baseP(k, idS(x)); return NOMEWK.test(x.t) || (wkFisso(b) && b.t === x.t); };
  if (!v.some(solo)) return;
  v.filter(t => t.slot != null || solo(t)).forEach((t, i) => { if (i < 2) t.slot = i; else delete t.slot; });
}
routineFor = function (k) {
  const w = settimana();
  if (prCache.w !== w) prCache = { w: w, g: {} };
  if (prCache.g[k]) return prCache.g[k];
  const bi = baseIeri(k), com = !bi && k < oggiK() && (PV.forme || {})[(PV.giornate || {})[k]]; if (com) return (prCache.g[k] = JSON.parse(JSON.stringify(com)));
  const wd = new Date(k + 'T00:00:00').getDay(), d = PV.date[k] || {};
  let l = (bi ? bi.s : haWC(k) ? seconda(wd) : w.sess.filter(x => x.day === wd)).filter(x => (d.via || []).indexOf(x.tid || x.id) < 0 && (bi || !(k < PV.dal[x.tid || x.id])))   /* PV.dal: un punto nuovo non tocca i giorni prima */
    .map(x => Object.assign({}, x, (d.cam || {})[x.tid || x.id]));
  l = l.concat((d.agg || []).map(x => Object.assign({ day: wd, cat: '', nota: '' }, x, { day: wd })));
  if (repRiga(k)) for (const x of l) if (x.tid === 'golden') x.nota = ['Report per i clienti', x.nota].filter(Boolean).join('\n');
  const v = tappeDaSettimana({ cats: bi ? bi.c : w.cats, sess: l, settings: w.settings }, wd); for (const x of d.agg || []) if (x.imp) { const t = v.find(y => y.id === x.id); if (t) t.imp = true; }
  slotSoli(k, l, v); return (prCache.g[k] = v);
};
/* Un giorno passato resta com'era, anche se poi cambia la Routine fissa (Simone, 28 dicembre 2026). La giornata di oggi, con le sue
   sessioni e i suoi orari, si segna ogni volta che cambia; passata la mezzanotte non si tocca piu'. PV.giornate[giorno] dice quale
   forma ha, PV.forme le tiene una volta sola: i giorni uguali non occupano altro posto. Dove manca si calcola come prima. Come per
   le task saltate, aspetta di aver letto i dati dell'altro apparecchio */
/* Ieri, e solo ieri, si cambia dalla matita come oggi, e lo Storico segue (Simone, 29 dicembre 2026). PV.baseG[giorno] = { s: i punti della
   Routine fissa com'erano quel giorno, c: le categorie }, solo per oggi e ieri: ieri si legge da li' coi suoi cambi (PV.date), cosi' la Routine
   fissa di adesso non lo tocca. Dal giorno dopo resta la sua forma in PV.forme */
const baseIeri = k => (k === kPiu(oggiK(), -1) && (PV.baseG || {})[k]) || null;
function segnaBasi() {
  const o = oggiK(), i = kPiu(o, -1), qui = k => JSON.parse(JSON.stringify({ s: viveB(k), c: settimana().cats })); let si = false;
  for (const k in PV.baseG) if (k !== o && k !== i) { delete PV.baseG[k]; si = true; }
  const b = qui(o); if (JSON.stringify(b) !== JSON.stringify(PV.baseG[o])) { PV.baseG[o] = b; si = true; }
  if (PV.baseG[i]) return si;
  /* manca solo il primo giorno di questa novita': se la base di adesso non da' piu' la forma di ieri, fa da base la forma. Se non torna uguale, ieri non si cambia */
  const f = PV.forme[PV.giornate[i]], era = PV.date[i], uguale = () => { prCache = {}; const v = !f || JSON.stringify(routineFor(i)) === JSON.stringify(f); prCache = {}; return v; }; PV.baseG[i] = qui(i); if (uguale()) return true;
  const cat = t => ((settimana().sess.concat(PV.gioWC).find(x => idS(x) === t.id) || {}).cat || (settimana().cats.find(x => x.color === t.col) || {}).id || ''), crudo = t => ({ id: t.sid || t.id, tid: t.id, day: wdDi(i), da: t.da, a: t.a, t: nomeTappa(t), linea: !!t.linea, g: t.gws ?? null, cat: cat(t), nota: t.nota || '', pasto: t.pasto || 'none' });
  PV.baseG[i] = { s: f.filter(t => !t.imp).map(crudo), c: b.c }; PV.date[i] = { agg: f.filter(t => t.imp).map(t => Object.assign(crudo(t), { id: t.id, imp: true })) }; if (uguale()) return true;
  delete PV.baseG[i]; if (era) PV.date[i] = era; else delete PV.date[i]; return si;
}
/* una task fatta ieri: quella della pool, o una nuova, va in quella sessione gia' spuntata, e ieri non la ricorda piu' come non fatta. m = la riga
   «non fatta». Se intanto l'ho messa in un altro giorno, la' resta e qui ne va una copia legata */
function fattaQui(k, t, nome, m) {
  const g = t.gws, lib = y => !y.evento && !y.giorno && !y.fatta, z = m && m.id && findTask(m.id); let x = z && (lib(z) || z.giorno === k) ? z : tstore.tasks.find(y => lib(y) && norma(y.nome) === norma(nome));
  if (!x) { x = { id: newId(), nome: maiu(nome), desc: (z && z.desc) || '', rank: (z || m || {}).rank || 'A', cliente: (z && z.cliente) || null, gws: null, creata: new Date().toISOString() }; tstore.tasks.push(x); if (z) PV.serie[x.id] = PV.serie[z.id] = PV.serie[z.id] || 's' + newId(); }
  x.gws = (x.giorno === k ? gwsDi(x.gws).filter(q => q !== g) : []).concat(g).sort((p, q) => p - q); x.giorno = k; delete x.fatta; setCheck(k, chiaveTask(x, g), true); viaMancata(k, m || (mancate[k] || []).find(y => gwsDi(y.gws).includes(g) && (y.id === x.id || norma(y.nome) === norma(nome))), g); return x;
}
function viaMancata(k, m, g) { if (!m) return; m.gws = gwsDi(m.gws).filter(q => q !== g); mancate[k] = (mancate[k] || []).filter(y => gwsDi(y.gws).length); if (!mancate[k].length) delete mancate[k]; salvaArch(); }
function segnaGiornata() {
  if (window.spunteDaLeggere ? window.spunteDaLeggere() : token && chiave) return; let si = segnaBasi();
  for (let n = 0; n < 7; n++) {
    const k = kPiu(oggiK(), -n); if (n && PV.forme[PV.giornate[k]] && !baseIeri(k)) continue; const f = JSON.stringify(routineFor(k)); let h = 5381; for (let i = 0; i < f.length; i++) h = (h * 33 ^ f.charCodeAt(i)) >>> 0;
    const id = h.toString(36) + f.length.toString(36); if (PV.giornate[k] === id && PV.forme[id]) continue; PV.giornate[k] = id; PV.forme[id] = JSON.parse(f); si = true;
  }
  /* il file di Google tiene solo da ieri in avanti: gli impegni di quel giorno si ricordano qui, e li rimette caricaEventi */
  if (cal && cal.days && !window.PROVA) for (const n of [0, 1]) { const k = kPiu(oggiK(), -n); if (!isCovered(k) || (n && PV.impG[k])) continue; const v = cal.days[k].filter(e => !e.mio); if (JSON.stringify(v) !== JSON.stringify(PV.impG[k] || [])) { PV.impG[k] = JSON.parse(JSON.stringify(v)); si = true; } }
  if (!si) return; const usate = new Set(Object.values(PV.giornate)); for (const id in PV.forme) if (!usate.has(id)) delete PV.forme[id]; salvaPV();
}
const puntoDi = (k, id) => routineFor(k).find(t => t.id === id);
const lavoro = t => t.gws != null;
/* un impegno aggiunto a un giorno (il riquadro blu) tiene le task come una sessione, ma non ha il rapporto: ha la spunta, che spunta tutto
   (Simone, 27 dicembre 2026). `vuoleRap` = Golden Hour e G Work, quelle col rapporto */
const vuoleRap = t => lavoro(t) && !t.imp;
/* Gabriele una sessione la spunta anche senza rapporto: coi suoi dati quella spunta, che arriva dal widget, resta */
const soloRap = t => vuoleRap(t) && !window.GW_OSPITE;
const allena = t => t.slot != null || t.id === 'wc';
/* dove si puo' fare il resoconto: sessioni, workout e i punti con le loro righe (le routine) */
const conRap = t => !t.imp && (lavoro(t) || allena(t) || !!t.nota);
/* Routine mattutina ed Evening Routine hanno il rapportino, se voglio: le loro righe da spuntare una per una e due parole. Il punto si
   chiude con la quota di `soglia`; ordini e task no (Simone, 29 dicembre 2026). Si riconoscono dall'id, o dal nome quando quel giorno ne hanno un altro */
const nomeRou = n => /^\s*(?:(?:morning|evening)\s+routine|routine\s+(?:d(?:i|el|ella)\s+)?(?:mattutina|mattin[ao]|serale|sera))(?![a-zà-ú])/i.test(n), diRou = t => !lavoro(t) && !allena(t) && (t.id === 'mattina' || t.id === 'sera' || nomeRou(nomeTappa(t)));
/* MED (Minimum Effective Dose): quando manca il tempo o si e' stanchi prende il posto del workout, solo per quel giorno.
   PV.med[giorno][0] il primo workout, [1] il secondo. Sono solo nomi: non hanno esercizi loro. */
const MED = GW_IO.med;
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

/* il punto di adesso e' solo quello in corso: fra un punto e l'altro non si evidenzia niente (Simone, 28 dicembre 2026). Col `poi`, in un'ora
   libera, il prossimo: serve per portare la pagina al posto giusto e per il widget, che evidenzia ancora cosi' */
function adesso(poi) {
  const k = oggiK(), l = routineFor(k), d = new Date(), m = d.getHours() * 60 + d.getMinutes();
  let i = l.findIndex((t, j) => !t.linea && m >= t.da && m < fineTappa(l, j));
  if (i < 0 && poi) i = l.findIndex(t => !t.linea && t.da > m);
  return i < 0 ? null : l[i].id;
}

/* ------------------------------------------------------------ la checklist --- */
let aperti = {}, stb = null;
const eAperto = (k, id) => (k + id in aperti ? aperti[k + id] : k === oggiK() && id === adesso());
/* spuntare a mano una sessione o una routine vuol dire «ho fatto tutto»: si barra tutto quello che ha dentro, senza resoconto.
   Togliendo la spunta torna com'era prima. Un appuntamento segnato saltato resta saltato */
function spuntaPunto(k, t, on) {
  if (soloRap(t)) return;      /* Golden Hour e G Work si chiudono solo col rapporto e la quota (chiusaQ) */
  const l = routineFor(k), i = l.findIndex(x => x.id === t.id); setCheck(k, t.id, on); if (i < 0 || (allena(t) && !t.imp) || !isEditable(k)) return;
  const d = PV.auto[k] = PV.auto[k] || {};
  if (on) {
    const c = dayChecks(k), ch = childrenOf(k)[i], v = inVista(k, t).map(r => chiaveNota(t.id, r)).concat(ch.filter(e => e.task).map(e => e.id)).filter(q => !c[q]), ev = ch.filter(e => !e.task && !e.mancata && !statoEv(e.evId));
    for (const q of v) setCheck(k, q, true); for (const e of ev) PV.evst[e.evId] = { s: 'ok', min: durataEv(e) || 60 };
    const era = d[t.id] || { c: [], e: [] }; d[t.id] = { c: [...new Set(era.c.concat(v))], e: [...new Set(era.e.concat(ev.map(e => e.evId)))] };
  } else if (d[t.id]) { for (const q of d[t.id].c) setCheck(k, q, false); for (const e of d[t.id].e) if ((PV.evst[e] || {}).s === 'ok' && !PV.esiti[e]) delete PV.evst[e]; delete d[t.id]; }
  salvaPV();
}
/* la stessa regola per la spunta dentro «Routine fissa» */
$('sesFatto').addEventListener('click', e => { const t = sesId && puntoDi(viewKey, sesId); if (!t || !isEditable(viewKey)) return; e.stopImmediatePropagation(); if (vuoleRap(t)) { const d = $('sessione'); if (d && d.open) d.close(); return apriRapporto(viewKey, t); } spuntaPunto(viewKey, t, !dayChecks(viewKey)[t.id]); tutto(); }, true);
function casella(k, t, ro) {
  const on = !!dayChecks(k)[t.id];
  /* una sessione non ha la casella: ha l'icona del rapporto, che prende la spunta quando il rapporto e' salvato. Barrata lo e' solo con la quota */
  if (vuoleRap(t)) {
    const rs = on || !!(PV.rapporti[k] || {})[t.id], r = bt('cas crap' + (rs ? ' si' : ''), '', ev => { ev.stopPropagation(); apriRapporto(k, t); }, 're', 'Rapporto di ' + visto(k, t) + (rs ? ', salvato' : '')); r.disabled = !!ro || k > oggiK() || !isEditable(k);
    if (rs) r.appendChild(el('i', null, '✓')); return r;
  }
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
   le sotto-task e si vedono. Resta in vista solo il primo report ai clienti, che era una riga */
const righeN = t => (t.nota || '').split('\n').filter(Boolean);
const inVista = (k, t) => (lavoro(t) ? righeN(t).filter(r => r === REPORT && repRiga(k)) : righeN(t)), descr = (k, t) => lavoro(t) && righeN(t).length > inVista(k, t).length;
/* il punto di adesso e' sempre aperto, anche se la sessione era stata chiusa un altro giorno: lo chiude «Chiudi tutto» (o un
   tocco, fino al punto dopo) */
const diAdesso = (k, id) => k === oggiK() && id === adesso(), chiusaS = (k, t) => (diAdesso(k, t.id) ? !eAperto(k, t.id) : !!PV.chiusi[t.id]);
/* nella checklist la descrizione non si vede mai, nemmeno a sessione aperta: si legge nella finestra della sessione */
const apertaS = (k, t) => !chiusaS(k, t);
let tuttoChiuso = false, apertoAdesso = null;
/* le sotto-task: quelle fisse del punto, gli eventi e le task. Mai una casella. */
const lette = new Set();      /* le task aperte da leggere nella checklist */
function sotto(k, i, tutte, azioni, leggi) {
  const l = routineFor(k), t = l[i], c = dayChecks(k), ul = el('ul', 'bul' + (c[t.id] ? ' spenta' : ''));
  const riga = (cls, txt, cosa) => { const li = el('li', cls); li.dataset.cosa = cosa || txt; li.appendChild(el('span', 'x', txt)); ul.appendChild(li); return li; };
  if (tutte || lavoro(t)) for (const r of tutte ? righeN(t) : inVista(k, t)) {
    const li = riga(c[chiaveNota(t.id, r)] ? 'barrata' : '', r);
    if (azioni && /weekly review/i.test(r)) li.appendChild(bt('apri', 'Apri ›', () => { revPasso = 0; vai('review'); }));
  }
  /* nelle sessioni di lavoro un tocco su una task ne mostra la descrizione, da leggere: per cambiarla c'e' la matita della sessione
     (Simone, 26 dicembre 2026). Dalla checklist il tocco non apre mai l'editor: per cambiare c'e' la matita in fondo */
  if (leggi) { ul.classList.add('ferma'); ul.addEventListener('click', ev => ev.stopPropagation()); }      /* il tocco non arriva alla sessione, che si chiuderebbe */
  const figli = inOrdine(childrenOf(k)[i], l, i), st = striscia(k, l, i, figli);
  if (st) ul.appendChild(st);
  for (const e of figli) {
    if (e.task) {
      const li = riga(c[e.id] ? 'barrata' : '', (clienteCorto(e.task.cliente) ? clienteCorto(e.task.cliente) + ' | ' : '') + e.task.nome, e.task.id);
      const o = oraDi(e.task, l, i);
      if (o) { li.classList.add('co'); li.appendChild(el('b', 'ptime', oraT(o))); }
      /* nella checklist un tocco su una task apre il suo editor */
      if (leggi) { li.classList.add('legge'); li.setAttribute('role', 'button'); li.addEventListener('click', ev => { ev.stopPropagation(); openEditor(e.task.id); }); }
    } else if (e.mancata) riga('', e.mancata.nome + ' (non fatta)');
    else {
      const se = statoEv(e.evId), li = el('li', 'ev' + (e.alarm ? ' alarm' : '') + (!se ? '' : se.s === 'no' ? ' saltato' : ' evfatto')), x = el('span', 'x'); li.dataset.cosa = e.evId; x.appendChild(el('span', 'evn', e.title)); li.appendChild(x);
      if (azioni && k <= oggiK()) x.addEventListener('click', ev => { ev.stopPropagation(); foglioEsito({ ev: e.evId, nome: e.title, k: k }); });
      if (PV.esiti[e.evId]) x.appendChild(el('span', 'esito', PV.esiti[e.evId]));
      li.appendChild(el('b', 'ptime', se && se.s === 'no' ? 'saltato' : txtB(e.txt.split('–')[0]) + (se && se.min ? ' · ' + durataP(se.min) : '')));
      ul.appendChild(li);
    }
  }
  return ul;
}
/* la domenica, nella sessione 2, si apre la Weekly Review. E' un collegamento: non si spunta e non si conta (Simone, 26 dicembre 2026) */
const conReview = (k, t) => t.id === 's2' && wdDi(k) === 0;
function rigaReview() {
  const u = el('ul', 'bul ferma'), li = el('li', 'revi'), b = bt('x', 'Weekly Review ›', () => { revPasso = 0; vai('review'); }); li.appendChild(b); u.appendChild(li); u.addEventListener('click', e => e.stopPropagation()); return u;
}
/* i tastini di un punto: si vedono sempre, senza aprirlo */
function tastini(k, t) {
  const z = el('span', 'tks'), wn = workoutQui(k, t), n = nomeTappa(t);
  if (lavoro(t)) {      /* solo Golden Hour e G-Work Session: la matita apre la finestra con le task */
    z.appendChild(bt('tk', '', () => apriSotto(k, t.id), 'pe', 'Modifica le task di ' + n));
    if (canSchedule(k)) z.appendChild(bt('tk', '', () => apriCampo({ tipo: 'programma', k: k, id: t.id }), 'pi', 'Aggiungi una task a ' + n));
  } else if (wn) z.appendChild(bt('tk', '', () => apriWorkout(wn), 'wo', 'Apri il workout ' + wn));
  else if (diRou(t)) { const on = haRapR(k, t), r = bt('tk rapr' + (on ? ' si' : ''), '', ev => { ev.stopPropagation(); apriRapporto(k, t); }, 're', 'Rapporto di ' + visto(k, t) + (on ? ', salvato' : '')); r.disabled = k > oggiK() || !isEditable(k); if (on) r.appendChild(el('i', null, '✓')); z.appendChild(r); }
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
  /* un solo editor della task (Simone, 29 dicembre 2026): quello piccolo dentro le righe non c'e' piu', quindi l'importanza sta qui anche per una task gia' in una sessione */
  $('tNome').maxLength = 200;
  paintEditor = () => { _paint(); z.hidden = !ed || !!ed.evento || !ed.giorno; if (ed && !ed.evento && ed.id && ed.giorno) { $('tRankLab').hidden = $('tRank').hidden = false; chips($('tRank'), RANKS.map(r => ({ k: r, lab: r })), ed.rank); } };
  F.addEventListener('submit', e => {      /* una task nuova uguale a una che c'e' gia' in quella sessione */
    doppie = []; const n = $('tNome').value.trim(); if (!n || !ed || ed.evento || ed.id || !ed.giorno || !ed.gws.some(q => giaC(n, ed.giorno, routineFor(ed.giorno).find(t => t.gws === q), ed.cliente))) return; e.preventDefault(); e.stopImmediatePropagation(); avvisa(doppie[0]);
  }, true);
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
misuraSett = () => { const f = $('settFrame'); if (f) f.style.height = Math.max(240, innerHeight - $('top').offsetHeight - (suPC.matches ? 0 : $('pnav').offsetHeight) - ($('cmp') ? $('cmp').offsetHeight : 0) - (bMat.hidden ? 0 : 38)) + 'px'; };      /* 38: la riga della matita */
/* dalla vista fissa si apre l'editor su quel blocco, nella versione di quel giorno */
let vedeDopo = null;
function modificaFisso(k, sid) {
  const wd = wdDi(k), due = haWC(k), x = (due ? seconda(wd) : settimana().sess).find(v => v.id === sid);
  if (!x) { modoFissa(false); view = new Date(k + 'T00:00:00'); viewKey = k; render(); return apriGiorni(k, (routineFor(k).find(y => y.sid === sid) || {}).id); }
  vedeDopo = due ? { [wd]: true } : null; apriRoutine({ day: x.day, sid: sid });
}
/* in «Settimana» il tocco non porta piu' nell'editor (Simone, 27 dicembre 2026): Golden Hour e G Work aprono la finestra di quel giorno con
   le task, gli altri blocchi niente. La Routine fissa si cambia solo dal tasto «Editor» */
window.RoutineWeek.modifica = (k, sid) => { const t = routineFor(k).find(y => y.sid === sid); if (t && lavoro(t)) apriSotto(k, t.id); };
/* una scritta breve in basso, senza bottoni */
const AVVISO = 2000, ANNULLA = 4000;      /* quanto resta un avviso; con Annulla quattro secondi (Simone, 28 dicembre 2026) */
function avvisa(t) { let a = $('avvisa'); if (a) a.remove(); a = el('div', 'avvisa', t); a.id = 'avvisa'; a.setAttribute('role', 'status'); ([...document.querySelectorAll('dialog[open]')].pop() || document.body).appendChild(a); setTimeout(() => a.remove(), AVVISO); }
/* i cambi fatti a mano nella checklist per quel giorno coprono la base: si dice, e con un tocco si torna alla base */
const aMano = k => { const d = PV.date[k] || {}; return Object.keys(d.cam || {}).length + (d.via || []).length + (d.agg || []).length; };
/* la riga «Cambiata a mano» in cima alla checklist non c'e' piu': i cambi di un giorno si vedono e si tolgono da Programma, Settimana (Simone) */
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
  openW = function (on) { if (!on || !$('wdrawer').classList.contains('open')) { smette(); oggiD(); const f = on && $('wframe').contentWindow; if (f && f.apertura) f.apertura(); } if (!on && wkPieno()) chiudiWkPieno(true); _apre(on); };
  setTab = function (t) { smette(); oggiD(); _tab(t); };
  paintSwitch = function () { _switch(); $('wMod').style.display = wTab === 'd' ? 'none' : ''; };
  const campo = (cls, v, nome, max, fn) => { const n = el('input', 'wcampo ' + cls); n.type = 'text'; n.value = v; n.maxLength = max; n.setAttribute('aria-label', nome); if (fn) n.addEventListener('change', () => fn(n)); return n; };
  paintD = function () {
    if (scheda) smette(); _paintD(); const tab = $('wlist').querySelector('.tab-d'), mod = modifica(); if (!tab) return;
    const capo = tabScheda('Pasti', { es: [], rec: '' }, bt('schbtn', mod ? 'fatto' : 'modifica', () => { mostra.md = !mod; if (!mod) scheda = null; salvaMostra(); paintW(); }, null, mod ? 'Fine: pasti' : 'Modifica i pasti')).firstChild;
    if (gD != null && !dietaG(gD)) gD = null; const quali = Object.keys(PV.dietaG || {}).filter(dietaG).map(Number);
    if (quali.length) { const z = el('span', 'dgio'); for (const w of [null].concat(quali)) { const b = bt(gD === w ? 'on' : '', w == null ? 'Tutti' : ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'][w], () => { gD = w; paintW(); }); b.setAttribute('aria-pressed', gD === w); z.appendChild(b); } capo.classList.add('congio'); capo.querySelector('.schbtn').before(z); }
    if (!mod) { tab.firstChild.replaceWith(capo); if (gD != null) tuttiPasti().map((t, i) => [t, tab.children[i + 1]]).forEach(([t, riga]) => { const v = cibo(t.id, gD), c = riga.children[2]; if (!v) return riga.remove(); c.textContent = v; c.classList.remove('vuota'); }); return; }
    const box = el('div', 'schapri mangia'), t0 = el('div', 'tab tab-i'), r = routineFor(oggiK()); t0.appendChild(capo); box.appendChild(t0);
    for (const t of tuttiPasti()) {
      const x = gD == null && t.mio && altri().find(y => y.id === t.id), qui = r.find(v => v.pasto === t.pasto), ora = (qui || t).t.split('|')[0].trim(), nome = t.nome || t.pasto.split(' ')[0], riga = el('div', 'wrow');
      riga.appendChild(x ? campo('pnn', x.nome, 'Nome del pasto', 40, n => { x.nome = n.value.trim() || 'Pasto'; dopo(); }) : el('span', 'pfn', nome));
      if (x && !qui) { const o = campo('pno', x.da == null ? '' : oraDa(x.da), 'Ora del pasto', 5, o => { x.da = minV(o.value); o.value = x.da == null ? '' : oraDa(x.da); dopo(); }); o.inputMode = 'numeric'; o.placeholder = '--:--'; riga.appendChild(o); } else riga.appendChild(el('span', 'pfo', ora));
      const w = campo('pnw', gD == null ? tstore.dieta[t.id] || '' : cibo(t.id, gD), nome + ': cosa mangi', 120, gD == null ? null : n => { dietaG(gD)[t.id] = n.value.trim(); salvaPV(); dopo(); }); if (gD == null) w.dataset.pasto = t.id; w.placeholder = 'cosa'; riga.appendChild(w);
      if (x) riga.appendChild(bt('schx pvia', '×', () => {
        const f = [JSON.stringify(tstore.dieta), JSON.stringify(settimana()), JSON.stringify(PV.gioWC)]; tstore.dieta.altri = altri().filter(y => y !== x); delete tstore.dieta[x.id];
        for (const y of settimanaDaScrivere().sess.concat(PV.gioWC)) if (y.pasto === x.id) delete y.pasto; salvaPV(); dopo(); paintD();
        mostraUndo('Tolto ' + x.nome, () => { tstore.dieta = JSON.parse(f[0]); tstore.routine.week = JSON.parse(f[1]); PV.gioWC = JSON.parse(f[2]); salvaPV(); dopo(); paintD(); }); $('undo').querySelector('.undob').textContent = 'Annulla';
      }, null, 'Togli ' + x.nome)); else if (gD == null && altri().length) riga.appendChild(el('span', 'pfx'));
      box.appendChild(riga);
    }
    if (gD == null) box.appendChild(bt('lpiu', '+  Aggiungi un pasto', () => {
      const x = { id: 'p-' + newId(), nome: 'Pasto', da: null }; altri().push(x); dopo(); paintD();
      const n = $('wlist').querySelector('[data-pasto="' + x.id + '"]').closest('.wrow').querySelector('.pnn'); n.focus(); n.select();
    }));
    tab.replaceWith(box);
  };
}
{ const m = bt('btn', 'Modifica', () => { const t = routineFor(viewKey).find(x => x.id === sesId), k = viewKey; dlgSes.close(); if (t) modificaFisso(k, t.sid); }); m.id = 'sesModifica'; $('sesChiudi').before(m); }
/* Routine fissa, vista Giorno: le task, e le righe delle routine, si leggono dentro il blocco, nello stesso ordine della checklist
   (Simone, 27 dicembre 2026). Quelle che non entrano diventano «+N»; in un blocco basso la prima sta accanto al nome */
function taskNeiBlocchi() {
  const l = routineFor(viewKey), c = dayChecks(viewKey), ch = childrenOf(viewKey), ora = $('list').querySelector('.adesso'), y = ora ? parseFloat(ora.style.top) : -1; $('list').style.setProperty('--sutop', (suPC.matches && scorreL() !== document.scrollingElement ? 0 : $('top').offsetHeight) + 'px');
  for (const r of rows) {
    const i = l.findIndex(t => t.id === r.t.id), li = r.el, lav = i >= 0 && lavoro(l[i]); if (i < 0 || !li.classList.contains('blk')) continue; li.querySelectorAll('.btask,.btx').forEach(v => v.remove());
    const f = inOrdine(ch[i], l, i).filter(e => e.task || e.mancata), bn = li.querySelector('.bn'), no = li.querySelector('.bnota'), righe = !lav && no ? no.textContent.split('\n').map(v => v.trim()).filter(Boolean) : []; if (bn) bn.hidden = false; if (no) no.hidden = righe.length > 1;
    const v = f.map(e => { const x = e.task, q = el('li', !x ? 'salt' : c[e.id] ? 'fatta' : ''); q.appendChild(el('span', null, x ? x.nome : e.mancata.nome)); if (x && oraDi(x, l, i)) q.appendChild(el('b', null, oraT(PV.orari[x.id]))); return q; });
    if (righe.length > 1) for (const n of righe) { const q = el('li', c[chiaveNota(l[i].id, n)] ? 'fatta' : ''); q.appendChild(el('span', null, n)); v.push(q); } if (!v.length) continue;
    const u = el('ul', 'btask'); let messe = 0;
    if (!li.classList.contains('corta')) {
      let b = li.querySelector('.bcorpo'); if (!b) { b = el('div', 'bcorpo'); li.appendChild(b); } b.insertBefore(u, no); u.append(...v);
      const alto = li.clientHeight - 32, base = b.getBoundingClientRect().top, riga = y - parseFloat(li.style.top) - 28, dove = q => { const z = q.getBoundingClientRect(); return [z.top - base, z.bottom - base]; };
      if (riga > 0 && riga < alto) for (const q of u.children) { const [a, z] = dove(q); if (a < riga + 3 && z > riga - 3) { q.style.marginTop = riga + 5 - a + 'px'; break; } }
      const basso = alto < 44; u.classList.toggle('bassa', basso);      /* poco posto: il «+N» sta in fondo all'ultima riga */
      messe = v.length; while (messe && dove(u.lastChild)[1] > alto + (basso ? 3 : 0)) { messe--; u.replaceChildren(...v.slice(0, messe), ...(messe && !basso ? [el('li', 'piu', '+' + (v.length - messe))] : [])); }
      if (basso && messe && messe < v.length) u.lastChild.appendChild(el('b', 'altri', '+' + (v.length - messe)));
      if (!messe) u.remove();
    }
    if (messe) { if (bn) bn.hidden = true; } else if (f.length && !li.classList.contains('stretta')) { const x = f[0].task || f[0].mancata; li.querySelector('.row').insertBefore(el('span', 'btx', x.nome), bn); if (bn) { bn.hidden = f.length < 2; bn.textContent = '+' + (f.length - 1); } }
  }
}
/* «Altezza schede», il cursore di Gabriele (Simone, 27 dicembre 2026): da 0 a 100, sta in PV.mod.alt. A 50 non fa niente: le misure
   sono quelle di sempre. Sopra 50 tutto cresce; sotto si stringe, e a 0 la giornata sta nello schermo, finche' le scritte si leggono.
   La checklist la fa il foglio di stile (--su, --giu); Giorno, Settimana ed Editor cambiano la scala delle ore, e i due nella cornice la chiedono qui */
window.altezzaSchede = () => (Number.isFinite(PV.mod.alt) ? Math.max(0, Math.min(100, PV.mod.alt)) : 50);
/* quanto stringere (0-1) perche' `alto(g)` stia in `posto`, e almeno un po' anche se ci sta gia'; poi conta quanto si e' vicini a 0 (la regola e' di altezza.js di Gabriele) */
function quantoGiu(q, posto, alto) {
  if (q >= 50) return 0;
  let a = .35, b = 1; if (alto(a) <= posto) return a * (1 - q / 50); for (let i = 0; i < 9; i++) { const g = (a + b) / 2; if (alto(g) <= posto) b = g; else a = g; }
  return b * (1 - q / 50);
}
/* un'ora e' alta `base` a 50 e `cima` a 100. `blocchi`: [da, a, minimo suo] in minuti; stringendo, uno corto non scende sotto `minimo` e allunga solo il suo pezzo
   di giornata. Torna y(minuti), m(pixel), px (un'ora) e alto (px in tutto); niente a 50 */
window.scalaOre = ({ base, cima, minimo, blocchi, da, a, posto }) => {
  const q = altezzaSchede(); if (q === 50) return null;
  const corti = blocchi.filter(b => b[1] > b[0]).sort((x, y) => x[1] - x[0] - y[1] + y[0]);
  const fai = g => {
    const px = q > 50 ? base + (cima - base) * (q - 50) / 50 : base * (1 - .75 * g), tratti = [], y = m => tratti.reduce((s, t) => s + t.px * Math.max(0, Math.min(1, (m - t.da) / (t.a - t.da))), (m - da) / 60 * px);
    if (g) for (const b of corti) { const p = Math.min(b[2] || minimo, (b[1] - b[0]) / 60 * base) - (y(b[1]) - y(b[0])); if (p > .001) tratti.push({ da: b[0], a: b[1], px: p }); }
    return { px: px, y: y, tratti: tratti, alto: y(a) };
  };
  const s = fai(quantoGiu(q, posto, g => fai(g).alto)), punti = [...new Set([da, a].concat(...s.tratti.map(t => [t.da, t.a])))].sort((x, y) => x - y).map(m => [m, s.y(m)]);
  s.m = v => { let i = 1; while (i < punti.length - 1 && v > punti[i][1]) i++; const p = punti[i - 1], z = punti[i]; return p[0] + (v - p[1]) / (z[1] - p[1]) * (z[0] - p[0]); };
  return s;
};
/* dove comincia il campo in basso. Mentre e' cresciuto, o la tastiera e' aperta, resta l'ultima misura buona */
let campoSu = { k: '', y: 0 };
window.cimaCampo = () => {
  const D = document.documentElement, k = innerWidth + 'x' + D.clientHeight, r = $('cmp') && $('cmp').getBoundingClientRect(), t = document.body.classList.contains('tasti');
  if (r && r.height && r.height < 84 && !t) campoSu = { k: k, y: r.top - (innerHeight - D.clientHeight) };
  return campoSu.y && (campoSu.k === k || t) ? campoSu.y : D.clientHeight - 146;
};
const postoLista = () => cimaCampo() - 14 - $('list').getBoundingClientRect().top - scrollY;
/* una linea alla fine di un punto ci scrive sopra: a quello serve piu' posto, se no copre il nome */
const conLinea = (r, x, a) => r.some(y => y.linea && y.da > x.da && y.da <= a && a - y.da <= 15);
/* Giorno: il disegno di prima resta, si spostano i blocchi, le ore e le linee */
let scalaG = null;
function scalaGiorno() {
  const l = $('list'), r = routineFor(viewKey), lin = parseFloat(l.style.height), mDi = e => grigliaDa + parseFloat(e.style.top) / ORA_PX * 60;
  const s = scalaOre({ base: ORA_PX, cima: 90, minimo: 21, blocchi: r.map((x, i) => [x.da, x.linea ? x.da : fineTappa(r, i), conLinea(r, x, fineTappa(r, i)) ? 43 : 0]), da: grigliaDa, a: grigliaDa + (lin - 10) / ORA_PX * 60, posto: postoLista() - 10 });
  if (!s) return;
  for (const e of l.querySelectorAll('.hora,.linea')) e.style.top = s.y(mDi(e)) + 'px';
  for (const x of rows) {
    const i = r.indexOf(x.t); if (x.t.linea || i < 0) continue; const y = s.y(x.t.da), h = Math.max(18, s.y(fineTappa(r, i)) - y - 2);
    x.el.style.top = y + 'px'; x.el.style.height = h + 'px'; x.el.classList.toggle('mini', h < 24); if (h < 42) { x.el.classList.add('corta'); const c = conLinea(r, x.t, fineTappa(r, i)); x.el.classList.toggle('conlinea', c); if (c && h < 36) x.el.querySelector('.bt').hidden = true; } else x.el.classList.toggle('bassa', h < 58);
  }
  s.lin = lin; l.style.height = s.alto + 10 + 'px'; scalaG = s; adessoGiorno();
}
function adessoGiorno() {
  const s = scalaG, l = $('list'); if (!s) return _adesso(); l.style.height = s.lin + 'px'; _adesso(); l.style.height = s.alto + 10 + 'px';
  const n = l.querySelector('.adesso'); if (n) n.style.top = s.y(grigliaDa + parseFloat(n.style.top) / ORA_PX * 60) + 'px';
}
/* la sezione di adesso e' ingrandita, ma quello che a misura normale sta su una riga ci resta (Simone, 29 dicembre 2026): prima si usa il posto a destra,
   poi le scritte scendono quanto basta, tutte insieme e mai sotto la misura normale. Il nome fa da se'; le voci non diventano piu' grandi del nome */
let oraMessi = [];
function oraNormale() { for (const e of oraMessi) { e.style.fontSize = e.style.fontWeight = e.style.paddingRight = ''; } oraMessi = []; }
function oraSuUnaRiga() {
  oraNormale(); const li = document.querySelector('#list>.pt.ora-qui'); if (!li || !li.clientWidth) return;
  const tutti = q => [...li.querySelectorAll(q)], px = e => parseFloat(getComputedStyle(e).fontSize), nome = li.querySelector('.pnome'), voci = tutti('.bul .x:not(:has(.evn)),.bul .evn,.bul .esito,.rap');
  const una = e => { const r = document.createRange(); let n = 0, y = -1e9; r.selectNodeContents(e); for (const q of r.getClientRects()) if (q.width && q.top > y) { n++; y = q.bottom - q.height * .4; } return n < 2 && e.scrollWidth <= e.clientWidth + (e.clientWidth ? 0 : 1e9); };
  const gN = tutti('.pr .pnome,.pr .ptime'), gV = tutti('.bul li:not(.str),.bul .x,.bul .ptime,.bul .esito,.rap'), grandi = new Map([...gN, ...gV].map(e => [e, px(e)]));
  li.classList.remove('ora-qui'); const piccoli = new Map([...grandi.keys()].map(e => [e, px(e)])), peso = getComputedStyle(nome).fontWeight, vN = [nome].filter(una), vV = voci.filter(una); li.classList.add('ora-qui');
  nome.style.fontSize = '10px'; const k = 10 / px(nome); nome.style.fontSize = '';      /* se il telefono ingrandisce i testi, le misure lette sono gia' ingrandite */
  const metti = (g, f) => { for (const e of g) e.style.fontSize = k * (piccoli.get(e) + (grandi.get(e) - piccoli.get(e)) * f) + 'px'; }, sta = v => v.every(una);
  const stringi = (g, v) => { oraMessi.push(...g); let a = 0, b = 1; for (let i = 0; i < 6; i++) { const f = (a + b) / 2; metti(g, f); if (sta(v)) a = f; else b = f; } metti(g, a); };
  if (!sta(vN)) { stringi(gN, vN); if (!sta(vN)) nome.style.fontWeight = peso; }
  if (!sta(vV)) { for (const u of tutti('.bul')) { u.style.paddingRight = '6px'; oraMessi.push(u); } if (!sta(vV)) stringi(gV, vV); }
  const x = voci.find(e => e.className !== 'esito' && !e.classList.contains('rap')); if (!x || px(x) <= px(nome)) return;
  const y = x.closest('li'); oraMessi.push(...gV); metti(gV, Math.max(0, (px(nome) - piccoli.get(y)) / (grandi.get(y) - piccoli.get(y))));
}
{ let l = 0; new ResizeObserver(() => { if (l !== (l = $('list').clientWidth)) oraSuUnaRiga(); }).observe($('list')); }      /* girato il telefono */
function misuraLista() { oraNormale(); misuraAltezze(); oraSuUnaRiga(); }
function misuraAltezze() {
  const l = $('list'), q = altezzaSchede(), metti = g => l.style.setProperty('--giu', g); l.classList.remove('accanto');
  if (fissa || q === 50) { l.style.removeProperty('--su'); l.style.removeProperty('--giu'); return; }
  const sotto = [...document.querySelectorAll('main .redlines,main .fondo')].reduce((m, e) => (e.offsetHeight ? Math.max(m, e.getBoundingClientRect().bottom) : m), l.getBoundingClientRect().bottom) - l.getBoundingClientRect().bottom;      /* Red Lines e matita */
  const posto = postoLista() - sotto, alto = g => { metti(g); return l.offsetHeight; }; l.style.setProperty('--su', Math.max(0, (q - 50) / 50)); metti(0); if (modL) return;
  if (q < 25 && PV.mod.ora === 'sotto' && alto(1) > posto) l.classList.add('accanto');      /* con l'orario sotto il nome non ci starebbe: qui torna di fianco */
  metti(quantoGiu(q, posto, alto));
}
/* sotto 50 l'altezza dipende dallo schermo: se cambia si rifanno i conti */
let finestra = '', finestraT = 0;
addEventListener('resize', () => { clearTimeout(finestraT); finestraT = setTimeout(() => { const f = innerWidth + 'x' + document.documentElement.clientHeight; if (f === finestra || altezzaSchede() >= 50 || document.body.classList.contains('tasti')) return; finestra = f; if (fissa) render(); else misuraLista(); }, 150); });
/* mentre si tira cambia la giornata, la pagina delle Impostazioni resta ferma; si salva quando si lascia */
function sceltaAltezza(c) {
  const r = el('label', 'imp alte'), n = el('em'), i = el('input'); let va = 0; r.appendChild(el('span', null, 'Altezza schede')); r.appendChild(n); r.appendChild(i); c.appendChild(r);
  i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.value = altezzaSchede();
  const di = () => { n.textContent = i.value + '%'; i.setAttribute('aria-valuetext', n.textContent); i.style.setProperty('--v', i.value / 100); }; di();
  i.addEventListener('input', () => { PV.mod.alt = +i.value; di(); cancelAnimationFrame(va); va = requestAnimationFrame(() => render()); }); i.addEventListener('change', salvaPV);
  i.addEventListener('pointerdown', () => {
    tirando = true; const via = () => { for (const e of ['pointerup', 'pointercancel']) removeEventListener(e, via, true); setTimeout(() => { tirando = false; i.blur(); if (rimandato) { rimandato = false; tutto(); } }); };
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, via, true);
  });
}
render = function () {
  $('vgio').textContent = ''; paintRosse();
  if (fissa) {
    scalaG = null; misuraLista(); _render(); scalaGiorno(); if (vista === 'day' && PV.ver[wdDi(viewKey)]) $('vgio').appendChild(tastoWC(viewKey));      /* qui la versione si cambia, se c'e' gia'; una nuova si crea solo nell'Editor (Simone, 27 dicembre 2026) */
    for (const r of rows) if (lavoro(r.t)) for (const n of r.el.querySelectorAll('.bnota,.bi')) { const v = inVista(viewKey, r.t).join('\n'); if (v) n.textContent = v; else n.remove(); }   /* le sessioni di lavoro non hanno altro li' */
    if (vista === 'day') taskNeiBlocchi(); paintNav(); return;
  }
  const t0 = oggiK();
  if (renderedDay && t0 !== renderedDay && viewKey === renderedDay) { view = today(); viewKey = t0; }
  if (renderedDay && t0 !== renderedDay && pagina) setTimeout(tutto);      /* e' passata la mezzanotte: anche la pagina aperta, la settimana per prima */
  renderedDay = t0; guardaReport(); tidyTasks(); mettiReport(); quotaOggi(); segnaGiornata();
  { const a = adesso(); if (a !== apertoAdesso) { apertoAdesso = a; if (!tuttoChiuso) delete aperti[t0 + a]; } }   /* comincia un punto nuovo: si apre */
  const k = viewKey, l = routineFor(k), g = childrenOf(k), c = dayChecks(k), ro = !isEditable(k) && !canSchedule(k), list = $('list');
  const wd = new Date(k + 'T00:00:00').getDay();
  if (PV.ver[wd] && k >= oggiK()) $('vgio').appendChild(tastoWC(k));
  if (modL && !puoEd(k)) modL = null;
  /* mentre scrive, la riga sotto le dita non si ridisegna */
  const fermo = modL && modL.k === k && (modL.zitto || scriveIn(list)); if (fermo) modL.dopo = modL.dopo || !modL.zitto;
  else { list.className = 'list cal' + (modL ? ' edl' : ''); list.textContent = ''; rows = []; if (modL) giornataMod(k, l, g, list); }
  if (!modL) l.forEach((t, i) => {
    const on = !!c[t.id], ap = eAperto(k, t.id), li = el('li', 'blk pt' + (on ? ' fatto' : '')); li.dataset.tappa = t.id;
    const r = el('div', 'pr'); r.appendChild(casella(k, t, !isEditable(k))); const pn = el('span', 'pn'); pn.appendChild(el('span', 'pnome' + (infoDi(t, k) ? ' cibo' : ''), visto(k, t))); r.appendChild(pn); pn.appendChild(el('span', 'ptime', orario(l, i)));
    if (!ro) r.appendChild(tastini(k, t));
    li.appendChild(r);
    const b = sotto(k, i, !lavoro(t) && ap, !ro, true), chiu = lavoro(t) && chiusaS(k, t), nn = b.querySelectorAll('li:not(.str)').length;
    if (lavoro(t) && (nn || descr(k, t))) { li.classList.add(chiu && nn ? 'chiusa' : 'aperta'); r.querySelector('.ptime').dataset.n = nn; const q = r.querySelector('.pnome'); q.setAttribute('role', 'button'); if (nn) q.setAttribute('aria-expanded', apertaS(k, t)); }
    if (b.childNodes.length && !chiu) li.appendChild(b); if (conReview(k, t)) li.appendChild(rigaReview());
    const rap = lavoro(t) || diRou(t) ? '' : (PV.rapporti[k] || {})[t.id];      /* il rapporto di una sessione qui occuperebbe troppo: si legge aprendo la sessione, o nello Storico */
    if (rap && !chiu && (ap || allena(t))) li.appendChild(el('p', 'rap' + (ap ? '' : ' corto'), rap));
    list.appendChild(li); rows.push({ t: t, el: li, evs: g[i] });
  });
  paintDate(); syncDerived(); paintAdesso(); paintNav(); paintApriTutto(); paintPer(); misuraLista();
  const f = $('widget-vivo'); if (f) disegnaWidget(f);
  for (const fn of rtAscolta) { try { fn(); } catch (e) { rtAscolta.delete(fn); } }
};
/* chi ridisegna solo la giornata (l'editor sul PC, il calendario di Google, un'altra finestra dell'app) aggiorna anche Programma, se e' aperto. Mai fra quando
   premo e quando lascio, ne' mentre scrivo o trascino: allora aspetta, come in tutto() (Simone, 29 dicembre 2026) */
{ const _r = render; render = () => { _r(); clearTimeout(progT); if (pagina && PROG.includes(pagina.n)) progT = setTimeout(() => { if (!pagina || !PROG.includes(pagina.n)) return; if (tirando) rimandato = true; else if (giu || scrivo()) { fermo = true; allinea(); } else PAGINE[pagina.n](pagina.a); }); }; }
/* in fondo alla giornata, un bottone solo: apre tutte le sotto-task, o le chiude tutte se sono gia' aperte */
const conSotto = k => { const ch = childrenOf(k); return routineFor(k).filter((t, i) => (lavoro(t) ? ch[i].length || inVista(k, t).length : t.nota)); };
const tuttoAperto = k => conSotto(k).every(t => (lavoro(t) ? apertaS(k, t) : eAperto(k, t.id)));
const bApri = bt('apritutto', '', () => {
  const k = viewKey, apri = !tuttoAperto(k); tuttoChiuso = !apri; for (const t of conSotto(k)) { if (lavoro(t)) { if (apri) delete PV.chiusi[t.id]; else PV.chiusi[t.id] = 1; } aperti[k + t.id] = apri; }
  salvaPV(); render();
});
/* di fianco ad «Apri tutto», la matita: tutta la checklist a mano (Simone, 25 dicembre 2026) */
const fondoL = el('div', 'fondo'), bMat = bt('mat', '', () => (fissa ? apriGiorni(vista === 'day' ? viewKey : oggiK()) : matita()), 'pe', 'Modifica la checklist'); bMat.id = 'mat'; fondoL.appendChild(bMat); fondoL.appendChild(bApri);
document.querySelector('.redlines').after(fondoL);
/* le Red Lines si cambiano con la matita: stanno in PV.rosse; finche' non si toccano valgono quelle scritte nella pagina */
const boxR = document.querySelector('.redlines'), ROSSE = GW_IO.rosse; let modR = false;
const rosse = () => (Array.isArray(PV.rosse) ? PV.rosse : ROSSE);
/* le Red Lines si spuntano ogni giorno: spuntata = rispettata (Simone, 28 dicembre 2026). PV.rosseG[giorno] = { testo: 1 }, col testo di quel
   giorno. PV.rosseL[giorno] = l'elenco com'era fino a quel giorno compreso, scritto quando cambia: i giorni passati restano com'erano.
   Quelle non spuntate entrano nel rapporto a giornata finita, dal giorno dopo questa novita'; prima, solo nei giorni in cui ne ho spuntata una.
   PV.rosseV[giorno] = quel giorno ho aperto questa checklist. Senza, e senza spunte, il giorno non conta: ero nell'app di Gabriele, dove non si spuntano */
const ROSSE_DAL = '2026-12-29', rosseDi = k => { const f = k < oggiK() && Object.keys(PV.rosseL).filter(x => x >= k).sort()[0]; return f ? PV.rosseL[f] : rosse(); }, okR = (k, r) => !!(PV.rosseG[k] || {})[r];
function scriviRosse(l) {
  const era = rosse(), o = oggiK(), ieri = kPiu(o, -1), g = PV.rosseG[o]; if (uguali(l, era)) return; if (!PV.rosseL[ieri]) PV.rosseL[ieri] = era.slice();
  if (g && l.length === era.length) era.forEach((r, i) => { if (g[r] && !l.includes(r)) { delete g[r]; g[l[i]] = 1; } });      /* cambiata la scritta, la spunta di oggi resta */
  PV.rosse = l;
}
function spuntaR(k, quali, on) {
  if (k > oggiK()) return; const g = PV.rosseG[k] = PV.rosseG[k] || {}; for (const r of quali) if (on) g[r] = 1; else delete g[r];
  if (!Object.keys(g).length) delete PV.rosseG[k]; salvaPV();
}
/* quello che va nel rapporto di un giorno finito: '' se le ho rispettate tutte, o se quel giorno non conta */
function rosseNo(k) {
  if (k >= oggiK() || (!PV.rosseG[k] && (k < ROSSE_DAL || !PV.rosseV[k])) || (PV.stVia && k < PV.stVia.k)) return ''; const l = rosseDi(k), v = l.filter(r => !okR(k, r));
  return !v.length ? '' : 'Red Lines: ' + (v.length === l.length && v.length > 1 ? 'nessuna rispettata' : v.join(', '));
}
const tuttoR = bt('rtut', 'Red Lines', () => { const k = viewKey, l = rosseDi(k); spuntaR(k, l, !l.every(r => okR(k, r))); tutto(); }); boxR.querySelector('.red-tit').textContent = ''; boxR.querySelector('.red-tit').appendChild(tuttoR);
function paintRosse(forza) {
  if (!forza && boxR.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   /* si sta scrivendo */
  let m = boxR.querySelector('.tk'); if (!m || !m.classList.contains('rmat')) { m = bt('tk rmat', '', () => { modR = !modR; paintRosse(true); }, 'pe', 'Modifica le Red Lines'); boxR.querySelector('.red-tit').after(m); }
  m.classList.toggle('acceso', modR); m.setAttribute('aria-pressed', modR); boxR.classList.toggle('mod', modR);
  const u = boxR.querySelector('.red-list'), qui = [...u.querySelectorAll('.rl')].indexOf(document.activeElement), k = viewKey, puo = !modR && k <= oggiK(), l = modR ? rosse() : rosseDi(k), tutte = puo && l.length > 0 && l.every(r => okR(k, r));
  if (k === oggiK() && !PV.rosseV[k] && !document.hidden && (window.gwAlSicuro || window.PROVA)) { PV.rosseV[k] = 1; salvaPV(); }      /* gwAlSicuro: collega.js e' pronto, se no il segno non andrebbe online */
  u.textContent = ''; const metti = l => { scriviRosse(l); salvaPV(); };
  tuttoR.disabled = !puo || !l.length; tuttoR.classList.toggle('si', tutte); tuttoR.setAttribute('aria-pressed', tutte); tuttoR.title = !puo ? '' : tutte ? 'Togli tutte le spunte' : 'Spunta tutte';
  l.forEach((r, i) => {
    const li = el('li', puo && okR(k, r) ? 'si' : null, puo || modR ? '' : r); u.appendChild(li);
    if (puo) { const b = bt('rl', r, () => { spuntaR(k, [r], !okR(k, r)); tutto(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', okR(k, r)); li.appendChild(b); if (i === qui) b.focus({ preventScroll: true }); }
    if (!modR) return;
    li.appendChild(campoE('en', r, 'Red line', x => metti(rosse().map((y, j) => (j === i ? x : y)))));
    li.appendChild(bt('tk', '×', () => { const f = foto(); metti(rosse().filter((y, j) => j !== i)); paintRosse(true); annullabile('Tolta', f); }, null, 'Togli ' + r));
  });
  if (!modR) return;
  const li = el('li', 'rnuova'), q = el('input', 'en'); q.placeholder = 'Aggiungi'; q.maxLength = 200; q.setAttribute('aria-label', 'Nuova red line');
  const ag = () => { const x = q.value.trim(); if (!x) return q.focus(); metti(rosse().concat(maiu(x))); paintRosse(true); boxR.querySelector('.rnuova input').focus(); };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); li.appendChild(q); li.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); u.appendChild(li);
}
function paintApriTutto() { paintMat(); bApri.hidden = !!modL || !conSotto(viewKey).length; bApri.textContent = tuttoAperto(viewKey) ? 'Chiudi tutto' : 'Apri tutto'; }
openSessione = id => { if (fissa) return _apri(id); const t = puntoDi(viewKey, id);
  /* il tocco apre e chiude le sotto-task, e basta: senza niente sotto non fa nulla. L'editor si apre solo dalla matita (Simone, 26 dicembre 2026) */
  if (t && !conSotto(viewKey).some(x => x.id === id)) return;
  if (t && lavoro(t)) { const apri = !apertaS(viewKey, t); if (apri) delete PV.chiusi[id]; else PV.chiusi[id] = 1; aperti[viewKey + id] = apri; salvaPV(); return render(); }   /* le sessioni si chiudono e restano chiuse */
  aperti[viewKey + id] = !eAperto(viewKey, id); render(); };
paintAdesso = () => { if (fissa) { adessoGiorno(); if (vista === 'day') taskNeiBlocchi(); return; } const a = viewKey === oggiK() ? adesso() : null; for (const r of rows) r.el.classList.toggle('ora-qui', r.t.id === a); oraSuUnaRiga(); };
vaiAdesso = () => { if (fissa) return _vai(); const a = viewKey === oggiK() ? adesso(true) : null, r = a && rows.find(x => x.t.id === a); if (r) r.el.scrollIntoView({ block: 'center' }); };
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

/* il workout di oggi: quello di adesso o il prossimo; finiti tutti, l'ultimo. Niente se oggi non ce n'e' */
const workoutOra = () => { const k = oggiK(), l = routineFor(k), d = new Date(), ora = d.getHours() * 60 + d.getMinutes(), v = l.map((t, i) => [workoutQui(k, t), fineTappa(l, i)]).filter(x => x[0]), x = v.find(y => y[1] > ora) || v[v.length - 1]; return x ? x[0] : ''; };
/* la Routine mattutina di oggi e' in corso: nella pagina dei workout la Morning activity passa prima (workout-prova.js) */
window.mattinaOra = () => { const l = routineFor(oggiK()), i = l.findIndex(t => idS(t) === 'mattina'), d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return i >= 0 && m >= l[i].da && m < fineTappa(l, i); };
/* Il tasto in basso e il dito aprono nello stesso modo: i workout di oggi in cima, e si scende solo se quello di adesso non si vede tutto */
function apriPagWk() { const w = wTab === 'w' && !mattinaOra() && workoutOra(); if (w) return apriWorkout(w, true); chiudiTutto(); openW(true); paintNav(); }
/* Porta proprio a quel workout. La cornice dei workout la prima volta ci mette un attimo a caricarsi. */
function apriWorkout(nome, seServe) {
  chiudiTutto(); setTab('w'); openW(true); paintNav();
  let n = 0;
  (function prova() { const f = $('wframe').contentWindow; if (f && f.vaiWorkout) f.vaiWorkout(nome, seServe); else if (n++ < 60) setTimeout(prova, 50); })();
}
/* un esercizio a schermo intero (workout-prova.js): la tendina si allarga come per l'editor, e intanto la riga dell'interruttore non si muove */
window.ponteWk.pieno = on => { for (const x of ['ed-largo', 'wkp']) $('wdrawer').classList.toggle(x, on); };
{ const s = window.ponteWk.scorri; window.ponteWk.scorri = (y, fine) => { if (!wkPieno()) s(y, fine); }; }
const wkPieno = () => $('wdrawer').classList.contains('wkp'), chiudiWkPieno = subito => wkApp().chiudiPieno(subito === true);
/* la scritta della spunta: per i workout dice cosa fa */
{ const a = paintSwitch; paintSwitch = () => { a(); $('wMostra').parentElement.querySelector('span').textContent = wTab === 'w' ? 'Nome del workout nella giornata' : 'Mostra nella giornata'; }; }

/* ------------------------------------------------------ il colore dei dettagli --- */
/* Un colore solo per tutta l'app: orari, pulsanti, testate, workout, dieta, editor. PV.mod.tinta = '#rrggbb', vuoto = oro.
   Se sul fondo non si leggerebbe, si schiarisce (tema scuro) o si scurisce (tema chiaro) quanto basta. */
const ORO = '#ecc978';
/* i colori pregiati: sfumati, coi riflessi (Simone, 27 dicembre 2026). [nome, tinta unita, sfumatura]. In PV.mod.tinta resta la tinta unita, che e' un colore
   semplice: la leggono il widget e gli apparecchi non aggiornati; chi la riconosce qui mette la sfumatura sui pieni (--sf), con la scritta scura sopra (--su-sf).
   Scritte, icone e linee sottili usano la tinta unita. Un punto scuro della sfumatura deve reggere la scritta: lo controlla prova_test53 */
const RIFLESSO = 'radial-gradient(90% 130% at 22% 0,rgba(255,255,255,.5),rgba(255,255,255,0) 60%),', SU_SF = '#170f08';
const PREGIATI = [
  ['Oro sfumato', '#ecc879', RIFLESSO + 'linear-gradient(135deg,#f6dc98,#d9a94a 45%,#b98a35 68%,#f0cd82)'],
  ['Ocra', '#d1963c', RIFLESSO + 'linear-gradient(135deg,#e2ad55,#c08428 55%,#b07a2c 75%,#d99f48)'],
  ['Tramonto', '#e8854f', RIFLESSO + 'linear-gradient(180deg,#c56c42,#e06f35 62%,#f0a070)'],
  ['Rame', '#d98e66', RIFLESSO + 'linear-gradient(135deg,#efb48f,#c97b50 48%,#b87048 70%,#e39d76)'],
  ['Rosa oro', '#e6b09c', RIFLESSO + 'linear-gradient(135deg,#f6d3c4,#dc9d89 48%,#c48472 70%,#efbfae)'],
  ['Champagne', '#e2cfab', RIFLESSO + 'linear-gradient(135deg,#f6ead2,#d8c196 48%,#bda478 70%,#ecdcbc)'],
  ['Platino', '#cbd4dd', RIFLESSO + 'linear-gradient(135deg,#f0f4f8,#bcc7d2 45%,#97a4b1 68%,#dde4eb)'],
  ['Giada', '#5cc7a2', RIFLESSO + 'linear-gradient(135deg,#94e3c3,#43b48c 50%,#36997a 72%,#74d3b0)'],
  ['Zaffiro', '#7d9ff5', RIFLESSO + 'linear-gradient(135deg,#8fc1fb,#6489ee 52%,#7a7cec 76%,#a3a6fa)'],
  ['Ametista', '#b69cf6', RIFLESSO + 'linear-gradient(135deg,#d3bcff,#a184ee 48%,#b673d8 74%,#dba2ea)'],
  ['Rubino', '#ee7488', RIFLESSO + 'linear-gradient(135deg,#ffa3a0,#e4607a 50%,#cc5878 74%,#f28a9c)'],
  ['Aurora', '#72cfc9', RIFLESSO + 'linear-gradient(120deg,#86e0a8,#54c3cc 36%,#7ba4f2 66%,#c493ee)']
];
const pregiato = () => PREGIATI.find(p => p[1] === PV.mod.tinta);
const inRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), inHex = a => '#' + a.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const luce = a => { const [r, g, b] = a.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const stacco = (a, b) => { const x = luce(a), y = luce(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function leggibile(h, chiaro) {
  const fondo = chiaro ? [234, 238, 242] : [28, 33, 42], verso = chiaro ? 0 : 255, a = inRgb(h);
  for (let q = 0; q <= 1; q += .02) { const v = a.map(x => x + (verso - x) * q); const x = inHex(v); if (stacco(inRgb(x), fondo) >= 4.5) return x; }
  return inHex([verso, verso, verso]);
}
const chiaroOra = () => document.documentElement.dataset.theme === 'light';
/* lo stile di Gabriele, l'unico dal 28 dicembre 2026 (la Versione 1 sta sul PC di Simone): colori e rilievi suoi, misure e funzioni di Simone. Sono tre
   fogli (stile-gab*.css; quello delle cornici e' diviso da .confine{}: prima il workout, poi settimana ed editor) che la costruzione mette qui; si aggiungono alla pagina e alle cornici */
const STILE = { colori: ":root:root:root{\ncolor-scheme:dark;\n--bg-app:#181e2c;            \n--bg-fondo:#1a2030;          \n--bg-surface:#202737;        \n--bg-surface-elevated:#2f3646;\n--bg-hover:#343a48;          \n--campo:#181e2c;             \n--text-primary:#e6e9f2; --text-secondary:#a7b0bf; --text-muted:#99a4b7;\n--border-subtle:rgba(255,255,255,.08); --border-strong:rgba(255,255,255,.17);\n--labbro:#111520; --labbro-tondo:#3c434d; --filo:rgba(255,255,255,.10); --luce:brightness(1.09);\n--accent:#ecc978; --pieno:#ecc978; --pieno-labbro:#ab8d4d; --su-pieno:#1d1a10;\n--verde:#59cb01; --verde-labbro:#3a8800; --verde-testo:#7fe02e;\n--rosso:#d32e2a; --rosso-labbro:#8e1c19; --rosso-testo:#ff7b74; --rosso-velo:rgba(211,46,42,.20);\n--blu-pieno:#3e75c7; --blu-labbro:#2a5296; --azzurro:#8dbcff; --blu-velo:#20344f;\n--viola:#8b5cf6; --viola-labbro:#5b34bd;\n--riga-su:#323a47; --riga-giu:#2c3343;\n--tasto-su:#2d3545; --tasto:#283040; --tondo:#262f3e;\n--barra:#252c3c; --barra-attiva:#434957; --barra-bordo:#3e5068;\n--seg:#1a2030; --seg-on:#464f60; --seg-on-bordo:#555c6e;\n--velo:rgba(9,12,20,.66);\n--ombra-foglio:0 18px 44px rgba(0,0,0,.5);\n--ombra-barra:0 4px 0 var(--labbro),0 14px 30px rgba(0,0,0,.35);\n--arancio:radial-gradient(120% 150% at 100% 0,rgba(66,58,60,.80),rgba(66,58,60,0) 62%),linear-gradient(180deg,#b9613a,#e06f35 78%,#e98a57);\n--arancio-labbro:#a8501c; --arancio-bordo:rgba(255,214,190,.55);\n--fondo-riga:linear-gradient(180deg,var(--riga-su),var(--riga-giu));\n--fondo-tasto:linear-gradient(180deg,var(--tasto-su),var(--tasto));\n--rilievo:inset 0 1px 0 var(--filo),0 3px 0 var(--labbro);              \n--rilievo-tondo:inset 0 0 0 1px var(--border-subtle),0 3px 0 var(--labbro-tondo);\n--rilievo-pieno:0 3px 0 var(--pieno-labbro);\n--rilievo-rosso:0 3px 0 var(--rosso-labbro);\n--r-campo:14px; --r-pannello:20px; --r-foglio:26px; --r-riga:28px; --r-pill:9999px; --r-icona:11px;\n--tocco:38px; --t-xs:.75rem; --t-s:.8125rem; --t-m:.9375rem; --t-b:1rem; --t-l:1.1875rem; --t-xl:1.625rem;\n--font:\"Inter\",-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;\n--bg:var(--bg-app); --surface:var(--bg-surface); --surface-2:var(--bg-surface-elevated); --line:var(--border-subtle);\n--text:var(--text-primary); --text-2:var(--text-secondary); --muted:var(--text-muted);\n--gold:var(--accent); --giallo:var(--accent); --blu:var(--azzurro); --danger:var(--rosso-testo); --stale:#ffb545;\n}\n:root:root:root[data-theme=\"light\"]{\ncolor-scheme:light;\n--bg-app:#e3e8f0; --bg-fondo:#e3e8f0; --bg-surface:#eef2f7; --bg-surface-elevated:#ffffff; --bg-hover:#dfe6f0; --campo:#ffffff;\n--text-primary:#141b2b; --text-secondary:#485467; --text-muted:#566276;\n--border-subtle:rgba(20,32,56,.12); --border-strong:rgba(20,32,56,.22);\n--labbro:#b9c3d3; --labbro-tondo:#b9c3d3; --filo:rgba(255,255,255,.95); --luce:brightness(.975);\n--accent:#7d590a;\n--verde-testo:#2f7400; --rosso-testo:#c0261f; --rosso-velo:rgba(211,46,42,.12); --azzurro:#1d5fc0; --blu-velo:#e2edfc;\n--riga-su:#ffffff; --riga-giu:#f7f9fc;\n--tasto-su:#ffffff; --tasto:#f6f8fb; --tondo:#ffffff;\n--barra:#ffffff; --barra-attiva:#dfe6f0; --barra-bordo:#aebfd8;\n--seg:#d6dde8; --seg-on:#ffffff; --seg-on-bordo:#b9c3d3;\n--velo:rgba(20,32,56,.42);\n--ombra-foglio:0 18px 44px rgba(20,32,56,.20);\n--ombra-barra:0 4px 0 var(--labbro),0 14px 30px rgba(20,32,56,.16);\n--arancio:radial-gradient(120% 150% at 100% 0,rgba(120,70,50,.55),rgba(120,70,50,0) 62%),linear-gradient(180deg,#c9683c,#e06f35 78%,#e98a57);\n--stale:#8f5500;\n}\n:root:root:root{--fg:var(--text-primary);--line-soft:color-mix(in srgb,var(--border-subtle) 75%,transparent);--line-faint:color-mix(in srgb,var(--border-subtle) 45%,transparent);--today:color-mix(in srgb,var(--accent) 7%,var(--bg-app));--accent-fg:var(--su-pieno);--accent-soft:color-mix(in srgb,var(--accent) 20%,var(--bg-app));--font-ui:var(--font)}\n:root:root:root[data-theme=\"light\"]{--accent-fg:#fff}\n", app: "body{font-family:var(--font);color:var(--text-primary);background:var(--bg-app)}\n:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-icona)}\nbutton{-webkit-tap-highlight-color:transparent}\n.picklist:focus,.tendmenu:focus,.pagc:focus{outline:none}\nsvg.ic{stroke-width:2}\n.btn,.pb,.schbtn,#sessione .btn,#pesca .btn{min-height:var(--tocco);padding:0 18px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-primary);font-size:var(--t-m);font-weight:700;justify-content:center;transition:transform .08s,filter .12s;}\n.pb{min-height:40px;padding:0 16px;font-size:.875rem;gap:7px}\n.btn:active,.pb:active,.chip:active,.menu:active,.nav:active,.ind:active,.plus:active,.chiudi:active{transform:translateY(2px);opacity:1}\n.btn-ok,#sessione .btn-ok,#pesca .btn-ok,.pb.pieno,.salva,#pescaNuova{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);border:0;font-weight:800}\n.pb.si{box-shadow:var(--rilievo),inset 0 0 0 2px var(--pieno)}\n.btn-del,#editor #tElimina{background:none;box-shadow:none;color:var(--rosso-testo)}\n.btn.btn-via{background:var(--rosso);box-shadow:var(--rilievo-rosso);color:#fff}\n.btn:disabled,.pb:disabled{opacity:.4}\n.nav,.menu,.ind,.chiudi,.daybar>#prev,.daybar>#next,.daybar>.menu{width:var(--tocco);height:var(--tocco);flex:0 0 var(--tocco);padding:0;display:grid;place-items:center;border-radius:50%;background:var(--tondo);box-shadow:var(--rilievo-tondo);color:var(--text-primary);font-size:22px;line-height:1;transition:transform .08s,filter .12s;}\n.nav svg,.menu svg,.ind svg{width:21px;height:21px}\n.menu svg{stroke-width:3.4}\n.ind:disabled{opacity:.3}\n.plus,.cli.nuovo .tk{display:grid;place-items:center;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.blk .bpiu,#drawer .drawer-top .plus{font-size:0}\n.blk .bpiu::before,#drawer .drawer-top .plus::before,#pag #stPiu::before{content:\"\";display:block;flex:none;width:14px;height:14px;margin:auto;background:linear-gradient(currentColor,currentColor) center/14px 2px no-repeat,linear-gradient(currentColor,currentColor) center/2px 14px no-repeat}\n.chiudi{position:relative;font-size:0}\n.chiudi::before{content:\"\";position:absolute;inset:0;margin:auto;width:16px;height:16px;transform:rotate(45deg);background:linear-gradient(currentColor,currentColor) center/16px 2px no-repeat,linear-gradient(currentColor,currentColor) center/2px 16px no-repeat}\n.chip,.esb,.chk,#tRank .chip{min-height:40px;padding:0 16px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-secondary);font-size:.875rem;font-weight:700;}\n.chip.sel,#tRank .chip.sel,.chip.on,.altg .on,.esb.on{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n.esb.no.on{background:var(--rosso);box-shadow:var(--rilievo-rosso);color:#fff}\n.seg,.viste,.drawer>.switches{display:flex}\n.seg,.viste,.vpc,.drawer>.switches{gap:2px;padding:4px;border:0;border-radius:var(--r-pill);background:var(--seg);overflow:hidden}\n.seg button,.viste button,.vpc button{flex:1 1 auto;min-height:36px;padding:0 13px;border:0;border-radius:var(--r-pill);font-size:.875rem;font-weight:700;color:var(--text-secondary);box-shadow:none}\n.vpc button+button{border-left:0}\n.seg .on,.viste .on,.vpc button[aria-pressed=true]{background:var(--seg-on);box-shadow:inset 0 0 0 1px var(--seg-on-bordo),0 2px 0 var(--labbro);color:var(--text-primary);font-weight:800}\n.trow .tcheck,.rv i,.chk i,.scas{border:2px dashed var(--text-muted);border-radius:50%;background:none;color:transparent}\n.trow .tcheck{width:30px;height:30px}\n.trow .tcheck:checked,.rvoci .si .rv i,.chk.si i,.scas.si{border:0;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.trow .tcheck:checked::after{content:\"\";width:13px;height:7px;margin-top:-4px;border:solid var(--su-pieno);border-width:0 0 3px 3px;transform:rotate(-45deg)}\n.rv i{flex-basis:30px;width:30px;height:30px}\n.chk i{flex-basis:22px;width:22px;height:22px}\n.chk.ros.si{color:var(--rosso-testo)}\n.chk.ros.si i{background:var(--rosso);box-shadow:var(--rilievo-rosso);color:#fff}\n.campo,.commento,.parx,input.rcob,textarea.rap,textarea.estx,.rie-c input,.rie-c select,.srd select,.srd input,#tOrari .oraz .campo{border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);}\n.campo{min-height:46px;padding:0 14px;font-size:var(--t-b)}\n.commento{padding:12px 14px;font-size:var(--t-b)}\n.campo:focus,.commento:focus,.parx:focus,input.rcob:focus,textarea.rap:focus,textarea.estx:focus,.rie-c input:focus{outline:none;border-color:var(--accent)}\n.campo::placeholder,.commento::placeholder,.parx::placeholder{color:var(--text-muted);opacity:1}\n.commento-lab{font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.trow,.storia,.imp,.cli,.se,.gio,.manc{border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.rank{width:26px;height:26px;border-radius:50%;font-size:12px;font-weight:800}\n.tk{width:38px;height:42px;border-radius:50%}\n.tk:active{background:var(--bg-hover)}\n.pagc,.drawer-list,.rie-l,.vaz,.pesca-list,.picklist{scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}\n.top{z-index:12;border-bottom:0;padding:10px 16px 8px;padding-top:calc(10px + env(safe-area-inset-top));background:linear-gradient(180deg,var(--bg-app) 82%,transparent)}\n.daybar,.daybar:has(.vgb),body.settimana .daybar{display:flex;align-items:center;gap:8px}\n.daybar>.date{flex:1 1 auto;min-width:0;height:auto;min-height:var(--tocco);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;border-radius:var(--r-pill);background:radial-gradient(50% 60% at 50% 50%,var(--filo),transparent);line-height:1.15}\n:root[data-theme=\"light\"] .daybar>.date{background:none}\n#dateMain{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-l);font-weight:800}\n#dateMain::first-letter{text-transform:uppercase}\n.daybar .rel,.daybar:has(.vgb) .rel{display:block;font-size:var(--t-xs);font-weight:700;color:var(--text-muted)}\n.daybar .rel:empty,body.settimana #dateBtn>*{display:none}\nbody.settimana #dateBtn::before{font-size:var(--t-l);font-weight:800}\n.daybar>#prev,.daybar>#next,.daybar>.menu{padding:0}\n#vgio:empty{display:none}\n.vgb{height:36px;max-width:112px;padding:0 13px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-s);font-weight:700;color:var(--text-primary)}\n.vgb.on{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n@media(max-width:479px){\n.daybar:has(.vgb){flex-wrap:wrap;row-gap:8px}\n.daybar:has(.vgb) #vgio{order:1;flex:1 0 100%;justify-content:center;padding-bottom:3px}\n.vgb,.fissa .vgb{max-width:260px}\n}\n.conto{display:flex;align-items:center;gap:16px;margin:6px 16px 18px;padding:16px;border-radius:24px;background:var(--arancio);box-shadow:inset 0 0 0 1.5px var(--arancio-bordo),inset 0 0 22px rgba(255,226,206,.22),0 5px 0 var(--arancio-labbro);color:#fff}\n.fissa .conto{display:none}\n.contos{flex:1;min-width:0}\n.conto .prog{display:block;height:16px;margin:0;padding:3px;border-radius:var(--r-pill);background:rgba(255,255,255,.26)}\n.conto .prog-fill{height:100%;border-radius:var(--r-pill);background:#fff;transition:width 350ms cubic-bezier(.2,.7,.3,1)}\n.conto .pconta{flex:0 0 auto;min-width:78px;padding:11px 12px;border-radius:16px;background:rgba(255,255,255,.20);font-size:var(--t-l);font-weight:800;line-height:1.1;text-align:center;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px rgba(60,20,0,.35)}\nbody{--tab:78px;--cmp:58px;--cmh:58px}\n.pnav{left:12px;right:12px;bottom:calc(10px + env(safe-area-inset-bottom));height:62px;padding:4px;display:flex;gap:2px;border:1.5px solid var(--barra-bordo);border-radius:var(--r-pill);background:var(--barra);box-shadow:var(--ombra-barra)}\n.pnav button{flex:1 1 0;min-width:0;gap:3px;border-radius:var(--r-pill);font-size:.6875rem;font-weight:700;color:var(--text-primary);white-space:nowrap}\n.pnav svg{width:23px;height:23px}\n.pnav button.on{background:var(--barra-attiva);box-shadow:none;font-weight:800}\n.pnav .on svg{fill:currentColor;fill-opacity:.3}\n.pnav [data-v=oggi].on svg{fill-opacity:1}\n.pnav hr{display:none}\nbody::after{content:\"\";position:fixed;left:0;right:0;bottom:0;z-index:14;height:calc(var(--tab) + var(--cmh) + 16px + env(safe-area-inset-bottom));pointer-events:none;background:linear-gradient(0deg,var(--bg-app) 80%,transparent)}\n.pmenu{position:fixed;inset:0;z-index:29;min-width:0;padding:0;border:0;border-radius:0;box-shadow:none;background:var(--velo);animation:appare 150ms ease-out}\n.pmenu .foglio{position:absolute;left:10px;right:10px;bottom:calc(var(--tab) + 4px + env(safe-area-inset-bottom));max-height:calc(100dvh - var(--tab) - 60px);overflow-y:auto;padding:8px 10px 14px;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo),var(--ombra-foglio);animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n.pmenu .foglio::before,#editor .chiusura-box::before{content:\"\";display:block;width:40px;height:4px;margin:0 auto 8px;border-radius:2px;background:var(--border-strong)}\n.pmenu button,.pmenu .vsub{display:flex;align-items:center;gap:14px;width:100%;min-height:52px;padding:0 10px;border:0;border-radius:16px;font-size:var(--t-b);font-weight:700;color:var(--text-primary);text-align:left}\n.pmenu svg{flex:0 0 36px;width:36px;height:36px;padding:8px;border-radius:var(--r-icona);background:var(--bg-hover)}\n.pmenu button[aria-pressed=true]{background:var(--bg-hover)}\n.pmenu button[aria-pressed=true] svg{background:var(--bg-surface);color:var(--accent)}\n.pmenu em{float:none;margin-left:auto;padding-right:4px;color:var(--accent);font-weight:800}\n.pmenu .vsub{padding-left:34px;min-height:46px}\n.pmenu .ultimo{margin-bottom:17px;padding-bottom:0;border:0;position:relative}\n.pmenu .ultimo::after{content:\"\";position:absolute;left:8px;right:8px;bottom:-9px;height:1px;background:var(--border-strong)}\nbody:has(#pmenu) .cmp{visibility:hidden}\n@keyframes appare{from{opacity:0}}\n@keyframes sale{from{transform:translateY(26px);opacity:.4}}\n.cmp{bottom:calc(var(--tab) + env(safe-area-inset-bottom));padding:4px 12px 8px;border:0;background:none}\n.cmr{position:relative;min-height:46px;border:1.5px solid var(--barra-bordo);border-radius:23px;background:var(--barra);box-shadow:0 3px 0 var(--labbro)}\n.cmr textarea{min-height:43px;padding:12px 4px 11px 18px}\n.cmi{flex:0 0 46px;height:43px}\n.cmi::before{width:34px!important;height:34px!important;border-radius:50%!important}\n.cmi svg{width:18px;height:18px;stroke-width:3}\n.cmp>.cmr{margin-right:66px}\n.cmp:has(>.cmr.pieno)>.cmr,.cmp:has(>.cmt:not(:empty))>.cmr,.cmp:has(>.cmc:not(:empty))>.cmr,body.tasti .cmp>.cmr,body:has(#pag) .cmp>.cmr,body:has(#wdrawer.open) .cmp>.cmr,body:has(#stbv) .cmp>.cmr{margin-right:0}\nbody.tasti .cmp{padding-bottom:6px;background:var(--bg-app)}\n.cmp>.cmt:not(:empty){margin:0 0 7px;padding:4px 8px 4px 16px;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo),var(--ombra-foglio);font-size:.875rem;font-weight:600}\n.cmp:has(>.cms:not([hidden])){background:var(--bg-app);box-shadow:0 -6px 0 var(--bg-app)}\n.cms{left:12px;right:12px;margin:0 0 5px;overflow:hidden;border:0;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo),var(--ombra-foglio)}\n.cmt button{min-height:40px;font-weight:800;color:var(--accent)}\n.cmc:not(:empty){margin:0 0 7px}\n.cmc button{min-height:40px;padding:0 16px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n.chiusura,#pesca,#sessione,.voce{width:min(460px,calc(100vw - 24px));padding:0;border:0;border-radius:var(--r-foglio);background:var(--bg-surface);color:var(--text-primary);box-shadow:inset 0 1px 0 var(--filo),var(--ombra-foglio);overflow-x:hidden}\n.chiusura:focus,.chiusura:focus-visible{outline:none}\n.chiusura::backdrop{background:var(--velo);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}\n.chiusura[open]{animation:appare 150ms ease-out}\n.chiusura-box,#pesca .chiusura-box,#sessione .chiusura-box{padding:20px 18px 18px}\n.chiusura-tit,#pescaTit,#editorTit,#sessione .chiusura-tit,.rie-t h2,.rtit h2{margin:0;font-size:var(--t-l);font-weight:800;letter-spacing:0;text-transform:none;color:var(--text-primary)}\n.chiusura-day,#pescaDay,#pesca .chiusura-day{margin:3px 0 14px;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.chiusura-btn,#pesca .chiusura-btn,.rie .chiusura-btn{gap:10px;margin-top:18px;padding-bottom:3px}\n#editor{width:min(520px,100vw);border-radius:30px 30px 0 0}\n#editor[open]{animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n#editor .chiusura-box{padding:10px 18px calc(18px + env(safe-area-inset-bottom));grid-template-columns:96px minmax(0,1fr)}\n#tCampiTask,#tCampiGiorno{grid-template-columns:96px minmax(0,1fr)}\n#editorTit{margin:2px 0 6px}\n#tNome,#tDesc{border:0;border-bottom:1px solid var(--border-subtle);border-radius:0;background:none;padding:0}\n#tNome{min-height:52px;font-size:var(--t-l);font-weight:700}\n#tDesc{padding:12px 0;font-size:var(--t-m)}\n#editor p.commento-lab{min-height:58px;font-size:var(--t-m);font-weight:600;color:var(--text-secondary);border-color:var(--border-subtle)}\n#editor .chiusura-box>#tCliente,#tRank,#tGiorno{min-height:58px;border-color:var(--border-subtle)}\n#tCliente,#tGiorno{border-radius:0;background:none;font-size:var(--t-b);font-weight:700;padding:0 22px 0 0}\n#tRank{gap:9px;padding:0 1px 4px;overflow:visible}\n#tRank .chip{min-width:46px;min-height:40px;padding:0;border-radius:var(--r-pill)}\n#tOrari .commento-lab{min-height:0;border:0!important}\n#editor .chiusura-btn{margin-top:18px}\n#editor #tElimina{padding:0 10px}\n#pescaNuova{width:100%;min-height:46px;margin:0 0 14px;font-size:var(--t-m)}\n.pesca-list,#pesca .pesca-list{margin:0 -8px;padding:0 8px 6px}\n#pescaAnnulla{background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-primary);font-weight:700;min-height:44px}\n.picklist{max-height:min(62vh,460px);border:0;border-radius:0}\n.pickrow{min-height:54px;padding:0 12px;border:0;border-radius:16px;font-size:var(--t-b);font-weight:600}\n.pickrow+.pickrow{margin-top:2px}\n.pickrow::before{width:24px;height:24px;border:2px dashed var(--text-muted)}\n.pickrow.sel{background:var(--bg-hover);color:var(--text-primary);font-weight:800}\n.pickrow.sel::before{border:0;background:radial-gradient(circle,var(--su-pieno) 0 4.5px,var(--pieno) 5px);box-shadow:var(--rilievo-pieno)}\n.pickhead{padding:16px 12px 6px;border:0;background:none;font-size:var(--t-s);font-weight:700;letter-spacing:0;color:var(--text-muted)}\n.pickrow.pickback{font-weight:700;color:var(--text-secondary)}\n.tendmenu{margin:auto auto 0;width:min(520px,100vw);max-width:100vw;max-height:88dvh;padding:10px 12px calc(16px + env(safe-area-inset-bottom));border-radius:30px 30px 0 0;overflow-y:auto}\n.tendmenu[open]{animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n.tendmenu::before{content:\"\";display:block;width:40px;height:4px;margin:0 auto 6px;border-radius:2px;background:var(--border-strong)}\n.tendlist{list-style:none;margin:0;padding:0}\n.tendrow{display:flex;align-items:center;gap:14px;width:100%;min-height:54px;padding:0 10px;border-radius:16px;font-size:var(--t-b);font-weight:700;text-align:left;color:var(--text-primary)}\n.tendrow svg{flex:0 0 36px;width:36px;height:36px;padding:8px;border-radius:var(--r-icona);background:var(--bg-hover)}\n.tendrow:active{background:var(--bg-hover)}\n.tendrow.rosso{color:var(--rosso-testo)}\n.tendrow.rosso svg{background:var(--rosso-velo)}\n.rie-l h3{border-color:var(--border-subtle);font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.rie-t span,.rtit small{font-weight:600}\n.vaz li,.vaz.rvoci li,.rie-c,.piani li{border-color:var(--border-subtle)}\n.rv:focus-visible,.pickrow:focus-visible{outline-offset:-3px;border-radius:16px}\n.rv{min-height:54px;font-size:var(--t-b);font-weight:600}\n.rvoci .si .rv{font-weight:700}\n.rie .chip{min-height:40px}\n.drawer{top:0;background:var(--bg-app)}\n.drawer-top{min-height:0;padding:calc(10px) 16px 6px;border:0;gap:10px}\n.drawer-tit{font-size:var(--t-xl);font-weight:800}\n.drawer .chiudi{display:grid}\n#drawer .drawer-top .plus{display:none}\n.drawer>.switches{position:static;width:calc(100% - 32px);margin:4px auto 10px;border-radius:var(--r-pill);background:var(--seg)}\n.drawer>.switches .switch{flex:1;height:auto;min-height:38px;border-radius:var(--r-pill);font-size:.875rem;font-weight:700;color:var(--text-secondary)}\n.drawer>.switches .switch+.switch{border-left:0}\n.drawer>.switches .switch:has(input:checked){background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.drawer .drawer-list{padding:0 16px 18px}\n.radici{gap:8px;margin-bottom:14px}\n.grpcli,.grproot,.grproot.open,.grproot.oro,.grproot.oro.open{min-height:42px;padding:0 14px;gap:6px;border:0;border-radius:var(--r-pill);font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.grproot,.grproot.open,.grproot.oro,.grproot.oro.open{background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-primary)}\n.grproot.open .grpfrec{color:var(--accent)}\n.grpfiglio{min-height:46px;padding:0 10px;font-size:var(--t-m);color:var(--text-primary)}\n.grpfiglio.open{color:var(--accent)}\n.grptag{padding:3px 10px;border-radius:var(--r-pill);background:var(--bg-hover);font-size:var(--t-xs);font-weight:700;letter-spacing:0;color:var(--text-secondary)}\n.rankgap{height:1px;margin:14px 6px;background:var(--border-strong)}\n.radici+.rankgap{display:none}\n.clin{padding:14px 6px 8px}\n.clin b,.clin.mie b{font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.grpsub{padding:12px 6px 7px;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.vuoto{padding:14px 8px;font-size:.875rem;font-style:normal;color:var(--text-muted)}\n.vuotocli{padding:0 10px 10px 32px}\n.trows{display:grid;gap:10px;padding-bottom:4px}\n.trow,.pesca-list .trow{position:relative;display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;align-items:center;gap:0;min-height:56px;padding:6px 6px 6px 14px}\n.trow>.tcheck{grid-column:1;grid-row:1/span 2;margin-right:12px}\n.trow>.rank{grid-column:2;grid-row:1/span 2;margin-right:12px}\n.trow>.tname{grid-column:3;grid-row:1/span 2;font-size:var(--t-b);font-weight:700;line-height:1.25;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}\n.trow:has(.twhen)>.tname{grid-row:1;align-self:end;-webkit-line-clamp:1}\n.trow>.twhen{grid-column:3;grid-row:2;align-self:start;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.trow>.more{grid-column:4;grid-row:1/span 2;width:40px;height:44px;border-radius:50%;color:var(--text-muted)}\n.trow:active{background:var(--fondo-riga);filter:var(--luce)}\n.trow:has(.tcheck:checked)>.tname{color:var(--text-muted);text-decoration:line-through;text-decoration-thickness:2px}\n.trow.appena{animation:appena 1.8s ease-out}\n@keyframes appena{0%,55%{box-shadow:var(--rilievo),inset 0 0 0 2px var(--accent)}}\n.trow.sched::before{content:none}\n.trow.evento,.trow.evento.alarm{box-shadow:var(--rilievo)}\n.trow>.twhen::before{content:\"\";display:inline-block;width:8px;height:8px;margin-right:7px;border-radius:50%;background:var(--sf,var(--pieno))}\n.trow.evento>.twhen{color:var(--azzurro)}\n.trow.evento>.twhen::before{background:var(--blu-pieno)}\n.trow.evento.alarm>.twhen{color:var(--rosso-testo)}\n.trow.evento.alarm>.twhen::before{background:var(--rosso)}\n.dragghost{padding:14px 20px;border:0;border-radius:var(--r-pill);background:var(--fondo-riga);box-shadow:var(--rilievo),0 0 0 2px var(--pieno),var(--ombra-foglio);color:var(--text-primary);font-size:var(--t-m)}\n.dragghost.via{background:var(--rosso);box-shadow:var(--rilievo-rosso),var(--ombra-foglio)}\n.cestino{background:linear-gradient(to top,var(--rosso-velo),transparent);border-top-color:var(--rosso);color:var(--rosso-testo)}\n.pag,.drawer{bottom:0;padding-bottom:calc(var(--tab) + var(--cmh) + env(safe-area-inset-bottom))}\n.pag{background:var(--bg-app)}\n.pagt{min-height:0;gap:12px;padding:10px 16px 8px;border:0}\n.pagt h2{font-size:var(--t-l);font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pagt .ind{width:var(--tocco);height:var(--tocco)}\n.pagc{padding:6px 16px 22px}\n.pagc h3{margin:22px 4px 10px;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.nt{margin:8px 4px;font-size:var(--t-s);color:var(--text-muted)}\n.viste{margin:0 0 14px}\n.viste button{min-height:40px;padding:0 8px}\n.viste.rev button{flex:1 1 0;font-size:var(--t-s)!important}\n.viste.rev button:first-child{flex-grow:1.25}\n.pagc .cmr{box-shadow:none}\n.gio,.gio.riq{margin:0 0 10px;padding:0;border-radius:var(--r-riga);overflow:hidden}\n.gio .giot{min-height:54px;padding:0 18px;background:none;font-size:var(--t-b);font-weight:700}\n.giot span::first-letter{text-transform:uppercase}\n.gio .giot em{font-size:var(--t-s);font-weight:700;color:var(--text-muted);font-variant-numeric:tabular-nums}\n.gio .ore{margin:0;padding:4px 18px 12px}\n.gio>.par{margin:0;padding:2px 18px 8px}\n.gio.riq ul{padding:0 18px 14px}\n.riq li{padding-top:4px;padding-bottom:4px}\n.riq.tuttook .giot em{color:var(--accent);font-size:var(--t-l)}\n.ore .f i{color:var(--accent);font-weight:800}\n.peri{grid-template-columns:44px 1fr 44px;margin:0 0 14px}\n.peri b{font-size:var(--t-b);font-weight:800}\n.peri b::first-letter{text-transform:uppercase}\n.settv,.mesen,.numeri{padding:16px;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo)}\n.settv{margin:0 0 16px;gap:14px}\n.anello{background:radial-gradient(closest-side,var(--bg-surface) 78%,transparent 79%),conic-gradient(var(--pieno) var(--q),var(--seg-on) 0)}\n.anello b{font-weight:800}\n.settg i{border:2px dashed var(--text-muted);font-weight:700}\n.settg .pieno i{border:0;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.mesen{gap:14px;margin:0 0 16px}\n.mesen b{color:var(--accent);font-weight:800}\n.mesen span{font-weight:600;line-height:1.35;color:var(--text-secondary)}\n.cale{gap:6px;max-width:520px;margin:0 auto}\n.cale em{font-size:var(--t-xs);font-weight:700}\n.cg{min-height:50px;border:0;border-radius:14px;background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.cg b{font-weight:700}\n.cg:disabled{opacity:1;background:none;box-shadow:inset 0 0 0 1px var(--border-subtle);color:var(--text-muted)}\n.cg.pieno{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.cg.pieno small{color:var(--su-pieno)}\n.pagc>.pb{margin-top:4px}\n.cerca{margin:0 0 12px}\n.cerca .campo{border-radius:var(--r-pill);padding:0 20px}\n.storia{margin:0 0 10px;padding:13px 20px;min-height:56px}\n.storia b{font-size:var(--t-b);font-weight:700}\n.storia p{font-size:var(--t-s)}\n.titolo{border-color:var(--border-subtle)}\n.titolo .campo{font-size:var(--t-l);font-weight:800}\n.pagc img{border-radius:var(--r-pannello)}\n.lett h1{font-size:26px;font-weight:800}\n.lett h2{font-weight:800}\n.pag .lett{max-width:680px}\n.pagc.scr>textarea.commento{padding:12px 16px}\n.numeri{gap:0;margin:0 0 12px;padding:14px 6px}\n.numeri div{flex-direction:column;align-items:center;gap:3px;text-align:center}\n.numeri div+div{border-left:1px solid var(--border-strong)}\n.numeri b{font-size:1.75rem;font-weight:800}\n.numeri span{font-size:var(--t-xs);font-weight:600;color:var(--text-muted)}\n.sess{margin:0;display:grid;grid-template-columns:minmax(0,1fr);gap:10px}\n.se{padding:0 0 4px;border-radius:var(--r-riga)}\n.se .pr{min-height:54px;padding:0 8px 0 16px}\n.se .bul{padding:0 18px 10px 60px}\n.se .bul li{min-height:36px;font-size:var(--t-m)}\n.gap{border:0;border-radius:var(--r-pannello);overflow:visible}\n.parx{padding:13px 16px;font-size:var(--t-b)}\n.revh{background:none}\n.revh .giot{padding-right:4px}\n.revg .parx{min-height:46px;margin:0 12px 12px;width:calc(100% - 24px);padding:11px 14px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo)}\n.revm+.parx,.revg .ore+.parx{margin-top:8px;border-top:1.5px solid var(--border-subtle)}\n.revg .parx:focus{box-shadow:none;border-color:var(--accent)}\n.revm{padding:0 18px 8px;font-weight:600}\n.revn{margin:14px 4px}\n.revn b{color:var(--accent);font-weight:800}\n.revpiu{min-height:40px;margin-bottom:14px}\n.manc{min-height:46px;margin:0 0 8px;padding:0 18px;font-weight:600}\n.manc i{background:var(--rosso);opacity:1}\n.rc{margin:0 0 10px;padding:0 18px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.rc .rcl{min-height:56px}\n.rc .pnome{font-size:var(--t-b);font-weight:700}\n.rcv,.rcp{padding:3px 10px;border-radius:var(--r-pill);background:var(--bg-hover);font-weight:700}\n.rcd .cmr{background:var(--campo);border-color:var(--border-subtle)}\n.proc li{padding:11px 0 11px 6px}\n.proc li::marker{color:var(--accent);font-weight:800}\n.apritutto{height:38px;padding:0 16px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-s);font-weight:700}\n.scegli{min-height:40px;border-radius:var(--r-pill)}\n.scegli b,.bolla b{font-weight:800}\n.cli{margin:0 0 10px;padding:0 6px 0 18px;min-height:54px}\n.cli input{height:50px;font-size:var(--t-b);font-weight:700}\n.cli input:focus{box-shadow:none;color:var(--accent)}\n.cli .tag{height:30px;flex-basis:88px;margin:0 2px;padding:0 10px;border-radius:var(--r-pill);background:var(--bg-hover);font-size:var(--t-s);font-weight:700;text-align:center;color:var(--text-secondary)}\n.cli.nuovo{background:none;box-shadow:inset 0 0 0 2px var(--border-strong)}\n.cli.nuovo input{font-weight:600}\n.cli.nuovo .tk{width:36px;height:36px;margin:0 4px 3px 0}\n.bolla{right:max(16px,calc(50% - 324px));top:calc(10px + env(safe-area-inset-top));bottom:auto;height:44px;padding:0 18px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:.875rem;font-weight:700}\n.pagc.conbolla{padding-bottom:28px}\n.imp{min-height:58px;margin:0 0 10px;padding:6px 10px 6px 20px;font-size:var(--t-b);font-weight:700}\n.imp em{padding-right:8px}\na.imp{color:inherit;text-decoration:none}\n.svil[hidden]{display:none}\n.imp .seg{flex:0 1 auto}\n.imp .seg button{min-height:34px;font-size:var(--t-s);white-space:nowrap}\n.imp.tinta{padding:16px 20px 20px;border-radius:var(--r-foglio)}\n.imp.alte{flex-wrap:wrap;padding:14px 20px 10px;border-radius:var(--r-foglio)}\n.imp.alte em{padding:0;font-style:normal;font-variant-numeric:tabular-nums;color:var(--text-primary)}\n.alte input{--bin:linear-gradient(90deg,var(--pieno) calc(14px + (100% - 28px)*var(--v)),var(--campo) 0);flex:1 0 100%;width:100%;height:var(--tocco);margin:2px 0 0;appearance:none;-webkit-appearance:none;background:none;cursor:pointer}\n.alte input::-webkit-slider-runnable-track{height:10px;border-radius:5px;background:var(--bin)}\n.alte input::-moz-range-track{height:10px;border-radius:5px;background:var(--bin)}\n.alte input::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-9px;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno)}\n.alte input::-moz-range-thumb{width:28px;height:28px;border:0;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno)}\n.alte input:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:14px}\n.tinte{grid-template-columns:repeat(auto-fill,minmax(38px,1fr));justify-items:center;gap:14px 6px;margin-top:14px}\n.tin{width:36px;height:36px;border:0;box-shadow:inset 0 0 0 1px var(--border-strong)}\n.tin.on{box-shadow:0 0 0 3px var(--bg-surface-elevated),0 0 0 6px var(--text-primary)}\n.rota{margin:0 0 10px;border:0;border-radius:var(--r-foglio);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.pagc>.grp,.svil>.grp{margin:22px 4px 8px;padding:0;font-size:var(--t-s);font-weight:700;letter-spacing:0;color:var(--text-muted)}\n.chvt em{font-size:var(--t-xs);font-weight:600}\n.imp.chv>span{flex:0 0 96px;font-size:.875rem}\n.chv .campo{height:42px;border-radius:var(--r-pill);padding:0 16px;font-size:.875rem}\n.chv .pb{min-height:40px}\n@media(max-width:479px),(min-width:1000px) and (max-width:1099px){\n.imp.chv.lunga{flex-wrap:wrap;padding-top:12px;padding-bottom:12px}\n.imp.chv.lunga>span{flex:1 0 100%}\n}\n.tel{border-radius:var(--r-foglio)}\n.wid{--accent-scuro:var(--pieno);background:#181e2c;color:#e6e9f2}\n.undo{gap:6px;padding:7px 7px 7px 20px;border-radius:var(--r-riga);background:var(--bg-surface-elevated);box-shadow:inset 0 0 0 1px var(--border-strong),0 3px 0 var(--labbro),var(--ombra-foglio);color:var(--text-primary);font-size:.875rem;font-weight:600;bottom:calc(var(--tab) + var(--cmh) + 8px + env(safe-area-inset-bottom))}\n.undob{min-height:40px;padding:0 18px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800;text-decoration:none}\nbody:has(#drawer.open) .undo,body:has(#drawer.open) .avvisa{margin-bottom:58px}\nbody:has(.bolla) .undo{margin-bottom:0}\n@media(min-width:1000px){\nbody:has(#drawer.open) .undo,body:has(#drawer.open) .avvisa{margin-bottom:0}\n}\n.avvisa{padding:13px 22px;border-radius:var(--r-pill);background:var(--bg-surface-elevated);box-shadow:inset 0 0 0 1px var(--border-strong),0 3px 0 var(--labbro),var(--ombra-foglio);color:var(--text-primary);font-size:.875rem;font-weight:700}\n.nuova-luce{animation-name:luce-rw}\n@keyframes luce-rw{0%,45%{outline:2px solid var(--pieno);outline-offset:-2px}100%{outline:2px solid transparent;outline-offset:-2px}}\n@media(max-width:359px){\n.top,.pagt,.drawer-top{padding-left:10px;padding-right:10px}\n.daybar,.daybar:has(.vgb){gap:5px}\n.conto{margin-left:10px;margin-right:10px;gap:10px;padding:14px 12px}\n.conto .pconta{min-width:64px}\n.settv{gap:10px;padding:14px 12px}\n.imp.chv.lunga{padding-left:16px}\n.chv .campo{padding:0 10px}\n.pagc,.drawer .drawer-list{padding-left:10px;padding-right:10px}\n.pnav{left:6px;right:6px}\n.pnav button{font-size:.625rem}\n.imp{flex-wrap:wrap}\n}\n@media(min-width:760px){\n.pag .pagc,.pag .pagt,.drawer>*{max-width:680px}\n.drawer>.switches{max-width:648px}\n.pnav{max-width:560px;margin:0 auto}\n.cmp{max-width:680px;margin:0 auto}\n.pmenu .foglio{max-width:480px;margin:0 auto}\n}\n@media(min-width:1000px){\nbody{--tab:0px;--nav:0px;--cmp:66px}\nbody::after{left:var(--lato);right:auto;width:var(--gio);height:calc(var(--cmh) + 22px + max(0px,100vh - 960px))}\n.pnav,body.settimana .pnav{left:0;right:auto;top:0;bottom:0;width:var(--barl);height:auto;max-width:none;margin:0;padding:14px 8px;flex-direction:column;gap:4px;overflow-y:auto;scrollbar-width:none;border:0;border-right:1px solid var(--border-subtle);border-radius:0;background:var(--bg-app);box-shadow:none}\n.pnav button{flex:0 0 60px;flex-direction:column;gap:5px;padding:0;border-radius:16px;font-size:.6875rem;line-height:1.15;white-space:normal;color:var(--text-secondary)}\n.pnav svg{width:22px;height:22px}\n.pnav button.on{background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--accent)}\n.pnav [data-v=oggi]{display:none}\n.pnav hr{display:block;flex:0 0 1px;width:56px;margin:8px auto;border:0;background:var(--border-strong)}\n.pnav [data-v=impostazioni]{margin-top:auto}\n.daybar>.menu{display:none}\n.top{padding:16px 0 8px;background:linear-gradient(180deg,var(--bg-app) 90%,transparent)}\n.daybar,body.settimana .daybar{display:flex;flex-wrap:wrap;height:auto;gap:10px;border:0}\n.daybar>.date{flex:0 1 auto;flex-direction:row;align-items:baseline;justify-content:flex-start;gap:10px;min-height:0;padding:0 4px;background:none;cursor:pointer}\n#dateMain{font-size:var(--t-xl)}\n.daybar .rel{font-size:var(--t-m)}\n.daybar #next{order:1}\n.daybar #vgio{order:2;margin-left:auto}\n.daybar .vpc{order:3;flex:1 1 100%;margin:0}\n.vpc button{min-height:38px}\nbody.settimana .daybar .vpc{flex:0 0 440px}\n.conto{margin:4px 0 18px var(--lato);width:var(--gio)}\nmain>.conto{margin-left:0;margin-right:0}\n.vgb,.fissa .vgb{max-width:160px;cursor:pointer}\n.pag,.drawer,.drawer.sx{top:16px;bottom:16px;padding:0;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo);overflow:hidden}\n.pagt,.drawer-top{padding:18px 20px 8px}\n.pagt h2,.drawer-tit{font-size:var(--t-l)}\n.pagc,.drawer .drawer-list{padding-left:20px;padding-right:20px}\n.drawer>.switches{width:calc(100% - 40px)}\n.pag .pagc,.pag .pagt,.drawer>*,.drawer>.switches{max-width:none}\n.pag .ind{background:var(--tasto)}\n.drawer .chiudi{display:none}\n#drawer .drawer-top .plus{display:flex;align-items:center;gap:7px;width:auto;height:var(--tocco);padding:0 20px;border-radius:var(--r-pill)}\n#drawer .drawer-top .plus::after{content:\"Nuova task\";line-height:1;font-size:var(--t-m);font-weight:800}\n.seg,.viste,.drawer>.switches{background:var(--bg-fondo)}\n.bolla{top:14px;bottom:auto;right:20px}\n.drawer>.switches{bottom:auto}\n.drawer .drawer-list{padding-bottom:22px}\n.cmp{max-width:none;margin:0;bottom:max(0px,calc(100vh - 960px));padding:6px 0 16px}\n.cmp>.cmr,body .cmp>.cmr{margin-right:0}\nbody.settimana .cmp,body.edi .cmp{left:calc(50% + var(--barl)/2);margin-left:max(-310px,calc(24px - 50vw + var(--barl)/2));padding:6px 0 12px}\nbody.settimana::after,body.edi::after{content:none}\nbody.settimana .avvisa,body.edi .avvisa{left:calc(50% + var(--barl)/2)}\n.undo,.avvisa{bottom:calc(max(0px,calc(100vh - 960px)) + var(--cmh) + 6px)}\nbody.settimana .pag,body.settimana .drawer.open{border:0;border-radius:var(--r-foglio);box-shadow:var(--rilievo),0 0 0 1px var(--border-strong),var(--ombra-foglio);top:16px;bottom:16px}\nbody.settimana .drawer .chiudi{display:grid}\nbody.edi .pag.edi{left:var(--barl);background:var(--bg-app);border-radius:0;box-shadow:none}\n.drawer.sx.ed-largo{border-radius:0;background:var(--bg-app);bottom:0;box-shadow:none}\n.pmenu .foglio{left:calc(var(--lato) + 10px);right:auto;bottom:auto;top:70px;width:340px;margin:0}\n#editor{margin:auto;border-radius:var(--r-foglio)}\n#editor .chiusura-box{padding:22px 22px 20px}\n#editor .chiusura-box::before{content:none}\n.tendmenu{margin:auto;width:400px;padding:16px 14px;border-radius:var(--r-foglio)}\n.tendmenu::before{content:none}\n.chiusura-box,#pesca .chiusura-box{padding:24px 22px 20px}\n.btn:hover,.pb:hover,.chip:hover,.nav:hover,.menu:hover,.ind:hover:not(:disabled),.plus:hover,.trow:hover,.storia:hover,button.imp:hover,a.imp:hover,.grproot:hover,.cg:hover:not(:disabled),.undob:hover,.bolla:hover{filter:var(--luce);cursor:pointer}\n.pnav button:hover:not(.on),.pickrow:hover,.tendrow:hover,.pmenu button:hover,.grpfiglio:hover{background:var(--bg-hover)}\n.seg button:hover,.viste button:hover,.vpc button:hover{color:var(--text-primary)}\n.vpc button:hover:not([aria-pressed=true]){background:none}\n.tk:hover{background:var(--bg-hover)}\n}\nbody:not(.fissa) #list{--su:0;--giu:0;display:grid;grid-template-columns:minmax(0,1fr);gap:calc(6px + 4px*var(--su) - 4px*var(--giu));padding:0 16px!important}\n.pt{position:static;display:block;min-width:0;padding:0;overflow:visible;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo);color:var(--text-primary);opacity:1}\n.pt:active{filter:none}\n#list .pt>.pr{min-height:calc(44px + 12px*var(--su) - 28px*var(--giu));padding:0 8px 0 2px;border-radius:var(--r-riga)}\n#list .pt .cas{height:calc(44px + 4px*var(--su) - 28px*var(--giu))}\n#list .pt .tk{height:calc(42px - 26px*var(--giu))}\n#list .pt .tk svg{width:calc(20px - 5px*var(--giu));height:calc(20px - 5px*var(--giu))}\n.pt .cas{flex:0 0 52px}\n.pt .pnome{font-size:calc(var(--t-b) - 4px*var(--giu,0));font-weight:700}\n.pt .ptime{font-size:calc(var(--t-s) - 1px*var(--giu,0));font-weight:700}\n.pt .tk{color:var(--text-secondary)}\n.pt .cas i{width:clamp(14px,35px - 24px*var(--giu,0),30px);height:clamp(14px,35px - 24px*var(--giu,0),30px);border:2px dashed var(--text-muted);border-radius:50%;font-size:0}\n.pt .cas[aria-checked=true] i{border:0;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno)}\n.pt .cas[aria-checked=true] i::after,.scas.si::after,.rvoci .si .rv i::after{content:\"\";position:absolute;left:50%;top:50%;width:13px;height:7px;margin:-6px 0 0 -7.5px;border:solid var(--su-pieno);border-width:0 0 3px 3px;transform:rotate(-45deg)}\n.pt .cas i::after{scale:calc(1 - .4*var(--giu,0))}\n.pt .cas i,.rvoci .rv i{position:relative}\n.scas,.rvoci .rv i{font-size:0}\n.pt .cas:active i{transform:scale(.92)}\n.pt .cas[aria-disabled=true] i,.pt .cas:disabled i{opacity:.55}\n.pt.fatto .pnome{font-weight:700;color:var(--text-muted);text-decoration:line-through;text-decoration-thickness:2px}\n.pt.fatto .ptime{color:var(--text-muted)}\n.pt.ora-qui,.pt.ora-qui.k0{box-shadow:var(--rilievo),inset 0 0 0 2px var(--accent)}\n.pt.ora-qui .pnome{font-weight:800}\n.pt.posa{box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--pieno)}\n.pt.posa-qui{box-shadow:var(--rilievo),inset 0 0 0 3px var(--pieno);background:var(--bg-hover);filter:none}\n.pt .bul{margin:0;padding:0 12px 8px 54px}\n#list .pt .bul{padding-bottom:calc(8px + 4px*var(--su) - 7px*var(--giu))}\n.pt .bul li{align-items:baseline;align-content:center;padding:calc(2px + 2px*var(--su,0) - 2px*var(--giu,0)) 0;min-height:calc(27px + 3px*var(--su,0) - 13px*var(--giu,0));line-height:calc(1.3 - .1*var(--giu,0));box-sizing:border-box;font-size:calc(var(--t-m) - 3.5px*var(--giu,0));font-weight:500;color:var(--text-primary)}\n.pt .bul li::before{content:\"\";flex:0 0 5px;width:5px;height:5px;border-radius:50%;background:var(--text-muted);transform:translateY(-3px)}\n.pt .bul li.str::before,.pt .bul li.tt::before{content:none}\n.pt .bul li.str{align-items:center;min-height:0;padding:2px 8px 6px 0}\n.pt .bul.spenta li{color:var(--text-muted)}\n.pt .bul li.barrata .x{text-decoration-thickness:1.5px}\n.pt .bul+.revi,.pt>.revi{padding:0 16px 12px 54px}\n.pt .rap{margin:0 14px 14px;padding:10px 14px;border:0;border-radius:var(--r-campo);background:var(--campo);font-size:.875rem;line-height:1.45;color:var(--text-secondary)}\n.pt.chiusa .pr .ptime::before{content:attr(data-n);display:inline-grid;place-items:center;min-width:20px;height:20px;margin-right:7px;padding:0 5px;box-sizing:border-box;border-radius:var(--r-pill);background:var(--bg-hover);font-size:11.5px;font-weight:800;color:var(--text-primary)}\n.str span{height:5px;background:var(--campo);box-shadow:inset 0 0 0 1px var(--border-subtle)}\n.str i{background:var(--sf,var(--pieno));opacity:1}\n.str u{top:-3px;height:11px;border-radius:1px}\n.avviso{margin:0;padding:10px 18px;border:0;border-radius:var(--r-pill);background:var(--bg-surface);font-size:.875rem;font-weight:600}\n.redlines{margin:18px 16px 14px;padding:16px 18px;border:0;border-radius:var(--r-pannello);background:var(--rosso-velo);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--rosso) 55%,transparent)}\n.red-tit{margin:0 0 12px;font-size:var(--t-b);font-weight:800;letter-spacing:0;text-transform:none;color:var(--rosso-testo)}\n:root[data-theme=\"light\"] .red-tit{color:color-mix(in srgb,var(--rosso-testo) 84%,#000)}\n.red-list{gap:10px 14px}\n.red-list li{font-size:.875rem;font-weight:600;line-height:1.3}\n.red-list li::before{font-weight:800}\n.redlines .rmat{top:6px;right:8px;width:44px;height:44px;color:var(--text-secondary)}\n.redlines.mod .red-list li{min-height:46px}\n.redlines.mod .red-list .en{font-size:var(--t-b)}\n.fondo{gap:10px;margin:0 16px 16px}\n.apritutto{display:block;margin:10px 16px 12px auto;color:var(--text-primary)}\n.apritutto[hidden],.fissa .apritutto{display:none}\n.fondo .apritutto,.mat{height:var(--tocco)}\n.mat{position:relative;flex:0 0 auto;width:var(--tocco);display:grid;place-items:center;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-primary)}\n.mat[hidden]{display:none}\n.mat svg{width:18px;height:18px}\n.mat.si{width:auto;padding:0 28px;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-size:var(--t-m);font-weight:800}\n.fondo.si{position:sticky;bottom:calc(var(--tab) + var(--cmh) + env(safe-area-inset-bottom));z-index:15;margin:12px 0 0;padding:14px 16px 11px;background:linear-gradient(0deg,var(--bg-app) 62%,transparent);box-shadow:0 14px 0 var(--bg-app);pointer-events:none}\n.fondo.si>*{pointer-events:auto}\nbody.tasti .fondo.si{position:static;box-shadow:none}\n.vale{display:flex;gap:2px;margin:0;padding:4px;border-radius:var(--r-pill);background:var(--seg)}\n.vale button{flex:1 1 auto;min-height:38px;padding:0 8px;border:0;border-radius:var(--r-pill);font-size:var(--t-s);font-weight:700;color:var(--text-secondary);white-space:nowrap}\n.vale .on{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno);font-weight:800}\n.volte{display:flex;align-items:center;gap:6px;margin:8px 4px 0;font-size:.875rem;font-weight:600}\n.volte span{margin-left:auto;color:var(--text-secondary)}\n.volte .tk,.esdur .tk{width:40px;height:40px;border:0;border-radius:50%;background:var(--tondo);box-shadow:var(--rilievo-tondo);color:var(--text-primary)}\n.edl .edv{position:sticky;top:var(--sopra,44px);z-index:11;padding:4px 0 6px;border:0;background:var(--bg-app)}\n.edl .edp{padding:6px 8px 8px 18px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.edl .edp.nuovo{background:none;box-shadow:inset 0 0 0 2px var(--border-strong)}\n.edl .edn{margin:-4px 0 6px;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.eb{position:relative}\n.eh{display:flex;align-items:center;gap:6px;min-height:48px}\n.er{position:relative;display:flex;align-items:center;gap:4px;min-height:44px}\n.elis>.er{border-top:1px solid var(--border-subtle)}\n.man{flex:0 0 30px;height:44px;margin-left:-8px;font-size:18px;line-height:1;color:var(--text-muted);touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}\nspan.man{cursor:default}\n.en{flex:1;min-width:0;height:42px;padding:0;border:0;border-bottom:2px solid transparent;background:none;color:var(--text-primary);font:inherit;font-size:var(--t-m);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\nspan.en{line-height:42px;color:var(--text-muted)}\n.en:focus{outline:none;border-bottom-color:var(--accent)}\n.eh .en{font-size:var(--t-b);font-weight:800}\n.en::placeholder{color:var(--text-muted);opacity:1;font-weight:600}\n.eo{position:relative;flex:0 0 54px;height:38px;border:1.5px solid var(--border-subtle);border-radius:12px;background:var(--campo);color:var(--ora);text-align:center;line-height:35px}\n.eo b{font-size:var(--t-s);font-weight:700;font-variant-numeric:tabular-nums}\n.eo input{position:absolute;inset:-3px 0;width:100%;height:calc(100% + 6px);opacity:0;padding:0;border:0}\n.eo:focus-within{border-color:var(--accent)}\n.eh .tk,.er .tk{flex:0 0 38px;width:38px;height:42px;font-size:18px;color:var(--text-muted)}\n.tk.acceso{color:var(--accent)}\n.nuovo .eh .tk,.agg .tk{color:var(--accent)}\n.rk{flex:0 0 38px;height:42px;display:grid;place-items:center}\n.app .en{color:var(--text-secondary)}\n.er.tira{z-index:5;padding-right:8px;border-radius:var(--r-pill);background:var(--bg-hover);box-shadow:var(--rilievo),0 0 0 2px var(--pieno),var(--ombra-foglio);border-color:transparent}\n.quii{height:0;position:relative;z-index:6}\n.quii::before{content:\"\";position:absolute;left:0;right:0;top:-2px;height:4px;border-radius:2px;background:var(--sf,var(--pieno))}\n.er .sm{padding-right:8px}\n.er:has(>.sm+.rk){display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;padding:4px 0 6px}\n.er:has(>.sm+.rk)>:is(.man,.rk,.tk){grid-row:1/span 2}\n.er:has(>.sm+.rk)>.en{grid-column:2;height:32px}\n.er:has(>.sm+.rk)>.sm{grid-column:2;grid-row:2;max-width:100%;padding:0}\n.corti .elis{display:none}\n.edl .dsc,.edl .srb{margin-right:8px}\n#stbv{position:fixed;inset:0;z-index:50;background:var(--velo)}\n.stb{position:absolute;left:10px;right:10px;max-width:480px;margin:0 auto;display:flex;flex-direction:column;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo),var(--ombra-foglio);overflow:hidden}\n.stb::before{content:\"\";flex:none;width:40px;height:4px;margin:8px auto 0;border-radius:2px;background:var(--border-strong)}\n.sth{flex:none;display:flex;align-items:center;gap:8px;min-height:60px;padding:4px 12px 8px 18px}\n.sth h2{flex:1;min-width:0;margin:0;font-size:var(--t-l);font-weight:800;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.sth small{display:block;margin-top:2px;font-size:var(--t-s);line-height:1.2;font-weight:600;color:var(--text-muted)}\n.sth .tks{display:flex;align-items:center;gap:8px}\n.sth .pb{min-height:40px;padding:0 14px;font-size:var(--t-s)}\n.sth .pb.si{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n.sth .chiu{width:40px;height:40px;font-size:22px;background:var(--tondo);box-shadow:var(--rilievo-tondo);color:var(--text-primary)}\n.sth:has(.pb+.pb){flex-wrap:wrap;padding-bottom:12px}\n.sth:has(.pb+.pb) h2{flex:1 1 60%}\n.sth:has(.pb+.pb) .tks{display:contents}\n.sth:has(.pb+.pb) .pb{order:2;flex:1 1 40%;min-height:42px}\n.sth:has(.pb+.pb) .chiu{order:1}\n.stc{overflow-y:auto;overscroll-behavior:contain;padding:2px 14px 16px;scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}\n.stv{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;padding-bottom:3px}\n.sr{display:flex;align-items:center;gap:10px;min-height:54px;padding:0 14px 0 12px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.scas{position:relative;flex:0 0 30px;width:30px;height:30px;display:grid;place-items:center;padding:0}\nbutton.scas::before{content:\"\";position:absolute;inset:-8px}\nspan.scas:not(.si){opacity:.55}\n.sn{flex:1;min-width:0;padding:9px 0;text-align:left;font-size:var(--t-b);font-weight:700;line-height:1.25;color:var(--text-primary);overflow-wrap:break-word}\n.sm{flex:none;max-width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.sr.fatta .sn{color:var(--text-muted);text-decoration:line-through;text-decoration-thickness:2px}\n.sr.salt .sn,.sr.salt .sm{color:var(--rosso-testo)}\n.sr.salt .sn{text-decoration:line-through}\ninput.sn{height:44px;border:0;background:none;font-family:inherit;outline:none}\n.sr:has(+.srb){border-radius:var(--r-riga) var(--r-riga) 0 0;background:var(--bg-surface-elevated);box-shadow:inset 0 1px 0 var(--filo)}\n.stv .sr+.srb{margin-top:-9px;padding:2px 14px 14px;border-radius:0 0 var(--r-riga) var(--r-riga);background:var(--bg-surface-elevated);box-shadow:0 3px 0 var(--labbro)}\n.sr.nuova{background:none;box-shadow:inset 0 0 0 2px var(--border-strong);padding-left:18px}\n.sr.nuova:focus-within{box-shadow:inset 0 0 0 2px var(--accent)}\n.sr.nuova input.sn::placeholder{color:var(--text-muted);opacity:1;font-weight:600}\n.sr.nuova .tk{margin-right:-8px;color:var(--accent)}\n.stc .rap{margin:14px 0 0}\ntextarea.rap,textarea.estx{display:block;width:100%;box-sizing:border-box;field-sizing:content;min-height:46px;max-height:26vh;resize:none;font:inherit;font-size:var(--t-b);line-height:1.4;padding:11px 16px}\ntextarea.rap::placeholder,textarea.estx::placeholder{color:var(--text-muted);opacity:1}\n.srb{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;padding:4px 0 12px}\n.srd{display:grid;grid-template-columns:62px minmax(0,1fr) minmax(0,1.2fr);gap:8px}\n.srd.due{display:flex;flex-wrap:wrap;align-items:center;gap:8px}\n.srd .sp{flex:1}\n.srd .sp:has(+.tk){flex:0 0 100%;height:0;margin-top:-8px}\n.srd .tk+.pb{margin-left:auto}\n.srd select,.srd input{height:42px;min-width:0;font:inherit;font-size:.875rem;font-weight:600;padding:0 10px}\n.srd input{flex:0 1 104px;width:104px;text-align:center;font-size:var(--t-m)}\n.srd input::-webkit-calendar-picker-indicator{display:none}\n.srd .tk{width:40px;height:40px;font-size:17px;color:var(--text-secondary)}\n.srd .tk:disabled{opacity:.3}\n.srd .pb{min-height:40px}\n.srb textarea.estx{margin:0;font-size:var(--t-m)}\n.stb .vale{margin-bottom:10px}\n.stb .eb{padding:4px 6px 6px 16px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.dscb{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0 4px;font-size:.875rem;font-weight:700;color:var(--text-secondary);text-align:left}\n.dscb::after{content:\"\";width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}\n.dscb[aria-expanded=true]::after{transform:translateY(1px) rotate(225deg)}\n.dsct{margin:0 0 12px;padding:12px 16px;border-radius:var(--r-campo);background:var(--campo);font-size:var(--t-m);line-height:1.5;color:var(--text-secondary);white-space:pre-line;overflow-wrap:break-word}\n.dsc .estx{margin-bottom:10px}\n.rtit>b{font-size:var(--t-m);font-weight:700;color:var(--ora)}\n.esdue{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:18px 0 16px}\n.esb{height:auto;min-height:var(--tocco);padding:0 18px}\n.esdur{display:flex;align-items:center;gap:2px;margin-left:auto}\n.esdur b{min-width:62px;text-align:center;font-size:var(--t-m);font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}\n.esdur .tk{font-size:20px}\n.chiusura-box textarea.estx{margin:0}\n.rvoci .salt .rv i{border-color:var(--rosso)}\n.rie .chip{min-width:46px}\n.rie-n{min-height:44px;font-weight:600}\n.rie-n small{font-weight:500}\n.altg .chip{min-height:52px;border-radius:18px}\n.gri{margin:0;padding:12px 12px 14px;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo)}\n.gr{display:grid;grid-template-columns:50px repeat(4,minmax(0,1fr));gap:7px;width:100%;align-items:stretch;padding:4px 0;text-align:center}\n.gr .gg{align-self:center;text-align:left;font-size:.875rem;font-weight:600;color:var(--text-muted)}\n.gg b{display:block;font-size:var(--t-m);font-weight:800;color:var(--text-primary);text-transform:capitalize}\n.gq{display:grid;place-items:center;align-content:center;gap:2px;box-sizing:border-box;min-width:0;min-height:46px;border-radius:var(--r-campo);background:var(--fondo-riga);box-shadow:var(--rilievo);font-size:var(--t-b);font-weight:800;color:var(--text-muted)}\n.gri{--gqf:#1d1a10}\n:root[data-theme=\"light\"] .gri{--gqf:#fff}\n.gq.p1,.gq.p2{color:var(--text-primary)}\n.gq.p1{background:color-mix(in srgb,var(--pieno) 26%,var(--gqf))}\n.gq.p2{background:color-mix(in srgb,var(--pieno) 48%,var(--gqf))}\n.gq.p3{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.gq.manca{background:none;box-shadow:none}\n.gq:has(small){padding:5px 0}\n.gq small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:100%;box-sizing:border-box;padding:0 4px;font-size:11.5px;font-weight:600;line-height:1.2;color:inherit;overflow-wrap:anywhere}\n.gq:not(.p1):not(.p2):not(.p3) small{color:var(--text-primary)}\n.gq small b{font-weight:800;font-variant-numeric:tabular-nums}\n.gq:not(.p1):not(.p2):not(.p3) small b{color:var(--azzurro)}\n.gq small.gh{display:block;padding:0;font-size:min(10.5px,2.6vw);white-space:nowrap;letter-spacing:-.02em;overflow:visible;opacity:.8}\n.gr.fitta .gq small.gh{padding:0;font-size:min(10px,2.4vw)}\n.gr.oggi .gg,.gr.oggi .gg b{color:var(--accent)}\n.gr.passato .gg b{color:var(--text-muted)}\n.gr.on .gg b{text-decoration:underline;text-underline-offset:4px}\n.se .pnome{font-weight:700}\n.gap{margin:8px 0 14px;padding:0}\n.gap .se .bul{padding-left:58px}\n.vgr{display:flex;padding:0 0 10px}\n.vgr .vgb{margin-left:auto}\n.pagc .csett{margin:14px 0}\n.cambi{display:grid;gap:9px;margin:0 0 18px}\n.cambi h3{margin:6px 4px 0;padding:0;border:0}\n.camb{display:flex;align-items:center;gap:8px;min-height:56px;padding:4px 8px 4px 18px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.camb p{flex:1;min-width:0;margin:0;padding:6px 0;line-height:1.3;overflow-wrap:anywhere}\n.camb b{display:block;font-size:var(--t-b);font-weight:700}\n.camb span{display:block;margin-top:1px;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.camb.via b{color:var(--text-muted);text-decoration:line-through;text-decoration-thickness:2px}\n.camb .tk{flex:0 0 40px;width:40px;height:44px;font-size:19px;color:var(--text-muted)}\nbody.fissa #list.cal{margin:14px 16px 0 6px}\n.hora{border-color:var(--border-subtle)}\n.hora span{font-size:11px;font-weight:600;background:var(--bg-app)}\n.blk:not(.pt){border-left:0;border-radius:18px;background:linear-gradient(90deg,var(--kd) 5px,transparent 5px),linear-gradient(180deg,color-mix(in srgb,var(--kb) 93%,#fff),var(--kb));box-shadow:inset 0 1px 0 var(--filo),inset 0 -3px 0 color-mix(in srgb,var(--kb) 72%,#000)}\n:root[data-theme=\"light\"] .blk:not(.pt):not(.ora-qui){box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--kd) 26%,transparent),inset 0 -3px 0 color-mix(in srgb,var(--kb) 88%,#24324e)}\n.blk.corta:not(.pt){border-radius:12px}\n.blk:not(.pt) .row{height:34px;padding-left:15px;padding-right:12px}\n.blk.corta:not(.pt) .row{height:100%}\n.blk.corta:not(.pt) .bi{flex-shrink:99999}\n.blk.mini:not(.pt){border-radius:8px}\n.blk.mini:not(.pt) .ttl{font-size:12px;line-height:1.2}\n.blk.mini:not(.pt) :is(.bi,.bt){font-size:11px}\n.blk.mini:not(.pt) .bn{min-width:15px;height:15px;font-size:10.5px;line-height:15px}\n.blk.bassa:not(.pt){border-radius:14px}\n.blk.bassa:not(.pt) .row{height:24px}\n.blk.bassa:not(.pt) .bcorpo{padding-bottom:2px;-webkit-mask-image:none;mask-image:none}\n.blk.bassa:not(.pt) .cx{padding-block:0}\n.blk.bassa .cx+.cx{display:none}\n.blk:not(.pt) .ttl{font-size:.875rem;font-weight:800}\n.blk:not(.pt) .bt{font-size:11.5px;font-weight:600;opacity:.85}\n.blk:not(.pt) .bcorpo{padding:0 12px 6px 15px}\n.blk:not(.pt) .bn{min-width:20px;height:20px;border-radius:10px;font-size:11.5px;line-height:20px}\n.blk:not(.pt) .cx{padding:3px 10px;border-left:0;border-radius:9px;font-weight:600;background:linear-gradient(90deg,var(--blu) 4px,var(--cx) 4px)}\n.blk:not(.pt) .cx.alarm{background:linear-gradient(90deg,var(--danger) 4px,var(--cx) 4px)}\n.bnota.corta{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--righe);overflow:hidden}\n.blk.ora-qui:not(.pt){box-shadow:inset 0 0 0 2px var(--accent),inset 0 -3px 0 color-mix(in srgb,var(--kb) 72%,#000)}\n.blk.posa:not(.pt){box-shadow:0 0 0 2px var(--pieno)}\n.blk.posa-qui:not(.pt){box-shadow:0 0 0 4px var(--pieno)}\n.gri .posa-qui{box-shadow:var(--rilievo),inset 0 0 0 3px var(--pieno)!important;filter:var(--luce)}.gri .presa{opacity:.4}\n.gri li[data-tr]{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}body.porta{cursor:grabbing;-webkit-user-select:none;user-select:none}\n.fissa .blk:not(.pt) .row{background:linear-gradient(90deg,var(--kd) 5px,transparent 5px),var(--fb)}\n.fissa .blk.done:not(.pt){background:linear-gradient(90deg,var(--kd) 5px,transparent 5px),var(--fb)}\n.fissa .blk:not(.pt)::after{content:\"\";position:absolute;inset:0;z-index:5;border-radius:inherit;box-shadow:inherit;pointer-events:none}\n.lineal{height:22px;padding:0 11px;border:1.5px solid var(--kd);background:var(--bg-app);font-size:11.5px;line-height:1}\n#sessione .seshead{align-items:flex-start}\n#sessione .sesfatto{min-height:40px;padding:0 16px;font-size:var(--t-s);font-weight:700}\n#sessione .sesfatto.sel{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n#sessione .sestasks{margin:6px 0 10px;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n#sessione .seslista{display:grid;gap:9px;margin:0 -4px;padding:0 4px 4px;border:0}\n#sessione .seslista .ev{border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo);overflow:hidden}\n#sessione .seslista .ev .row{min-height:52px;padding:0 8px 0 18px;gap:9px}\n#sessione .seslista .ev .ttl{font-size:var(--t-m);font-weight:700}\n#sessione .seslista .ev:has(.tcli,.time) .row{flex-wrap:wrap;gap:1px 8px;padding-top:8px;padding-bottom:9px}\n#sessione .seslista .tsep{display:none}\n#sessione .seslista .ev .tcli{flex:1 1 0;max-width:none;font-size:var(--t-s);font-weight:600}\n#sessione .seslista .ev:has(.tcli,.time) .ttl{flex:1 0 100%;white-space:normal;overflow-wrap:anywhere;line-height:1.25}\n#sessione .evs{margin-left:0;padding-left:4px}\n#sessione .evs::before{content:none}\n#sessione .seslista .more{min-width:40px;min-height:44px}\n#sessione .seslista .desc{padding:0 18px 14px}\n#sessione .sesaz .btn{min-height:var(--tocco);background:var(--fondo-tasto);font-size:var(--t-m);font-weight:700}\n#sessione .sesinfo{padding:12px 16px;border-radius:var(--r-campo);background:var(--campo);font-size:.875rem;line-height:1.5}\n.sesnota-lab{font-size:var(--t-s);font-weight:700}\n.sesnota-edit{min-height:40px;padding:0 16px;border:0;background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-s);font-weight:700;color:var(--text-primary)}\n.sesnota-testo{font-size:.875rem;line-height:1.5;color:var(--text-secondary)}\n.sesnota-testo.vuota{opacity:1;font-style:normal;color:var(--text-muted)}\n#sessione .chiusura-btn .btn-ok{background:var(--sf,var(--pieno))}\n@media(max-width:399px){\n.pt .cas{flex-basis:46px}\n.pt .pnome{font-size:calc(var(--t-m) - 3px*var(--giu,0))}\n.pt .bul{padding-left:48px}\n.pt .tk{width:32px}\n.gri{padding:12px 9px 14px}\n.gr{gap:5px;grid-template-columns:42px repeat(4,minmax(0,1fr))}\n}\n@media(max-width:379px){\n.pt.chiusa .pr .ptime::before{content:none}\n.eh{flex-wrap:wrap;gap:0 6px;padding-bottom:6px}\n.eh .en{flex:1 1 calc(100% - 44px)}\n.eh .eo{order:1}\n}\n@media(max-width:359px){\nbody:not(.fissa) #list{padding:0 10px!important}\n.redlines,.fondo{margin-left:10px;margin-right:10px}\n.fondo.si{margin:12px 0 0}\n.pt .cas{flex-basis:42px}\n.pt .cas i{width:clamp(14px,35px - 24px*var(--giu,0),27px);height:clamp(14px,35px - 24px*var(--giu,0),27px)}\n.pt .bul{padding-left:44px}\n.red-list{grid-template-columns:minmax(0,1fr)}\n.edl .edp{padding-left:14px}\n.eo{flex-basis:48px}\n.vale button{font-size:var(--t-xs);padding:0 4px}\n#tOrari:not([hidden]){flex-wrap:wrap;gap:0;padding-bottom:8px}\n#tOrari .commento-lab,.oraz{flex:1 0 100%}\n#tOrari .oraz .campo{flex:1 1 0}\n.anello{flex-basis:62px;height:62px}\n.anello b{font-size:18px}\n.settg{gap:2px}\n.settg i{width:26px;height:26px;font-size:12px}\n.blk:not(.pt) .row{gap:3px;padding-left:12px;padding-right:9px}\n.blk:not(.pt) .bpiu{width:20px}\n.pt .pnome{white-space:normal;overflow-wrap:anywhere}\n.sth .pb{padding:0 11px}\n.sth{padding-left:14px;gap:6px}\n.sth .tks{gap:6px}\n.srd{grid-template-columns:52px minmax(0,1fr) minmax(0,1fr)}\n.srd input{flex-basis:88px}\n}\n@media(min-width:1000px){\nbody:not(.fissa) #list{padding:0!important}\n.redlines,.fondo{margin-left:0;margin-right:0}\n.fondo.si{padding-left:0;padding-right:0}\nbody.fissa #list.cal{margin-left:-4px;margin-right:0}\n#stbv{backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}\n.stb{max-width:520px}\n.stb::before{content:none}\n.sth{min-height:72px;padding:14px 16px 10px 22px}\n.stc{padding:2px 20px 20px}\n.pt>.pr:hover{background:none;filter:none}\n.pt:has(>.pr:hover),.sr:not(.nuova):hover,.gr:not(.gt):hover .gq,.camb:hover,.mat:hover,.apritutto:hover{filter:var(--luce)}\n.pr:hover{background:none}\n.gri{padding:0;background:none;box-shadow:none}\n}\n.viste.due{display:flex}\n.gri .gr{grid-template-columns:46px var(--col)}\n.gri.conrip .gr{grid-template-columns:46px var(--col) 30px}\n.gr.fitta{gap:4px}\n.gq{min-height:52px;padding:5px 0}\n.gr.fitta .gq small{padding:0 2px;font-size:10.5px}\n.gq .gn{font-size:11px;font-weight:700;line-height:1.15;color:var(--text-muted)}\n.gq:is(.p1,.p2) .gn{color:var(--text-secondary)}\n.gq.p3 .gn{color:var(--su-pieno)}\n.gq .gc{line-height:1.15}\n.gq.gimp{background:var(--blu-velo);box-shadow:inset 0 0 0 1.5px var(--blu-pieno),0 3px 0 var(--blu-labbro)}\n.gq.gimp:not(.p1) small{color:var(--text-primary)}\n.gq.gimp:not(.p1) .gn{color:var(--azzurro)}\n.gq.gimp .gi{font-weight:700}\n.se.blocco{background:var(--blu-velo);box-shadow:inset 0 0 0 1.5px var(--blu-pieno),0 3px 0 var(--blu-labbro)}\n.gev.nuo b{color:var(--accent)}\n.bul li.tt .canc{flex:0 0 38px;width:38px;height:36px;margin:-4px -6px -4px 2px;font-size:18px;color:var(--text-muted)}\n.se .dpool{min-height:34px;padding:0 12px;font-size:var(--t-xs)}\n.rip{justify-self:end;align-self:center;display:grid;place-items:center;width:28px;height:44px;font-size:16px;line-height:1;color:var(--text-muted);cursor:pointer}\n.rip:hover{color:var(--accent)}\n.spb{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;margin:8px 0 12px;padding:12px 16px;border-radius:var(--r-pannello);background:var(--rosso-velo);font-size:.875rem;font-weight:600}\n.spb span{flex:1 1 180px}\n.copb{list-style:none;margin:2px 0 10px;padding:0;max-height:32vh;overflow:auto;font-size:.875rem;line-height:1.5}\n.cgio{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:0 18px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo);font-size:var(--t-m);text-align:left;color:var(--text-primary)}\n.cgio b{flex:1;font-weight:700}\n.cgio b::first-letter{text-transform:uppercase}\n.cgio span{font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.cgio i{font-style:normal;width:16px;text-align:center;color:var(--accent)}\n.sbt{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}\n.sbt .pb{margin-bottom:8px}\n.cli.fermo .sm{margin:0 10px 0 6px}\n.cli.fermo .nomes{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-muted)}\n.abc{flex:none!important;display:flex;margin-right:-6px}\n.abc button{width:34px;min-height:40px;display:grid;place-items:center;border:0;background:none;cursor:pointer}\n.tcl li .abc i{flex:none;font-style:normal;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.tcl li .abc .rank{flex:none;display:grid;place-items:center}\n.tclh{margin:8px 0 0}\n.tclh b{color:var(--text-secondary)}\n.tclr{padding:6px 0}\n.rcpt{min-height:38px;margin:2px 0 4px;font-size:var(--t-s)}\n.rank{position:relative;cursor:pointer}\n.rank::after{content:\"\";position:absolute;inset:-11px -8px}\n.abc .rank::after,.abcd .rank::after{content:none}\n.abcd{position:fixed;margin:0;padding:6px;border:0;border-radius:var(--r-pill);background:var(--bg-surface-elevated);color:var(--text-primary);box-shadow:var(--rilievo),var(--ombra-foglio)}\n.abcd[open]{display:flex;gap:4px}\n.abcd::backdrop{background:transparent}\n.abcd button{width:46px;height:44px;display:grid;place-items:center;border-radius:var(--r-pill);font-size:18px;color:var(--text-primary)}\n.abcd .on{background:var(--bg-hover);box-shadow:inset 0 0 0 2px var(--pieno)}\n.abcd .rank{width:28px;height:28px;font-size:14px;display:grid;place-items:center}\n.drawer>.switches button.switch{display:block;min-width:0;padding:0 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.drawer>.switches .switch.on,.pbolle .on{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.solo-ic{display:flex}\n.solo-ic svg{width:19px;height:19px}\n.pbolle{display:flex;gap:2px;width:fit-content;max-width:100%;box-sizing:border-box;margin:12px 0 0 auto;padding:4px;border-radius:var(--r-pill);background:var(--seg)}\n.pbolle .switch{display:block;text-align:center;flex:0 1 auto;min-width:0;min-height:38px;padding:0 13px;border:0;border-radius:var(--r-pill);background:none;font-size:.875rem;font-weight:700;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pbolle .switch.on{background:var(--sf,var(--pieno));color:var(--su-pieno)}\n.sale{animation:sale .18s cubic-bezier(.2,.7,.3,1)}\n@media(prefers-reduced-motion:reduce){\n.sale{animation:none}\n}\n.sale .tendrow b{margin-left:auto;color:var(--accent);font-size:var(--t-s)}\n.sale .tendrow.on{background:var(--bg-hover);color:var(--accent);font-weight:800}\n.sale .tendrow.gen{color:var(--text-muted)}\n.percli .clin{display:flex;align-items:center;justify-content:space-between}\n.percli .clin b{min-width:0}\n.percli .clin .tk{width:40px;height:40px;margin:-8px 0}\n.lunga ul{max-height:min(60vh,420px);overflow-y:auto}\n.lunga .tendrow span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.lunga .tendrow[data-v=nuova]{color:var(--accent)}\n.viste.quattro{display:flex}\n.viste.quattro button{flex:1 1 auto;padding:0 6px}\n.pagc .stc{display:block;width:100%;box-sizing:border-box;margin:0 0 9px;padding:10px 18px;overflow:visible;border-radius:var(--r-pannello);background:var(--fondo-riga);box-shadow:var(--rilievo);text-align:left;color:var(--text-primary)}\n.pagc .stc small{font-size:var(--t-xs);font-weight:700;color:var(--text-muted)}\n.pagc .stc p{margin:2px 0 0;font-size:var(--t-m);line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere}\n.pagc .stc.ros small{color:var(--rosso-testo)}\n.stgr{display:flex;align-items:center}\n.stgn{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;min-height:40px;padding:9px 0;text-align:left;font-size:var(--t-m);font-weight:600;color:var(--text-primary)}\n.stgn small{font-size:var(--t-xs);color:var(--accent);font-weight:700}\n.stgn span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.stgr .tk{color:var(--text-muted)}\n.stgp{min-height:40px;font-size:var(--t-s);font-weight:700;color:var(--text-secondary);text-align:left}\n.gio .stg{padding:0 18px 6px}\n.riq .stgr .tk{margin-right:-10px}\n.parr{display:flex;align-items:flex-start}\n.parr>:first-child{flex:1;min-width:0}\n.parr .stgp{flex:none;min-height:44px;padding:0 14px;white-space:nowrap}\n.psl{max-height:min(56vh,520px);overflow-y:auto;margin:4px 0 0}\n.psr{display:grid;grid-template-columns:62px 1fr;gap:8px;align-items:start;padding:8px 0;border-top:1px solid var(--border-subtle)}\n.psr>b{padding-top:11px;font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.psc{display:flex;gap:6px;padding-bottom:3px}\n.psc .chip{flex:1 1 0;min-width:0;min-height:38px;padding:0 4px;font-size:var(--t-xs);justify-content:center;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.psc .sel{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n#tGiorno[hidden]{display:none!important}\n#tCampiGiorno{display:block}\n#tCampiGiorno[hidden]{display:none}\n#tCampiGiorno>.commento-lab{padding:10px 0 2px;border:0}\n.edsess .psl{max-height:none;margin:0}\n.edsess .psr{grid-template-columns:54px 1fr;gap:6px;padding:5px 0}\n.giam{margin-top:10px}\n#list .pnome,#list .x{touch-action:manipulation}\n.rinomina{width:100%;min-width:120px;box-sizing:border-box;margin:-4px 0;padding:3px 10px;border:1.5px solid var(--accent);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font:inherit;outline:none}\n.pn:has(.rinomina) .pnome,li:has(>.x>.rinomina)>.x{flex:1}\n#drawer>.switches{position:absolute;right:16px;bottom:calc(var(--tab) + var(--cmh) + 14px + env(safe-area-inset-bottom));z-index:3;width:auto;max-width:calc(100% - 32px);margin:0;background:var(--barra);box-shadow:var(--rilievo),0 8px 22px rgba(0,0,0,.28)}\n#drawer>.switches .switch{flex:0 1 auto;padding:0 14px}\n#drawer .drawer-list{padding-bottom:78px}\n.tendmenu.sale{position:fixed;margin:0;width:max-content;min-width:170px;max-width:min(78vw,300px);max-height:min(60dvh,440px);padding:6px;border-radius:var(--r-pannello)}\n.tendmenu.sale::before{display:none}\n.tendmenu.sale::backdrop{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none}\n.tendmenu.sale .tendrow{min-height:48px;padding:0 14px}\n@media(min-width:1000px){\n#drawer>.switches{right:20px;bottom:18px;max-width:calc(100% - 40px)}\n#drawer .drawer-list{padding-bottom:84px}\n}\n.gq .gc{font-size:10px;font-weight:700}\n.gr.on .gq .gc{display:none}\n.se .pr{padding-left:18px}\n@media(max-width:999px){\n.gri .gq{min-height:76px}\n.gq .gn,.gq small{-webkit-line-clamp:3}\n}\n.pstog{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;border-top:1px solid var(--border-subtle);font-size:var(--t-s);font-weight:700;color:var(--text-secondary);text-align:left}\n.pstog em{font-style:normal;color:var(--accent)}\n.pstog i{margin-left:auto;font-style:normal;color:var(--text-muted)}\n.psaltri[hidden]{display:none}\n.se .bul,.gap .se .bul{padding-left:26px}\n.gio .stt{list-style:none;margin:4px 0 6px;padding:0}\n.gio .ore .stt li{display:flex;align-items:flex-start;gap:9px;padding:3px 0;font-size:var(--t-m);font-weight:600;color:var(--text-primary)}\n.gio .ore .stt li::before{content:\"\";position:static;box-sizing:border-box;flex:0 0 18px;height:18px;margin-top:1px;border:2px dashed var(--text-muted);border-radius:50%}\n.gio .ore .stt .si::before{content:\"✓\";display:grid;place-items:center;border:0;background:var(--sf,var(--pieno));color:var(--su-pieno);font-size:12px;font-weight:800;line-height:1}\n.gio .ore .stt .no{color:var(--text-secondary)}\n.gio .ore .stt .tol{color:var(--text-muted);text-decoration:line-through}\n.strb{padding:0 10px;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-weight:700;color:var(--text-primary)}\n.ore .strt{margin:9px 0 8px;padding:12px 16px;border-radius:var(--r-campo);background:var(--campo);font-size:.875rem;line-height:1.5;color:var(--text-primary);white-space:pre-wrap;overflow-wrap:anywhere}\n.strt[hidden]{display:none}\n#tCampiGiorno.diretta>.commento-lab,#tCampiGiorno.diretta>.edsess{display:none!important}\n.rapp .chiusura-box{display:flex;flex-direction:column;max-height:min(88dvh,780px)}\n.rapp .chiusura-day{margin-bottom:10px}\n.rapx{box-sizing:border-box;width:100%;min-height:130px;max-height:38dvh;margin:0 0 6px;padding:13px 16px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font:inherit;font-size:var(--t-b);line-height:1.45;resize:none;field-sizing:content}\n.rapx:focus{outline:none;border-color:var(--accent)}\n.rapx::placeholder{color:var(--text-muted);opacity:1}\n.rapst{min-height:17px;margin:0 4px 2px;font-size:var(--t-xs);font-weight:600;color:var(--text-muted)}\n.rapl{flex:1 1 auto;min-height:60px;overflow-y:auto}\n.rapl li{display:flex;align-items:center}\n.rapl .rv{flex:1;min-width:0}\n.rapl small{margin-left:8px;font-size:var(--t-xs);font-weight:700;color:var(--accent)}\n.rapl .via .rv span{color:var(--rosso-testo);text-decoration:line-through}\n.rapl .via small{display:inline-block;color:var(--rosso-testo)}\n.rapl u{text-decoration:none}\n.rapl .rv small{display:inline-block;margin-left:0;white-space:nowrap}\n.rapx{flex:0 9 auto}\n#piusess .psc{min-width:0}\n.rapl .rv small[role=button]{padding:7px 6px;margin:-7px -6px}\n.rapl .via .rv span{text-decoration:none}\n.rapl .via u,.rapl .va u{text-decoration:line-through}\n.rapl small.no{color:var(--rosso-testo);white-space:normal}\n.rapsn{margin:0 0 8px}\n.rapl .tk{flex:0 0 40px;height:40px;color:var(--text-muted);font-size:18px}\n.rinw{display:flex;align-items:center;gap:8px;width:100%}\n.rinw .rinomina{flex:1;min-width:0;width:auto}\n.ripn{flex:none;min-height:34px;padding:0 13px;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-xs);font-weight:700;line-height:1;color:var(--accent)}\n.ripb{display:flex;align-items:center;gap:10px;min-height:38px;margin:2px 0 8px;padding:0 15px;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-s);font-weight:700;color:var(--accent)}\n.ripb small{font-size:var(--t-xs);font-weight:600;color:var(--text-muted)}\n.er .ripn{min-height:32px;margin:0 4px}\n.edl .edp.tolto{display:flex;align-items:center;gap:10px;min-height:54px;padding:6px 10px 6px 18px}\n.tolto .en{flex:1;min-width:0;height:auto;line-height:1.3;color:var(--text-muted);text-decoration:line-through}\n.tolto .sm{flex:none;font-size:var(--t-s);color:var(--text-muted)}\n.gq.gimp .gc{color:var(--text-secondary)}\n#wdrawer .wtabs{width:100%;margin:0 auto;display:flex;align-items:center;gap:12px;padding:calc(10px) 16px 6px;border:0}\n#wdrawer .wtab{flex:1 1 0;min-height:42px;border:0;font-size:var(--t-m)!important;font-weight:700;letter-spacing:0;text-transform:none;color:var(--text-secondary)}\n#wdrawer .wtab.on{color:var(--text-primary);font-weight:800}\n#wdrawer .wchiudi{width:var(--tocco);height:var(--tocco);border-radius:50%}\n#wdrawer .wswitch{display:flex;align-items:center;gap:12px;min-height:0;max-height:none;margin:0 auto;padding:4px 16px 8px;border:0}\n#wdrawer .wswitch .switch{flex:1;display:flex;align-items:center;gap:11px;height:auto;min-height:var(--tocco);padding:0 4px;border:0;background:none;box-shadow:none;font-size:.875rem;font-weight:700;color:var(--text-secondary)}\n#wMostra{appearance:none;-webkit-appearance:none;position:relative;flex:0 0 46px;width:46px;height:28px;margin:0;border-radius:var(--r-pill);background:var(--seg-on);box-shadow:inset 0 0 0 1px var(--border-strong);cursor:pointer;transition:background .15s}\n#wMostra::before{content:\"\";position:absolute;left:4px;top:4px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .15s}\n#wMostra:checked{background:var(--sf,var(--pieno));box-shadow:none}\n#wMostra:checked::before{transform:translateX(18px);background:var(--su-pieno)}\n#wdrawer .wedit{margin:0}\n#wdrawer .schbtn{letter-spacing:0;text-transform:none}\n#wdrawer .schbtn::first-letter,#gruppo .schbtn::first-letter{text-transform:uppercase}\n#wdrawer .wframe{background:transparent;margin:0 auto}\n#wdrawer.foglio{z-index:41}\n#wdrawer.foglio .wframe{position:fixed;inset:0;width:100%;height:100%;max-width:none}\n#wdrawer.ed-largo .wtabs,#wdrawer.ed-largo .wswitch{display:none}\n#wdrawer.ed-largo{padding-bottom:0}\n#wdrawer.ed-largo>*{max-width:none}\n#wdrawer #wlist{padding:6px 16px 22px}\n#wdrawer #wlist .tab,#wdrawer #wlist .schapri{margin:0 0 18px;padding:12px 10px 13px;border:0;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo);overflow:visible;font-size:var(--t-m)}\n#wdrawer #wlist .tab-d,#wdrawer #wlist .tab-i{display:flex;flex-direction:column;gap:9px}\n#wdrawer #wlist .schapri>.tab{margin:0 0 9px;padding:0;border-radius:0;background:none;box-shadow:none}\n#wdrawer #wlist .tabr{border:0}\n#wdrawer #wlist .tabc{padding:0;border:0}\n#wdrawer #wlist .schcapo{display:flex;align-items:center;gap:8px;min-height:var(--tocco);padding:0 0 0 8px;background:none}\n#wdrawer #wlist .schcapo .tabc:first-child{flex:1;min-width:0;font-size:var(--t-l);font-weight:800;letter-spacing:0;text-transform:none;white-space:normal;color:var(--text-primary)}\n#wdrawer #wlist .schcapo .val{color:var(--text-secondary)}\n#wdrawer #wlist .schcapo .tabbtn{overflow:visible}\n#wdrawer #wlist .schcapo .schbtn{min-height:40px;margin:0;padding:0 16px;font-size:.875rem}\n#wdrawer #wlist .schapri .schcapo .schbtn{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n#wdrawer #wlist .tabr:not(.capo){display:grid;align-items:center;gap:12px;min-height:52px;padding:7px 18px;border-radius:26px;background:var(--fondo-riga);box-shadow:var(--rilievo)}\n#wdrawer #wlist .tab-d .tabr:not(.capo){grid-template-columns:auto minmax(0,1fr);gap:1px 10px;padding:9px 20px 10px}\n#wdrawer #wlist .tab-d .tabr:not(.capo) .eti{grid-row:1;grid-column:1;font-size:var(--t-s);font-weight:700;letter-spacing:0;text-transform:none;color:var(--accent)}\n#wdrawer #wlist .tab-d .tabr:not(.capo) .ora{grid-row:1;grid-column:2;font-size:var(--t-s);font-weight:700;color:var(--text-muted);text-align:left;font-variant-numeric:tabular-nums}\n#wdrawer #wlist .tab-d .tabr:not(.capo) .tabc:nth-child(3){grid-row:2;grid-column:1/-1;font-size:var(--t-b);font-weight:700;line-height:1.3;white-space:normal;overflow-wrap:break-word;color:var(--text-primary)}\n#wdrawer #wlist .tab-d .tabr:not(.capo) .tabc.vuota{color:var(--text-muted)}\n#wdrawer #wlist .tab-i .tabr:not(.capo){grid-template-columns:minmax(0,1fr) fit-content(58%)}\n#wdrawer #wlist .tab-i .tabr.solo{grid-template-columns:minmax(0,1fr)}\n#wdrawer #wlist .tab-i .tabr:not(.capo) .tabc{font-size:var(--t-b);font-weight:700;letter-spacing:0;text-transform:none;white-space:normal;overflow-wrap:break-word;color:var(--text-primary)}\n#wdrawer #wlist .tab-i .tabr:not(.capo) .val{text-align:right;font-weight:800}\n#wdrawer #wlist .tab-i .tabr.condesc{position:relative;padding-right:42px;cursor:pointer}\n#wdrawer #wlist .desfrec{position:absolute;right:18px;top:50%;width:9px;height:9px;margin:-5px 0 0;border:solid var(--text-muted);border-width:0 2.5px 2.5px 0;transform:rotate(-45deg);font-size:0}\n#wdrawer #wlist .grpbox{display:flex;flex-direction:column;gap:9px;margin:2px 0;padding:10px 7px 11px;border:0;border-radius:var(--r-riga);background:var(--bg-fondo);box-shadow:none}\n#wdrawer #wlist .grpbox::before,#wdrawer #wlist .grpbox::after{content:none}\n#wdrawer #wlist .grpeti{order:-1;position:static;align-self:flex-start;max-width:100%;height:auto;min-height:0;margin:0 0 0 9px;padding:0;border:0;background:none;transform:none;font-size:var(--t-s);font-weight:800;letter-spacing:0;text-transform:none;color:var(--accent)}\n#wdrawer #wlist .schapri .grpeti{min-height:36px;padding:0 14px;border-radius:var(--r-pill);background:var(--bg-hover)}\n#wdrawer #wlist .grpcorpo{display:flex;flex-direction:column;gap:9px}\n#wdrawer #wlist .dgio{display:flex;gap:2px;margin:0 8px 0 0;padding:4px;border:0;border-radius:var(--r-pill);background:var(--seg);overflow:visible}\n#wdrawer #wlist .dgio button{min-height:40px;min-width:44px;padding:0 12px;border:0;border-radius:var(--r-pill);font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n#wdrawer #wlist .dgio .on{background:var(--seg-on);box-shadow:inset 0 0 0 1px var(--seg-on-bordo),0 2px 0 var(--labbro);color:var(--text-primary);font-weight:800}\n#wdrawer #wlist .wrow{display:flex;align-items:center;gap:8px;margin:0 0 9px;padding:6px;border:0;border-radius:22px;background:var(--fondo-riga);box-shadow:var(--rilievo)}\n#wdrawer #wlist .grpcorpo .wrow{margin:0}\n#wdrawer #wlist .wcampo{flex:1 1 0;width:auto;min-width:0;min-height:44px;padding:0 12px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font-size:var(--t-b);font-weight:600;text-align:left}\n#wdrawer #wlist .wcampo:focus{outline:none;border-color:var(--accent)}\n#wdrawer #wlist .wcampo::placeholder,#gruppo .wcampo::placeholder{color:var(--text-muted);opacity:1;font-weight:500}\n#wdrawer #wlist .schapri:not(.mangia) .wrow:not(.wgrp){display:grid;grid-template-columns:34px minmax(0,1fr) 36px 38px;gap:8px 4px;padding:6px 6px 9px}\n#wdrawer #wlist .schapri:not(.mangia) .wcampo{width:100%;font-weight:800}\n#wdrawer #wlist .schapri:not(.mangia) .wcampo+.wcampo{grid-row:2;grid-column:2/-1;font-weight:600}\n#wdrawer #wlist .schx{flex:0 0 38px;width:38px;height:44px;border-radius:50%;background:none;font-size:22px;color:var(--text-muted)}\n#wdrawer #wlist .schsel,#gruppo .schsel{appearance:none;-webkit-appearance:none;flex:0 0 26px;width:26px;height:26px;margin:0 2px 0 6px;border:2px dashed var(--text-muted);border-radius:50%;background:none;display:grid;place-items:center}\n#wdrawer #wlist .schsel:checked,#gruppo .schsel:checked{border:0;background:var(--sf,var(--pieno))}\n#wdrawer #wlist .schsel:checked::after,#gruppo .schsel:checked::after{content:\"\";width:11px;height:6px;margin-top:-4px;border:solid var(--su-pieno);border-width:0 0 3px 3px;transform:rotate(-45deg)}\n#wdrawer #wlist .schdesc{flex:0 0 34px;min-width:0;min-height:44px;margin:0;padding:0;border:0;background:none;box-shadow:none;font-size:16px;color:var(--text-muted)}\n#wdrawer #wlist .schdesc.piena{color:var(--accent)}\n#wdrawer #wlist .wgrp{flex-wrap:wrap;justify-content:flex-end;padding:0;background:none;box-shadow:none}\n#wdrawer #wlist .wgrp .schbtn{min-height:42px;margin:0;border:0;color:var(--text-primary)}\n#wdrawer #wlist .schfrec{min-width:44px;padding:0}\n#wdrawer #wlist .lpiu{display:inline-flex;align-items:center;justify-content:center;width:auto;min-height:var(--tocco);margin:3px 8px 0 0;padding:0 18px;border:0;border-radius:var(--r-pill);background:none;box-shadow:inset 0 0 0 2px var(--border-strong);font-size:.875rem;font-weight:700;color:var(--text-primary)}\n#wdrawer #wlist .mangia .wrow{display:grid;grid-template-columns:minmax(0,1fr) 72px 40px;gap:8px;padding:6px 8px 9px}\n#wdrawer #wlist .mangia .pfn,#wdrawer #wlist .mangia .pnn{grid-row:1;grid-column:1;width:auto;font-size:var(--t-b);font-weight:800}\n#wdrawer #wlist .mangia .pfn{padding:0 0 0 12px;line-height:44px;color:var(--text-primary)}\n#wdrawer #wlist .mangia .pfo,#wdrawer #wlist .mangia .pno{grid-row:1;grid-column:2;width:auto;padding:0;text-align:center;font-size:var(--t-m);font-weight:700;color:var(--text-secondary);font-variant-numeric:tabular-nums}\n#wdrawer #wlist .mangia .pnw{grid-row:2;grid-column:1/-1;width:100%}\n#wdrawer #wlist .mangia .pvia{grid-row:1;grid-column:3}\n#wdrawer #wlist .mangia .pfx{display:none}\n#med .commento-lab{margin:18px 0 10px}\n#med .chips{gap:10px}\n#med .chip{min-height:46px;padding:0 18px;font-size:var(--t-m);color:var(--text-primary)}\n#med .chip.sel{color:var(--su-pieno)}\n#med .chiusura-btn{margin-top:24px}\n#gruppo .gchips{gap:10px;margin:16px 0 4px}\n#gruppo .gchips .chip{min-height:42px;padding:0 16px;font-size:.875rem}\n#gruppo .gchips .chipnuovo{background:none;box-shadow:inset 0 0 0 2px var(--border-strong);color:var(--text-primary)}\n#gruppo .gtesta{display:flex;gap:8px;margin:16px 0 0}\n#gruppo .gtesta .campo{min-width:0;min-height:46px}\n#gruppo .gsel{padding:0 12px;font-size:.875rem;color:var(--text-secondary)}\n#gruppo .commento-lab{margin:20px 0 10px;letter-spacing:0;text-transform:none}\n#gruppo .glista{display:grid;gap:8px;max-height:none;margin:0 0 14px;overflow:visible}\n#gruppo .grigar{gap:12px;min-height:48px;padding:4px 16px 4px 8px;border-radius:24px;background:var(--fondo-riga);box-shadow:var(--rilievo);cursor:pointer}\n#gruppo .grinome{font-size:var(--t-m);font-weight:700}\n#gruppo .grival{font-size:var(--t-m);font-weight:800;color:var(--text-primary)}\n#gruppo .grialtro{font-size:var(--t-xs);font-weight:700;letter-spacing:0;text-transform:none}\n#gruppo .gnuovo{display:grid;grid-template-columns:minmax(0,1fr) 88px auto;gap:8px;margin:0;padding:0}\n#gruppo .wcampo{width:100%;min-width:0;min-height:46px;padding:0 12px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font-size:.875rem;font-weight:600}\n#gruppo .wcampo:focus{outline:none;border-color:var(--accent)}\n#gruppo .gnuovo .schbtn{margin:0;padding:0 14px}\n#gruppo .btn-largo{width:100%;margin:14px 0 0}\n#gruppo .chiusura-btn{margin-top:14px}\n#descrizione{height:auto;border:0;background:var(--bg-surface);color:var(--text-primary);box-shadow:inset 0 1px 0 var(--filo),var(--ombra-foglio)}\n#descrizione::backdrop{background:var(--velo);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}\n#descrizione .descbox-in{display:block;height:auto;max-width:none;padding:10px 18px calc(18px + env(safe-area-inset-bottom))}\n#descrizione .desctit{margin:0 0 14px;padding:0;border:0;font-size:1.375rem;font-weight:800;letter-spacing:0;text-transform:none;text-align:left;color:var(--text-primary)}\n#descrizione .desctesto{font-size:1.0625rem;font-weight:500;line-height:1.55}\n#descrizione .desccampo{width:100%;min-height:38vh;padding:14px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font-size:var(--t-b);font-weight:500}\n#descrizione .desccampo:focus{outline:none;border-color:var(--accent)}\n@media(max-width:759px){\n#med,#gruppo,#descrizione{position:fixed;inset:auto 0 0;width:auto;max-width:none;max-height:calc(100dvh - 34px - env(safe-area-inset-top));margin:0;border-radius:30px 30px 0 0;overflow:hidden auto}\n#med[open],#gruppo[open],#descrizione[open]{animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n#med .chiusura-box,#gruppo .chiusura-box{padding:10px 18px calc(18px + env(safe-area-inset-bottom))}\n#med .chiusura-box::before,#gruppo .chiusura-box::before,#descrizione .descbox-in::before{content:\"\";display:block;width:40px;height:4px;margin:0 auto 10px;border-radius:2px;background:var(--border-strong)}\n}\n@media(min-width:760px){\n#descrizione{inset:0;width:min(560px,calc(100vw - 40px));max-width:none;height:fit-content;max-height:86vh;margin:auto;border-radius:var(--r-foglio)}\n#descrizione .descbox-in{padding:24px}\n#gruppo{width:min(540px,calc(100vw - 40px))}\n}\n#gruppo .undo{bottom:14px;margin:0}\n@media(max-width:359px){\n#wdrawer .wtabs,#wdrawer .wswitch{padding-left:10px;padding-right:10px}\n#wdrawer #wlist{padding-left:10px;padding-right:10px}\n#gruppo .gnuovo{grid-template-columns:minmax(0,1fr) 74px}\n#gruppo .gnuovo .schbtn{grid-column:1/-1}\n}\n@media(min-width:1000px){\n#wdrawer .wtabs{padding:16px 20px 8px}\n#wdrawer .wchiudi{display:none}\nbody.settimana #wdrawer .wchiudi{display:grid}\n#wdrawer .wswitch{padding:2px 20px 8px}\n#wdrawer #wlist{padding:8px 20px 22px}\n#wdrawer #wlist .tab,#wdrawer #wlist .schapri{background:var(--bg-fondo);box-shadow:none}\n#wdrawer #wlist .grpbox{background:var(--bg-surface)}\n#wdrawer #wlist .schapri>.tab{background:none}\n#wdrawer .wtab:hover{color:var(--text-primary)}\n#wdrawer .schbtn:hover,#wdrawer .lpiu:hover,#wdrawer .condesc:hover,#gruppo .schbtn:hover{filter:var(--luce);cursor:pointer}\n}\n#wdrawer .wswitch .switch span{white-space:normal;overflow:visible;line-height:1.25}\nbody{--tab:62px;--cmp:52px;--cmh:52px}\n.top{padding:6px 12px 4px;padding-top:calc(6px + env(safe-area-inset-top))}\n.top>*,main{max-width:none}\n.nav,.menu,.ind,.chiudi,.daybar>#prev,.daybar>#next,.daybar>.menu,.pagt .ind,#wdrawer .wchiudi{width:38px;height:38px;flex:0 0 38px;padding:0 0 2px;box-shadow:inset 0 0 0 1px var(--border-subtle),0 2px 0 var(--labbro-tondo)}\n.nav,.ind{font-size:24px}.menu{font-weight:800}\n.daybar,.daybar:has(.vgb){height:auto;min-height:40px;gap:7px;flex-wrap:nowrap}.daybar>.date{min-height:38px}\n#dateMain{font-size:17px;line-height:1.15}.daybar .rel,.daybar:has(.vgb) .rel{font-size:11.5px;line-height:1.1}\n.daybar:has(.vgb) #vgio{order:0;flex:0 0 auto;padding:0}.vgb{height:30px;max-width:104px;padding:0 11px;font-size:12px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.vgb.on{box-shadow:0 2px 0 var(--pieno-labbro)}\n.vgb,.fissa .vgb{max-width:112px}\n.conto{gap:11px;margin:3px 12px 10px;padding:7px 8px 7px 13px;border-radius:19px;box-shadow:inset 0 0 0 1.5px var(--arancio-bordo),inset 0 0 16px rgba(255,226,206,.2),0 3px 0 var(--arancio-labbro)}\n.conto .prog{flex:1;min-width:0;height:12px;padding:2px;overflow:hidden}.conto .pconta{min-width:62px;padding:3px 10px;border-radius:12px;font-size:16px;line-height:1.2;color:#fff;visibility:visible;box-shadow:none}\n#list{padding:0 12px 4px!important}\nbody:not(.fissa) #list{--su:0;--giu:0;gap:calc(4px + 6px*var(--su) - 2px*var(--giu));padding:0 12px 4px!important}body:not(.fissa) #list.edl{gap:6px}\n#list>li.pt,#list>li.blk.pt:nth-child(n){margin:0!important;border:0!important;border-radius:20px!important;background:var(--fondo-riga)!important;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)!important}\n#list>li.blk.pt.ora-qui:nth-child(n){box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro),inset 0 0 0 2px var(--accent)!important}\n#list>li.blk.pt.posa:nth-child(n){box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--pieno)!important}#list>li.blk.pt.posa-qui:nth-child(n){box-shadow:var(--rilievo),inset 0 0 0 3px var(--pieno)!important}\n#list>li.pt::before{content:none}\n#list .pt>.pr{min-height:calc(36px + 20px*var(--su) - 18px*var(--giu));padding:0 6px 0 0;border:0}#list .pt.ora-qui>.pr{min-height:calc(46px + 14px*var(--su) - 26px*var(--giu))}\n#list .pt .cas{flex:0 0 42px;height:calc(36px + 12px*var(--su) - 18px*var(--giu))}#list .pt .tk{height:calc(36px + 6px*var(--su) - 18px*var(--giu))}#list .pt .crap svg{width:calc(22px - 7px*var(--giu));height:calc(22px - 7px*var(--giu))}\n.pt .cas:not(.crap) i{width:calc(22px + 5px*var(--su) - 9.5px*var(--giu));height:calc(22px + 5px*var(--su) - 9.5px*var(--giu))}.pt .cas[aria-checked=true] i{box-shadow:0 2px 0 var(--pieno-labbro)}.pt .cas[aria-checked=true] i::after{width:11px;height:6px;margin:-5px 0 0 -6.5px;scale:calc(.9 - .36*var(--giu,0))}\n.pt .cas.crap i,.crap i{position:absolute;right:3px;bottom:2px;width:15px;height:15px;border:0;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:none;color:var(--su-pieno);font:800 9.5px/1 system-ui}.pt .crap i::after{content:none!important}\n.pt .cas.crap{color:var(--text-secondary)}.pt .cas.crap.si{color:var(--accent)}\n#list .pt .tks:has(>.rapr){justify-content:flex-end}#list .pt .rapr{position:relative;margin-left:-8px;height:calc(36px + 12px*var(--su) - 18px*var(--giu))}#list .pt .rapr svg{width:calc(22px - 7px*var(--giu));height:calc(22px - 7px*var(--giu))}.pt .rapr.si{color:var(--accent)}.rapr:disabled{opacity:.4}.rapr.si:disabled{opacity:.8}.pt .rapr i{position:absolute;right:calc(50% - 18px);bottom:2px;width:15px;height:15px;border-radius:50%;background:var(--sf,var(--pieno));color:var(--su-pieno);font:800 9.5px/1 system-ui;display:grid;place-items:center}\n.pt .pnome{font-size:calc(15px + 1px*var(--su) - 3px*var(--giu))}.pt .ptime{font-size:calc(13px - 1px*var(--giu));color:var(--accent)}.pt.fatto .ptime{color:var(--text-muted)}\n.pt.ora-qui .pnome{font-size:calc(18px + 1px*var(--su) - 5px*var(--giu))}.pt.ora-qui>.pr .ptime{font-size:calc(15px - 2.5px*var(--giu))}\n.pt .bul,#list .pt .bul{padding:0 10px calc(6px + 6px*var(--su) - 4px*var(--giu)) 44px}.pt .bul li{min-height:calc(23px + 7px*var(--su) - 8px*var(--giu));padding:calc(1px - 1px*var(--giu)) 0;font-size:calc(14.5px + .5px*var(--su) - 3px*var(--giu));line-height:calc(1.25 - .06*var(--giu))}.pt .bul+.revi,.pt>.revi{padding:0 14px 7px 44px}\n.pt.ora-qui .bul li{min-height:calc(28px + 5px*var(--su) - 12px*var(--giu));font-size:calc(16.5px + 1px*var(--su) - 4.5px*var(--giu))}\n.pt .rap{margin:0 10px 8px;padding:6px 12px;font-size:13.5px}\n.pt.chiusa .pr .ptime::before{min-width:18px;height:18px;font-size:11px}\n.fissa .blk.conlinea:not(.pt) .row{height:21px}\nbody[data-ora=sotto] #list.accanto .pn{flex-direction:row;align-items:center}body[data-ora=sotto] #list.accanto .pn .pnome{flex:1 1 auto}body[data-ora=sotto] #list.accanto .pt>.pr{padding-top:0;padding-bottom:0}\n.imp.alte{flex-wrap:wrap;padding:8px 16px 4px;border-radius:21px}.imp.alte em{padding:0;font-style:normal;font-variant-numeric:tabular-nums;color:var(--text-primary)}\n.alte input{--bin:linear-gradient(90deg,var(--pieno) calc(12px + (100% - 24px)*var(--v)),var(--campo) 0);flex:1 0 100%;width:100%;height:34px;margin:0;appearance:none;-webkit-appearance:none;background:none;cursor:pointer;touch-action:pan-y}\n.alte input::-webkit-slider-runnable-track{height:9px;border-radius:5px;background:var(--bin)}.alte input::-moz-range-track{height:9px;border-radius:5px;background:var(--bin)}\n.alte input::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-7.5px;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno)}.alte input::-moz-range-thumb{width:24px;height:24px;border:0;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno)}\n.alte input:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:14px}\n.redlines{margin:9px 12px 8px;padding:9px 14px 6px}.red-tit{margin:0 0 3px;font-size:15px}.red-list{gap:7px 12px}.red-list .rl::after{top:-3.5px;bottom:-3.5px}.red-list li:nth-last-child(-n+2) .rl::after{bottom:-6px}.redlines .rtut::before{height:28px}.red-list li{font-size:13.5px}.redlines .rmat{top:0;right:4px;width:38px;height:38px}\n.redlines.mod{padding-bottom:10px}.redlines.mod .red-tit{margin-bottom:5px}.redlines.mod .red-list li{min-height:38px}\n.fondo{gap:8px;margin:0 12px 9px}.fondo .apritutto,.mat{height:34px}.apritutto{height:34px;padding:0 14px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.mat{width:34px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.mat svg{width:16px;height:16px}\n.mat.si{width:auto;padding:0 20px;box-shadow:0 2px 0 var(--pieno-labbro);font-size:14px}.fondo.si{margin:4px 0 0;padding:6px 12px 8px}\n.edl .edv{padding:3px 0 4px;background:var(--bg-app);border:0}.vale{padding:3px}.vale button,.edl .vale button{height:auto;min-height:32px;border:0;font-size:12.5px}\n.edl .edp{padding:1px 6px 4px 14px;border-radius:20px;border:0;background:var(--fondo-riga);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.eh,.edl .eh{min-height:40px}.er,.edl .er{min-height:36px}.edl .er .en{height:34px}.man,.edl .man{height:36px}.eo,.edl .eo{height:31px;line-height:28px;border-radius:10px}.edl .eh .tk,.edl .er .tk,.edl .rk{height:36px}.edl .eh .en{height:36px;font-size:15px}\n.er:has(>.sm+.rk){padding:2px 0 3px}.er:has(>.sm+.rk)>.en{height:24px;line-height:24px}\n.volte .tk,.esdur .tk{width:34px;height:34px}\n.pnav{left:0;right:0;bottom:0;height:calc(var(--tab) + env(safe-area-inset-bottom));padding:4px 16px calc(12px + env(safe-area-inset-bottom));gap:2px;border:0;border-radius:0;background:none;box-shadow:none;isolation:isolate}\n.pnav::before{content:\"\";position:absolute;z-index:-1;left:12px;right:12px;top:0;bottom:calc(8px + env(safe-area-inset-bottom));border:1.5px solid var(--barra-bordo);border-radius:var(--r-pill);background:var(--barra);box-shadow:0 3px 0 var(--labbro),0 10px 24px rgba(0,0,0,.3)}\n.pnav button{gap:1px;font-size:11px}.pnav svg{flex:none;width:21px;height:21px}\nbody::after{height:calc(var(--tab) + var(--cmh) + 8px + env(safe-area-inset-bottom))}\nbody:has(#pmenu)::before{content:\"\";position:fixed;inset:0;z-index:28;background:var(--velo);animation:appare 150ms ease-out}\n.pmenu{inset:auto 10px calc(var(--tab) + 4px + env(safe-area-inset-bottom));z-index:29;max-height:calc(100dvh - var(--tab) - 40px);overflow-y:auto;padding:8px 10px 10px;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo),var(--ombra-foglio);animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n.pmenu::before{content:\"\";display:block;width:40px;height:4px;margin:0 auto 6px;border-radius:2px;background:var(--border-strong)}\n.pmenu button{min-height:44px;gap:12px;font-size:15px}.pmenu .vsub{min-height:42px}.pmenu svg{flex:0 0 32px;width:32px;height:32px;padding:7px}.pmenu .ultimo{margin-bottom:13px}.pmenu .ultimo::after{bottom:-7px}\n.cmp{padding:3px 12px 7px}.cmr{min-height:40px;border-radius:21px;box-shadow:0 2px 0 var(--labbro)}.cmr textarea{min-height:37px;padding:9px 4px 8px 16px}.cmi{flex:0 0 42px;height:37px}.cmi::before{width:30px!important;height:30px!important}\n.cmp>.cmr{margin-right:0}.pagc .csett{margin:8px 0 4px;box-shadow:none}\n.btn,.pb,.schbtn,#sessione .btn,#pesca .btn{min-height:40px;padding:0 16px;font-size:14.5px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.pb{min-height:33px;padding:0 13px;font-size:13px}\n.btn-ok,#sessione .btn-ok,#pesca .btn-ok,.pb.pieno,.salva,#pescaNuova{box-shadow:var(--rilievo-pieno)}.btn-del,#editor #tElimina{box-shadow:none}\n.chip,.esb,.chk,#tRank .chip{min-height:34px;padding:0 13px;font-size:13px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.chip.sel,#tRank .chip.sel,.chip.on,.altg .on,.esb.on{box-shadow:0 2px 0 var(--pieno-labbro)}\n.seg,.viste,.vpc,.drawer>.switches{padding:3px}.seg button,.viste button,.vpc button{min-height:30px;font-size:13.5px}\n.viste{margin:0 0 8px}.viste button{min-height:33px}\n.campo{min-height:40px}.tk{height:38px}\n.drawer-top{padding:7px 14px 4px}.drawer-tit{font-size:22px}.drawer .drawer-list{padding:0 12px 12px}\n#drawer .drawer-list{padding-bottom:104px}\n.trows{gap:4px;padding:0 0 3px;grid-template-columns:minmax(0,1fr)}.trow,.pesca-list .trow{min-height:37px;padding:2px 6px 2px 9px;border-radius:19px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.trow.evento,.trow.evento.alarm{box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.trow .tcheck{width:24px;height:24px}.trow>.tcheck{margin-right:9px}.trow>.rank{margin-right:9px}.rank{width:22px;height:22px;font-size:11px}\n.trow>.tname{font-size:15px;line-height:1.2}.trow>.twhen{margin-top:0;font-size:12px}.trow>.more{height:33px}\n.rankgap{height:1px;margin:6px 6px;border:0}.clin{padding:8px 6px 5px}.grpsub{padding:7px 6px 5px}\n#drawer>.switches{right:12px;bottom:calc(var(--tab) + var(--cmh) + 8px + env(safe-area-inset-bottom));box-shadow:0 2px 0 var(--labbro),0 6px 16px rgba(0,0,0,.25)}.drawer>.switches .switch,#drawer>.switches .switch{height:auto;min-height:34px;padding:0 13px}\n:is(#drawer #nuova,#pag #stPiu){right:13px;bottom:calc(var(--tab) + var(--cmh) + 57px + env(safe-area-inset-bottom));display:grid;width:44px;height:44px;border:0;border-radius:50%;background:var(--sf,var(--pieno));box-shadow:0 3px 0 var(--pieno-labbro),0 6px 16px rgba(0,0,0,.25);color:var(--su-pieno);font-size:0}\n.pagt{gap:10px;padding:6px 12px 5px}.pagt h2{font-size:18px}.pagc{padding:3px 12px 12px}.pagc h3{margin:11px 4px 5px}.nt{margin:4px 4px}\n.gio,.gio.riq{margin:0 0 5px;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.gio .giot{min-height:37px;padding:0 15px;font-size:15px}.gio .ore{padding:0 15px 8px}.gio>.par{padding:0 15px 5px}.gio.riq ul{padding:0 15px 7px}\n.peri{grid-template-columns:38px 1fr 38px;margin:0 0 8px}.settv,.mesen,.numeri{padding:10px 12px}.settv{margin-bottom:9px}.mesen{margin-bottom:9px}\n.cale{gap:5px}.cg{min-height:44px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.cerca{margin:0 0 7px}\n.storia{min-height:0;margin:0 0 5px;padding:6px 16px 7px;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.storia b{font-size:15px}\n.numeri{margin-bottom:7px;padding:8px 6px}.numeri b{font-size:22px}\n.gri{padding:5px 6px 7px;margin:0}.gri .gr{grid-template-columns:42px var(--col)}.gri.conrip .gr{grid-template-columns:42px var(--col) 15px}.gr{padding:3px 0}\n.gq{border:0;border-radius:12px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.gq.p3{box-shadow:0 2px 0 var(--pieno-labbro)}.gq.manca{box-shadow:none}.gr .gg{font-size:13px}.gg b{font-size:14px}\n.gq.gimp,.se.blocco{border:0;box-shadow:inset 0 0 0 1.5px var(--blu-pieno),0 2px 0 var(--blu-labbro)}\n.rip{width:16px;height:36px}\n.sess{gap:5px}.gap{margin:5px 0 8px}.se{padding:0;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.se>.pr{min-height:44px;padding:3px 8px 3px 14px}.se>.bul,.gap .se .bul{padding:0 10px 6px 14px}.se .bul li{min-height:31px;font-size:14.5px}\n.se .dpool{min-height:30px}@media(max-width:999px){.se .dpool{padding:0 10px}.se>.pr{padding-right:5px}}@media(max-width:379px){.se>.pr{padding-left:12px}.se .dpool{padding:0 8px}.se>.pr>.tks .tk{flex-basis:28px;width:28px}}.sess,.gap .sess{margin:0 -5px}.gap{margin-left:0;margin-right:0}.se,.gap .se{padding:0 5px}.se.blocco>*{margin-left:0}.se>.pr:has(>.su){min-height:56px}.gap .vgr{gap:7px;padding:7px 2px 0}.gap .vgr>.vgb{margin:0}.gap .vgr>*{height:28px;min-height:28px;padding:0 12px;font-size:12px}\n.camb{min-height:42px;padding:2px 6px 2px 14px;border-radius:20px}.camb p{padding:3px 0}.cambi{gap:5px;margin-bottom:9px}.cgio{min-height:38px;border:0;padding:0 15px}\n.parx{padding:9px 14px;font-size:15px}.revn{margin:6px 4px}.revpiu{min-height:33px;margin-bottom:7px}\n.revg .parx{min-height:36px;margin:0 10px 8px;width:calc(100% - 20px);padding:6px 12px;border-radius:12px}.revm{padding:0 15px 4px}.parr .stgp{min-height:36px}.parr .parx{width:auto;margin-right:0}\n.rc{margin-bottom:5px;padding:0 14px;border-radius:20px}.rc .rcl{min-height:40px}.manc{min-height:36px;margin-bottom:5px}.proc li{padding:6px 0 6px 6px}\n.cli{min-height:37px;margin:0 0 4px;padding:0 4px 0 15px;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.cli input{height:37px;font-size:15px}.cli .tag{height:25px;font-size:12px}.cli.nuovo{box-shadow:inset 0 0 0 1.5px var(--border-strong)}.cli.nuovo .tk{width:29px;height:29px;font-size:18px;box-shadow:0 2px 0 var(--pieno-labbro)}.cli.fermo{min-height:37px}.sbt .pb{margin-bottom:4px}\n.bolla{height:36px;top:calc(7px + env(safe-area-inset-top));right:12px;padding:0 15px;color:var(--text-primary);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.bolla b{color:var(--accent)}\n.imp{min-height:42px;margin:0 0 5px;padding:3px 8px 3px 16px;border-radius:21px;font-size:15px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.imp .seg button{min-height:28px;font-size:12.5px}.imp.tinta{padding:9px 16px 13px;border-radius:21px}.tinte{gap:9px 5px;margin-top:8px}.tin{width:31px;height:31px}.tin.on{box-shadow:0 0 0 2px var(--bg-surface-elevated),0 0 0 4px var(--text-primary)}\n.chv .campo{height:33px;min-height:33px}.chv .pb{min-height:32px}.pagc>.grp,.svil>.grp{margin:10px 4px 5px}\n.chiusura-box,#pesca .chiusura-box,#sessione .chiusura-box{padding:14px 15px 14px}.chiusura-day,#pescaDay,#pesca .chiusura-day{margin:1px 0 8px}.chiusura-btn,#pesca .chiusura-btn,.rie .chiusura-btn{margin-top:11px}\n#editor .chiusura-box{padding:8px 16px calc(14px + env(safe-area-inset-bottom))}#editorTit{margin:0 0 2px;font-size:17px}#tNome{min-height:42px;font-size:17px}#tDesc{padding:7px 0;min-height:44px}\n#editor p.commento-lab,#editor .chiusura-box>#tCliente,#tRank,#tGiorno,#tGws{min-height:44px}#editorForm .clse #tCliente{min-height:44px;font-size:15px}#editorForm .clse>.slab{min-height:0}\n#tCampiGiorno>.commento-lab{padding:4px 0 0}.edsess .psr{padding:3px 0}.edsess .psr>b{padding-top:8px}.psc{padding-bottom:2px}.psc .chip{min-height:32px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.psc .sel{box-shadow:0 2px 0 var(--pieno-labbro)}.pstog{min-height:36px}#tOrari .oraz .campo{height:38px;min-height:38px}#editor .chiusura-btn{margin-top:10px}\n#pescaNuova{min-height:38px;margin:0 0 8px;font-size:14.5px}.pesca-list .trow{min-height:36px;height:auto}.pbolle{margin-top:7px;padding:3px}.pbolle .switch{min-height:32px}#pescaAnnulla{min-height:38px}\n.pickrow{min-height:44px;font-size:15px}.pickhead{padding:9px 12px 4px}.tendrow{min-height:44px;font-size:15px}.tendrow svg{flex-basis:32px;width:32px;height:32px;padding:7px}\n.stb::before{margin-top:7px}.stb .sth{min-height:46px;padding:3px 10px 6px 16px;border:0;gap:7px}.sth .pb{min-height:33px;padding:0 12px}.sth .chiu{width:34px;height:34px}.sth:has(.pb+.pb){flex-wrap:nowrap}.sth:has(.pb+.pb) h2{flex:1}.sth:has(.pb+.pb) .tks{display:flex}.sth:has(.pb+.pb) .pb{order:0;flex:none;min-height:33px}\n.stb .stc{padding:3px 12px 12px}.stv{gap:5px}.sr,.stv .sr{min-height:39px;border:0;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.stv .sr.nuova{box-shadow:inset 0 0 0 1.5px var(--border-strong)}.scas{flex-basis:24px;width:24px;height:24px}.scas.si::after{width:11px;height:6px;margin:-5px 0 0 -6.5px}.sn{padding:5px 0;font-size:15px}.stv .sr .canc{margin-right:-6px}input.sn{height:36px}\n.stv .sr+.srb{margin-top:-5px;padding:2px 12px 10px}\n.rv{min-height:42px;font-size:15px}.rv i{flex-basis:24px;width:24px;height:24px}.rvoci .si .rv i::after{width:11px;height:6px;margin:-5px 0 0 -6.5px}\n.rapx{min-height:110px;padding:10px 14px;font-size:15px}\n.undo{padding:3px 4px 4px 14px;font-size:12.5px;border-radius:20px;bottom:calc(var(--tab) + var(--cmin,var(--cmh)) + 4px + env(safe-area-inset-bottom))}.undo .undob{min-height:30px;padding:0 13px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));color:var(--su-pieno);box-shadow:none}.avvisa{padding:7px 14px;font-size:12.5px}\n#wdrawer .wtabs{position:relative;isolation:isolate;gap:2px;padding:6px 12px 4px}#wdrawer .wtabs::before{content:\"\";position:absolute;z-index:-1;left:12px;right:60px;top:6px;height:38px;border-radius:var(--r-pill);background:var(--seg)}\n#wdrawer .wtab{min-height:32px;margin:0 3px;border-radius:var(--r-pill);background:none}#wdrawer .wtab.on{background:var(--seg-on);box-shadow:inset 0 0 0 1px var(--seg-on-bordo),0 2px 0 var(--labbro)}#wdrawer .wchiudi{margin-left:7px}\n#wdrawer .wswitch{padding:2px 14px 4px}#wdrawer .wswitch .switch{min-height:34px;gap:9px;font-size:13.5px}#wMostra{flex-basis:38px;width:38px;height:23px}#wMostra::before{left:3px;top:3px;width:17px;height:17px}#wMostra:checked::before{transform:translateX(15px)}\n#wdrawer .wedit{min-height:32px;padding:0 13px;font-size:13px}\n#wdrawer #wlist{padding:3px 10px 12px}#wdrawer #wlist .tab,#wdrawer #wlist .schapri{margin:0 0 9px;padding:6px 7px 8px;border-radius:22px}\n#wdrawer #wlist .tab-d,#wdrawer #wlist .tab-i,#wdrawer #wlist .grpcorpo{gap:4px}#wdrawer #wlist .schcapo{min-height:33px;padding:0 1px 1px 8px}#wdrawer #wlist .schcapo .tabc:first-child{font-size:17px}#wdrawer #wlist .schcapo .schbtn{min-height:29px;padding:0 12px;font-size:12.5px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n#wdrawer #wlist .dgio{padding:3px;margin-right:6px}#wdrawer #wlist .dgio button{min-height:25px;min-width:38px;padding:0 9px;font-size:12px}\n#wdrawer #wlist .tabr:not(.capo){min-height:31px;padding:3px 14px;border-radius:17px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n#wdrawer #wlist .tab-d .tabr:not(.capo){grid-template-columns:76px 46px minmax(0,1fr);align-items:baseline;gap:0 8px;padding:5px 14px 6px}\n#wdrawer #wlist .tab-d .tabr:not(.capo) .eti,#wdrawer #wlist .tab-d .tabr:not(.capo) .ora{grid-row:1;font-size:13px}#wdrawer #wlist .tab-d .tabr:not(.capo) .tabc:nth-child(3){grid-row:1;grid-column:3;font-size:14.5px;line-height:1.25}\n#wdrawer #wlist .tab-i .tabr:not(.capo) .tabc{font-size:14.5px;line-height:1.25}\n#wdrawer #wlist .wrow{margin-bottom:5px;padding:4px;border-radius:19px}#wdrawer #wlist .wcampo{min-height:36px}#wdrawer #wlist .schx,#wdrawer #wlist .schdesc{height:36px;min-height:36px}\n@media(max-width:379px){.pt .bul,#list .pt .bul{padding-left:40px}#list .pt .cas{flex-basis:38px}#wdrawer .wswitch .switch{font-size:12.5px}}\n@media(max-width:359px){.conto{margin:3px 10px 9px}body:not(.fissa) #list{padding:0 10px 4px!important}.pnav{padding-left:10px;padding-right:10px}.pnav::before{left:6px;right:6px}.imp{flex-wrap:nowrap}}\n.daybar>#prev,.daybar>#next,.pagt .ind,.peri .ind{position:relative;font-size:0}\n.daybar>#prev::before,.daybar>#next::before,.pagt .ind::before,.peri .ind::before{content:\"\";position:absolute;inset:0;margin:auto;width:9px;height:9px;border:solid currentColor;border-width:0 0 2.2px 2.2px;transform:translateX(2px) rotate(45deg)}\n.daybar>#next::before,.peri .ind:last-child::before{transform:translateX(-2px) rotate(225deg)}\n:is(#drawer #nuova,#pag #stPiu){display:flex;align-items:center;justify-content:center}\n.gq.p3 small,.gq.p3 small b,.gq.p3 .gn{color:var(--su-pieno)}\n.gr.fitta .gn{font-weight:600}\n.rC{background:color-mix(in srgb,var(--verde) 20%,transparent)!important;color:var(--verde-testo)!important}\n.cli{min-height:35px}.cli input{height:34px}.cli .tk{height:34px}\n:is(#pesca,#cmp) .trows{gap:3px}:is(#pesca,#cmp) .pesca-list .trow{min-height:34px;padding-top:1px;padding-bottom:1px}:is(#pesca,#cmp) .rankgap{margin:4px 6px}#cmp .cmsh{padding:7px 8px 6px 15px}#cmp .pbolle{margin:0}#cmp .pesca-list{padding:0 8px 6px}\n#tendMenu,#tendMenu.sale{margin:0;width:max-content;min-width:170px;max-width:min(78vw,300px);max-height:min(66dvh,470px);padding:6px;overflow-y:auto;border-radius:var(--r-pannello);animation:none}#tendMenu::before{content:none}#tendMenu ul{max-height:none}\n#tendMenu .tendrow{display:flex;gap:14px;min-height:40px;padding:0 13px;border:0;border-radius:14px;font-size:15px;font-weight:700}\n.gr{padding:2px 0}#pesca .chiusura-box{padding-top:11px;padding-bottom:11px}#pesca .chiusura-btn{margin-top:7px}\n.gq:is(.p1,.p2) .gn,.gq:is(.p1,.p2) small,.gq:is(.p1,.p2) small b{color:var(--text-primary)}\nbody[data-ora=sotto] #list .pt>.pr{padding-top:3px;padding-bottom:4px}body[data-ora=sotto] .pn .pnome{line-height:1.15}body[data-ora=sotto] .pn .ptime{line-height:1.1;font-size:12.5px}\n.tinte.preg{margin-top:9px;padding-top:9px;border-top:1px solid var(--border-subtle)}\n@media(min-width:1000px){\nbody{--tab:0px;--nav:0px;--cmp:56px}\nbody::after{left:var(--lato);width:var(--gio);height:calc(var(--cmh) + 10px + max(0px,100vh - 960px))}\n.top{padding:10px 0 4px}.daybar,body.settimana .daybar{flex-wrap:nowrap;height:auto;min-height:44px;gap:7px;border:0}\n.daybar>.date{flex:0 0 auto;gap:7px;padding:0 3px}#dateMain{font-size:20px}.daybar .rel{font-size:13px}\n.nav,.menu,.daybar>#prev,.daybar>#next,.daybar>.menu{width:32px;height:32px;flex-basis:32px;font-size:20px;display:grid}.daybar>.menu{display:grid;margin-left:0;font-size:17px}\n.daybar .vpc,body.settimana .daybar .vpc{order:2;flex:0 1 auto;margin:0 0 0 auto}.daybar #vgio{order:3;margin:0}.vpc button{min-height:28px;height:28px;padding:0 11px;font-size:12.5px}\nbody.settimana .daybar .vpc{margin:0}\n.conto,main>.conto{width:auto;margin:3px 0 10px}\n.pnav,body.settimana .pnav{left:var(--px);right:var(--lato);top:10px;bottom:auto;width:auto;height:44px;max-width:none;margin:0;padding:4px;flex-direction:row;gap:2px;overflow:visible;border:0;background:none}\nbody.settimana .pnav{left:auto}body.settimana .pnav button{flex:0 0 auto}\n.pnav::before,body.settimana .pnav::before{left:0;right:0;top:0;bottom:0;box-shadow:0 2px 0 var(--labbro)}\n.pnav button{flex:1 1 0;flex-direction:row;gap:7px;padding:0 14px;border-radius:var(--r-pill);font-size:13.5px;color:var(--text-primary)}.pnav svg{width:17px;height:17px}.pnav button.on{background:var(--barra-attiva);box-shadow:none;color:var(--text-primary)}\n.pag,.drawer,.drawer.sx{top:66px;bottom:12px;padding:0;border-radius:var(--r-foglio)}\nbody.settimana .pag,body.settimana .drawer.open{top:66px;bottom:12px}\nbody.edi .pag.edi{left:0;padding-bottom:var(--cmh)}\n.pagt,.drawer-top{padding:12px 16px 5px}.pagc,.drawer .drawer-list{padding-left:16px;padding-right:16px}\n.bolla{top:11px;right:16px;bottom:auto}\n:is(#drawer #nuova,#pag #stPiu){right:16px;bottom:62px;gap:0;width:44px;height:44px;padding:0;display:flex;border-radius:50%}#drawer .drawer-top .plus::after,:is(#drawer #nuova,#pag #stPiu)::after{content:none}\n#drawer>.switches{right:16px;bottom:12px}\n.cms{left:0;right:0}.cmp{padding:4px 0 10px}body.settimana .cmp,body.edi .cmp{left:50%;margin-left:max(-310px,calc(24px - 50vw));padding:5px 0 8px}\nbody.settimana .avvisa,body.edi .avvisa{left:50%}\n.pmenu,body.settimana .pmenu{inset:60px auto auto calc(var(--lato) + var(--gio) - 270px);width:270px;max-height:calc(100vh - 80px)}.pmenu::before{content:none}body.settimana .pmenu{left:calc(var(--lato) + 330px)}\nbody:has(#pmenu)::before{background:none}\n#wdrawer .wtabs{padding:12px 16px 5px}#wdrawer .wtabs::before{top:12px;left:16px;right:16px}body.settimana #wdrawer .wtabs::before{right:64px}#wdrawer .wswitch{padding:2px 18px 5px}#wdrawer #wlist{padding:4px 16px 14px}\n.drawer.sx.ed-largo{left:var(--lato);right:var(--lato);top:0;bottom:0}\n.fondo.si{padding:6px 0}.redlines,.fondo{margin-left:0;margin-right:0}body:not(.fissa) #list{padding:0 0 4px!important}\n.sth{min-height:46px}.stb .sth{padding:8px 12px 6px 18px}\n#editor .chiusura-box{padding:16px 18px 16px}\n}\n@media(min-width:1000px){.daybar>.date{align-items:center}.daybar .rel{padding-top:3px}.gri .gq{min-height:44px;padding:2px 0}.gr{padding:2px 0}#editor .chiusura-box{padding:12px 18px 13px}#tDesc{min-height:38px;padding:5px 0}.pagc>.csett{margin:6px 0 2px}}\n.rcd{padding-bottom:9px}.tclh{margin:7px 0 1px;font-size:12px;font-weight:700}.rcd>.tclh:first-child{margin-top:0}\n.tcl li{gap:9px;min-height:27px}.tcl li .tclr{padding:3px 0;align-items:center;min-height:27px}.tcl li .tclr>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.tcl li>i,.tcls>i{flex:0 0 16px;width:16px;height:16px;box-sizing:border-box;border:1.5px solid var(--text-muted);border-radius:4px;display:grid;place-items:center;font:800 11px/1 system-ui;font-style:normal;color:transparent}.tcl li.si>i,.tcl li.si .tcls>i{border:0;background:var(--pieno);color:var(--su-pieno)}\n.tcl li:not(.si):not(.canc)>i,.tcl li:not(.si) .tcls>i{color:transparent}\n.tcls{flex:none;display:flex;align-items:center;justify-content:center;width:32px;min-height:27px;margin:0 -8px;padding:0;border:0;background:none;box-shadow:none;cursor:pointer}\n.tcl li .piu{color:var(--pieno);font-weight:800;font-size:inherit}.tcl li.canc>i{border:0;background:none;color:var(--rosso-testo);font-size:14px}.tcl li.canc span,.tcl li.canc b{color:var(--rosso-testo)}.tcl li.canc span{text-decoration:line-through;text-decoration-thickness:1.5px}\n.tcl .abc button{width:30px;min-height:32px;margin:-2.5px 0}\n.rcd .rcs{margin:5px 0 0}.rcd .chk{min-height:30px;padding:0;border:0;background:none;box-shadow:none;font-weight:500;color:var(--text-muted)}.rcd .chk.ros.si{color:var(--rosso-testo)}.rcd .chk i{flex:0 0 16px;width:16px;height:16px;border-width:1.5px;font-size:12px}\n.rcd .cmr{margin:2px 0 3px}.rcd input.rcob{height:34px;margin:2px 0 3px}\n.rcfo{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px}.rcfo .rcc{margin:0}.rcf{min-height:34px;font-size:12.5px;color:var(--text-muted)}\n.rcpr{display:flex;align-items:center;gap:8px}.rcd .rcpr input.rcob{flex:1;min-width:0}.rcpr .rcpt{flex:none;min-height:34px;margin:0}\n.tcl li>i,.tcls>i{border-style:dashed;border-radius:50%}\n.tcl li .piu{color:var(--accent)}\n.senzacl{margin:0 0 10px;padding:8px 18px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.spec{display:grid;grid-template-columns:54px 1fr;gap:6px;padding:3px 0;border-top:1px solid var(--border-subtle)}\n.spec>b{padding-top:8px;font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul{display:grid;justify-items:start;gap:calc(3px - 1px*var(--giu));padding:0 10px calc(7px - 4px*var(--giu)) 38px}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul li:not(.str){gap:0;align-items:center;max-width:100%;min-height:0;margin:0;padding:calc(2px + 2px*var(--su) - 2px*var(--giu)) 11px calc(2px + 2px*var(--su) - 2px*var(--giu)) 9px;border-radius:11px;background:var(--bolla)}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul li.str{justify-self:stretch}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul li:not(.str,.tt)::before{margin-right:9px;transform:none;align-self:center}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul li.ev::before{flex-basis:13px;width:13px;height:13px;margin:0 7px 0 -2px}\nbody:not(.fissa) #list:not(.edl) .pt:has(>.pr .crap) .bul li .ptime{margin:0 0 0 10px}\n.pt .bul li.ev::before,.se .bul li.ev::before{border-radius:0;background:var(--azzurro)}\n:root{--bolla:rgba(255,255,255,.055)}:root[data-theme=\"light\"]{--bolla:rgba(20,32,56,.06)}\n#cmp .cms>.pbolle{right:10px;bottom:10px;padding:3px;border:0;border-radius:var(--r-pill);background:var(--seg);box-shadow:var(--rilievo),var(--ombra-foglio);overflow:visible}#cmp .cms>.pbolle>*{border-radius:var(--r-pill)}\n#cmp .cms .pesca-list{padding-bottom:52px}\n#cmp .cms>.btn{left:10px;bottom:10px;min-height:38px;padding:0 15px}:is(#cmp,#pesca) .trow>.scas{grid-column:1;grid-row:1/span 2;margin-right:9px}:is(#cmp,#pesca) .trow>.scas.si{opacity:1}\n.gq.p1{background:color-mix(in srgb,var(--pieno) 13%,var(--riga-su));box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--accent) 85%,transparent),0 2px 0 var(--labbro)}\n:is(#drawer #nuova,#pag #stPiu){width:36px;height:36px;margin:0 4px 4px 0;background:var(--barra);color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent),0 2px 0 var(--labbro),0 6px 16px rgba(0,0,0,.25)}\n:root{--per-r:color-mix(in srgb,var(--rosso) 72%,transparent);--per-v:color-mix(in srgb,var(--verde) 55%,transparent)}:root[data-theme=\"light\"]{--per-r:color-mix(in srgb,var(--rosso) 55%,transparent);--per-v:color-mix(in srgb,var(--verde-labbro) 60%,transparent)}\n#list>li.blk.pt[data-per=r]:not(.ora-qui,.posa,.posa-qui):nth-child(n){box-shadow:inset 0 0 0 1.5px var(--per-r),0 2px 0 var(--labbro)!important}\n#list>li.blk.pt[data-per=v]:not(.ora-qui,.posa,.posa-qui):nth-child(n){box-shadow:inset 0 0 0 1.5px var(--per-v),0 2px 0 var(--labbro)!important}\n.pmseg{flex:0 0 16px;width:16px;height:16px;display:grid;place-items:center;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--per-r);font:800 11px/1 system-ui;font-style:normal;color:var(--rosso-testo)}.pmseg.v{box-shadow:inset 0 0 0 1.5px var(--per-v);color:var(--verde-testo)}\n.percb{display:grid;gap:4px;margin:0 12px 6px;padding:6px 12px 6px 10px;border-radius:14px;background:var(--fondo-riga);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.redlines+.percb{margin:0 12px 9px}.percb[hidden],.fissa .percb,.perp[hidden],.perg[hidden]{display:none}\n.percb p{display:flex;align-items:flex-start;gap:8px;margin:0;font-size:12.5px;font-weight:600;line-height:16px;color:var(--text-secondary)}.percb span{min-width:0;overflow-wrap:anywhere}\n.fondo.si{flex-wrap:wrap}.fondo.si:has(>.perp:not([hidden])){border-top:0}.perg{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:10px;margin-right:auto}\n.perx.on{background:var(--rosso);color:#fff;box-shadow:0 2px 0 var(--rosso-labbro)}.perx.on.v{background:var(--verde);color:#0f1d04;box-shadow:0 2px 0 var(--verde-labbro)}\n.perl{flex:0 1 auto;min-width:38px;height:34px;display:flex;align-items:center;gap:10px;padding:0 14px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-size:12.5px;font-weight:600;color:var(--text-primary)}\n.perl span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.perl::after{content:\"\";flex:none;width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(2px) rotate(225deg)}.perl[aria-expanded=true]::after{transform:translateY(-2px) rotate(45deg)}\n.ripi.ripi{position:relative;flex:0 0 20px;width:20px;min-height:0;height:36px;margin:0;padding:0;display:grid;place-items:center;border:0;border-radius:0;background:none;box-shadow:none;font-size:17px;font-weight:600;line-height:1;color:var(--accent)}.ripi::after{content:\"\";position:absolute;inset:0 -4px 0 -16px}\n.eh:has(>.ripi){column-gap:1px}.eh:has(>.ripi)>.tk{flex-basis:27px;width:27px}.er:has(>.ripi){column-gap:2px}.er:has(>.ripi)>.tk{flex-basis:30px;width:30px}.edp.tolto .ripi{margin-right:9px}.edp.tolto .ripi::after{inset:0 -9px}\n.er:has(>.ripi):has(>.sm+.rk){grid-template-columns:22px minmax(0,1fr) auto auto auto}.er:has(>.ripi):has(>.sm+.rk)>.man{width:30px}.er:has(>.sm+.rk)>.ripi{grid-column:3;grid-row:1/span 2}\n@media(max-width:359px){.eh .ripi.ripi{order:1;height:31px;margin:0 12px 0 4px}.eh .ripi::after{inset:-3px -10px -3px -12px}}\n.perx svg{width:18px;height:18px;stroke-width:2.6}.perx.su{color:var(--rosso-testo);box-shadow:inset 0 0 0 1.5px var(--per-r),0 2px 0 var(--labbro)}.perx.su.v{color:var(--verde-testo);box-shadow:inset 0 0 0 1.5px var(--per-v),0 2px 0 var(--labbro)}\n.perg .tin{position:relative;width:22px;height:22px;background:var(--rosso)}.perg .tin.v{background:var(--verde)}.perg .tin::after{content:\"\";position:absolute;inset:-8px -5px}\n.perp{flex:1 0 100%;box-sizing:border-box;display:grid;gap:7px;max-height:46vh;overflow-y:auto;padding:9px 10px;border-radius:20px;background:var(--fondo-riga);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro),0 6px 16px rgba(0,0,0,.25)}\n.perr,.perq{display:flex;align-items:center;gap:4px}.perp .estx{flex:1;min-width:0;min-height:38px;margin:0;padding:8px 13px;font-size:16px;line-height:1.3}.perp .tk{flex:0 0 34px;width:34px;height:38px;font-size:18px;color:var(--text-muted)}.perc{flex:0 0 32px;height:38px;display:grid;place-items:center;border:0;background:none}.perp .pb{justify-self:start;min-height:30px;padding:0 13px;font-size:12.5px}\nbody.tasti .fondo.si:has(.perp :focus){position:sticky}body:not(.tasti):has(.fondo.si) .undo{bottom:calc(var(--tab) + var(--cmin,var(--cmh)) + var(--fsi,0px) + env(safe-area-inset-bottom))}\n@media(min-width:1000px){.percb,.redlines+.percb{margin-left:0;margin-right:0}}\n", cornici: "html,body{background:transparent}\nbody{font:600 .9375rem/1.35 var(--font);color:var(--text-primary)}\nhtml{scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}\nbutton{-webkit-tap-highlight-color:transparent;font-weight:700;transition:transform .08s,filter .12s}\n:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-icona)}\n.btn,.schbtn,.ed .schbtn,.chip,.ed .chip{min-height:var(--tocco);padding:0 18px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-primary);font-size:var(--t-p);font-weight:700;letter-spacing:0;text-transform:none;}\n.btn{font-size:var(--t-m)}\n.chip,.ed .chip{min-height:40px;padding:0 16px;color:var(--text-secondary)}\n.btn-ok,.ed-ok,.ed .schbtn.ed-ok,.chip.sel,.ed .chip.sel,.salva.pubblica,.ed .salva.pubblica{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n.btn.btn-del,.schbtn.btn-del,.ed .schbtn.btn-del{background:none;box-shadow:none;color:var(--rosso-testo)}\n.btn:active,.schbtn:active,.chip:active,.wkbar:active,.schriga:active,.med:active,.tavvia:active,.vnav-btn:active,.ed-indietro:active,.ed-piumeno:active{transform:translateY(2px);opacity:1}\n.btn:disabled,.schbtn:disabled{opacity:.35}\n.ed-indietro,.vnav-btn{flex:0 0 var(--tocco);width:var(--tocco);height:var(--tocco);display:grid;place-items:center;padding:0 0 2px;border:0;border-radius:50%;background:var(--tondo);box-shadow:var(--rilievo-tondo);color:var(--text-primary);font-size:22px;font-weight:600;line-height:1}\n.campo,.wcampo,.ed .campo,.ed-desc-testo{min-height:46px;padding:0 14px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);color:var(--text-primary);font:600 1rem/1.3 var(--font)}\n.campo:focus,.wcampo:focus,.ed .campo:focus,.ed-desc-testo:focus{outline:none;border-color:var(--accent)}\n.campo::placeholder,.wcampo::placeholder,.ed-desc-testo::placeholder{color:var(--text-muted);opacity:1;font-weight:500}\n.commento-lab{margin:20px 0 10px;font-size:var(--t-s);font-weight:700;letter-spacing:0;text-transform:none;color:var(--text-muted)}\n.nota{font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.vuoto{padding:14px 6px;font-size:var(--t-p);font-style:normal;color:var(--text-muted)}\ninput[type=checkbox]{accent-color:var(--pieno)}\n.pagina,body.in-routine .pagina{display:block;max-width:none;padding:6px 16px 28px}\nhtml.foglio{scrollbar-width:none}\nhtml.foglio body{padding:var(--fo-t) var(--fo-r) var(--fo-b) var(--fo-l)}\n#wlist .grp{margin:0;padding:10px 4px 12px;font-size:var(--t-l);font-weight:800;letter-spacing:0;color:var(--text-primary)}\n#wlist .col>.tab,#wlist .schgr>.tab{position:relative;margin:0 0 18px;padding:14px 10px 13px;border:0;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo);overflow:visible;font-size:var(--t-m)}\n#wlist .tabr{border:0}\n#wlist .tabc{padding:0;border:0}\n#wlist .tabr.capo{background:none}\n#wlist .tab-w .capo .tabc{padding:0 8px 8px;font-size:var(--t-l);font-weight:800;letter-spacing:0;text-transform:none;color:var(--text-primary)}\n#wlist .tab-w .tabr{grid-template-columns:62px repeat(var(--wcol,2),minmax(0,1fr));gap:8px;align-items:center;min-height:40px;padding:0 12px}\n#wlist .tab-w .tabr.capo{display:block;padding:0;min-height:0}\n#wlist .tab-w .tabc{font-size:var(--t-p);font-weight:600;color:var(--text-primary)}\n#wlist .tab-w .tabc.eti{font-size:var(--t-s);font-weight:700;letter-spacing:0;text-transform:none;color:var(--text-muted)}\n#wlist .tab-w .tabc.eti::first-letter{text-transform:uppercase}\n#wlist .tab-w .tabc.vuota,#wlist .tab-w .tabc.every{color:var(--text-muted);font-style:normal}\n#wlist .tab-w .tabc.fuori{background:none}\n#wlist .tab-w .tabr.oggi{min-height:48px;margin:3px 0 6px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--pieno)}\n#wlist .tab-w .tabr.oggi .tabc{font-weight:800}\n#wlist .tab-w .tabr.oggi .tabc.eti{color:var(--accent)}\n#wlist .tab-w .inprep .tabc.eti{box-shadow:none}\n#wlist .tab-w .inprep .tabc.eti::before{content:\"\";display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;background:var(--sf,var(--pieno))}\n#wlist .tab-w .tabc.evento{color:var(--accent);font-weight:800}\n#wlist .tab-i{display:flex;flex-direction:column;gap:9px;counter-reset:es}\n#wlist .schcapo{display:flex;align-items:center;gap:8px;min-height:40px;padding:0 0 2px 8px}\n#wlist .schcapo .tabc,#wlist .tabr.schcapo .tabc{color:var(--text-primary);font-size:var(--t-l);font-weight:800;letter-spacing:0;text-transform:none;line-height:1.2}\n#wlist .schcapo .tabc:first-child{flex:1;min-width:0;white-space:normal;overflow-wrap:break-word}\n#wlist .schcapo .tabc.val{font-size:var(--t-m);font-weight:700;color:var(--text-secondary);white-space:normal;text-align:right}\n#wlist .med,#wlist .tavvia-rec{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;height:40px;min-height:0;margin:0;padding:0 14px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);font-size:var(--t-s);font-weight:800;color:var(--text-primary)}\n#wlist .med.on{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n#wlist .recgiu{order:-1;display:block;margin:0}\n#wlist .schcapo{order:-2}\n#wlist .recgiu .tabc{display:flex;align-items:center;gap:10px;padding:0 8px;text-align:left;font-size:var(--t-m)}\n#wlist .receti{margin:0;font-size:var(--t-s);font-weight:700;letter-spacing:0;text-transform:none;color:var(--text-muted)}\n#wlist .recval{margin:0 0 0 auto;font-size:var(--t-l);font-weight:800;color:var(--text-primary);font-variant-numeric:tabular-nums}\n#wlist .contimer .tabc{position:relative;min-height:46px;padding:0 18px 0 0;border-radius:var(--r-pill);background:var(--bg-fondo)}\n#wlist .contimer .tavvia-rec{height:43px;margin-bottom:3px;padding:0 18px 0 14px;background:var(--blu-pieno);box-shadow:0 3px 0 var(--blu-labbro);color:#fff;font-size:var(--t-p)}\n#wlist .tab-i .tabr:not(.capo):not(.recgiu){counter-increment:es;position:relative;display:grid;grid-template-columns:minmax(0,1fr) fit-content(56%);align-items:center;gap:10px;min-height:48px;padding:6px 16px 6px 9px;border-radius:24px;background:var(--fondo-riga);box-shadow:var(--rilievo)}\n#wlist .tab-i .tabr.solo:not(.capo):not(.recgiu){grid-template-columns:minmax(0,1fr)}\n#wlist .tab-i .tabr:not(.capo) .tabc.eti{display:flex;align-items:center;gap:11px;overflow:visible;font-size:var(--t-m);font-weight:700;line-height:1.25;letter-spacing:0;text-transform:none;color:var(--text-primary)}\n#wlist .tab-i .tabr:not(.capo):not(.recgiu) .eti::before{content:counter(es);flex:0 0 30px;height:30px;display:grid;place-items:center;border-radius:50%;background:var(--bg-hover);font-size:var(--t-s);font-weight:800;color:var(--text-secondary);font-variant-numeric:tabular-nums}\n#wlist .tab-i .tabr:not(.capo) .tabc.val{overflow:visible;white-space:normal;overflow-wrap:normal;hyphens:manual;text-align:right;font-size:var(--t-b);font-weight:800;line-height:1.25;color:var(--text-primary);font-variant-numeric:tabular-nums}\n#wlist .tab-i .condesc:not(.capo):not(.recgiu){padding-right:42px;cursor:pointer}\n#wlist .condesc:active{filter:var(--luce)}\n#wlist .desfrec{position:absolute;right:17px;top:50%;width:9px;height:9px;margin:-5px 0 0;border:solid var(--text-muted);border-width:0 2.5px 2.5px 0;transform:rotate(-45deg);font-size:0}\n#wlist .grpbox{display:flex;flex-direction:column;gap:9px;margin:2px 0;padding:10px 7px 11px;border:0;border-radius:var(--r-riga);background:var(--bg-fondo);box-shadow:none}\n#wlist .grpbox::before{content:none}\n#wlist .grpeti{order:-1;position:static;align-self:flex-start;height:auto;max-width:100%;margin:0 0 0 9px;padding:0;border:0;background:none;font-size:var(--t-s);font-weight:800;letter-spacing:0;text-transform:none;white-space:normal;color:var(--accent)}\n#wlist .grpcorpo{display:flex;flex-direction:column;gap:9px}\n#wlist .grpbox .grpbox{margin:0;padding:6px 0 0;background:none}\n.qui-ora{outline:2.5px solid var(--pieno);outline-offset:2px}\n#wlist .wkbar{display:flex;align-items:center;width:100%;min-height:52px;margin:4px 0 16px;padding:0 14px 2px 22px;border:0;border-radius:var(--r-pill);background:var(--blu-pieno);box-shadow:0 3px 0 var(--blu-labbro);color:#fff}\n#wlist .wkbar-nome{font-size:var(--t-b);font-weight:800;letter-spacing:0;color:#fff}\n#wlist .wkbar-frec{width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.18);font-size:0;color:#fff;transform:none}\n#wlist .wkbar-frec::before,#wlist .schriga::after,#wlist .schape .schcapo::after{content:\"\";flex:0 0 auto;width:8px;height:8px;border:solid currentColor;border-width:0 2.5px 2.5px 0;transform:translateY(-2px) rotate(45deg);transition:transform .16s}\n#wlist .wkbar.open .wkbar-frec::before,#wlist .schape .schcapo::after{transform:translateY(2px) rotate(225deg)}\n#wlist .schlista{display:block;padding:0}\n#wlist .schgr{margin:0 0 18px}\n#wlist .schtipo{margin:0;padding:0 6px 10px;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n#wlist .schriga{display:flex;align-items:center;gap:10px;width:100%;min-height:54px;margin:0 0 10px;padding:4px 22px 4px 20px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo);text-align:left;color:var(--text-primary)}\n#wlist .schriga::after,#wlist .schape .schcapo::after{color:var(--text-muted)}\n#wlist .schnome{flex:1;min-width:0;font-size:var(--t-b);font-weight:700}\n#wlist .schgio{flex:0 1 auto;font-size:var(--t-s);font-weight:700;color:var(--text-muted);text-align:right}\n#wlist .schgr>.schape{margin:0 0 12px}\n#wlist .schape .schcapo{padding-right:12px;cursor:pointer}\n#wlist .prepbanda{margin:0 0 20px;padding:16px 18px 17px;border:0;border-radius:24px;background:var(--arancio);box-shadow:inset 0 0 0 1.5px var(--arancio-bordo),inset 0 0 22px rgba(255,226,206,.22),0 5px 0 var(--arancio-labbro);color:#fff;text-shadow:0 1px 2px rgba(60,20,0,.45)}\n#wlist .prepbanda-eti{font-size:var(--t-l);font-weight:800;letter-spacing:0;color:#fff}\n#wlist .prepbanda-date{margin:4px 0 0;font-size:var(--t-m);font-weight:700;color:#fff}\n#wlist .prepbanda-evento{margin:2px 0 0;font-size:var(--t-xl);font-weight:800;color:#fff}\n#wlist .prossima{margin:0 0 16px;padding:8px 8px 9px 20px;gap:12px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n#wlist .prossima-testo{white-space:normal;font-size:var(--t-p);font-weight:600;color:var(--text-secondary)}\n#wlist .prossima-testo b{font-weight:800;color:var(--text-primary)}\n#wlist .prossima-btn{min-height:40px;padding:0 16px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-size:var(--t-p);font-weight:800}\n#wlist .antbar{margin:0 0 14px;gap:14px}\n.antbar-eti{font-size:var(--t-l);font-weight:800;letter-spacing:0;color:var(--text-primary)}\n.descbox,.chiusura{border:0;background:var(--bg-surface);color:var(--text-primary);box-shadow:inset 0 1px 0 var(--filo),var(--ombra-foglio)}\n.descbox::backdrop,.chiusura::backdrop{background:var(--velo);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}\n#gruppo{position:fixed;inset:auto 0 0;width:auto;max-width:none;height:auto;max-height:calc(100dvh - 34px - env(safe-area-inset-top));margin:0;padding:0;border-radius:30px 30px 0 0;overflow:hidden auto}\n.descbox[open],#gruppo[open]{animation:sale 180ms cubic-bezier(.2,.7,.3,1)}\n@keyframes sale{from{transform:translateY(26px);opacity:.4}}\n#gruppo .chiusura-box{display:block;max-width:none;height:auto;padding:10px 18px calc(22px + env(safe-area-inset-bottom))}\n#gruppo .chiusura-box::before{content:\"\";display:block;width:40px;height:4px;margin:0 auto 8px;border-radius:2px;background:var(--border-strong)}\n.descbox .desctit,#gruppo .chiusura-tit{flex:1;min-width:0;margin:0;padding:0;border:0;font-size:1.375rem;font-weight:800;line-height:1.2;letter-spacing:0;text-transform:none;text-align:left;color:var(--text-primary);overflow-wrap:anywhere}\n.descqta-riga{padding:10px 10px 12px 20px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.descqta b{font-weight:800}.descqta span{color:var(--text-secondary)}\n.tavvia{min-height:46px;padding:0 20px 2px 16px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-size:var(--t-b);font-weight:800}\n.vslot{margin:0 0 11px;border-radius:var(--r-pannello)}\n.vstato{font-size:var(--t-m);font-weight:600;color:#c9cfda}\n.vavviso{left:10px;top:10px;font-size:var(--t-s)}\n.vlink{background:var(--sf,var(--pieno));color:var(--su-pieno);border-radius:var(--r-pannello);font-size:var(--t-b)}\n.vnav{margin:-2px 0 18px}\n.vnav-btn{background:var(--tondo)}\n.vnav-conta{font-size:var(--t-m)}\n.desctesto{overflow:visible;font-size:1.125rem;font-weight:500;line-height:1.55}\n.desriga+.desriga{margin-top:4px}\n.desriga.conpunto{gap:10px}\n.despunto{min-width:14px;font-size:inherit;line-height:inherit;font-weight:800;color:var(--accent)}\n.ed-tolto{left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;gap:8px;padding:7px 7px 9px 20px;border:0;border-radius:var(--r-riga);background:var(--bg-surface-elevated);box-shadow:inset 0 0 0 1px var(--border-strong),0 3px 0 var(--labbro),var(--ombra-foglio)}\n.ed-tolto-t{font-size:var(--t-p);font-weight:600}\n.ed-tolto .schbtn{min-height:42px;margin:0}\n.ed-tolto.sotto{position:static;max-width:none;margin:0 0 18px}\n#gruppo .gchips{margin:16px 0 4px;gap:10px}\n#gruppo .chip{min-height:42px;font-size:var(--t-p);padding:0 16px}\n#gruppo .chipnuovo{background:none;box-shadow:inset 0 0 0 2px var(--border-strong);color:var(--text-primary)}\n#gruppo .chip.gcopia{background:var(--blu-pieno);box-shadow:0 3px 0 var(--blu-labbro);color:#fff}\n#gruppo .chip.consigliato{box-shadow:var(--rilievo),inset 0 0 0 2px var(--pieno)}\n#gruppo .chip.consigliato.sel{box-shadow:var(--rilievo-pieno)}\n#gruppo .gtesta{gap:8px;margin:16px 0 0}\n#gruppo .gtesta .campo{min-width:0;min-height:46px}\n.gsel{padding:0 12px;font-size:var(--t-p)!important;color:var(--text-secondary)}\n.gtipo-campi{gap:10px;margin:14px 0 4px}\n.gnum{gap:12px;font-size:var(--t-m)}\n.gnum>span:first-child{flex-basis:78px}\n.gnum .campo{flex:0 0 84px;width:84px;font-size:var(--t-l);font-weight:800;text-align:center}\n.gnum>span:last-child{font-size:var(--t-s)}\n.gconsiglio{color:var(--accent)}\n.gtimer{margin-top:10px;padding:11px 16px;border-radius:16px;background:var(--bg-fondo);color:var(--text-secondary)}\n#gruppo .glista{display:grid;gap:8px;max-height:none;margin:0 0 14px;overflow:visible}\n#gruppo .grigar{gap:12px;min-height:48px;padding:4px 16px 4px 12px;border-radius:24px;background:var(--fondo-riga);box-shadow:var(--rilievo);cursor:pointer}\n#gruppo .grigar input{flex:0 0 26px;width:26px;height:26px;margin:0;appearance:none;-webkit-appearance:none;border:2px dashed var(--text-muted);border-radius:50%}\n#gruppo .grigar input:checked{border:0;background:var(--sf,var(--pieno));display:grid;place-items:center}\n#gruppo .grigar input:checked::after{content:\"\";width:11px;height:6px;margin-top:-4px;border:solid var(--su-pieno);border-width:0 0 3px 3px;transform:rotate(-45deg)}\n#gruppo .grinome{font-size:var(--t-m);font-weight:700}\n#gruppo .grival{font-size:var(--t-m);font-weight:800;color:var(--text-primary)}\n#gruppo .grialtro{font-size:var(--t-xs);font-weight:700;letter-spacing:0;text-transform:none}\n#gruppo .gnuovo{display:grid;grid-template-columns:minmax(0,1fr) 88px auto;gap:8px;margin:0;padding:0}\n#gruppo .gnuovo .wcampo{width:100%;padding:0 12px;font-size:var(--t-p)}\n#gruppo .gnuovo .schbtn{margin:0;padding:0 14px}\n#gruppo .btn-largo{width:100%;margin:14px 0 0}\n#gruppo .chiusura-btn{margin:14px 0 0}\n.tmr{gap:22px;background:var(--bg-app);animation:none}\n.tmr-nome{font-size:1.625rem;font-weight:800;line-height:1.2}\n.tmr-fase{justify-self:center;padding:5px 16px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));color:var(--su-pieno);font-size:var(--t-b);font-weight:800;letter-spacing:0;text-transform:none}\n.tmr-tempo{font-size:min(23vw,104px,17vh);font-weight:800;letter-spacing:-.03em;color:var(--text-primary)}\n.tmr-info{min-height:1.35em;font-size:var(--t-m);font-weight:700;color:var(--text-muted)}\n.tmr.pausa .tmr-fase{background:var(--blu-pieno);color:#fff}\n.tmr.pausa .tmr-tempo{color:var(--text-primary)}\n.tmr.fermo .tmr-fase{background:var(--seg-on);color:var(--text-primary)}\n.tmr-btn{flex-direction:column;gap:14px;max-width:340px;margin:8px 0 0}\n.tmr-btn .btn{flex:0 0 auto;width:100%;min-height:56px;font-size:var(--t-l)}\n#tmrPausa{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n#tmrStop{background:var(--fondo-tasto);box-shadow:var(--rilievo)}\n@media(orientation:landscape) and (max-height:520px){\n.tmr{flex-flow:row wrap;gap:10px 28px}\n.tmr-nome{flex:1 0 100%;font-size:1.25rem}\n.tmr-btn{width:210px;margin:0}\n}\n.ed{inset:var(--fo-t,0) var(--fo-r,0) var(--fo-b,0) var(--fo-l,0);background:var(--bg-app)}\n.ed-top{min-height:0;gap:10px;padding:10px 16px 8px;padding-top:calc(10px + env(safe-area-inset-top));border:0;background:none}\n.ed-tit{font-size:var(--t-l);font-weight:800}\n.ed-stato{font-size:var(--t-xs);font-weight:600;color:var(--text-muted)}\n.ed-indietro{display:none}\n.ed .salva.pubblica{min-height:var(--tocco);max-width:44vw;padding:0 18px;border:0;border-radius:var(--r-pill);font-size:var(--t-p)}\n.ed .salva.pubblica.fatto{padding:0 6px;background:none;box-shadow:none;color:var(--text-muted);font-weight:700}\n.ed .salva.pubblica.err{background:var(--rosso);box-shadow:var(--rilievo-rosso);color:#fff}\n.ed-nav,.ed-pane{scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}\n.ed-nav{padding:6px 16px 32px;border:0;background:none}\n.ed-pane{padding:4px 16px 110px}\n.ed-pane>*{max-width:none}\n#edNav .ed-sez,#edNav .ed-sub{margin:20px 6px 10px;font-size:var(--t-s);font-weight:700;letter-spacing:0;text-transform:none;color:var(--text-muted)}\n#edNav .ed-sess{margin:14px 6px 8px;padding:0;border:0;background:none;font-size:var(--t-xs);font-weight:700;letter-spacing:0;text-transform:none;color:var(--accent)}\n#edNav .ed-riga{align-items:center;margin:0 0 10px;padding-right:6px;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n#edNav .ed-voce{min-height:52px;margin:0;padding:8px 4px 8px 20px;border-radius:var(--r-riga);background:none;box-shadow:none;font-size:var(--t-b);font-weight:700;color:var(--text-primary);white-space:normal}\n#edNav .ed-voce.on{font-weight:800;color:var(--accent)}\n#edNav .ed-voce.spenta{color:var(--text-muted)}\n#edNav .ed-voce-sotto,#edNav .ed-prep-date{font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n#edNav .ed-prep-nome{font-weight:700}\n#edNav .ed-prep.incorso .ed-prep-date{color:var(--accent)}\n#edNav .ed-voce.ed-lib-link,#edNav .ed-voce.ed-lib-link.on{gap:12px;min-height:56px;margin:0 0 14px;padding:6px 18px 9px 10px;border:0;background:var(--blu-pieno);box-shadow:0 3px 0 var(--blu-labbro);color:#fff;font-weight:800}\n#edNav .ed-lib-link svg{flex:0 0 38px;width:38px;height:38px;padding:8px;border-radius:50%;background:rgba(255,255,255,.18);color:#fff}\n#edNav .ed-voce.piu{min-height:46px;margin:0 0 6px;padding:0 20px;box-shadow:inset 0 0 0 2px var(--border-strong);color:var(--text-secondary);font-size:var(--t-p)}\n#edNav .ed-voce.ed-finite{min-height:44px;padding:0 8px;font-size:var(--t-p);color:var(--text-muted)}\n#edNav .ed-freccia,#edNav .ed-pennino{flex:0 0 44px;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;transform:none;color:var(--text-muted)}\n#edNav .ed-freccia{place-content:center;padding:0;font-size:0}\n#edNav .ed-pennino{font-size:18px}\n.ed-freccia::before{content:\"\";width:8px;height:8px;border:solid currentColor;border-width:0 2.5px 2.5px 0;transform:translateY(-2px) rotate(45deg);transition:transform .16s}\n.ed-freccia.open::before{transform:translateY(2px) rotate(225deg)}\n.ed-anteprima{margin:-2px 8px 14px;padding:10px 16px;border:0;border-radius:var(--r-pannello);background:var(--bg-fondo);font-size:var(--t-p);font-weight:600}\n.ed-ant-riga{gap:12px;padding:4px 0}\n.ed-ant-qta{font-weight:800;color:var(--text-primary)}\n.ed-ant-grp,.ed-ant-giorno,.ed-ant-rec{font-size:var(--t-s);font-style:normal;color:var(--text-muted)}\n.ed-ant-giorno{flex-basis:3.6em}\n.ed-ant-vuota{font-style:normal}\n.ed-figli{margin:0 0 6px 10px;padding:0 0 0 12px;border-left:2px solid var(--border-strong)}\n.ed-dove{margin:0 4px 4px;font-size:var(--t-s);font-weight:700;letter-spacing:0;color:var(--accent)}\n.ed-h{margin:2px 4px 12px;font-size:1.375rem;font-weight:800}\n.ed-sotto{margin:0 4px 12px;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.ed-sez-pag{margin:24px 4px 10px;font-size:var(--t-s);font-weight:700;letter-spacing:0;color:var(--text-muted)}\n.ed-campo{margin:0 0 12px}\n.ed-eti{margin:0 4px 6px;font-size:var(--t-s);font-weight:700;color:var(--text-muted)}\n.ed input[type=date]{min-height:46px}\n.ed-spunta{min-height:var(--tocco);margin:0;font-size:var(--t-p);font-weight:700}\n.ed-spunta input{width:22px;height:22px;margin:0}\n.ed-azioni,.ed-barra{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:14px 0}\n.ed-barra .ed-usato{flex:1 1 100%;order:9;padding:0 4px;font-size:var(--t-s);font-weight:600;color:var(--text-muted)}\n.ed-barra .btn-del{margin-left:auto}\n.ed-barra .ed-incolla{background:var(--blu-pieno);box-shadow:0 3px 0 var(--blu-labbro);color:#fff;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.ed .ed-aggiungi{display:inline-flex;align-items:center;width:auto;margin:0;border:0}\n.ed-tab{margin:0 0 6px;padding:10px 10px 13px;border:0;border-radius:var(--r-foglio);background:var(--bg-surface);box-shadow:var(--rilievo);overflow:visible;counter-reset:es}\n.ed-tab-capo{display:flex;align-items:center;gap:8px;margin:0 0 10px;border:0;background:none}\n.ed-tab-capo .ed-campo{flex:1;min-width:0;margin:0}\n.ed .ed-tab-capo .campo{width:100%;min-height:46px;padding:0 10px;border:1.5px solid transparent;border-radius:var(--r-campo);background:none;font-size:var(--t-l);font-weight:800;letter-spacing:0;text-transform:none;color:var(--text-primary)}\n.ed .ed-tab-capo .campo:focus{border-color:var(--accent);background:var(--campo)}\n.ed-tab-capo .campo::placeholder{color:var(--text-primary);opacity:1;font-weight:800}\n.ed-tab-capo .ed-rec{flex:0 0 auto;display:flex;align-items:center;gap:2px;padding-left:14px;border-radius:var(--r-pill);background:var(--bg-fondo)}\n.ed-tab .ed-rec>.ed-eti{display:block;margin:0;font-size:var(--t-xs)}\n.ed .ed-tab-capo .ed-rec .campo{width:74px;min-height:42px;border-radius:var(--r-pill);font-size:var(--t-b);text-align:center}\n.ed-tab-capo .ed-rec .campo::placeholder{color:var(--text-muted)}\n.ed-tab .ed-es-lista{display:grid;gap:9px}\n.ed-tab .ed-es-lista .ed-es,.ed-tab .ed-es-lista .ed-es:first-child{counter-increment:es;min-width:0;margin:0;border:0;border-radius:22px;background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.ed-tab .ed-es-lista .ed-es.aperto{background:var(--fondo-riga);box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--border-strong)}\n.ed-tab .ed-es-lista .ed-es.sel{box-shadow:var(--rilievo),inset 0 0 0 2px var(--blu-pieno)}\n.ed-tab .ed-es-lista .ed-es.trascina{background:var(--fondo-riga);box-shadow:var(--rilievo),0 0 0 2px var(--pieno),var(--ombra-foglio)}\n.ed-tab .ed-es-riga{align-items:center;gap:0;min-height:50px;padding:2px 4px}\n.ed-tab .ed-es-riga::before{content:counter(es);order:-1;flex:0 0 24px;text-align:center;font-size:var(--t-s);font-weight:800;color:var(--text-muted);font-variant-numeric:tabular-nums}\n.ed-tab .ed-maniglia,.ed-maniglia.solo-tel{display:flex;order:-2;flex:0 0 32px;align-self:stretch;min-height:44px;padding:0;font-size:18px;color:var(--text-muted)}\n.ed-tab .ed-es-riga textarea.campo{display:block;resize:none;overflow:hidden;field-sizing:content;min-height:42px;padding:10px 6px;border:1.5px solid transparent;border-radius:var(--r-campo);background:none;font-size:var(--t-m);font-weight:700;line-height:1.3}\n.ed-tab .ed-tend-w.nome{flex:1 1 auto}\n.ed-tab .ed-tend-w.nome>textarea.campo{width:100%}\n.ed-tab .ed-es-riga textarea.ed-es-qta{flex:0 1 auto;width:auto;min-width:58px;max-width:42%;border-left:1.5px solid transparent!important;text-align:right;font-weight:800;color:var(--text-primary)}\n.ed-tab .ed-es-riga textarea.campo:focus{outline:none;border-color:var(--accent)!important;background:var(--campo)}\n.ed-tab .ed-es-riga textarea::placeholder{font-weight:500;color:var(--text-muted)}\n.ed-tab .ed-es-tasti{display:flex;gap:0;padding:0;border:0}\n.ed .ed-tab .ed-tasto{min-width:36px;min-height:44px;padding:0;border-radius:50%;background:none;box-shadow:none;font-size:15px;color:var(--text-muted)}\n.ed .ed-tab .ed-tasto.piena{color:var(--accent)}\n.ed .ed-tab .ed-tasto.ed-x{font-size:20px;font-weight:600}\n.ed-tab .ed-es>.ed-grp{margin:0!important;padding:11px 14px 0;font-size:var(--t-s);font-weight:800;color:var(--accent)}\n.ed .ed-tab .ed-lati{min-height:40px;margin:0;padding:0 14px;border:0;border-radius:var(--r-pill);background:var(--bg-hover);font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.ed .ed-tab .ed-lati.on{background:var(--sf,var(--pieno));color:var(--su-pieno)}\n.ed .ed-tab .ed-in-gruppo{justify-self:start;width:auto;min-height:40px;margin:0 0 4px 8px;padding:0 16px;border:0;border-radius:var(--r-pill);background:none;box-shadow:inset 0 0 0 2px var(--border-strong);font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.ed-tab .ed-es>:not(.ed-es-riga):not(.ed-es-grp-riga){margin-left:12px;margin-right:12px}\n.ed-desc-box,.ed-lib-corpo{padding:4px 0 14px}\n.ed-nota-az{padding:0 0 10px}\n.ed-nota-lib{gap:8px;margin:4px 0 10px}\n.ed-lib-usi,.ed-lib-nota,.ed-lib-postilla{font-size:var(--t-s);font-weight:600;font-style:normal;color:var(--text-muted)}\n.ed-desc-testo{margin-top:10px;padding:12px 14px;min-height:110px;font-weight:500;line-height:1.45}\n.ed-video-uno,.ed-vpick-uno{border-color:var(--border-subtle)}\n.ed-video video,.ed-lib-corpo video,.ed-vpick-ant video{border-radius:16px}\n.ed-video-num{font-size:var(--t-s);letter-spacing:0;text-transform:none}\n.ed-video-tasti{gap:8px}\n.ed-sel-barra{padding:10px 14px 0;color:var(--azzurro)}\n.ed-sel-via{min-height:40px;border:0;border-radius:var(--r-pill);background:var(--blu-velo);color:var(--azzurro)}\n.ed-domanda,.ed-lib-sel,.ed-vpick{margin:0 0 12px;padding:14px;border:0;border-radius:var(--r-pannello);background:var(--bg-fondo)}\n.ed-domanda-t{font-size:var(--t-p)}\n.ed-domanda-tasti{gap:8px}\n.ed-vpick>.ed-video-tasti{background:var(--bg-fondo)}\n.ed-tend{top:calc(100% + 5px);padding:6px;border:0;border-radius:18px;background:var(--bg-surface-elevated);box-shadow:inset 0 0 0 1px var(--border-strong),0 3px 0 var(--labbro),var(--ombra-foglio)}\n.ed-tend-voce{min-height:46px;padding:8px 14px;border:0;border-radius:13px;font-size:var(--t-m);font-weight:700}\n.ed-tend-voce.uguale,.ed-tend-voce:active{background:var(--bg-hover)}\n.ed-tab-sett{display:grid;gap:9px}\n.ed-tab-sett .ed-giorno,.ed-tab-sett .ed-giorno:nth-child(2){display:block;padding:4px 6px 9px 16px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.ed-tab-sett .ed-giorno.riposo{padding-bottom:5px}\n.ed-tab-sett .ed-giorno-testa{min-height:46px;padding:0;border:0;overflow:visible}\n.ed-tab-sett .ed-giorno-nome{flex:1;font-size:var(--t-b);font-weight:800;letter-spacing:0;text-transform:none;color:var(--text-primary)}\n.ed-tab-sett .ed-giorno-nome::first-letter{text-transform:uppercase}\n.ed-tab-sett .ed-giorno-data{display:inline;margin-left:6px;font-size:var(--t-s);font-weight:600}\n.ed-tab-sett .ed-conta{gap:4px}\n.ed-tab-sett .ed-conta-num{min-width:22px;font-size:var(--t-b);font-weight:800;color:var(--text-primary)}\n.ed .ed-tab-sett .ed-piumeno{min-width:42px;width:42px;min-height:42px;padding:0;border-radius:50%;background:none;box-shadow:none;font-size:22px;color:var(--text-secondary)}\n.ed-tab-sett .ed-giorno-campi{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;padding-right:9px}\n.ed-tab-sett .ed-giorno-campi>*+*{border:0}\n.ed .ed-tab-sett .ed-giorno-campi .campo{min-height:44px;padding:11px 14px;border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo);font-size:var(--t-m);font-weight:600}\n.ed .ed-tab-sett .ed-giorno-campi .campo:focus{outline:none;border-color:var(--accent);background:var(--campo)}\n.ed-tab-sett .ed-riposo{min-height:0;padding:0 0 8px;font-size:var(--t-p);font-style:normal}\n.ed-tab:has(.ed-tend:not([hidden])) .ed-giorno:has(.ed-tend:not([hidden])),.ed-tab .ed-es:has(.ed-tend:not([hidden])){position:relative;z-index:5}\n.ed-modi{gap:10px}\n.ed .ed-giorni-sett{gap:6px;max-width:440px;margin-top:14px}\n.ed .ed-giorni-sett .chip{min-height:42px;padding:0;font-size:var(--t-s)}\n.ed-ogni{gap:12px;margin-top:14px}\n.ed-ciclo{gap:10px;margin-top:14px}\n.ed-ciclo-n{text-align:center}\n.ed-ciclo-eti{font-size:var(--t-s)}\n.ed-cal{max-width:440px;margin:14px 0}\n.ed-cal-mese{font-size:var(--t-b);font-weight:800}\n.ed-cal-griglia{gap:6px}\n.ed-cal-gs{font-size:var(--t-xs)}\n.ed-cal-g{min-height:44px;border:0;border-radius:14px;background:var(--fondo-riga);box-shadow:var(--rilievo);font-size:var(--t-p);font-weight:700}\n.ed-cal-g.oggi{box-shadow:var(--rilievo),inset 0 0 0 2px var(--pieno)}\n.ed-cal-g.si{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno)}\n.ed-prossimi{gap:8px}\n.ed-prossimi .ed-pross{min-height:40px;padding:0 12px;border:0;border-radius:var(--r-pill);background:var(--bg-hover);font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n.ed-prossimi .ed-pross.si{background:var(--sf,var(--pieno));color:var(--su-pieno)}\n.ed-sett-lista{gap:0;padding:8px 6px;border:0;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo)}\n.ed-sl-riga,.ed-sl-riga+.ed-sl-riga{min-height:40px;align-items:center;padding:4px 12px;border:0;border-radius:var(--r-pill);background:none}\n.ed-sl-riga.oggi{background:var(--bg-hover)}\n.ed-sl-giorno{font-size:var(--t-s);color:var(--text-muted)}\n.ed-sl-wk{font-size:var(--t-p);font-weight:600}\n.ed-sl-lista{padding:0;border:0;font-size:var(--t-s);font-weight:600}\n.ed-sl-lista.on{padding:0;border:0;color:var(--accent);font-weight:800}\n.ed-lib-filtri{gap:8px;margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:center}\n.ed-lib-filtri .campo{flex:1 1 240px;min-width:0;margin:0}\n.ed-lib-cerca{border-radius:var(--r-pill)!important;padding:0 20px!important}\n.ed-lib-filtro{min-height:var(--tocco);margin:0;padding:0 16px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo);color:var(--text-secondary);font-size:var(--t-p);font-weight:700}\n.ed-lib-filtro.on{background:var(--sf,var(--pieno));box-shadow:var(--rilievo-pieno);color:var(--su-pieno);font-weight:800}\n.ed-lib-nuovo{gap:8px;margin:0 0 14px}\n.ed-lib-voce{margin:0 0 10px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo)}\n.ed-lib-testa,.ed-lib-var .ed-lib-testa{min-height:52px;gap:10px;padding:8px 18px 8px 20px}\n.ed-lib-nome,.ed-lib-var .ed-lib-nome{font-size:var(--t-b);font-weight:700;color:var(--text-primary)}\n.ed-lib-voce.ed-lib-var{margin-left:22px}\n.ed-lib-testa .ed-freccia{font-size:0;color:var(--text-muted);transform:none;width:20px;height:20px;display:grid;place-items:center}\n.ed-lib-corpo,.ed-lib-var .ed-lib-corpo{padding:2px 14px 14px}\n.ed-lib-nomecampo{margin:0 0 10px}\n@media(max-width:899px){\n.ed.in-pagina .ed-indietro{display:grid}\n.ed-nav{padding:6px 16px 32px}\n.ed-pane{padding:4px 16px 110px}\n.ed .ed-tab .ed-tasto{min-width:32px}\n.ed-tab .ed-maniglia,.ed-maniglia.solo-tel{flex-basis:28px}\n.ed-tab .ed-es-riga::before{flex-basis:18px}\n}\n@media(max-width:359px){\n.pagina,body.in-routine .pagina,.ed-nav,.ed-pane,.ed-top{padding-left:10px;padding-right:10px}\n.ed-top{gap:7px}\n.ed .salva.pubblica{padding:0 13px}\n#gruppo .gnuovo{grid-template-columns:minmax(0,1fr) 74px}\n#gruppo .gnuovo .schbtn{grid-column:1/-1}\n}\n@media(min-width:760px){\n#gruppo{inset:0;width:min(600px,calc(100vw - 40px));height:fit-content;max-height:min(88vh,860px);margin:auto;border-radius:var(--r-foglio)}\n#gruppo .chiusura-box{padding:22px 24px 24px}\n#gruppo .chiusura-box::before{content:none}\n}\n@media(min-width:900px){\n.ed-top{padding:16px 24px 10px}\n.ed-tit{font-size:var(--t-xl)}\n.ed-corpo{grid-template-columns:340px minmax(0,1fr);gap:0}\n.ed-nav{padding:6px 12px 40px 24px}\n.ed-pane{padding:4px 28px 110px 20px}\n.ed-pane>*{max-width:760px}\n#edNav .ed-riga:has(.ed-voce.on){background:var(--bg-hover);box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--pieno)}\n}\n@media(hover:hover){\n.btn:hover,.schbtn:hover,.chip:hover,.ed-indietro:hover,.vnav-btn:hover,#wlist .wkbar:hover,#wlist .schriga:hover,#wlist .med:hover,.tavvia:hover,#wlist .condesc:hover,#edNav .ed-riga:hover,.ed-lib-filtro:hover,.salva:hover{filter:var(--luce)}\n.chip.sel:hover,.btn-ok:hover,.ed-ok:hover{color:var(--su-pieno)}\n#wlist .condesc:hover{background:var(--fondo-riga)}\n#edNav .ed-voce:hover{background:none}\n#edNav .ed-voce.ed-lib-link:hover{background:var(--blu-pieno)}\n#edNav .ed-freccia:hover,#edNav .ed-pennino:hover,.ed .ed-tab .ed-tasto:hover,.ed .ed-tab-sett .ed-piumeno:hover,.ed-tend-voce:hover{background:var(--bg-hover);filter:none}\n}\n.solo-pc{display:none!important}\n@media(max-width:374px){\n.ed-tab .ed-x{display:none}\n}\n#wlist .contempo{position:relative;cursor:pointer}\n#wlist .tab-i .tabr:not(.capo) .tabc.val.contempo{display:flex;align-items:center;justify-content:flex-end;gap:8px;min-height:36px;padding:0 10px 0 14px;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo)}\n#wlist .contempo:active{filter:var(--luce)}\n#wlist .contempo:focus-visible{outline-offset:2px}\n#wlist .orol{position:static;flex:0 0 18px;width:18px;height:18px;transform:none;color:var(--accent)}\n#wlist .grpeti.contempo{display:flex;align-items:center;gap:8px;min-height:34px;margin-left:4px;padding:0 10px 0 14px;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:var(--rilievo)}\n#wlist .tab-i .eti>.desfrec{position:static;flex:none;margin:0 4px 0 0}\n#wlist .tab-i .condesc:not(.capo):not(.recgiu){padding-right:16px}\n#wlist .tab-i .condesc:not(.capo):not(.recgiu):has(>.val.contempo),#wlist .tab-i .tabr:not(.capo):not(.recgiu):has(>.val.contempo){padding-right:8px}\n#wlist .mscelta>:not(.schcapo):not(.medq){display:none!important}\n#wlist .medq{display:grid;gap:9px;padding:2px 0 4px}\n#wlist .medq p{margin:0 0 2px 9px;font-size:var(--t-s);font-weight:700;color:var(--text-secondary)}\n#wlist .medv{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;padding:8px 18px;border:0;border-radius:var(--r-riga);background:var(--fondo-riga);box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--accent);text-align:left;font:inherit;font-size:var(--t-b);font-weight:700;color:var(--text-primary);cursor:pointer}\n#wlist .medv small{flex:0 0 58px;font-size:var(--t-s);font-weight:800;color:var(--accent)}\n#wlist .medv:active{transform:translateY(2px)}\n:root:root:root:root{--t-p:16.8px;--t-xs:14.4px;--t-s:15.6px;--t-m:18px;--t-b:19px;--t-l:22px;--t-xl:29px}\n#wlist{--t-p:.875rem;--t-xs:.75rem;--t-s:.8125rem;--t-m:.9375rem;--t-b:1rem;--t-l:1.1875rem;--t-xl:1.625rem;zoom:1.18}\n.pagina,body.in-routine .pagina{padding:2px 10px 16px}\n#wlist .grp{padding:5px 6px 7px;font-size:17px}#wlist .col-sx>.grp:first-child{padding-top:5px}\n#wlist .col>.tab,#wlist .schgr>.tab{margin:0 0 11px;padding:7px 7px 9px;border-radius:22px}\n#wlist .tab-oggi,#wlist .col>.tab.tab-oggi{border:0;box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--accent)}\n#wlist .tab-i{gap:4px}#wlist .grpcorpo{gap:4px}\n#wlist .schcapo,#wlist .schcapo.conmed{min-height:32px;padding:0 2px 1px 8px}#wlist .schcapo .tabc,#wlist .tabr.schcapo .tabc{font-size:17px}#wlist .tabr.schcapo .tabc.val{font-size:14px}\n#wlist .med,#wlist .tavvia-rec{height:29px;margin:0;padding:0 12px;font-size:12.5px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}#wlist .med.on{box-shadow:0 2px 0 var(--pieno-labbro)}\n#wlist .tab-i .tabr:not(.capo):not(.recgiu){grid-template-columns:minmax(0,1fr) fit-content(64%);gap:8px;min-height:33px;padding:3px 13px 3px 5px;border-radius:17px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n#wlist .tab-i .tabr:not(.capo) .tabc.eti{gap:8px;padding:0;font-size:15px}\n#wlist .tab-i .tabr.condesc:not(.capo) .tabc.eti{display:flex}\n#wlist .tab-i .tabr:not(.capo):not(.recgiu) .eti::before{flex:0 0 23px;width:23px;height:23px;margin:0;font-size:12px}\n#wlist .tab-i .tabr:not(.capo) .tabc.val{padding:0;font-size:15px}\n#wlist .tab-i .tabr:not(.capo) .tabc.val.contempo{min-height:27px;gap:6px;padding:1px 7px 1px 11px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n#wlist .tab-i .tabr:not(.capo):not(.recgiu):has(>.val.contempo),#wlist .tab-i .condesc:not(.capo):not(.recgiu):has(>.val.contempo){padding-right:4px}#wlist .tab-i .condesc:not(.capo):not(.recgiu){padding-right:13px}\n#wlist .orol{flex:0 0 16px;width:16px;height:16px}\n#wlist .grpbox{gap:4px;margin:1px 0;padding:5px 5px 6px;border-radius:19px}#wlist .grpbox+.grpbox{box-shadow:none}#wlist .grpbox .grpbox{padding:4px 0 0}\n#wlist .grpeti{margin:0 0 0 8px;padding:0;font-size:13px}#wlist .grpeti.contempo{min-height:27px;margin-left:3px;padding:1px 8px 1px 12px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n#wlist .tab:not(:has(.schcapo .val))>.recgiu.contimer{position:absolute;top:7px;right:8px;display:block}\n#wlist .recgiu .tabc,#wlist .contimer .tabc{gap:7px;min-height:32px;padding:0;background:none}#wlist .recval{margin:0;font-size:15px}#wlist .contimer .tavvia-rec{height:29px;margin:0;padding:0 12px;font-size:12.5px;box-shadow:0 2px 0 var(--blu-labbro)}\n#wlist .contimer .tabc .recval{order:2}#wlist .recgiu:not(.contimer) .tabc{padding:0 8px;min-height:0;font-size:13.5px}\n#wlist .tab-w .capo .tabc{padding:1px 8px 4px;font-size:17px}\n#wlist .tab-w .tabr{grid-template-columns:54px repeat(var(--wcol,2),minmax(0,1fr));gap:6px;min-height:27px;padding:0 10px}#wlist .tab-w .tabc{font-size:14px}\n#wlist .tab-w .tabr.oggi{min-height:33px;margin:2px 0 4px;border-radius:17px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro),inset 0 0 0 1.5px var(--pieno)}\n#wlist .wkbar{min-height:42px;margin:2px 0 10px;padding:0 9px 1px 18px}#wlist .wkbar-nome{font-size:15px}#wlist .wkbar-frec{width:26px;height:26px;display:flex;align-items:center;justify-content:center}\n#wlist .schlista{padding:0}#wlist .schgr{margin:0 0 11px;border:0;border-radius:0;overflow:visible}\n#wlist .schtipo{padding:0 8px 5px;background:none;font-size:13px}\n#wlist .schriga{min-height:40px;margin:0 0 5px;padding:2px 17px;border:0;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}#wlist .schriga::before,#wlist .schape .schcapo .tabc:first-child::before{content:none}#wlist .schriga:active{background:var(--fondo-riga)}\n#wlist .schnome{font-size:15px}#wlist .schgio{margin:0;font-size:12.5px}\n#wlist .schgr>.schape{margin:0 0 7px;border-radius:22px;box-shadow:var(--rilievo),inset 0 0 0 1.5px var(--accent)}#wlist .schape .schcapo{min-height:34px;padding-right:10px}#wlist .schape:not(:has(.schcapo .val))>.recgiu.contimer{top:8px;right:34px}\n#wlist .prepbanda{margin:0 0 12px;padding:10px 15px 11px;border-radius:20px;box-shadow:inset 0 0 0 1.5px var(--arancio-bordo),0 3px 0 var(--arancio-labbro)}#wlist .prepbanda-eti{font-size:16px}#wlist .prepbanda-evento{font-size:20px}\n#wlist .medq{gap:5px;padding:2px 0;border:0}#wlist .medq p{margin:0 0 2px 8px;font-size:13.5px}#wlist .medv{min-height:42px;margin:0;padding:5px 15px;border-radius:21px;font-size:15px}#wlist .medv small{flex:0 0 58px;font-size:13px}\n#gruppo .chiusura-box{padding:9px 16px calc(16px + env(safe-area-inset-bottom))}.descbox .desctit,#gruppo .chiusura-tit{font-size:24px}\n.tavvia{min-height:38px;font-size:18px}.desctesto{font-size:22px;line-height:1.5}\n#gruppo .gchips{gap:8px;margin:10px 0 3px}#gruppo .chip{min-height:36px;padding:0 14px}#gruppo .gtesta{margin-top:10px}#gruppo .gtesta .campo{min-height:40px}#gruppo .commento-lab{margin:12px 0 6px}#gruppo .glista{gap:5px;margin-bottom:9px}#gruppo .grigar{min-height:38px;padding:3px 14px 3px 9px}#gruppo .grigar input{flex-basis:23px;width:23px;height:23px}#gruppo .btn{min-height:40px;font-size:18px}#gruppo .btn-del{background:none;box-shadow:none}\n.chip.gcopia,.ed .salva.pubblica:not(.fatto):not(.err){color:var(--su-pieno)}.ed,#gruppo{--blu:var(--azzurro)}\n.ed-top{padding:6px 12px 6px;padding-top:calc(6px + env(safe-area-inset-top))}.ed-tit{font-size:21.6px}\n.ed-indietro{width:36px;height:36px;flex-basis:36px;font-size:26.4px}\n.ed .schbtn,.ed .salva.pubblica{min-height:36px;padding:0 14px;border-radius:var(--r-pill);font-size:16.8px}.ed-ok:hover{color:var(--su-pieno)}\n.ed-nav{padding:2px 12px 24px}#edNav .ed-sez,#edNav .ed-sub{margin:11px 6px 5px}#edNav .ed-sess{margin:8px 6px 4px}\n#edNav .ed-riga{margin:0 0 5px;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}#edNav .ed-voce{min-height:39px;padding:4px 4px 4px 16px;font-size:18px}\n#edNav .ed-voce.ed-lib-link,#edNav .ed-voce.ed-lib-link.on{min-height:42px;margin:0 0 8px;padding:3px 14px 5px 7px;color:#fff;font-weight:800;background:var(--blu-pieno)}#edNav .ed-lib-link svg{flex-basis:30px;width:30px;height:30px;padding:6px;color:#fff}\n#edNav .ed-voce.piu{min-height:36px;margin:0 0 4px;font-size:16.2px}#edNav .ed-voce.ed-finite{min-height:34px}#edNav .ed-freccia,#edNav .ed-pennino{flex-basis:36px;width:36px;height:38px}\n.ed-anteprima{margin:-1px 8px 8px;padding:7px 14px}.ed-ant-riga{padding:2px 0}\n.ed-pane{padding:2px 12px 80px}.ed-h{margin:0 4px 6px;font-size:24px}.ed-sotto{margin-bottom:7px}.ed-sez-pag{margin:13px 4px 6px}\n.ed .ed-lib-filtro,.ed .campo.ed-lib-cerca{min-height:38px}.ed-lib-filtri{gap:6px;margin-bottom:8px}\n.ed-lib-voce{margin-bottom:5px;border-radius:20px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}.ed-lib-testa,.ed-lib-var .ed-lib-testa{min-height:39px;padding:4px 14px 4px 16px}.ed-lib-nome,.ed-lib-var .ed-lib-nome{font-size:18px}\n.ed-tab-sett{gap:5px}.ed-tab-sett .ed-giorno,.ed-tab-sett .ed-giorno:nth-child(2){padding:1px 5px 6px 14px;border-radius:21px}.ed-tab-sett .ed-giorno.riposo{padding-bottom:3px}.ed-tab-sett .ed-giorno-testa{min-height:36px}.ed .ed-tab-sett .ed-piumeno{width:34px;min-width:34px;min-height:34px;font-size:24px}.ed .ed-tab-sett .ed-giorno-campi .campo{min-height:36px;padding:7px 12px;font-size:17.4px}.ed-tab-sett .ed-riposo{padding-bottom:5px}\n.ed-modi .chip,.ed-giorni-sett .chip,.ed .ed-giorni-sett .chip{min-height:35px;font-size:16.2px}.ed-sl-riga,.ed-sl-riga+.ed-sl-riga{min-height:30px;padding:2px 12px}\n@media(min-width:900px){.ed-corpo{grid-template-columns:320px minmax(0,1fr)}.ed-nav{padding:4px 12px 30px 18px}.ed-pane{padding:4px 22px 60px 16px}.ed-top{padding:10px 18px 8px}#edNav .ed-voce.on,#edNav .ed-voce.ed-lib-link.on{background:none}#edNav .ed-voce.ed-lib-link.on{background:var(--blu-pieno)}}\n@media(max-width:359px){.pagina,body.in-routine .pagina{padding-left:6px;padding-right:6px}}\n.ed-tab{padding:6px 7px 9px;border-radius:22px}.ed-tab-capo{margin-bottom:5px}.ed .ed-tab-capo .campo{min-height:38px;font-size:20.4px}.ed .ed-tab-capo .ed-rec .campo{min-height:34px;font-size:18px}\n.ed-tab .ed-es-lista{gap:4px}.ed-tab .ed-es-lista .ed-es,.ed-tab .ed-es-lista .ed-es:first-child{border-radius:18px;box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro)}\n.ed-tab .ed-es-riga{min-height:37px;padding:0 4px}.ed-tab .ed-es-riga::before{font-size:15px}.ed-tab .ed-maniglia,.ed-maniglia.solo-tel{min-height:36px}.ed-tab .ed-es-riga textarea.campo{min-height:34px;padding:6px 6px;font-size:18px}\n.ed .ed-tab .ed-tasto{min-width:32px;min-height:35px}.ed .ed-tab .ed-lati,.ed .ed-tab .ed-in-gruppo{min-height:30px;padding:0 12px}.ed-tab .ed-es>.ed-grp{padding:6px 13px 0}\n#wlist .grp,#wlist .tab-w .capo .tabc{text-transform:lowercase}#wlist .grp::first-letter,#wlist .tab-w .capo .tabc::first-letter{text-transform:uppercase}\n.qui-ora{outline:1.5px solid var(--accent);outline-offset:0}\n.tmr{gap:16px}.tmr-tempo{display:grid;place-items:center;width:min(74vw,310px,46vh);aspect-ratio:1;border:13px solid var(--pieno);border-radius:50%;background:var(--bg-surface);box-shadow:0 4px 0 var(--labbro);font-size:min(19vw,82px,13vh)}\n.tmr.pausa .tmr-tempo{border-color:var(--blu-pieno)}.tmr.fermo .tmr-tempo{border-color:var(--seg-on)}.tmr-btn .btn{min-height:48px;font-size:20.4px}.tmr-btn{gap:10px}\n.pagina,body.in-routine .pagina{padding:1px 9px 12px}\n#wlist .grp{padding:4px 6px 5px;font-size:16px}#wlist .col>.tab,#wlist .schgr>.tab{margin-bottom:8px;padding:5px 6px 7px;border-radius:19px}\n#wlist .tab-i,#wlist .grpcorpo{gap:3px}#wlist .tab-i .tabr:not(.capo):not(.recgiu){min-height:28px;padding-top:1px;padding-bottom:1px;border-radius:15px}\n#wlist .schcapo,#wlist .schcapo.conmed{min-height:28px}#wlist .schcapo .tabc,#wlist .tabr.schcapo .tabc{font-size:16px}#wlist .med,#wlist .tavvia-rec,#wlist .contimer .tavvia-rec{height:25px;padding:0 10px;font-size:12px}\n#wlist .tab-i .tabr:not(.capo) .tabc.eti,#wlist .tab-i .tabr:not(.capo) .tabc.val{font-size:15.6px;line-height:1.2}#wlist .tab-i .tabr:not(.capo):not(.recgiu) .eti::before{flex-basis:20px;width:20px;height:20px;font-size:11.5px}\n#wlist .tab-i .tabr:not(.capo) .tabc.val.contempo{min-height:23px;padding:0 6px 0 10px}\n#wlist .grpbox{gap:3px;margin:0;padding:3px 4px 4px;border-radius:17px}#wlist .grpeti.contempo{min-height:23px}\n#wlist .recgiu .tabc,#wlist .contimer .tabc{min-height:28px}#wlist .tab:not(:has(.schcapo .val))>.recgiu.contimer{top:5px}\n#wlist .tab-w .tabr{min-height:23px}#wlist .tab-w .tabr.oggi{min-height:28px;border-radius:15px}#wlist .tab-w .capo .tabc{padding-bottom:2px;font-size:16px}\n#wlist .wkbar{min-height:36px;margin-bottom:8px}#wlist .schriga{min-height:34px;margin-bottom:4px}#wlist .schgr{margin-bottom:8px}#wlist .medv{min-height:36px}\n.descbox,.descbox:focus-visible{border-radius:0;background:var(--bg-app);box-shadow:none}.desctop{border:0;background:var(--bg-app)}.descbox .desctit{font-size:27px}\n.descx{width:46px;height:46px;padding:0 0 3px;border-radius:50%;background:var(--tondo);box-shadow:var(--rilievo-tondo);color:var(--text-primary);font-size:27px}.descx:active{background:var(--tondo);transform:translateY(2px)}\n@media(min-width:1000px){.vslot:not(:fullscreen),.vnav{max-width:915px}}\n#wlist .tabr[data-desces]:active{background:var(--fondo-riga);filter:var(--luce)}\n.confine{}\n:root{--c1:#6d90ff;--c2:#2fbfa9;--c3:#6cc046;--c4:#e0b12a;--c5:#f08a4b;--c6:#ee6a92;--c7:#9d7af0;--c8:#8b96a6;--verso:#000;--tinta:48%;--tinta-su:69%;--tinta-labbro:46%;--tinta-testo:42%;--font-num:var(--font)}\n:root[data-theme=\"light\"]{--c1:#3b6ae0;--c2:#159a88;--c3:#4b9a2c;--c4:#c9930a;--c5:#e06a28;--c6:#d2416b;--c7:#7d52d9;--c8:#6b7584;--verso:#fff;--tinta:34%;--tinta-su:68%;--tinta-labbro:58%;--tinta-testo:34%}\n.k0{--k:var(--text-muted)}.k1{--k:var(--c1)}.k2{--k:var(--c2)}.k3{--k:var(--c3)}.k4{--k:var(--c4)}.k5{--k:var(--c5)}.k6{--k:var(--c6)}.k7{--k:var(--c7)}.k8{--k:var(--c8)}\nhtml,body{background:var(--bg-app)}body{color:var(--text-primary);font-family:var(--font)}\n.btn,.top .btn{min-height:30px;padding:0 11px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-size:12px;font-weight:700}\n.btn-primary,.top .btn-primary{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno);font-weight:800}\n.btn-danger{background:none;box-shadow:none;color:var(--rosso-testo)}\n.top{gap:6px;padding-block:5px 7px}\n.top-actions{gap:5px}#btn-settings,#btn-chiudi{width:30px;padding:0;border-radius:50%;background:var(--tondo);box-shadow:inset 0 0 0 1px var(--border-subtle),0 2px 0 var(--labbro-tondo);font-size:14px}\n.btn:active,.d-nav>button:active,.icon-btn:active{transform:translateY(2px)}\n.modo,.seg{gap:2px;padding:3px;border:0;border-radius:var(--r-pill);background:var(--seg)}\n.modo button,.seg button{min-height:27px;padding:0 11px;border:0!important;border-radius:var(--r-pill);background:none;font-size:12px;font-weight:700;color:var(--text-secondary)}\n.modo button[aria-pressed=\"true\"],.seg button[aria-pressed=\"true\"]{background:var(--seg-on);box-shadow:inset 0 0 0 1px var(--seg-on-bordo),0 1px 0 var(--labbro);color:var(--text-primary);font-weight:800}\nbody.date .modo button{height:30px}\n.top .chips{gap:2px 10px}.chip{padding:0;border:0;background:none;font-size:11.5px;font-weight:600;color:var(--text-secondary)}.chip b{font-size:11.5px;font-weight:800;color:var(--text-primary)}\n.dot{background:var(--k)!important}.dot.k0{background:none!important;box-shadow:inset 0 0 0 2px var(--text-muted)}\n.daytabs{gap:5px;padding-bottom:7px}\n.daytabs button{min-height:31px;padding:0 2px;border:0;border-radius:12px;background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-size:12px;font-weight:700;color:var(--text-secondary)}\n.daytabs button[aria-pressed=\"true\"]{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno);font-weight:800}\nbody.date .daytabs button{min-height:42px}body.date .daytabs button[aria-pressed=\"true\"],body.date .daytabs button[aria-pressed=\"true\"] b{color:var(--su-pieno)}\n.d-nav b{font-weight:800}\n.d-nav>button,#d-piu,#d-chiudi,.icon-btn{width:34px;height:34px;padding:0 0 2px;border-radius:50%;background:var(--tondo);box-shadow:inset 0 0 0 1px var(--border-subtle),0 2px 0 var(--labbro-tondo);color:var(--text-primary);font-size:20px}\n.d-nav>button:hover:not(:disabled),.icon-btn:hover{background:var(--tondo);filter:var(--luce)}\n#d-piu{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno);font-weight:700}#d-piu:hover:not(:disabled){background:var(--sf,var(--pieno))}\n.d-menu{padding:6px;border:0;border-radius:var(--r-pannello);background:var(--bg-surface-elevated);box-shadow:inset 0 1px 0 var(--filo),var(--ombra-foglio)}.d-menu button{min-height:44px;border-radius:14px;font-weight:700}.d-menu button+button{border-top:0}.d-menu button:hover{background:var(--bg-hover)}\n.board-wrap{border:0;border-radius:var(--r-pannello);background:var(--bg-surface);box-shadow:var(--rilievo);scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}\n.board-head,.corner,.gutter{background:var(--bg-surface)}.board-head{border-bottom-color:var(--border-subtle)}\n.dayhead,.col{border-left-color:var(--border-subtle)}.board.single .col,.board.single .dayhead{border-left:0}\n.dname{font-weight:800}.dsum,.wd-num{font-weight:600}\n.board:not(.single) .dayhead.is-today .dname{padding:1px 7px;margin-left:-3px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));color:var(--su-pieno)}.board:not(.single) .dayhead.is-today .wd-num{color:inherit}\n.hlabel{font-weight:700;color:var(--text-secondary)}.hlabel.half{font-weight:600;color:var(--text-muted)}\n.col.is-today{background-color:color-mix(in srgb,var(--pieno) 5%,transparent)}.board.single .col.is-today{background-color:transparent}\n.vers{gap:5px}.vers button,.vers input{border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-weight:700}.vers .on{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno)}\n.nowline,.nowline::before{background:var(--rosso)}\n.task,.wses{--kp:color-mix(in srgb,var(--k) var(--tinta),var(--verso));--fb:color-mix(in srgb,var(--kp) var(--tinta-su),var(--riga-giu))!important;border:0;border-radius:12px;background:var(--fb)!important;color:var(--text-primary)!important;box-shadow:inset 0 1px 0 var(--filo),inset 0 -3px 0 color-mix(in srgb,var(--k) var(--tinta-labbro),var(--labbro))}\n.task.k0,.wses.k0{--fb:var(--riga-su)!important}\n.board.single .task{padding-left:12px}.task.compact{border-radius:9px}\n.t-title{font-weight:800}.t-time,.t-check{font-weight:700;color:color-mix(in srgb,var(--k) var(--tinta-testo),var(--text-primary));opacity:1}\n.t-notes{opacity:1;color:color-mix(in srgb,var(--text-primary) 82%,var(--k))}\n.task.editing{box-shadow:0 0 0 2px var(--bg-app),0 0 0 4px var(--pieno)}.task.dragging,.mark.dragging{outline-color:var(--pieno)}\n.wses.fatta{opacity:1}.wses.fatta .wtop .t-title{color:var(--text-secondary);text-decoration:line-through;text-decoration-thickness:2px}\n.wpiu,:root[data-theme=\"dark\"] .wpiu{position:relative;width:22px;height:22px;border-radius:50%;background:var(--tondo);box-shadow:inset 0 0 0 1px var(--border-subtle),0 2px 0 var(--labbro-tondo);color:var(--text-primary);font-size:0}\n.wpiu::before{content:\"\";position:absolute;inset:0;margin:auto;width:10px;height:10px;background:linear-gradient(currentColor,currentColor) center/10px 2px no-repeat,linear-gradient(currentColor,currentColor) center/2px 10px no-repeat}\n.witems li{font-weight:600}.witems li.ev{color:color-mix(in srgb,var(--azzurro) 82%,var(--text-primary))}\n.mark::before{border-top:2px dashed var(--k)}\n.mark-label{border:0;background:color-mix(in srgb,color-mix(in srgb,var(--k) var(--tinta),var(--verso)) 62%,var(--bg-surface-elevated));box-shadow:inset 0 0 0 1.5px var(--k);color:var(--text-primary)}.mark-label b{font-weight:800}\n.sel-preview,.hover-slot{border-style:dashed;border-radius:10px}\n.backdrop{background:var(--velo)}\n.drawer{border:0;background:var(--bg-surface);box-shadow:inset 0 1px 0 var(--filo),var(--ombra-foglio)}.drawer h2{font-size:19px}\n.drawer-foot{border-top-color:var(--border-subtle)}.drawer-foot .btn,.add-row .btn,.linked-actions .btn,.danger-zone .btn{min-height:38px;padding:0 16px;font-size:14px}\ninput[type=\"text\"],input[type=\"time\"],select,textarea{border:1.5px solid var(--border-subtle);border-radius:var(--r-campo);background:var(--campo)}\ninput:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:none}\n.field>span,.field-label{font-size:13px;letter-spacing:0;text-transform:none;color:var(--text-secondary)}\n#f-title{padding:6px 0;border:0;border-bottom:1.5px solid var(--border-strong);border-radius:0;background:none;font-size:19px;font-weight:800}\n.drawer .seg button{min-height:34px;font-size:13px}\n.cat-btn,.daypick button{min-height:36px;padding:0 13px;border:0;border-radius:var(--r-pill);background:var(--fondo-tasto);box-shadow:inset 0 1px 0 var(--filo),0 2px 0 var(--labbro);font-weight:700;color:var(--text-secondary)}\n.cat-btn[aria-pressed=\"true\"],.daypick button[aria-pressed=\"true\"]{background:var(--sf,var(--pieno));box-shadow:0 2px 0 var(--pieno-labbro);color:var(--su-pieno);font-weight:800}\n.cat-btn[aria-pressed=\"true\"] .dot{box-shadow:0 0 0 2px var(--su-pieno)}\n.cat-row,.linked-box{border:0;border-radius:var(--r-pannello);background:var(--fondo-riga);box-shadow:var(--rilievo)}.linked-box{background:var(--blu-velo);box-shadow:none}\n.danger-zone{border-top-color:var(--border-subtle)}\n.toast{padding:5px 5px 5px 16px;border-radius:var(--r-pill);background:var(--bg-surface-elevated);color:var(--text-primary);box-shadow:inset 0 0 0 1px var(--border-strong),0 3px 0 var(--labbro),var(--ombra-foglio);font-weight:700}\n.toast-btn{color:var(--accent)}#toast-undo{min-height:32px;padding:0 14px;border-radius:var(--r-pill);background:var(--sf,var(--pieno));color:var(--su-pieno)}\n@media(max-width:999px){.drawer,.drawer.vicino{left:0;right:0;top:auto;bottom:0;width:auto;max-height:calc(100% - 34px);border-radius:var(--r-foglio) var(--r-foglio) 0 0;overflow:hidden}.drawer-head{position:relative;padding-top:18px}.drawer-head::before{content:\"\";position:absolute;left:50%;top:7px;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:var(--border-strong)}}\n@media(min-width:1000px){.drawer{border-radius:var(--r-foglio) 0 0 var(--r-foglio)}.drawer.vicino{border:0;border-radius:var(--r-foglio)}.modo button{padding:0 14px}}\n@media(max-width:379px){.top{gap:4px}.top-actions{gap:3px}.top .btn{padding:0 8px;font-size:11px}#btn-settings,#btn-chiudi{width:28px;padding:0}.modo button{padding:0 8px;font-size:11.5px}}\n@media(max-width:479px){body:not(.date) .top{gap:4px}body:not(.date) .top .top-actions{gap:4px}body:not(.date) .top .btn{padding:0 9px;font-size:11.5px}#btn-settings,#btn-chiudi,.top #btn-settings,.top #btn-chiudi{width:29px;padding:0!important}body:not(.date) .modo button{padding:0 9px;font-size:11.5px}}\n@media(max-width:379px){body:not(.date) .top{gap:3px}body:not(.date) .top .top-actions{gap:2px}body:not(.date) .top .btn{padding:0 6px;font-size:10.5px}body:not(.date) .modo button{padding:0 6px;font-size:10.5px}#btn-settings,#btn-chiudi,.top #btn-settings,.top #btn-chiudi{width:26px}}\n@media(max-width:479px){body.date .top{gap:3px}body.date .modo button{padding:0 9px;font-size:12px}body.date .d-nav{gap:3px}.d-nav b{min-width:0;font-size:12.5px;letter-spacing:-.02em}.d-nav>button,#d-piu,#d-chiudi{flex:0 0 29px;width:29px;height:29px;font-size:17px}.d-nav .spacer{flex:1}}\n@media(max-width:379px){body.date .modo button{padding:0 6px;font-size:11px}.d-nav b{font-size:11px}.d-nav>button,#d-piu,#d-chiudi{flex-basis:26px;width:26px;height:26px}}\n" };
/* due pezzi che il suo stile ha in piu': la card arancio dell'avanzamento (dentro ci vanno la barra e il conto di sempre) e le icone nel menu */
const STILE_ICONE = { Checklist: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.5 2.5 4.7-5.2"/>', 'Routine fissa': '<path d="M17 3l3.5 3.5L17 10M20 6.5H8A4 4 0 0 0 4 10.5V12M7 21l-3.5-3.5L7 14M4 17.5h12a4 4 0 0 0 4-4V12"/>', Giorno: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>', Settimana: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9.3 10v10M14.7 10v10M8 3v4M16 3v4"/>', Editor: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', Storico: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>', 'Weekly Review': '<path d="M5 20V11M12 20V4M19 20v-6"/>', Clienti: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>', Impostazioni: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M18 6l-1.8 1.8M7.8 16.2L6 18"/>' };
function cardConto() {
  const n = $('pconta'); if (!n || $('conto')) return;
  const z = el('section', 'conto'); z.id = 'conto'; z.appendChild(document.querySelector('.prog')); z.appendChild(n); document.querySelector('main').prepend(z);
}
function iconeMenu(m) {
  for (const b of m.children) { const i = STILE_ICONE[b.firstChild.textContent]; if (i) b.insertAdjacentHTML('afterbegin', '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + i + '</svg>'); }
}
function vesti(doc) {
  let s = doc.getElementById('stileGab'); doc.documentElement.dataset.stile = 'gab';
  if (doc === document) { cardConto(); const m = $('metaTema'); if (m) m.content = chiaroOra() ? '#e3e8f0' : '#181e2c'; }
  /* col colore dei dettagli scelto da lui, il pieno dei tasti lo segue */
  const t = STILE.colori + (doc === document ? STILE.app : STILE.cornici.split('.confine{}')[doc.getElementById('wlist') ? 0 : 1]) + (pregiato() ? ':root:root:root:root:root{--pieno:' + PV.mod.tinta + ';--pieno-labbro:color-mix(in srgb,' + PV.mod.tinta + ' 62%,#000);--su-pieno:' + SU_SF + '}' : PV.mod.tinta ? ':root:root:root:root:root{--pieno:var(--accent);--pieno-labbro:color-mix(in srgb,var(--accent) 62%,#000);--su-pieno:' + (chiaroOra() ? '#fff' : '#0e1116') + '}' : '');
  if (!s) { s = doc.createElement('style'); s.id = 'stileGab'; } if (s.textContent !== t) s.textContent = t; if (doc.head.lastElementChild !== s) doc.head.appendChild(s);
}
function tingi(doc, editor, date) {
  vesti(doc);
  const st = doc.documentElement.style, t = PV.mod.tinta || '', v = t && leggibile(t, chiaroOra());
  const metti = (k, x) => (v ? st.setProperty(k, x) : st.removeProperty(k));
  metti('--accent', v);
  const p = pregiato(); if (p) { doc.documentElement.dataset.sf = 1; st.setProperty('--sf', p[2]); st.setProperty('--su-sf', SU_SF); } else { delete doc.documentElement.dataset.sf; st.removeProperty('--sf'); st.removeProperty('--su-sf'); }
  if (editor) { metti('--accent-fg', chiaroOra() ? '#ffffff' : '#0e1116'); metti('--accent-soft', 'color-mix(in srgb,' + v + ' 20%,' + (chiaroOra() ? '#ffffff' : '#14171c') + ')'); }
  else if (doc === document) metti('--accent-scuro', t && leggibile(t, false));
}
function tingiCornice(f) { try { if (f.contentDocument && f.contentDocument.documentElement) { const d = f.parentNode.dataset.ed === 'date'; tingi(f.contentDocument, f.id !== 'wframe' && !d, d); } } catch (e) { /* non ancora pronta: ci pensa il suo load */ } }
function paintTinta() { tingi(document); for (const f of document.querySelectorAll('iframe')) tingiCornice(f); }
document.addEventListener('load', e => { if (e.target.tagName !== 'IFRAME') return; tingiCornice(e.target); if (e.target.id !== 'wframe' && altezzaSchede() !== 50) try { e.target.contentWindow.dispatchEvent(new Event('resize')); } catch (x) { /* non e' la sua pagina */ } }, true);      /* vestita, le testate hanno un'altra altezza: rifa' i conti dello spazio */
new MutationObserver(paintTinta).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
/* tinta (0-360), forza (0-1), luce (0-1) */
function daHsv(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return inHex([f(5), f(3), f(1)]); }
function inHsv(x) { const [r, g, b] = inRgb(x).map(y => y / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, v ? d / v : 0, v]; }
let rotella = false;
function sceltaTinta(c) {
  const r = el('div', 'imp tinta'), z = el('div', 'tinte'), ora = PV.mod.tinta || ORO; r.appendChild(el('span', null, 'Colore dei dettagli')); r.appendChild(z); c.appendChild(r);
  for (const [n, x, sf] of TINTE) { if (sf) continue; const b = bt('tin' + (x === ora ? ' on' : ''), '', () => { PV.mod.tinta = x === ORO ? '' : x; salvaPV(); paintMod(); tutto(); }, null, n); b.setAttribute('aria-pressed', x === ora); b.style.background = x; z.appendChild(b); }
  const suo = !TINTE.some(p => p[1] === ora), b = bt('tin arco' + (suo ? ' on' : ''), '', () => { rotella = !rotella; tutto(); }, null, 'Scegli un colore dalla rotella'); b.setAttribute('aria-expanded', rotella); z.appendChild(b);
  { const y = el('div', 'tinte preg'); r.appendChild(y); for (const [n, x, sf] of PREGIATI) { const b = bt('tin' + (x === ora ? ' on' : ''), '', () => { FAI.tinta(x); salvaPV(); tutto(); }, null, n); b.title = n; b.setAttribute('aria-pressed', x === ora); b.style.background = sf; y.appendChild(b); } }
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
  const cambiaT = () => { PV.mod.tinta = daHsv(h, s, v); mostraT(); paintTinta(); b.classList.add('on'); for (const o of r.querySelectorAll('.tin')) if (o !== b) { o.classList.remove('on'); o.setAttribute('aria-pressed', false); } };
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
/* Di base la pool mostra solo le task senza cliente. Le due bolle in basso, «Clients» e «My bus.», aprono li' sopra l'elenco: si sceglie
   uno e si vedono solo le sue task, anche quelle gia' su un giorno (Simone, 27 dicembre 2026). Le tendine in alto non ci sono piu' */
let soloCl = calendar ? 'cal' : ''; calendar = false;      /* '' le mie, 'cli' tutti i clienti, 'mie' tutte le attivita', o l'id di uno. Solo nella pagina Task anche 'gia', le task
   gia' messe in un giorno, e 'cal', gli eventi del calendario: si scelgono dal tasto col calendario (Simone, 28 dicembre 2026). Gli eventi, accesi, si ricordano come prima */
vedeSchedulate = false; const viveT = x => (fattaMenu(x) ? fattaDaPoco(x) : !x.giorno || !schedFatta(x)), taskDiCl = (id, pick) => tstore.tasks.filter(x => x.cliente === id && (pick ? !x.evento && !x.giorno && !fattaMenu(x) : viveT(x))).sort(byMenu);
const scegliSolo = v => { soloCl = v; try { localStorage.setItem(CALENDAR_KEY, v === 'cal' ? '1' : '0'); } catch (e) { /* si ricorda solo finche' e' aperta */ } paintDrawer(); $('drawerList').scrollTop = 0; }, bolleT = [], bolleP = [];
let soloP = '';      /* lo stesso, nella finestra «Aggiungi alla sessione»: ogni volta riparte dalle mie */
const scegliP = v => { soloP = v; paintPesca(); $('pescaList').scrollTop = 0; };
let soloC = '', scelteC = [];      /* e nell'elenco che si apre col + sopra il campo */
const giaSched = () => tstore.tasks.filter(x => !x.evento && x.giorno && viveT(x)).sort((a, b) => (a.giorno < b.giorno ? -1 : a.giorno > b.giorno ? 1 : (gwsDi(a.gws)[0] || 0) - (gwsDi(b.gws)[0] || 0) || byMenu(a, b)));
const eventiCal = () => { const l = eventiFinestra(), n = new Set(l.map(x => x.id)); return l.concat(tstore.tasks.filter(x => x.evento && !n.has(x.id))).filter(viveT).sort(byMenu); };
const TIPICAL = { gia: ['Schedulate', giaSched, 'Nessuna task'], cal: ['Calendario', eventiCal, 'Nessun evento'] };
/* l'elenco che sale da un tasto in basso: col numero di quante ce ne sono, acceso quello scelto */
function apriScelta(b, v, ora, scegli, quante, gen) {
  if (ora) v = v.concat({ k: '', lab: 'Chiudi' }); apriTendina(b, v, scegli); dlgTend.classList.add('sale'); dlgTend.addEventListener('close', () => dlgTend.classList.remove('sale'), { once: true });
  for (const li of dlgTend.querySelectorAll('li')) { const k = li.dataset.v, n = quante(k); if (n) li.appendChild(el('b', null, String(n))); if (k === ora && k) li.classList.add('on'); if (k === gen || !k) li.classList.add('gen'); }
  /* sale sempre sopra il tasto, e coi numeri dentro non esce dallo schermo */
  const r = b.getBoundingClientRect(), y = r.top - dlgTend.offsetHeight - 4; dlgTend.style.left = Math.max(8, Math.min(r.right, innerWidth - 8) - dlgTend.offsetWidth) + 'px'; if (y >= 8) dlgTend.style.top = y + 'px';
}
const poolC = el('div', 'pesca-list'), poolB = el('div', 'pbolle'), bolleC = [], poolS = bt('btn btn-ok', '', () => mettiScelte()), pescaS = bt('btn btn-ok', '', () => mettiScelte()), scegliC = v => { soloC = v; disCampo(); poolC.scrollTop = 0; };
{
  const z = $('tutte').closest('.switches'), cal_ = bt('switch', '', () => apriScelta(cal_, Object.keys(TIPICAL).map(k => ({ k: k, lab: TIPICAL[k][0] })), soloCl, scegliSolo, k => (TIPICAL[k] ? TIPICAL[k][1]().length : 0))), sp = el('span'); $('tutte').closest('.switch').remove(); $('calendar').closest('.switch').replaceWith(cal_);
  sp.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 2.8V6.5M16 2.8V6.5"/></svg>'; sp.className = 'solo-ic'; cal_.appendChild(sp); cal_.id = 'calBt'; cal_.title = 'Schedulate e calendario'; cal_.setAttribute('aria-haspopup', 'dialog');
  const zp = el('div', 'pbolle'); $('pescaList').after(zp);
  for (const [Z, prima, lista, ora, scegli, pick] of [[z, cal_, bolleT, () => soloCl, scegliSolo, false], [zp, null, bolleP, () => soloP, scegliP, true], [poolB, null, bolleC, () => soloC, scegliC, true]]) for (const [tipo, nome] of [['cli', 'Clients'], ['mie', 'My bus.']]) {
    const b = bt('switch', nome, () => {
      const mia = tipo === 'mie', l = CLIENTI.filter(x => (mia ? x.mia : attivo(x))), v = l.map(x => ({ k: x.id, lab: x.nome })).concat({ k: tipo, lab: mia ? 'Tutte' : 'Tutti' });
      if (!l.length) return avvisa(mia ? 'Nessuna attività' : 'Nessun cliente attivo'); apriScelta(b, v, ora(), scegli, k => (l.some(x => x.id === k) ? taskDiCl(k, pick).length : 0), tipo);
    }); b.setAttribute('aria-haspopup', 'dialog'); b.dataset.tipo = tipo; Z.insertBefore(b, prima); lista.push([b, tipo, nome]);
  }
}
const _pool = paintDrawer;
/* la pool si guarda allo stesso modo nella pagina Task, nella finestra «Aggiungi alla sessione» e nell'elenco del + (pick) */
const pescaIn = box => paintLista(box, { pick: true, tutte: false, cal: false, riga: true });
function vistaPool(box, solo, scegli, bolle, disegna, pick) {
  /* senza tendine aperte; il cliente tolto o messo in stand-by non resta scelto */
  const cl = CLIENTI.find(x => x.id === solo); if (solo.length > 3 && !(cl && (cl.mia || attivo(cl)))) solo = '';
  const era = rootAperte; rootAperte = new Set(); try { disegna(); } finally { rootAperte = era; } for (const r of box.querySelectorAll('.radici')) r.remove();
  for (const [b, tipo, nome] of bolle) { const x = CLIENTI.find(y => y.id === solo), on = solo === tipo || !!(x && !!x.mia === (tipo === 'mie')); b.textContent = on && x ? x.nome.replace(/\s*[(—].*$/, '') : nome; b.classList.toggle('on', on); b.setAttribute('aria-label', nome + (on ? ': ' + (x ? x.nome : 'tutti') : '')); }
  let scelte = null;      /* le task del filtro: vanno in cima, e quelle senza cliente restano sotto (Simone, 28 dicembre 2026) */
  if (TIPICAL[solo]) {
    const [t, quali, niente] = TIPICAL[solo], l = quali(), n = new Set(l.map(x => x.id)), z = el('div', 'percli'), h = el('div', 'clin'); h.appendChild(el('b', null, t)); h.appendChild(bt('tk', '×', () => scegli(''), null, 'Torna alle mie task')); z.appendChild(h);
    if (l.length) bloccoPerCliente(z, l, pick); else z.appendChild(el('p', 'vuoto', niente)); scelte = z;
    /* una rimasta indietro sta anche nella pool: qui si vede una volta sola */
    for (const li of [...box.querySelectorAll('.trow')]) if (n.has(li.dataset.task)) { const u = li.parentElement; li.remove(); if (!u.children.length) { const s = u.previousElementSibling; if (s && s.classList.contains('grpsub')) s.remove(); u.remove(); } }
  } else if (solo) {
    const uno = CLIENTI.find(x => x.id === solo), l = uno ? [uno] : CLIENTI.filter(x => !!x.mia === (solo === 'mie')).filter(x => taskDiCl(x.id, pick).length), z = el('div', 'percli');
    for (const x of l) {
      const t = taskDiCl(x.id, pick), h = el('div', 'clin'); h.appendChild(el('b', null, x.nome)); if (uno) h.appendChild(bt('tk', '×', () => scegli(''), null, 'Torna alle mie task')); z.appendChild(h);
      if (!t.length) { z.appendChild(el('p', 'vuoto', 'Nessuna task')); continue; } const u = el('ul', 'trows'); for (const y of t) u.appendChild(trowNode(y, pick)); z.appendChild(u);
    }
    if (!l.length) z.appendChild(el('p', 'vuoto', 'Nessuna task')); scelte = z;
  }
  for (const h of [...box.querySelectorAll('.grpsub')]) {
    const u = h.nextElementSibling;
    for (const li of [...u.children]) { const x = findTask(li.dataset.task); if (x && !x.evento && x.cliente) li.remove(); }
    if (!u.children.length) { h.remove(); u.remove(); }
  }
  /* le linee rimaste senza niente sotto, e quella in cima */
  for (const g of [...box.querySelectorAll('.rankgap')]) if (!g.nextElementSibling || g.nextElementSibling.classList.contains('rankgap')) g.remove();
  if (box.firstElementChild && box.firstElementChild.classList.contains('rankgap')) box.firstElementChild.remove();
  if (scelte) { if (box.querySelector('.trow')) scelte.appendChild(el('div', 'clin giam')).appendChild(el('b', null, TIPICAL[solo] ? 'Nella pool' : 'Senza cliente')); else box.textContent = '';      /* una scritta come «Già in altre sessioni», senza bolla (Simone) */ box.prepend(scelte); }
  else if (!box.childNodes.length) box.appendChild(el('p', 'vuoto', 'Nessuna task tua nella pool')); return solo;
}
paintDrawer = () => { soloCl = vistaPool($('drawerList'), soloCl, scegliSolo, bolleT, _pool, false); const c = TIPICAL[soloCl], b = $('calBt'); b.classList.toggle('on', !!c); b.setAttribute('aria-label', 'Schedulate e calendario' + (c ? ': ' + c[0] : '')); };
paintPesca = () => { const b = $('pescaList'); soloP = vistaPool(b, soloP, scegliP, bolleP, () => pescaIn(b), true); };
/* ---- una task in piu' sessioni, anche di giorni diversi ----
   Si toccano tutte quelle che servono e si conferma. Nello stesso giorno resta una task sola, con una spunta per sessione. Per ogni altro
   giorno c'e' una copia: PV.serie[id] = gruppo dice che sono la stessa cosa, cosi' riaprendo la scelta si vedono tutte accese */
const dlgPS = (() => { const d = el('dialog', 'chiusura'); d.id = 'piusess'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); return d; })();
const serieDi = id => { const g = PV.serie[id]; return g ? tstore.tasks.filter(x => PV.serie[x.id] === g) : tstore.tasks.filter(x => x.id === id); };
const giorniS = () => [0, 1, 2, 3, 4, 5, 6, 7].map(n => kPiu(oggiK(), n)).filter(canSchedule);
/* sono una cosa sola: nome, cliente, importanza e descrizione cambiati in una cambiano in tutte (Simone, 28 dicembre 2026) */
{ const CAMPI = ['nome', 'cliente', 'rank', 'desc'], ora = x => JSON.stringify(CAMPI.map(c => x[c] || '')), viste = new Map(), _t = touch;
  touch = () => {
    const gr = new Map(); for (const x of tstore.tasks) if (!x.evento && PV.serie[x.id]) { const g = PV.serie[x.id]; if (!gr.has(g)) gr.set(g, []); gr.get(g).push(x); }
    for (const l of gr.values()) { const m = l.filter(x => viste.has(x.id) && viste.get(x.id) !== ora(x)); if (m.length && m.length < l.length) for (const y of l) for (const c of CAMPI) y[c] = m[0][c]; }
    viste.clear(); for (const l of gr.values()) for (const x of l) viste.set(x.id, ora(x)); _t();
  }; }
/* ---- le sezioni speciali di una task, sotto «Altri giorni» ----
   Per ora c'e' solo il Weekly report: per aggiungerne una basta una riga in SPECIALI. Quali task ci stanno e' scritto in
   PV.speciali[chiave][id della task]: nella task il campo si perderebbe, validTask tiene solo quelli che conosce */
const SPECIALI = [['report', 'Weekly report']];
const inSp = (s, id) => !!(PV.speciali[s] || {})[id] || serieDi(id).some(x => (PV.speciali[s] || {})[x.id]);
const mettiSp = (s, id, on) => { const m = PV.speciali[s] = PV.speciali[s] || {}; for (const x of serieDi(id)) if (on) m[x.id] = 1; else delete m[x.id]; };
const fattaT = x => fattaMenu(x) || !!(x.giorno && taskFatta(x, dayChecks(x.giorno)));
/* una task di un cliente cancellata prima di farla: nella sua scheda resta la riga barrata, PV.cancl[id] = { n, c, q }. Se torna, con
   Annulla o dall'altro apparecchio, non conta piu' (schedaCl). Si chiama prima di toglierla */
function segnaCanc(x) {
  if (!x || x.evento || !x.cliente || fattaT(x) || serieDi(x.id).some(y => y.id !== x.id)) return;
  PV.cancl[x.id] = { n: x.nome, c: x.cliente, q: oggiK() }; for (const id in PV.cancl) if (PV.cancl[id].q < kPiu(oggiK(), -60)) delete PV.cancl[id]; salvaPV();
}
{ const _el = eliminaTask; eliminaTask = id => { segnaCanc(findTask(id)); _el(id); }; }
{ let x = null; $('tElimina').addEventListener('click', () => { const y = ed && ed.id && findTask(ed.id); x = y && !y.evento && !fattaT(y) ? Object.assign({}, y, { giorno: null }) : null; }, true);
  $('tElimina').addEventListener('click', () => { if (x && !findTask(x.id)) { segnaCanc(x); tutto(); } x = null; }); }
/* le sessioni in cui sta adesso, contando le copie negli altri giorni */
function selDi(id, piu) { const sel = new Map(giorniS().map(k => [k, new Set()])); if (piu && !sel.has(piu.k)) sel.set(piu.k, new Set()); for (const y of id ? serieDi(id) : []) if (y.giorno && sel.has(y.giorno)) for (const g of gwsDi(y.gws)) sel.get(y.giorno).add(g); if (piu) sel.get(piu.k).add(piu.g); return sel; }
/* un giorno per riga, le sue sessioni accanto: un tocco accende, un altro spegne */
const corteS = n => n.replace(/^Golden Hour$/i, 'Golden').replace(/^Easiest G-?\s?Work Session$/i, 'Easiest').replace(/\s*G-?\s?Work\b/i, m => ' GW').replace(/ GW\s+Session (?=\d)/i, ' GW ').replace(/ Sess(?:ion)?\.?$/i, '').trim();
/* chiusi = nell'editor: si vedono oggi, domani e dopodomani, gli altri giorni stanno in una tendina */
function grigliaSess(sel, cambia, chiusi) {
  const l = el('div', 'psl'), o = oggiK(), ult = kPiu(o, 2), piu = el('div', 'psaltri'), tn = bt('pstog', '', () => { piu.hidden = !piu.hidden; dice(); }); tn.type = 'button'; piu.hidden = true;
  const dice = () => { const n = [...sel].reduce((a, [k, q]) => a + (k > ult ? q.size : 0), 0); tn.textContent = 'Altri giorni'; if (n) tn.appendChild(el('em', null, n + (n === 1 ? ' scelta' : ' scelte'))); tn.appendChild(el('i', null, piu.hidden ? '▾' : '▴')); tn.setAttribute('aria-expanded', !piu.hidden); };
  for (const [k, q] of sel) {
    const v = routineFor(k).filter(lavoro); if (!v.length) continue; const r = el('div', 'psr'), w = el('div', 'psc'); r.appendChild(el('b', null, k === o ? 'Oggi' : k === kPiu(o, 1) ? 'Domani' : k < o ? 'Ieri' : maiu(corto(k).split(' ').slice(0, 2).join(' '))));
    for (const t of v) { const b = bt('chip', corteS(nomeTappa(t)), () => { if (q.has(t.gws)) q.delete(t.gws); else q.add(t.gws); dis(); dice(); cambia(); }, null, nomeTappa(t) + ', ' + lungo(k)), dis = () => { const su = q.has(t.gws); b.classList.toggle('sel', su); b.setAttribute('aria-pressed', su); }; b.type = 'button'; dis(); w.appendChild(b); }
    r.appendChild(w); (chiusi && k > ult ? piu : l).appendChild(r);
  }
  if (piu.childNodes.length) { dice(); l.appendChild(tn); l.appendChild(piu); }
  return l;
}
function scegliSessioni(id, prima) {
  const x = findTask(id); if (!x || x.evento) return; const sel = selDi(id, prima), box = el('div', 'chiusura-box'), z = el('div', 'chiusura-btn'), si = bt('btn btn-ok', '', () => { dlgPS.close(); mettiSessioni(id, sel); });
  const conta = () => { const n = [...sel.values()].reduce((a, v) => a + v.size, 0); si.textContent = n ? 'Metti in ' + n + (n === 1 ? ' sessione' : ' sessioni') : 'Rimetti nella pool'; };
  box.appendChild(el('h2', 'chiusura-tit', x.nome)); box.appendChild(el('p', 'chiusura-day', 'Tocca tutte le sessioni che vuoi')); box.appendChild(grigliaSess(sel, conta));
  z.appendChild(bt('btn', 'Annulla', () => dlgPS.close())); z.appendChild(si); box.appendChild(z); conta(); dlgPS.textContent = ''; dlgPS.appendChild(box); dlgPS.showModal();
}
/* le task gia' messe in altre sessioni e non ancora spuntate: si possono mettere anche in questa */
/* all'inizio solo le mie generali; quelle dei clienti, col report ai clienti, stanno sotto «Clients», quelle delle attivita' sotto «My bus.» */
/* una task senza cliente che ne nomina uno all'inizio («Rossi | foto») conta come sua: qui sta solo sotto quel cliente (Simone, 28 dicembre 2026) */
const clDetta = x => { if (x.cliente) return CLIENTI.find(y => y.id === x.cliente) || null; const n = ' ' + norma(x.nome) + ' ', l = CLIENTI.filter(y => !y.mia && nomiCl(y).some(q => n.includes(' ' + q + ' '))); return l.length === 1 ? l[0] : null; };
const nomiCl = y => { const n = norma(y.nome), p = norma(y.nome.split(/\s+[—–|(-]/)[0]); return [n, p].filter(q => q.length > 3); };
const dove_ = (x, solo) => { const c = clDetta(x), rep = /^report-\d{4}/.test(x.id); return solo === 'cli' ? rep || !!(c && !c.mia) : solo === 'mie' ? !!(c && c.mia) : solo ? !!c && c.id === solo : !c && !rep; };      /* col filtro acceso solo le sue: niente senza cliente (Simone, 28 dicembre 2026) */
function giaMesse(k, g, solo) {
  const viste = new Set(), o = oggiK();
  return tstore.tasks.filter(x => !x.evento && x.giorno && x.giorno >= o && !taskFatta(x, dayChecks(x.giorno)) && dove_(x, solo) && !serieDi(x.id).some(y => y.giorno === k && gwsDi(y.gws).includes(g)))
    .sort((a, b) => (a.giorno < b.giorno ? -1 : a.giorno > b.giorno ? 1 : a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)).filter(x => { const q = PV.serie[x.id] || x.id; return !viste.has(q) && viste.add(q); });
}
const doveSta = x => serieDi(x.id).filter(y => y.giorno && y.giorno >= oggiK()).sort((a, b) => (a.giorno < b.giorno ? -1 : 1)).map(y => (y.giorno === oggiK() ? 'oggi' : y.giorno === kPiu(oggiK(), 1) ? 'domani' : corto(y.giorno).split(' ').slice(0, 2).join(' ')) + ' ' + gwsDi(y.gws).map(g => { const t = routineFor(y.giorno).find(q => q.gws === g); return t ? corteS(nomeTappa(t)) : ''; }).filter(Boolean).join(', ')).join(' · ');
const ancheQui = (id, k, g) => mettiSessioni(id, selDi(id, { k: k, g: g }));
function mettiSessioni(id, sel) {
  if (!findTask(id)) return; const f = foto(), n = portaIn(id, sel); salvaTutto(); annullabile(n ? 'Messa in ' + n + (n === 1 ? ' sessione' : ' sessioni') : 'Rimessa nella pool', f);
}
/* lo stesso, senza salvare e senza avviso: torna in quante sessioni sta */
function portaIn(id, sel) {
  const x = findTask(id), l = serieDi(id).filter(y => !y.giorno || sel.has(y.giorno)), via = y => { togliSpunte(y); delete PV.orari[y.id]; delete PV.ordine[y.id]; }, libere = []; let n = 0; const usate = [];
  for (const y of l) if (!y.giorno || !sel.get(y.giorno).size) { via(y); y.giorno = null; y.gws = null; delete y.fatta; if (y.id === id) libere.unshift(y); else libere.push(y); }      /* si riusano per i giorni nuovi, prima quella toccata */
  for (const [k, g] of sel) {
    if (!g.size) continue; const gws = [...g].sort((a, b) => a - b); n += gws.length; let y = l.find(q => q.giorno === k);
    if (y) for (const q of gwsDi(y.gws)) { if (!g.has(q)) setCheck(k, chiaveTask(y, q), false); }
    else if ((y = libere.shift())) y.giorno = k; else { y = { id: newId(), nome: x.nome, desc: x.desc || '', rank: x.rank, cliente: x.cliente || null, giorno: k, gws: null, creata: new Date().toISOString() }; tstore.tasks.push(y); }
    y.gws = gws; delete y.fatta; riapriSessione(y); usate.push(y);
  }
  /* avanzate: se non ne resta nessuna una torna nella pool, le altre erano copie */
  if (!usate.length && libere.length) usate.push(libere.shift()); for (const y of libere) { tstore.tasks = tstore.tasks.filter(q => q !== y); delete PV.serie[y.id]; }
  const gr = PV.serie[id] || 's' + newId(), tutte = new Set(usate.concat(serieDi(id)).map(y => y.id)); for (const q of tutte) { if (tutte.size > 1) PV.serie[q] = gr; else delete PV.serie[q]; }
  return n;
}
/* dai tre puntini di una task */
menuDalMenu = (id, b) => { const x = rigaMenu(id); if (!x) return; if (x.evento) return openEditor(id); apriTendina(b, [{ k: 'sess', lab: 'Metti nelle sessioni' }, { k: 'modifica', lab: 'Modifica' }, { k: 'elimina', lab: 'Elimina', rosso: true }], v => { if (v === 'sess') scegliSessioni(id); else if (v === 'modifica') openEditor(id); else if (v === 'elimina') eliminaTask(id); }); };
/* da dentro la task le sessioni si toccano subito, senza altre finestre: anche piu' d'una e in giorni diversi (Simone, 27 dicembre 2026) */
{
  const z = el('div', 'edsess'), F = $('editorForm'), _oe = openEditor; let sel = null, chi = null, spz = {}; $('tGiorno').hidden = true; $('tGiorno').after(z); 
  /* una riga sola: a sinistra il cliente, a destra «Sessioni» con la freccia verso le sessioni qui sotto (Simone, 27 dicembre 2026) */
  { const t = $('tCampiGiorno').querySelector('.commento-lab'), c = $('tCliente'), lc = c.previousElementSibling, r = el('div', 'clse'); lc.before(r); r.appendChild(lc); r.appendChild(c); t.textContent = 'Sessioni'; t.className = 'commento-lab slab'; t.appendChild(el('i', null, '↓')).setAttribute('aria-hidden', 'true'); r.appendChild(t); }
  const pieni = () => [...sel].filter(([, v]) => v.size);
  /* qui il cliente sta senza etichetta: «Nessuno» da solo non si capirebbe */
  const clDetto = () => { const c = $('tCliente'); if (ed && !ed.cliente) c.textContent = $('tCampiGiorno').classList.contains('diretta') ? 'Nessuno' : 'Nessun cliente'; }, _pe = paintEditor; paintEditor = () => { _pe(); clDetto(); };
  openEditor = (id, q) => {
    const diretta = !id && !!q && q.gws != null;      /* nuova, dal + di una sessione: va li', senza chiedere altro */
    _oe(id, q); $('tCampiGiorno').classList.toggle('diretta', diretta); clDetto(); z.textContent = ''; sel = null; if (!ed || ed.evento) return; sel = selDi(ed.id, null);
    /* una task fatta ieri ha anche la riga «Ieri». Scelto un giorno da oggi in poi va li', come sempre: ieri si spegne, e viceversa. Se e' gia' anche in un altro giorno restano tutti e due */
    const ieri = ed.id && ed.giorno === kPiu(oggiK(), -1) && puoEd(ed.giorno) ? ed.giorno : null, solo = ieri && !pieni().length; let nI = ieri ? ed.gws.length : 0; if (ieri) sel = new Map([[ieri, new Set()], ...sel]);
    if (ed.giorno && sel.has(ed.giorno)) for (const g of ed.gws) sel.get(ed.giorno).add(g);
    const disegna = () => grigliaSess(sel, () => {
      if (solo) {
        const qI = sel.get(ieri), av = pieni().filter(([k]) => k !== ieri);
        if (qI.size && av.length) { if (qI.size > nI) { av.forEach(([, v]) => v.clear()); z.querySelector('.psl').replaceWith(disegna()); } else { qI.clear(); for (const b of z.querySelector('.psr').querySelectorAll('.chip')) { b.classList.remove('sel'); b.setAttribute('aria-pressed', false); } } } nI = qI.size;
      }
      const p = pieni(), mio = p.find(([k]) => k === ed.giorno) || p[0]; ed.giorno = mio ? mio[0] : null; ed.gws = mio ? [...mio[1]].sort((a, b) => a - b) : []; paintEditor(); }, true);
    z.appendChild(disegna());
    /* sotto «Altri giorni»: le sezioni speciali */
    spz = {}; const r = el('div', 'spec'), w = el('div', 'psc'); r.appendChild(el('b', null, 'Speciali'));
    for (const [s, n] of SPECIALI) { spz[s] = !!ed.id && inSp(s, ed.id); const b = bt('chip', n, () => { spz[s] = !spz[s]; dis(); }), dis = () => { b.classList.toggle('sel', spz[s]); b.setAttribute('aria-pressed', spz[s]); }; b.type = 'button'; dis(); w.appendChild(b); }
    r.appendChild(w); z.appendChild(r);
  };
  /* spostata fra le sessioni di ieri resta fatta, e la sessione dove arriva resta chiusa */
  F.addEventListener('submit', () => { const x = ed && ed.id && $('tNome').value.trim() && findTask(ed.id); if (x && !x.evento && x.giorno && x.giorno < oggiK() && x.giorno === ed.giorno && taskFatta(x, dayChecks(x.giorno))) for (const g of ed.gws) setCheck(x.giorno, chiaveTask(x, g), true); }, true);
  { const _ra = riapriSessione; riapriSessione = x => { if (x.giorno && x.giorno < oggiK() && taskFatta(x, dayChecks(x.giorno))) return; _ra(x); }; }
  F.addEventListener('submit', () => { chi = sel && ed && !ed.evento ? { id: ed.id, n: tstore.tasks.length, sel: sel, spz: spz } : null; }, true);
  F.addEventListener('submit', () => setTimeout(() => {
    const q = chi; chi = null; if (!q || ed || dlgEd.open) return; const x = q.id ? findTask(q.id) : tstore.tasks.length > q.n ? tstore.tasks[tstore.tasks.length - 1] : null; if (!x) return;
    let camb = false; for (const s in q.spz) if (q.spz[s] !== inSp(s, x.id)) { mettiSp(s, x.id, q.spz[s]); camb = true; } if (camb) { salvaPV(); tutto(); }
    /* una sessione sola in un giorno l'ha gia' salvata la finestra; il resto si sistema qui */
    if ([...q.sel.values()].filter(v => v.size).length > 1 || serieDi(x.id).length > 1) mettiSessioni(x.id, q.sel);
  }));
}
/* dalla finestra «Aggiungi alla sessione»: un tocco sulla task la mette li', «Più sessioni» apre la scelta con quella gia' accesa */
/* le task gia' in altre sessioni: in fondo alla pool; con un cliente scelto in cima, sopra le sue senza data (Simone, 29 dicembre 2026) */
function righeGia(box, v, solo) {
  if (!v.length) return; const z = el('div', 'percli'); z.appendChild(el('div', 'clin giam')).appendChild(el('b', null, 'Già in altre sessioni')); const u = el('ul', 'trows');
  for (const x of v) { const li = el('li', 'trow'); li.dataset.gia = x.id; li.appendChild(rango(x.rank, x.id)); li.appendChild(el('span', 'tname', x.nome)); li.appendChild(el('span', 'twhen', doveSta(x))); u.appendChild(li); } z.appendChild(u); if (solo) box.prepend(z); else box.append(...z.childNodes);
}
{ const _pp = paintPesca; paintPesca = () => { _pp(); righeGia($('pescaList'), giaMesse(pescaKey, pescaGws, soloP), soloP); segnaScelte($('pescaList')); };
  $('pescaList').addEventListener('click', ev => { const li = ev.target.closest('[data-gia]'); if (!li) return; const k = pescaKey, g = pescaGws; dlgPesca.close(); ancheQui(li.dataset.gia, k, g); }); }      /* un tocco sulla riga e la task entra nella sessione: le altre sessioni si scelgono poi, dalla task */
{ const _op = openPesca; openPesca = (g, k) => { soloP = ''; scelteC = []; _op(g, k); $('pescaList').scrollTop = 0; }; }

/* ------------------------------------------------- calendario, per finta --- */
function caricaEventi() {
  if (!window.PROVA) {                 /* gli appuntamenti scritti qui si uniscono a quelli di Google */
    if (!cal || !cal.days) return; for (const k in PV.impG) if (k < oggiK() && !cal.days[k]) cal.days[k] = JSON.parse(JSON.stringify(PV.impG[k]));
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
  v('wo', 'Workout', 'wo', () => { if ($('wdrawer').classList.contains('open')) { chiudiTutto(); paintNav(); } else { setTab('w'); apriPagWk(); } });
  v('prog', 'Programma', 'gr', () => { if (pagina && PROG.includes(pagina.n)) { chiudiTutto(); return paintNav(); } chiudiTutto(); vai(progr); });
  v('storie', 'Storie', 'li', () => cambia('storie'));
  v('ta', 'Task', 'ta', () => { const on = !$('drawer').classList.contains('open'); chiudiTutto(); if (on) openMenu(true); paintNav(); });
  document.body.appendChild(nav); cardConto();
})();
/* «Programma»: la settimana e le task di domani, in due linguette. Si riapre sull'ultima guardata (Simone, 27 dicembre 2026) */
const PROG = ['settimana', 'domani']; let progr = 'settimana';
function linguette(c, q) { progr = q; const z = el('div', 'viste due'); for (const [n, t] of [['settimana', 'Settimana'], ['domani', 'Domani']]) { const b = bt(q === n ? 'on' : '', t, () => { if (q !== n) { vai(n); $('pag').querySelector('.pagc').scrollTop = 0; } }); b.setAttribute('aria-pressed', q === n); z.appendChild(b); } c.appendChild(z); }
const cambia = n => { const era = pagina && pagina.n === n; chiudiTutto(); if (!era) vai(n); };
function paintNav() {
  const q = pagina ? (PROG.includes(pagina.n) ? 'prog' : pagina.n) : $('wdrawer').classList.contains('open') ? 'wo' : $('drawer').classList.contains('open') ? 'ta' : '';
  for (const b of document.querySelectorAll('#pnav [data-v]')) b.classList.toggle('on', b.dataset.v === q);
  const m = $('vpc'); if (m) for (const b of m.children) b.setAttribute('aria-pressed', b.dataset.m === (!fissa ? 'lista' : vista));
  paintMat(); document.body.classList.toggle('pan', !!q); document.body.classList.toggle('edi', q === 'modifica' || q === 'fissa');
  if (!q) riempi();
}
/* sul PC accanto alla giornata c'e' sempre qualcosa: se non si e' scelto altro, le task */
let riempiT = 0;
function riempi() { clearTimeout(riempiT); if (!suPC.matches) return; riempiT = setTimeout(() => { if (suPC.matches && !(fissa && vista === 'week') && !pagina && !$('drawer').classList.contains('open') && !$('wdrawer').classList.contains('open')) openMenu(true); }); }
suPC.addEventListener('change', () => { chiudiTutto(); render(); });
{ const a = openMenu, b = openW; openMenu = on => { a(on); paintNav(); }; openW = on => { b(on); paintNav(); }; }
/* il dito di lato (Simone, 27 dicembre 2026). Dalla checklist: a destra Workout, a sinistra Task. Da Programma: a destra Workout, a sinistra la
   checklist. Da Storie: a destra la checklist, a sinistra Task. Da Workout e da Dieta a sinistra si torna dov'e' scritto in DAL_WK: la Dieta
   si apre solo da «Dieta» in alto (Simone, 28 dicembre 2026). Dalle altre pagine si torna alla checklist. Non vale dove il dito serve ad altro: scrivere, trascinare, una fila che scorre di lato */
const DAL_WK = '';      /* '' = la checklist, 'ta' = la pagina Task */
{ let da = null; document.addEventListener('touchstart', e => { da = e.target; }, { passive: true, capture: true });
  const occupato = n => { for (; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) if (n.matches('input,textarea,select,[contenteditable=true],.man,.disco,.chiprow') || (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX))) return true; return false; };
  const corre = (x, y) => { const dx = Math.abs(x - gx0), ok = gValido && dx >= CORSA && dx >= Math.abs(y - gy0) * DECISO; gValido = false; return ok; }, apri = v => { chiudiTutto(); if (v) $('pnav').querySelector('[data-v=' + v + ']').click(); };
  const _gf = gestoFine; gestoFine = (x, y) => {
    if (!suPC.matches && !pagina && x < gx0 && $('wdrawer').classList.contains('open') && !$('drawer').classList.contains('open')) { if (corre(x, y)) apri(DAL_WK); return; }
    if (!pagina || suPC.matches || $('drawer').classList.contains('open') || $('wdrawer').classList.contains('open')) return _gf(x, y);
    const dx = x - gx0; if (!corre(x, y) || $('pag').dataset.ed || occupato(da)) return;
    const n = pagina.n, dove = PROG.includes(n) ? (dx > 0 ? 'wo' : '') : n === 'storie' ? (dx > 0 ? '' : 'ta') : ''; apri(dove);
  }; }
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
  v('Storico', () => cambia('storico')); v('Weekly Review', () => { revPasso = 0; cambia('review'); });
  v('Clienti', () => cambia('clienti'));
  v('Impostazioni', () => { svAp = false; cambia('impostazioni'); });
  iconeMenu(m); document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }));
}

const cambiaTema = chiaro => { document.querySelector('#temaScelta [data-tema=' + (chiaro ? 'light' : 'dark') + ']').click(); tutto(); };

/* ---------------------------------------------------------------- pagine --- */
let pagina = null;
function vai(n, a) { chiudiSotto(); openMenu(false); openW(false); pagina = { n: n, a: a }; PAGINE[n](a); paintNav(); }
function chiudiPagina() { Object.assign(vale, { k: '', v: 'g', n: 2 }); pagina = null; const p = $('pag'); if (p) p.remove(); paintNav(); }
function foglio(tit, indietro, destra) {
  let p = $('pag'); if (p && p.dataset.ed) { p.remove(); p = null; } const y = p && p.dataset.t === tit ? p.querySelector('.pagc').scrollTop : 0;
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
function puntiDel(k, conR) {      /* conR: anche un punto non ancora passato, se ha gia' il suo rapporto */
  const l = routineFor(k), c = dayChecks(k), ch = childrenOf(k), posti = {}, d = new Date(), ora = d.getHours() * 60 + d.getMinutes();
  l.forEach((t, i) => { if (t.gws != null) posti[t.gws] = i; });
  return l.map((t, i) => ({
    t: t, i: i, ora: orario(l, i), nome: t.pasto ? nomeTappa(t) : visto(k, t), fatto: !!c[t.id], futuro: k === oggiK() && fineTappa(l, i) > ora,
    task: ch[i].filter(e => e.task || e.mancata).map(e => ({ nome: (e.task || e.mancata).nome, fatto: !!(e.task && c[e.id]) }))
      .concat((archivio[k] || []).filter(x => gwsDi(x.gws).some(g => posti[g] === i)).map(x => ({ nome: x.nome, fatto: true })))
      .concat(lavoro(t) ? inVista(k, t).filter(r => c[chiaveNota(t.id, r)]).map(r => ({ nome: r, fatto: true })) : (diRou(t) ? haRapR(k, t) && righeN(t).some(r => c[chiaveNota(t.id, r)]) : (PV.rapporti[k] || {})[t.id] && !allena(t)) ? (t.nota || '').split('\n').filter(Boolean).map(r => ({ nome: r, fatto: !!c[chiaveNota(t.id, r)] })) : [])
      .concat(((PV.tolte[k] || {})[t.id] || []).map(n => ({ nome: n, tolta: true }))),
    eventi: ch[i].filter(e => !e.task && !e.mancata), rap: (PV.rapporti[k] || {})[t.id]
  })).filter(p => !p.futuro || p.fatto || (conR && p.rap));
}
/* il rapportino c'e': due parole, o righe spuntate una per una (non tutte insieme con la spunta grande) */
const haRapR = (k, t) => { if ((PV.rapporti[k] || {})[t.id]) return true; const c = dayChecks(k), v = righeN(t).map(r => chiaveNota(t.id, r)), f = v.filter(q => c[q]), a = ((PV.auto[k] || {})[t.id] || { c: [] }).c; return f.length > 0 && (f.length < v.length || f.some(q => !a.includes(q))); };
const conRapp = k => Object.keys(PV.rapporti[k] || {}).length > 0;
const traccia = k => routineFor(k).length > 0 && (!!(checks[k] && Object.keys(checks[k]).length) || (archivio[k] || []).some(x => gwsDi(x.gws).length));      /* anche se di quel giorno resta solo quello che e' in archivio */
const completo = k => { const y = tally(k); return y.total > 0 && y.done === y.total; };
/* quello che ne penso io, nel suo giorno e nella sua settimana */
function parereT(t) { const d = el('div', 'par'); d.appendChild(el('small', null, 'Il mio parere')); d.appendChild(testoLungo(t)); return d; }
const contoT = k => { const y = tally(k); return y.total ? y.done + '/' + y.total : ''; };
/* chiuso: data e conto. Un tocco e si apre, ora per ora. */
function giornoPassato(k) {
  const box = el('div', 'gio'), ap = !!apertiSt[k], h = bt('giot', '', () => { apertiSt[k] = !ap; tutto(); }), pa = PV.pareri[k];
  box.dataset.k = k; h.setAttribute('aria-expanded', ap);
  h.appendChild(el('span', null, lungo(k) + (k === oggiK() ? ' · oggi' : ''))); h.appendChild(el('em', null, [pa && !ap && 'parere', !ap && storieDi(k).length && 'storia', contoT(k)].filter(Boolean).join(' · ') + (ap ? '  ▴' : '  ▾'))); box.appendChild(h);
  if (!ap) return box;
  const st = storieGiorno(k); if (pa) box.appendChild(parereT(pa)); if (st) box.appendChild(st); if ((pa || st) && k < oggiK() && !traccia(k) && !PV.rosseG[k] && !conRapp(k)) return box;
  box.appendChild(corpoGiorno(k)); return box;
}
/* il giorno punto per punto. Senza nessuna spunta si vedono solo i punti che avevano dentro qualcosa */
function corpoGiorno(k) {
  const u = el('ul', 'ore'), vuoto = k < oggiK() && !traccia(k);
  for (const p of puntiDel(k, true)) {
    if (vuoto && !p.task.length && !p.eventi.length && !p.rap) continue;
    const li = el('li', p.fatto ? 'f' : 'n'); li.appendChild(el('i', null, p.fatto ? '✓' : '○'));
    const d = el('div'), h = el('p', 'oh pu'), no = el('b', null, p.nome), ra = p.rap && rapStorico(k, p); no.title = p.nome; h.appendChild(no); if (ra) h.appendChild(ra[0]); h.appendChild(el('span', 'ptime', p.ora)); d.appendChild(h); if (ra) d.appendChild(ra[1]);      /* il rapporto si apre dalla riga della sessione, sopra le task (Simone, 28 dicembre 2026) */
    /* le sotto-task in fila, una di fianco all'altra */
    if (p.task.length && (lavoro(p.t) || diRou(p.t))) { const f = el('ul', 'stt'); for (const x of p.task) f.appendChild(el('li', x.tolta ? 'tol' : x.fatto ? 'si' : 'no', x.nome)); d.appendChild(f); }      /* una per riga: la spunta c'e' solo se l'ho messa davvero */
    else if (p.task.length) { const f = el('p', 'fila'); for (const x of p.task) f.appendChild(el('span', x.tolta ? 'tol' : x.fatto ? '' : 'no', (x.tolta ? '– ' : x.fatto ? '✓ ' : '○ ') + x.nome)); d.appendChild(f); }
    for (const e of p.eventi) {
      const [a, b] = txtB(e.txt).split('–'), se = statoEv(e.evId), v = el('p', 'oh ev' + (se && se.s === 'no' ? ' saltato' : '')); v.appendChild(el('span', 'evn', (!se ? '○ ' : se.s === 'no' ? '✕ ' : '✓ ') + e.title)); v.appendChild(el('span', 'ptime', a + ' · ' + (se && se.s === 'no' ? 'saltato' : durataP(se && se.min || minutesOf(b) - minutesOf(a))))); d.appendChild(v);
      if (PV.esiti[e.evId]) d.appendChild(testoLungo(PV.esiti[e.evId]));
    }
    li.appendChild(d); u.appendChild(li);
  }
  { const r = rosseNo(k); if (r) { const li = el('li', 'n saltato rosno'); li.appendChild(el('i', null, '✕')); li.appendChild(el('div', null, r)); u.appendChild(li); } }
  if (!u.childNodes.length) u.appendChild(el('li', '', k < oggiK() ? 'Nessuna spunta' : 'Ancora niente'));
  return u;
}
/* il rapporto di una sessione, chiuso: aprendolo si legge parola per parola quello che ho detto. [il tasto, il testo] */
const rapAp = new Set();
function rapStorico(k, p) {
  const q = k + '|' + p.t.id, x = el('p', 'strt', p.rap), b = bt('strb', '', () => { if (rapAp.has(q)) rapAp.delete(q); else rapAp.add(q); dis(); });
  const dis = () => { const su = rapAp.has(q); x.hidden = !su; b.textContent = 'Rapporto ' + (su ? '▴' : '▾'); b.setAttribute('aria-expanded', su); }; b.setAttribute('aria-label', 'Rapporto di ' + p.nome); dis(); return [b, x];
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
  const lun = kPiu(lunediDi(oggiK()), stSett * 7), gg = [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(lun, n)).filter(k => k <= oggiK() && traccia(k)), vg = [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(lun, n)).filter(k => gg.includes(k) || PV.pareri[k] || (PV.rosseG[k] && rosseNo(k)));
  c.appendChild(sceltaPeriodo(corto(lun).replace(/^\S+ /, '') + ' – ' + corto(kPiu(lun, 6)).replace(/^\S+ /, ''), stSett, v => { stSett = v; }));
  if (PV.pareriS[lun]) c.appendChild(parereT(PV.pareriS[lun]));
  if (!vg.length) { if (!PV.pareriS[lun]) c.appendChild(el('p', 'nt', 'Nessun dato in questa settimana')); return; }
  const chiusi = gg.filter(k => k < oggiK() || completo(k)), si = chiusi.filter(completo).length;
  /* in alto l'anello e i sette giorni; sotto, un riquadro per ogni giorno con quello che manca */
  const t = el('div', 'settv'), an = el('div', 'anello'), gz = el('div', 'settg'); an.style.setProperty('--q', (chiusi.length ? si / chiusi.length * 100 : 0) + '%'); an.appendChild(el('b', null, si + '/' + chiusi.length)); an.setAttribute('role', 'img'); an.setAttribute('aria-label', 'Checklist completa ' + si + ' giorni su ' + chiusi.length); t.appendChild(an);
  for (let n = 0; n < 7; n++) { const k = kPiu(lun, n), c1 = gg.indexOf(k) >= 0, y = c1 && tally(k), d = el('span', c1 && completo(k) ? 'pieno' : c1 ? '' : 'spento'); d.appendChild(el('small', null, 'LMMGVSD'[n])); d.appendChild(el('i', null, !c1 ? '' : completo(k) ? '✓' : String(y.total - y.done))); gz.appendChild(d); }
  t.appendChild(gz); c.appendChild(t);
  for (const k of vg) {
    const u = el('ul', 'no'), y = tally(k), con = gg.includes(k);
    if (con) for (const p of puntiDel(k)) { if (!p.fatto) u.appendChild(el('li', '', p.nome)); for (const x of p.task) if (!x.fatto && !x.tolta) u.appendChild(el('li', p.fatto ? '' : 'so', x.nome + (p.fatto ? ' · ' + p.nome : '')));
      for (const e of p.eventi) { const se = statoEv(e.evId); if (!se || se.s === 'no') u.appendChild(el('li', (p.fatto ? '' : 'so') + (se ? ' saltato' : ''), e.title + (se ? ' · saltato' : ''))); } }
    { const r = (con || PV.rosseG[k]) && rosseNo(k); if (r) { const li = el('li', 'saltato rosno', r); li.title = r; u.appendChild(li); } }
    const b = el('div', 'gio riq' + (u.childNodes.length || !con ? '' : ' tuttook')), h = bt('giot', '', () => vaiGiorno(k)); b.dataset.k = k; h.appendChild(el('span', null, lungo(k) + (k === oggiK() ? ' · oggi' : ''))); h.appendChild(el('em', null, completo(k) ? '✓' : contoT(k))); b.appendChild(h);
    if (PV.pareri[k]) b.appendChild(parereT(PV.pareri[k]));
    if (u.childNodes.length) b.appendChild(u); c.appendChild(b);
  }
}
/* il mese: quante volte tutta la checklist, e il calendario dei giorni */
/* Storico, Clienti: i problemi ancora aperti in cima, poi per ogni cliente le visibilita' e i problemi scritti nella review, dai piu' nuovi */
const stCl = {};
function vistaClienti(c) {
  const v = CLIENTI.filter(x => x.mia || mioCl(x)).map(x => {
    const l = []; for (const p of pianiDi(x.id)) {
      for (const y of (p.visS || []).concat(p.visT ? [{ t: p.visT, q: p.visQ }] : [])) l.push({ g: 'v', t: y.t, q: y.q || p.dal });
      for (const y of p.probS || []) l.push({ g: 'p', t: y.t, q: y.q || p.dal, f: y.f });
      if (p.prob && (p.probT || '').trim()) { const on = probOn(p); l.push({ g: 'p', on: on, t: p.probT.trim(), q: p.probQ || p.dal, f: on ? '' : quandoCosa(probTask(p)) || '', k: p.probK }); }
    }
    return { x: x, l: l.sort((a, b) => (a.q < b.q ? 1 : a.q > b.q ? -1 : 0)) };
  }).filter(o => o.l.length);
  if (!v.length) return c.appendChild(el('p', 'nt', 'Qui trovi ' + (CHECK_VIS ? 'le visibilità e ' : '') + 'i problemi che scrivi nei clienti della Weekly Review'));
  const riga = (y, nome) => {
    const t = y.on && y.k && findTask(y.k), r = t ? bt('stc', '', () => openEditor(t.id), null, 'Apri la task: ' + y.t) : el('div', 'stc'); r.classList.toggle('ros', !!y.on);
    r.appendChild(el('small', null, (nome ? nome + ' · ' : y.g === 'v' ? 'Visibilità · ' : y.on ? 'Problema · ' : 'Problema risolto · ') + (y.g === 'p' && y.f ? 'dal ' + corto(y.q) + ' al ' + corto(y.f) : maiu(corto(y.q))) + (t ? ' · ' + (t.giorno ? 'task di ' + corto(t.giorno) : 'task nella pool') : ''))); r.appendChild(el('p', null, y.t)); return r;
  };
  const ap = v.flatMap(o => o.l.filter(y => y.on).map(y => [y, o.x.nome])); if (ap.length) { c.appendChild(el('h3', null, 'Problemi aperti')); for (const [y, n] of ap) c.appendChild(riga(y, n)); }
  for (const o of v) {
    const l = o.l.filter(y => !y.on); if (!l.length) continue; c.appendChild(el('h3', null, o.x.nome)); const n = stCl[o.x.id] || l.length < 5 ? l.length : 3; for (const y of l.slice(0, n)) c.appendChild(riga(y));
    if (n < l.length) c.appendChild(bt('pb', 'Altre ' + (l.length - n), () => { stCl[o.x.id] = true; tutto(); }));
  }
}
function vistaMese(c) {
  const o = today(), m = new Date(o.getFullYear(), o.getMonth() + stMese, 1), gg = [];
  for (let d = new Date(m); d.getMonth() === m.getMonth(); d = shift(d, 1)) gg.push(dayKey(d));
  c.appendChild(sceltaPeriodo(fMese.format(m), stMese, v => { stMese = v; }));
  const con = gg.filter(k => traccia(k) && (k < oggiK() || (k === oggiK() && completo(k)))), si = con.filter(completo).length;
  const b = el('div', 'mesen'); b.appendChild(el('b', null, String(si))); b.appendChild(el('span', null, (si === 1 ? 'volta' : 'volte') + ' ho rispettato tutta la checklist, su ' + con.length + ' giorni')); c.appendChild(b);
  const g = el('div', 'cale'); for (const x of ['L', 'M', 'M', 'G', 'V', 'S', 'D']) g.appendChild(el('em', null, x));
  for (let n = (m.getDay() + 6) % 7; n > 0; n--) g.appendChild(el('span'));
  for (const k of gg) {
    const dati = k <= oggiK() && traccia(k), y = dati ? tally(k) : null, pa = !!PV.pareri[k], x = bt('cg' + (dati && completo(k) ? ' pieno' : ''), '', dati || pa ? () => vaiGiorno(k) : null, null, lungo(k) + (y ? ', ' + y.done + ' su ' + y.total : ''));
    x.disabled = !dati && !pa; x.appendChild(el('b', null, String(+k.slice(8)))); x.appendChild(el('small', null, !dati ? '' : completo(k) ? '✓' : y.done + '/' + y.total)); g.appendChild(x);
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
    const c = foglio('Storico'), z = el('div', 'viste quattro');
    for (const [v, n] of [['giorni', 'Giorni'], ['sett', 'Settimana'], ['mese', 'Mese'], ['cli', 'Clienti']]) { const b = bt(stVista === v ? 'on' : '', n, () => { stVista = v; tutto(); $('pag').querySelector('.pagc').scrollTop = 0; }); b.setAttribute('aria-pressed', stVista === v); z.appendChild(b); }
    c.appendChild(z);
    if (stVista === 'sett') vistaSettimana(c); else if (stVista === 'mese') vistaMese(c); else if (stVista === 'cli') vistaClienti(c);
    else {
      /* oggi, e poi ogni giorno passato con una spunta o un parere, anche di mesi fa */
      const o = oggiK(), lim = kPiu(o, -stQuanti); c.appendChild(giornoPassato(o));
      for (const k of [...new Set(Object.keys(checks).concat(Object.keys(archivio), Object.keys(PV.pareri), Object.keys(PV.rosseG), Object.keys(PV.rapporti), PV.storie.flatMap(s => Object.keys(s.gg || {}))))].filter(k => /^\d{4}-\d\d-\d\d$/.test(k) && k < o).sort().reverse()) {
        if (!PV.pareri[k] && !storieDi(k).length && !traccia(k) && !PV.rosseG[k] && !conRapp(k)) continue; if (k > lim) { c.appendChild(giornoPassato(k)); continue; }
        c.appendChild(bt('pb', 'Giorni prima', () => { stQuanti = Math.max(stQuanti + 14, giorniTra(k, o) + 1); tutto(); })); break;
      }
    }
    
  },
  storie() {
    const c = foglio('Storie'), r = el('div', 'cerca'), i = el('input', 'campo'); i.type = 'search'; i.placeholder = 'Cerca il nome della storia'; i.value = cerca;
    r.appendChild(i); c.appendChild(r);
    /* il + in basso a destra, come nella pagina Task: apre la scelta fra scrivere, una foto e un file (Simone, 28 dicembre 2026) */
    const f = (acc, cap, fn) => { const x = el('input'); x.type = 'file'; x.accept = acc; if (cap) x.setAttribute('capture', 'environment'); x.addEventListener('change', () => x.files[0] && fn(x.files[0])); x.click(); };
    const fa = { scrivi: ['Scrivi', () => nuovaStoria('', 'scritta')], foto: ['Foto', () => f('image/*', true, x => leggiFile(x, 'readAsDataURL', u => nuovaStoria('', 'foto', u)))], file: ['File', () => f('.txt,.md,text/plain', false, x => leggiFile(x, 'readAsText', u => nuovaStoria(u, 'file')))] };
    const pi = bt('plus', '+', () => apriScelta(pi, Object.keys(fa).map(k => ({ k: k, lab: fa[k][0] })), '', k => fa[k][1](), () => 0), null, 'Nuova storia'); pi.id = 'stPiu'; pi.setAttribute('aria-haspopup', 'dialog'); $('pag').appendChild(pi); c.classList.add('conpiu');
    const box = el('div'); c.appendChild(box);
    const dis = () => { box.textContent = ''; const q = norma(cerca); const v = PV.storie.filter(s => norma(nomeSt(s)).includes(q));
      for (const s of v) { const b = bt('storia', '', () => vai('storia', s.id)); b.appendChild(el('b', null, nomeSt(s))); b.appendChild(el('p', null, inizioSt(s))); box.appendChild(b); }
      if (!v.length) box.appendChild(el('p', 'nt', 'Nessuna storia con questo nome')); };
    i.addEventListener('input', () => { cerca = i.value; dis(); }); dis();
  },
  storia(id) {
    const di = () => PV.storie.find(x => x.id === id), s = di(); if (!s) return vai('storie');
    if (stRit && stRit.id !== id) stRit = null;
    if (!(stMod && stMod.id === id)) stMod = s.testo.trim() || s.img ? null : { id: id };
    const via = bt('pb', 'Elimina', () => { const f = foto(); PV.storie = PV.storie.filter(x => x.id !== id); mano.delete('storia' + id); stMod = null; salvaPV(); tornaDaStoria(); annullabile('Storia eliminata', f); }), tasti = el('div', 'sttas'); tasti.appendChild(via);
    if (!stMod) {      /* da leggere: a tutta pagina, con elenchi e titoli */
      tasti.appendChild(bt('pb', 'Modifica', () => scriviStoria(id))); const c = foglio('Storia', tornaDaStoria, tasti), a = el('article', 'lett'); c.appendChild(a);
      if (s.titolo) a.appendChild(el('h1', null, s.titolo)); const st = el('div', 'stost'); a.appendChild(st);
      /* controllata da Claude: quello che avevi scritto resta, e si rimette con un tocco */
      if (storieIn.has(id)) st.appendChild(el('p', 'nt', 'Controllo parole e punteggiatura…'));
      else if (s.orig != null) st.appendChild(bt('pb', s.com ? 'Versione corretta' : 'Com\'era scritto', () => { const z = di(); if (!z) return; [z.testo, z.orig] = [z.orig, z.testo]; z.com = !z.com; z.visto = z.testo; mano.delete('storia' + id); salvaPV(); tutto(); }));
      if (s.img) { const g = el('img'); g.src = s.img; g.alt = 'Foto della storia'; a.appendChild(g); }
      disegnaSt(a, s.testo, s.titolo); return vestiSt();
    }
    /* da scrivere: il campo prende tutto lo schermo. Si salva a ogni lettera; «Salva» chiude il campo e fa leggere */
    const v0 = document.querySelector('#pag textarea.commento'), y0 = v0 ? v0.scrollTop : 0, sal = bt('pb pieno', 'Salva', () => leggiStoria()); stMod.vista = true; tasti.appendChild(sal);
    const c = foglio('Storia', stMod.letta ? leggiStoria : tornaDaStoria, tasti), t = el('input', 'campo'), x = el('textarea', 'commento'); c.classList.add('scr');
    t.value = s.titolo; t.placeholder = 'Titolo'; t.setAttribute('aria-label', 'Titolo'); x.value = s.testo; x.placeholder = 'Scrivi o incolla qui'; x.setAttribute('aria-label', 'Testo');
    const rt = el('div', 'titolo'), sp = el('div', 'chips spunti'); rt.appendChild(t);
    rt.appendChild(bt('tk', '', () => {
      if (sp.childNodes.length) { sp.textContent = ''; return; }
      const v = spuntiTitolo(x.value);
      for (const q of v) sp.appendChild(bt('chip', q, () => { t.value = q; sv(); sp.textContent = ''; }));
      if (!v.length) sp.appendChild(el('p', 'nt', 'La storia è vuota'));
    }, 'lu', 'Spunti per il titolo')); c.appendChild(rt); c.appendChild(sp);
    if (s.img) { const g = el('img'); g.src = s.img; g.alt = 'Foto della storia'; c.appendChild(g); }
    c.appendChild(x); t.dataset.scrive = x.dataset.scrive = 'storia' + id; t.leggi = () => (di() || s).titolo; x.leggi = () => { const v = (di() || s).testo; return v.trim() ? v : ''; };
    const puo = () => { sal.disabled = !x.value.trim() && !s.img; }; puo();
    /* la storia si cerca ogni volta: se intanto arrivano i dati dell'altro apparecchio, quella di prima non conta piu' */
    const metti = (ti, te) => { let z = di(); if (!z) PV.storie.unshift(z = Object.assign({}, s)); if (ti !== z.titolo) z.proposto = false; z.titolo = ti; if (te !== z.testo) { z.testo = te; delete z.orig; delete z.com; } };
    const sv = () => { const ti = t.value, te = x.value; metti(ti, te); mano.set('storia' + id, { n: ++manoN, fai: () => metti(ti, te) }); salvaPV(); puo(); };
    t.addEventListener('input', sv); x.addEventListener('input', e => { continuaEl(x, e); sv(); }); if (y0) x.scrollTop = y0; vestiSt();
  },
  domani() {
    const k = kPiu(oggiK(), 1), c = foglio('Programma'); linguette(c, 'domani');
    const q = el('p', 'nt vgr', lungo(k)); if (PV.ver[wdDi(k)]) q.appendChild(tastoWC(k)); c.appendChild(q);
    c.appendChild(sessGiorno(k));
  },
  settimana() { const c = foglio('Programma'); linguette(c, 'settimana'); griglia(c); campoSett(c); },
  review() {
    const c = foglio('Weekly Review'), z = el('div', 'viste rev');
    for (const [n, i] of [['Procedura di review', 2], ['Com\'è andata', 0], ['Clienti', 1]]) { const b = bt(revPasso === i ? 'on' : '', n, () => { revPasso = i; procMod = false; tutto(); $('pag').querySelector('.pagc').scrollTop = 0; }); b.setAttribute('aria-pressed', revPasso === i); z.appendChild(b); }
    c.appendChild(z); [revAndata, revClienti, revProcedura][revPasso](c);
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
      n.addEventListener('keydown', e => { if (e.key === 'Enter') ag(); }); r.appendChild(n); r.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); c.appendChild(r); if (!mia) standby(c, scrivi);
    }
    c.classList.add('conbolla'); const v = CLIENTI.filter(x => !x.mia && (PV.spenti[x.id] || !PV.fermi[x.id])), bo = bt('bolla', 'Miei', scegliAttivi); bo.appendChild(el('b', null, v.filter(attivo).length + '/' + v.length)); $('pag').appendChild(bo);
  },
  impostazioni() {
    const c = foglio('Impostazioni'), html = document.documentElement;
    const scelta = (t, v, ora, f) => { const r = el('div', 'imp'); r.appendChild(el('span', null, t)); const z = el('div', 'seg'); for (const [n, x] of v) { const b = bt(x === ora ? 'on' : '', n, () => { f(x); tutto(); }); b.setAttribute('aria-pressed', x === ora); z.appendChild(b); } r.appendChild(z); c.appendChild(r); };
    const riga = (t, f) => { const b = bt('imp', '', f); b.appendChild(el('span', null, t)); b.appendChild(el('em', null, '›')); c.appendChild(b); };
    scelta('Tema', [['Scuro', false], ['Chiaro', true]], html.dataset.theme === 'light', x => cambiaTema(x));
    if (window.scambio) riga(window.scambio.voce, window.scambio.tocca);
    scelta('Orario dei punti', [['A destra', ''], ['Sotto il nome', 'sotto']], PV.mod.ora || '', x => { PV.mod.ora = x; salvaPV(); paintMod(); });
    sceltaAltezza(c);
    sceltaTinta(c);
    scelta('Scala di grigi', [['Sì', true], ['No', false]], html.classList.contains('grigio'), x => html.classList.toggle('grigio', x));
    { const a = el('a', 'imp'); a.href = (window.GW_OSPITE ? GW_OSPITE.casa : '') + 'G-Work-Widget.apk'; a.setAttribute('download', GW_IO.apk); a.appendChild(el('span', null, 'Scarica il widget')); a.appendChild(el('em', null, '↓')); c.appendChild(a); }
    /* chiavi e storico stanno chiusi: si toccano di rado (Simone, 27 dicembre 2026) */
    const z = el('div', 'svil'), s = bt('imp', '', () => { svAp = !svAp; dice(); }), fr = el('em'), dice = () => { z.hidden = !svAp; fr.textContent = svAp ? '▴' : '▾'; s.setAttribute('aria-expanded', svAp); };
    s.appendChild(el('span', null, 'Sviluppatore')); s.appendChild(fr); c.appendChild(s); c.appendChild(z); chiaviImp(z);
    { const b = bt('imp', '', chiediStorico); b.appendChild(el('span', null, 'Cancella tutto lo storico')); b.appendChild(el('em', null, '›')); z.appendChild(b); } dice();
    if (window.PROVA) riga('Ricomincia la prova da capo', () => { localStorage.removeItem('prova-ver'); localStorage.removeItem('prova-bozza'); location.reload(); });
    
  },
  widget() {
    const c = foglio('Il widget', () => vai('impostazioni')); 
    const t = el('div', 'tel'), w = el('div', 'wid'); w.id = 'widget-vivo'; t.appendChild(w); c.appendChild(t); disegnaWidget(w, true);
  }
};
/* le chiavi: Anthropic, GitHub e quella che cifra i dati. Nella prova stanno a parte, e serve solo quella di Anthropic: senza, dalla prova non esce niente */
const CHIAVI_KEY = 'prova-chiavi'; let svAp = false; window.apriChiavi = () => { svAp = true; vai('impostazioni'); };
/* cancella i giorni prima di oggi: spunte, resoconti, pareri, esiti, task fatte e saltate. Oggi, la routine, le task da fare, le
   storie e i clienti restano. PV.sts resta: dice al widget quali spunte ha gia' passato, se no le rimetterebbe */
function haStorico() { const o = oggiK(), p = x => Object.keys(x || {}).some(k => k < o); return [checks, archivio, mancate, PV.rapporti, PV.tolte, PV.pareri, PV.pareriS, PV.rosseG].some(p) || Object.keys(PV.esiti).concat(Object.keys(PV.evst)).some(id => !evOggi().has(id)); }
const evOggi = () => new Set(childrenOf(oggiK()).flat().map(e => e.evId).filter(Boolean));
function cancellaStorico() {
  for (const x of PV.storie) if (x.gg) { for (const k in x.gg) if (k < oggiK()) delete x.gg[k]; if (!Object.keys(x.gg).length) delete x.gg; }      /* le storie restano, si scollegano dai giorni tolti */
  const o = oggiK(), ev = evOggi(), via = new Set(tstore.tasks.filter(x => !x.evento && (fattaMenu(x) ? dayKey(new Date(x.fatta)) < o : x.giorno && x.giorno < o)).map(x => x.id));
  /* le cose fatte per un cliente restano fatte, anche se la loro task se ne va dall'archivio */
  for (const l of Object.values(PV.piani)) for (const p of l) for (const x of p.cose) if (x.task && cosaFatta(x) && (via.has(x.task) || !findTask(x.task))) { x.t = nomeCosa(x); x.f = quandoCosa(x) || x.f; x.ok = true; }      /* x.f = quando: l'archivio non lo dira' piu' */
  tstore.tasks = tstore.tasks.filter(x => !via.has(x.id)); for (const id of via) { delete PV.orari[id]; delete PV.ordine[id]; }
  for (const d of [checks, archivio, mancate, PV.rapporti, PV.tolte, PV.auto, PV.pareri, PV.pareriS, PV.revDom, PV.giornate, PV.baseG, PV.impG, PV.rosseG, PV.rosseL, PV.rosseV, PV.perche || {}]) for (const k in d) if (k < o) delete d[k];
  for (const d of [PV.esiti, PV.evst]) for (const id in d) if (!ev.has(id)) delete d[id];
  for (const id in PV.cancl) if (PV.cancl[id].q < o) delete PV.cancl[id]; for (const s in PV.speciali) for (const id of via) delete PV.speciali[s][id];
  PV.stVia = { k: o, ids: [...via] };
  for (const k in apertiSt) delete apertiSt[k]; stSett = stMese = 0; writeStore(CHECKS_KEY, checks); salvaTutto();
}
/* sull'altro apparecchio le spunte cancellate possono arrivare prima delle task: senza PV.stVia una task fatta ieri li' sembrerebbe
   saltata e tornerebbe nello storico. Le saltate le scrive solo l'app: quelle di prima della cancellazione si possono togliere sempre */
/* una task rimessa nella pool come saltata, ma la spunta di quel giorno c'e' (e' arrivata dopo, dall'altro apparecchio): torna fatta li' */
function ripesca() {
  let si = false;
  for (const k in mancate) if (k < oggiK() && checks[k]) for (const m of mancate[k].slice()) {
    const x = tstore.tasks.find(y => !y.evento && !y.giorno && !y.fatta && y.nome === m.nome && m.gws != null && taskFatta(Object.assign({}, y, { giorno: k, gws: m.gws }), checks[k])); if (!x) continue;
    x.giorno = k; x.gws = m.gws; mancate[k].splice(mancate[k].indexOf(m), 1); if (!mancate[k].length) delete mancate[k]; si = true;
  }
  if (si) { writeStore(MANCATE_KEY, mancate); touch(); }
}
/* quello che ho fatto ieri resta fatto ieri, anche se poi quella task si elimina, torna nella pool o va in un altro giorno: la sua parte passa in
   archivio, dove la leggono Programma e Storico. Da qui passa ogni task che lascia il suo giorno; togliV_ e' per Annulla, che rimette tutto com'era
   (Simone, 29 dicembre 2026) */
const togliV_ = togliSpunte;
function fattaIeri(x, gws) {
  const k = x.giorno; if (x.evento || !k || k >= oggiK()) return; const si = gws.filter(g => dayChecks(k)[chiaveTask(x, g)]); if (!si.length) return;
  const l = archivio[k] = archivio[k] || [], y = l.find(z => z.id === x.id); if (y) y.gws = [...new Set(gwsDi(y.gws).concat(si))]; else l.push(Object.assign({ id: x.id, nome: x.nome, rank: x.rank, gws: si }, x.cliente ? { cliente: x.cliente } : {})); salvaArch();
}
togliSpunte = x => { fattaIeri(x, gwsDi(x.gws)); togliV_(x); };
{ const _tidy = tidyTasks; tidyTasks = () => {
  /* rimessa a ieri con Annulla: non resta anche in archivio */
  { const k = kPiu(oggiK(), -1), l = archivio[k] || [], r = l.filter(y => { const x = y.id && findTask(y.id); return !(x && x.giorno === k && gwsDi(y.gws).length && gwsDi(y.gws).every(g => gwsDi(x.gws).includes(g) && dayChecks(k)[chiaveTask(x, g)])); }); if (r.length < l.length) { if (r.length) archivio[k] = r; else delete archivio[k]; writeStore(ARCHIVIO_KEY, archivio); } }
  const v = PV.stVia; if (v && v.ids.length) tstore.tasks = tstore.tasks.filter(x => !v.ids.includes(x.id)); ripesca();
  /* proseguita e poi saltata: la sessione in cui l'ho fatta resta fatta nello storico, saltata e' solo l'altra */
  if (!(window.spunteDaLeggere ? window.spunteDaLeggere() : token && chiave)) for (const x of tstore.tasks) if (!x.evento && x.giorno && x.giorno < oggiK()) { const g = gwsDi(x.gws), si = g.filter(n => dayChecks(x.giorno)[chiaveTask(x, n)]); if (si.length && si.length < g.length) { (archivio[x.giorno] = archivio[x.giorno] || []).push(Object.assign({ id: x.id, nome: x.nome, rank: x.rank, gws: si }, x.cliente ? { cliente: x.cliente } : {})); x.gws = g.filter(n => !si.includes(n)); } }
  _tidy();
  /* la riga «non fatta» di ieri si ricorda di che task e', anche se poi le cambio nome */
  { let si = false; for (const m of mancate[kPiu(oggiK(), -1)] || []) if (!m.id) { const x = tstore.tasks.find(y => !y.evento && !y.giorno && !y.fatta && y.nome === m.nome); if (x) { m.id = x.id; si = true; } } if (si) writeStore(MANCATE_KEY, mancate); }
  /* piu' giorni della stessa task: nella pool torna una volta sola, e non torna se e' ancora in programma */
  { const gr = {}, via = new Set(); for (const x of tstore.tasks) if (!x.evento && PV.serie[x.id]) (gr[PV.serie[x.id]] = gr[PV.serie[x.id]] || []).push(x); for (const g in gr) { const p = gr[g].filter(x => !x.giorno && !x.fatta), viva = gr[g].some(x => x.giorno && x.giorno >= oggiK() && !taskFatta(x, dayChecks(x.giorno))); p.slice(viva ? 0 : 1).forEach(x => via.add(x)); } if (via.size) { tstore.tasks = tstore.tasks.filter(x => !via.has(x)); touch(); } }
  const l = v ? Object.keys(mancate).filter(k => k < v.k) : []; if (l.length) { for (const k of l) delete mancate[k]; writeStore(MANCATE_KEY, mancate); }
}; }
function chiediStorico() {
  if (!haStorico()) return avvisa('Lo storico è già vuoto'); const box = el('div', 'chiusura-box'), z = el('div', 'chiusura-btn'); box.tabIndex = -1; box.autofocus = true; box.style.outline = 'none';
  box.appendChild(el('h2', 'chiusura-tit', 'Cancellare tutto lo storico?')); box.appendChild(el('p', 'nt', 'Spunte, resoconti, pareri e task fatte dei giorni prima di oggi, su tutti gli apparecchi.'));
  z.appendChild(bt('btn', 'Annulla', () => dlgV.close())); z.appendChild(bt('btn btn-via', 'Cancella', () => { const f = foto(); dlgV.close(); cancellaStorico(); annullabile('Storico cancellato', f); })); box.appendChild(z);
  dlgV.textContent = ''; dlgV.appendChild(box); if (!dlgV.open) dlgV.showModal();
}
function chiaviImp(c) {
  const leggi = () => { try { return JSON.parse(localStorage.getItem(CHIAVI_KEY)) || {}; } catch (e) { return {}; } };
  const V = window.chiaviVere, tit = el('p', 'grp chvt', 'Chiavi'); c.appendChild(tit); if (V) { const s = el('em', null, gwStato()); s.id = 'chvStato'; tit.appendChild(s); }
  for (const [id, nome, ph] of [['anthropic', 'Anthropic', 'sk-ant-…'], ['github', 'GitHub', 'github_pat_…'], ['dati', 'Crittografia', 'DATA_KEY']]) {
    if (!V && id !== 'anthropic') continue;
    const r = el('div', 'imp chv'), q = el('input', 'campo'), b = bt('pb', 'Copia', async () => {
      try { await navigator.clipboard.writeText(q.value); b.textContent = 'Copiata'; } catch (e) { q.type = 'text'; q.focus(); q.select(); let si = false; try { si = document.execCommand('copy'); } catch (e2) { /* si copia a mano */ } b.textContent = si ? 'Copiata' : 'Copia a mano'; }
      setTimeout(() => { b.textContent = 'Copia'; q.type = 'password'; }, 2500);
    });
    q.type = 'password'; q.autocomplete = 'off'; q.spellcheck = false; q.placeholder = ph; q.value = (V ? V.leggi(id) : leggi()[id]) || ''; q.setAttribute('aria-label', 'Chiave ' + nome); b.hidden = !q.value;
    if (V) { q.addEventListener('input', () => { b.hidden = !q.value.trim(); }); q.addEventListener('change', () => V.scrivi(id, q.value.trim())); } else q.addEventListener('input', () => { const x = leggi(), v = q.value.trim(); if (v) x[id] = v; else delete x[id]; localStorage.setItem(CHIAVI_KEY, JSON.stringify(x)); b.hidden = !v; });
    r.appendChild(el('span', null, nome)); r.appendChild(q); r.appendChild(b); c.appendChild(r);
  }
  if (!V) c.appendChild(el('p', 'nt', 'Con la chiave capisce Claude, come nell\'app vera. Senza, capiscono le regole e non esce niente.'));
}
/* ---- quello che viene: si capisce a colpo d'occhio, numeri prima e parole dopo ---- */
/* revPasso: 0 com'e' andata (si apre qui), 1 clienti, 2 procedura */
let revPasso = 0, settAperto = null, procMod = false; const revAperti = {};
function paintMod() { document.body.dataset.ora = PV.mod.ora || ''; paintTinta(); }
function nuovoCliente(nome, mia) { const x = { id: 'c' + newId(), nome: maiu(nome) }; if (mia) x.mia = true; CLIENTI.push(x); tstore.clienti = CLIENTI.map(y => Object.assign({}, y)); }
function togliCliente(id) {
  CLIENTI.splice(CLIENTI.findIndex(x => x.id === id), 1); tstore.clienti = CLIENTI.map(y => Object.assign({}, y));
  tstore.tasks = tstore.tasks.filter(t => !(t.evento && t.cliente === id)); for (const t of tstore.tasks) if (t.cliente === id) t.cliente = null;
}
function numeri(l) { const d = el('div', 'numeri'); for (const [n, t] of l) { const x = el('div', n ? '' : 'zero'); x.appendChild(el('b', null, String(n))); x.appendChild(el('span', null, t)); d.appendChild(x); } return d; }
const rango = (r, id) => { const n = el('span', 'rank r' + r, r); if (id) n.dataset.rk = id; return n; };
/* un tocco sulla lettera di una task, dovunque sia: A, B e C li' accanto, se ne tocca una e basta (Simone, 27 dicembre 2026) */
const dlgR = (() => { const d = el('dialog', 'abcd'); d.setAttribute('aria-label', 'Importanza'); document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); return d; })();
function scegliRank(n, x) {
  dlgR.textContent = '';
  for (const q of RANKS) { const b = bt(x.rank === q ? 'on' : '', '', () => { dlgR.close(); const y = findTask(x.id); if (!y || y.rank === q) return; y.rank = q; n.className = 'rank r' + q; n.textContent = q; segnaPer(); salvaPV(); touch(); saveLocal(); tutto(); }, null, 'Importanza ' + q); b.setAttribute('aria-pressed', x.rank === q); b.appendChild(el('span', 'rank r' + q, q)); dlgR.appendChild(b); }
  /* con la matita accesa la lettera porta anche all'editor della task: sta dietro i puntini */
  const rk = n.closest('.rk'); if (rk) dlgR.appendChild(bt('', '⋯', () => { dlgR.close(); rk.click(); }, null, 'Cliente, sessione e orario'));
  dlgR.showModal(); const r = n.getBoundingClientRect(), w = dlgR.offsetWidth, h = dlgR.offsetHeight; dlgR.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; dlgR.style.top = (r.top - h - 6 > 6 ? r.top - h - 6 : r.bottom + 6) + 'px';
}
document.addEventListener('click', ev => {
  const n = ev.target.closest && ev.target.closest('.rank'); if (!n || n.closest('.abc,.abcd,.cms') || Date.now() - dragFinitoAlle < 500) return;
  const li = n.closest('[data-task]'), x = findTask(n.dataset.rk || (li && li.dataset.task)); if (!x || x.evento) return; ev.stopPropagation(); ev.preventDefault(); scegliRank(n, x);
}, true);
/* un appuntamento scritto qui, non quelli di Google */
function togliImpegno(id) { const e = PV.eventi.find(y => y.id === id); if (!e) return; const f = foto(); PV.eventi = PV.eventi.filter(y => y.id !== id); caricaEventi(); salvaTutto(); annullabile(e.title + ': tolto', f); }
/* la × accanto a una task, in Programma, nella finestra della sessione, nell'editor dei giorni e nel rapporto, la toglie solo da quella sessione, non la cancella (Simone, 28 dicembre 2026). Se sta anche in un'altra sessione, o
   in un altro giorno da oggi in poi, resta li'; se no torna nella pool com'era, da fare */
function viaDaSess(id, l, i) {
  const y = findTask(id); if (!y || !y.giorno) return false; const g = gwsDi(y.gws).filter(w => w !== l[i].gws); setCheck(y.giorno, chiaveTask(y, l[i].gws), false);
  if (g.length) { if (oraDi(y, l, i)) delete PV.orari[id]; y.gws = g; return true; }
  const z = serieDi(id).find(x => x !== y && (x.giorno ? x.giorno >= oggiK() : !x.fatta)); delete PV.orari[id]; delete PV.ordine[id]; delete y.fatta; y.giorno = y.gws = null; if (!z) return true;
  /* c'e' un'altra copia: questa se ne va, e il programma del cliente segue quella che resta */
  for (const p of Object.values(PV.piani).flat()) { for (const c of p.cose) if (c.task === id) c.task = z.id; if (p.probK === id) p.probK = z.id; } tstore.tasks = tstore.tasks.filter(x => x !== y); delete PV.serie[id]; return true;
}
/* una task da una sessione a un'altra, anche di un altro giorno: si muove solo la parte presa. Resta la stessa task; se quel giorno ce n'e'
   gia' una sua copia ci va li', e se nella sessione c'e' gia' non si raddoppia. Se nel suo giorno sta anche altrove, di la' ne nasce una
   legata, come con «Metti nelle sessioni» */
function spostaIn(id, k, da, k2, a) {
  const y = findTask(id), l = routineFor(k), i = l.findIndex(t => t.id === da), t0 = l[i], t = puntoDi(k2, a); if (!y || y.giorno !== k || !t0 || !t || !lavoro(t) || !canSchedule(k2) || (k === k2 && t.gws === t0.gws) || !gwsDi(y.gws).includes(t0.gws) || dayChecks(k)[chiaveTask(y, t0.gws)]) return false;
  const altre = gwsDi(y.gws).filter(g => g !== t0.gws), z = serieDi(id).find(x => x !== y && x.giorno === k2), su = v => [...new Set(v.concat(t.gws))].sort((p, q) => p - q); let x = y;
  if (k === k2) { if (oraDi(y, l, i)) delete PV.orari[id]; if (!altre.length) delete PV.ordine[id]; y.gws = su(altre); }
  else if (z) { z.gws = su(gwsDi(z.gws)); viaDaSess(id, l, i); x = z; }
  else if (altre.length) {
    if (oraDi(y, l, i)) delete PV.orari[id]; y.gws = altre; x = { id: newId(), nome: y.nome, desc: y.desc || '', rank: y.rank, cliente: y.cliente || null, giorno: k2, gws: [t.gws], creata: new Date().toISOString() }; tstore.tasks.push(x); PV.serie[x.id] = PV.serie[id] = PV.serie[id] || 's' + newId();
  } else { togliSpunte(y); delete PV.orari[id]; delete PV.ordine[id]; y.giorno = k2; y.gws = [t.gws]; }
  delete x.fatta; riapriSessione(x); return true;
}
/* In Settimana, col giorno aperto: tenendo premuta una task (col mouse basta trascinare) la si porta su un'altra sessione, li' sotto o nel
   quadretto di un altro giorno (Simone, 28 dicembre 2026). Stesso aspetto e stessi tempi del trascinamento dalla pagina Task */
let portata = false;      /* appena lasciata: il tocco che finisce non apre la task */
function trascinabili(z) {
  const riga = n => (n.closest('button') ? null : n.closest('.gap li[data-tr]')); z.addEventListener('contextmenu', e => { if (riga(e.target)) e.preventDefault(); });
  const comincia = (li, x, y) => {
    const id = li.dataset.tr, k = li.closest('.sess').dataset.k, da = li.closest('.se').dataset.s, q = findTask(id), t = puntoDi(k, da); if (tirando || !li.isConnected || !q || !t || dayChecks(k)[chiaveTask(q, t.gws)]) return null;
    const rad = z.closest('.pagc'), g = el('div', 'dragghost', q.nome); let qui = null, vivo = true; tirando = true; gValido = false; document.body.appendChild(g); document.body.classList.add('porta'); li.classList.add('presa'); if (navigator.vibrate) navigator.vibrate(12);
    const cerca = () => { const e = document.elementFromPoint(x, y), n = e && e.closest('[data-s]'), kk = n && z.contains(n) && n.closest('[data-k]').dataset.k; return n && kk && canSchedule(kk) && !(kk === k && n.dataset.s === da) ? n : null; };
    const segui = () => { g.style.transform = 'translate(' + Math.round(Math.max(6, Math.min(x + 10, innerWidth - g.offsetWidth - 6))) + 'px,' + Math.round(Math.max(6, y - 44)) + 'px)'; const n = cerca(); if (n !== qui) { if (qui) qui.classList.remove('posa-qui'); qui = n; if (n) n.classList.add('posa-qui'); } };
    const giro = () => { if (!vivo) return; const r = rad.getBoundingClientRect(), v = y < r.top + 60 ? -8 : y > Math.min(r.bottom, cmB.getBoundingClientRect().top) - 60 ? 8 : 0; if (v) { rad.scrollTop += v; segui(); } requestAnimationFrame(giro); };
    segui(); requestAnimationFrame(giro);
    return { muovi: (a, b) => { x = a; y = b; segui(); }, fine: ok => {
      vivo = false; const n = ok ? cerca() : null; g.remove(); document.body.classList.remove('porta'); li.classList.remove('presa'); if (qui) qui.classList.remove('posa-qui'); portata = true; setTimeout(() => { portata = false; }, 60); tirando = false; const era = rimandato; rimandato = false;
      if (n) { const f = foto(), k2 = n.closest('[data-k]').dataset.k; if (spostaIn(id, k, da, k2, n.dataset.s)) { salvaTutto(); annullabile('Messa in ' + luogo(k2, n.dataset.s), f); return; } } if (era) tutto();
    } };
  };
  z.addEventListener('touchstart', e => {
    const li = riga(e.target); if (!li || e.touches.length !== 1) return; const p = e.touches[0]; let d = null, timer = setTimeout(() => { timer = 0; d = comincia(li, p.clientX, p.clientY); if (!d) via(); }, 380);
    const muovi = ev => { const q = ev.touches[0]; if (d) { ev.preventDefault(); if (ev.touches.length > 1) return fine(ev); d.muovi(q.clientX, q.clientY); } else if (Math.hypot(q.clientX - p.clientX, q.clientY - p.clientY) > 10) via(); };
    const fine = ev => { const v = d; via(); if (v) { if (ev.cancelable) ev.preventDefault(); v.fine(ev.type === 'touchend'); } };
    const via = () => { clearTimeout(timer); d = null; li.removeEventListener('touchmove', muovi); li.removeEventListener('touchend', fine); li.removeEventListener('touchcancel', fine); };
    li.addEventListener('touchmove', muovi, { passive: false }); li.addEventListener('touchend', fine); li.addEventListener('touchcancel', fine);
  }, { passive: true });
  z.addEventListener('mousedown', e => {
    const li = riga(e.target); if (!li || e.button) return; let d = null, no = false;
    const muovi = ev => { if (!d && !no && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) no = !(d = comincia(li, ev.clientX, ev.clientY)); if (d) { ev.preventDefault(); d.muovi(ev.clientX, ev.clientY); } };
    const fine = () => { document.removeEventListener('mousemove', muovi); document.removeEventListener('mouseup', fine); if (d) d.fine(true); };
    document.addEventListener('mousemove', muovi); document.addEventListener('mouseup', fine);
  });
}
/* le sessioni di un giorno, con lo stile della checklist */
/* accanto all'orario il nome ci sta intero? Se no l'orario gli va sopra (.su) e il nome resta al centro della bolla. Si rimisura se cambia la larghezza */
const nmOss = new ResizeObserver(l => { for (const { target: n } of l) { const p = n.querySelector('.pnome'), o = n.querySelector('.ptime'); if (!n.clientWidth) continue; n.classList.remove('su'); n.classList.toggle('su', p.scrollWidth > p.clientWidth || p.offsetWidth + o.offsetWidth > n.clientWidth); } });
function sessGiorno(k) {
  const l = routineFor(k), ch = childrenOf(k), box = el('div', 'sess'); box.dataset.k = k;
  l.forEach((t, i) => {
    /* qui si mettono le task: Golden Hour, G Work e gli impegni veri. Gli altri cambi stanno nella checklist e nell'elenco sotto il campo (Simone, 27 dicembre 2026) */
    const D = PV.date[k] || {}, nuovo = (D.agg || []).some(x => x.id === t.id && !x.np); if (!vuoleRap(t) && !ch[i].length && !(nuovo && !t.linea && !notoB(t.t))) return;
    const d = el('div', 'se' + (t.imp ? ' blocco' : ch[i].length ? '' : lavoro(t) ? ' vuota' : nuovo && !notoB(t.t) ? ' blocco' : '')), r = el('div', 'pr'); if (lavoro(t)) d.dataset.s = t.id;
    /* il nome sta sempre su una riga: se accanto all'orario non ci sta l'orario gli va sopra, e se non basta si taglia coi puntini (Simone, 28 dicembre 2026) */
    const nm = el('span', 'nm'), pn = el('span', 'pnome', visto(k, t)); pn.title = pn.textContent; nm.appendChild(pn); nm.appendChild(el('span', 'ptime', orario(l, i))); r.appendChild(nm); nmOss.observe(nm);
    /* la × sta davanti al nome, nel margine: lontana da «Pool», e il nome non si sposta. Una sessione aggiunta la toglie, una cambiata la rimette com'era (Simone, 28 dicembre 2026) */
    if (nuovo) nm.prepend(bt('toglis', '×', () => { const f = foto(); togliV(k, t.id, 'g'); salvaEd(); annullabile(nomeTappa(t) + ': tolto ' + quandoP(k), f); }, null, 'Togli ' + nomeTappa(t)));
    else if (ritoccata(k, t.id)) nm.prepend(bt('toglis', '×', () => { const f = foto(), o = baseP(k, t.id); riportaP(k, t.id); salvaEd(); annullabile(nomeTappa(o) + (cambiato(k, t.id) ? ': com\'era' : ': come nella Routine fissa'), f); }, null, 'Ripristina ' + nomeTappa(t)));
    if (lavoro(t)) { const z = el('span', 'tks'); z.appendChild(bt('tk', '', () => apriCampo({ tipo: 'programma', k: k, id: t.id }), 'pi', 'Aggiungi una task a ' + nomeTappa(t))); z.prepend(bt('pb dpool', 'Pool', () => openPesca(t.gws, k), null, 'Metti task dalla pool in ' + nomeTappa(t))); r.appendChild(z); }
    d.appendChild(r); const u = el('ul', 'bul');
    if (lavoro(t)) for (const x of inVista(k, t)) { const li = el('li'); li.appendChild(el('span', 'x', x)); u.appendChild(li); }
    for (const e of inOrdine(ch[i], l, i)) {
      const se = !e.task && !e.mancata && statoEv(e.evId), li = el('li', e.task ? 'tt' + (dayChecks(k)[e.id] ? ' barrata' : '') : 'ev' + (!se ? '' : se.s === 'no' ? ' saltato' : ' evfatto')), o = e.task && oraDi(e.task, l, i); if (e.task) li.appendChild(rango(e.task.rank, e.task.id));
      li.appendChild(el('span', 'x' + (e.task || e.mancata ? '' : ' evn'), e.task ? e.task.nome : e.mancata ? e.mancata.nome : e.title)); if (!e.task && !e.mancata) li.appendChild(el('b', 'ptime', txtB(e.txt.split('–')[0])));
      if (o) li.appendChild(el('b', 'ptime', oraT(o)));
      if (e.task) {
        /* la task si apre subito nel suo editor, senza passare dalla finestra della sessione (Simone, 27 dicembre 2026) */
        li.dataset.tr = e.task.id; li.addEventListener('click', () => { if (!portata) openEditor(e.task.id); });
        const x = bt('tk canc', '×', ev => { ev.stopPropagation(); const f = foto(); if (!viaDaSess(e.task.id, l, i)) return; salvaTutto(); annullabile('Tolta dalla sessione', f); }, null, 'Togli dalla sessione: ' + e.task.nome); li.appendChild(x);
      }
      const mio = !e.task && !e.mancata && PV.eventi.find(y => y.id === e.evId); if (mio) li.appendChild(bt('tk canc', '×', ev => { ev.stopPropagation(); togliImpegno(mio.id); }, null, 'Togli ' + mio.title));
      u.appendChild(li);
    }
    if (u.childNodes.length) d.appendChild(u); box.appendChild(d);
  });
  return box;
}
/* La settimana: un campo per cambiare i punti della checklist, e sotto i cambi in vigore da oggi in poi. L'elenco non e' un
   diario: si confrontano i giorni con la loro base, cosi' dice sempre com'e' davvero, anche se il cambio e' fatto con la matita */
function cambiSett() {
  const g = nuovoGiro({ tipo: 'centrale' }, ''), v = JSON.parse(g.f), o = oggiK(); v.p = normaPV(v.p);
  for (const k in v.p.date) if (k >= o) for (const n of ['cam', 'via', 'agg']) delete v.p.date[k][n];
  for (const n of ['med', 'giovedi']) for (const k in v.p[n] || {}) if (k >= o) delete v.p[n][k];
  g.f = JSON.stringify(v); g.vicini = kPiu(o, AVANTI);      /* nelle due settimane che si programmano ogni giorno ha le sue righe; piu' avanti gli uguali stanno insieme */
  return differenze(g).filter(x => x.k >= o && ['punto', 'riga', 'med', 'ver'].includes(x.tipo));
}
/* La Routine fissa la cambia solo l'editor. L'elenco dei suoi cambi (r136) non c'e' piu': la × sulle righe «tolto» rimetteva i punti
   vecchi sopra quelli nuovi. Se nella settimana base ci sono punti uno sull'altro, da qui si rimette una copia online di prima */
function sopraBase(w) {
  let n = 0; for (let d = 0; d < 7; d++) { const l = w.sess.filter(x => x.day === d && !x.linea && x.a > x.da).sort((a, b) => a.da - b.da); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].da < l[i].a; j++) n++; } return n;
}
const testoB = x => x.t + ' ' + oreP(x.da, x.linea ? x.da : x.a);
function giorniB(l) { const m = new Map(); for (const x of l) { const k = testoB(x); m.set(k, (m.get(k) || new Set()).add(x.day)); } return [...m].map(([k, g]) => k + ' · ' + (g.size === 7 ? 'tutti i giorni' : [1, 2, 3, 4, 5, 6, 0].filter(d => g.has(d)).map(d => ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][d]).join(', '))); }
async function rimettiBase(b) {
  if (!window.copieRoutine) return avvisa('Le copie sono online: serve l\'app vera'); const t0 = b.textContent; b.disabled = true; let r;
  try { r = await copieRoutine(sopraBase, (n, t) => { b.textContent = 'Cerco la copia giusta… ' + n + ' di ' + t; }); } catch (e) { console.error(e); r = null; } b.disabled = false; b.textContent = t0;
  if (!r || r.sopra >= sopraBase(settimana())) return avvisa(r === null ? 'Non riesco a leggere le copie online' : 'Non ho trovato una copia migliore');
  const ora = settimana().sess, k = x => x.day + '|' + testoB(x), A = new Set(ora.map(k)), P = new Set(r.week.sess.map(k)), via = ora.filter(x => !P.has(k(x))), su = r.week.sess.filter(x => !A.has(k(x))), box = el('div', 'chiusura-box'), z = el('div', 'chiusura-btn');
  box.appendChild(el('h2', 'chiusura-tit', 'Routine fissa di ' + r.quando)); for (const [t, l] of [['Toglie', giorniB(via)], ['Rimette', giorniB(su)]]) if (l.length) { box.appendChild(el('h3', null, t)); const u = el('ul', 'copb'); for (const x of l) u.appendChild(el('li', null, x)); box.appendChild(u); }
  z.appendChild(bt('btn', 'Annulla', () => dlgA.close())); z.appendChild(bt('btn btn-ok', 'Rimetti così', () => { const f = foto(); tstore.routine.week = validWeek(copiaDi(r.week)) || tstore.routine.week; if (r.gioWC) PV.gioWC = copiaDi(r.gioWC); settimanaCambiata(); prCache = {}; dlgA.close(); salvaTutto(); annullabile('Routine fissa di ' + r.quando, f); })); box.appendChild(z);
  dlgA.textContent = ''; dlgA.appendChild(box); dlgA.showModal();
}
/* un cambio a parole: [di cosa si parla, cosa e' cambiato] */
function cambioP(x) {
  const era = (/^era «(.*)»$/s.exec(x.nota || '') || [])[1];
  if (x.tipo === 'base') return [x.nome, [x.segno === '+' ? 'nuovo, ' + x.ora : x.segno === '-' ? 'tolto, era ' + x.prima : x.prima ? x.ora + ', prima ' + x.prima : '', x.nota].filter(Boolean).join(' · ')];
  if (x.tipo === 'riga') return [nomeP(x.k, x.p), x.segno === '+' ? 'aggiunto «' + x.nome + '»' : x.segno === '-' ? 'tolto «' + x.nome + '»' : '«' + era + '» diventa «' + x.nome + '»'];
  if (x.tipo === 'med') return [nomeP(x.k, x.p) || 'Workout', x.nome]; if (x.tipo === 'ver') return ['Versione del giorno', x.nome];
  if (x.segno === '+') return [x.nome, 'nuovo, ' + x.ora]; if (x.segno === '-') return [x.nome, 'tolto, era ' + x.prima];
  return [x.nome, [era && 'prima si chiamava «' + era + '»', x.prima && x.ora + ', prima ' + x.prima].filter(Boolean).join(' · ')];
}
/* via tutti i cambi di quel giorno, insieme. Le task restano; quelle in una sessione che nella base non c'e' tornano nella pool */
function ripristina(k) {
  const f = foto(), d = PV.date[k]; if (!d) return; { const m = new Map(viveB(k).filter(x => (d.cam || {})[idS(x)] && 'g' in d.cam[idS(x)]).map(x => [d.cam[idS(x)].g, x.g])); if (m.size) for (const x of tstore.tasks) if (x.giorno === k && !x.evento) x.gws = [...new Set(gwsDi(x.gws).map(g => m.get(g) ?? g))]; } for (const n of ['cam', 'via', 'agg']) delete d[n]; if (!Object.keys(d).length) delete PV.date[k]; for (const id in PV.cop || {}) if (PV.cop[id].k === k) delete PV.cop[id];
  salvaTutto(); annullabile(maiu(lungo(k)) + ': come nella Routine fissa', f);
}
const cambAp = new Set();      /* i giorni aperti, solo finche' l'app resta aperta */
function campoSett(c) {
  const id = '_sett', z = quadro('Aggiungi task o modifica la checklist', 'Aggiungi task o modifica i punti della checklist', () => {
    const t = z.q.value.trim(); if (!t) return z.q.focus(); z.q.blur(); z.metti(''); mettiBz(id, ''); const x = Object.assign({ tipo: 'centrale', lista: true }, settAperto && settAperto >= oggiK() ? { k: settAperto } : {}), [a, par] = staccaPar(x, t);      /* col giorno aperto, quello che non dice il giorno va li'; in un giorno passato no */
    cm.coda.push({ t: a, par: par, c: x }); salvaB(); gira(); const q = document.querySelector('.csett textarea'); if (topo.matches && !dlgV.open && q) q.focus();
  });
  z.z.classList.add('csett'); z.metti(bozzeCl[id] || ''); z.q.dataset.scrive = 'bozza' + id; z.q.leggi = () => bozzeCl[id] || ''; z.q.addEventListener('input', () => mettiBz(id, z.q.value)); c.appendChild(z.z);
  /* solo quello che per qualche giorno cambia la checklist rispetto alla Routine fissa (Simone, 27 dicembre 2026) */
  const r = cambiSett(), sp = sopraBase(settimana());
  if (sp > 5) { const q = el('div', 'spb'); q.appendChild(el('span', null, 'Nella Routine fissa ci sono punti uno sull\'altro')); const b = bt('pb', 'Rimetti com\'era prima', () => rimettiBase(b)); q.appendChild(b); c.appendChild(q); }
  if (!r.length) return; const box = el('div', 'cambi');
  const riga = x => {
    const d = el('div', 'camb' + (x.segno === '-' ? ' via' : '')), p = el('p'), [n, t] = cambioP(x); p.appendChild(el('b', null, n)); p.appendChild(el('span', null, t + (x.giorni ? ' · ' + altriGiorni(x) : ''))); d.appendChild(p);
    d.appendChild(bt('tk', '×', () => { const f = foto(); x.via(); salvaTutto(); annullabile('Tornato com\'era', f); }, null, (x.segno === '+' ? 'Cancella: ' : 'Annulla il cambio: ') + n + ', ' + t)); box.appendChild(d);
  };
  /* chiusi, un giorno per riga: un tocco li apre e li richiude (Simone, 27 dicembre 2026) */
  for (const k of [...new Set(r.map(x => x.k))].sort()) {
    const v = r.filter(x => x.k === k), ap = cambAp.has(k), h = bt('cgio', '', () => { if (ap) cambAp.delete(k); else cambAp.add(k); tutto(); }); h.setAttribute('aria-expanded', ap); h.appendChild(el('b', null, maiu(lungo(k)))); h.appendChild(el('span', null, v.length === 1 ? '1 cambio' : v.length + ' cambi')); h.appendChild(el('i', null, ap ? '▴' : '▾')); box.appendChild(h);
    if (ap) for (const x of v) riga(x);
  }
  c.appendChild(box);
}
/* un evento del calendario sta nella sua sessione, la stessa della checklist, e si legge aprendo il giorno: da fuori c'e' solo la sua icona accanto al
   numero. Se cade fuori dalle sessioni che si vedono, l'icona sta accanto al giorno (Simone, 29 dicembre 2026) */
function segnoCal(v) { const n = el('i', 'gcal'); n.setAttribute('role', 'img'); n.setAttribute('aria-label', 'Dal calendario: ' + v.map(e => e.title).join(', ')); n.title = v.map(e => txtB(e.txt.split('–')[0]) + ' ' + e.title).join('\n'); return n; }
/* quale settimana fa vedere «Settimana»: qui e basta. Da lunedi' a domenica, ferma; a mezzanotte fra sabato e domenica passa alla
   settimana dopo, cosi' di domenica la si programma durante la review (Simone, 28 dicembre 2026). Torna il suo lunedi' */
function lunInVista() { return lunediDi(kPiu(oggiK(), 1)); }
/* di un giorno passato, le task di una sessione: fatte e quante erano, le stesse che si leggono aprendo il giorno e nello Storico. Quelle «tolte» non contano */
function contoPassato(p) { const v = p ? p.task.filter(x => !x.tolta) : []; return [v.filter(x => x.fatto).length, v.length]; }
/* sette giorni per quattro sessioni: in ogni quadretto, quante task e quale impegno. I giorni passati si guardano e basta: fatte su quante erano */
function griglia(c) {
  const oggi = oggiK(), gg = [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(lunInVista(), n)), z = el('div', 'gri');
  /* ogni giorno mostra le sue sessioni in fila, col nome dentro: dall'editor possono essere diverse da un giorno all'altro, e le
     colonne fisse lasciavano dei buchi (Simone, 27 dicembre 2026) */
  const breve = n => n.replace(/^G-?Work (?=Session)/i, '').replace(/^Golden Hour$/i, 'Golden').replace(/^Easiest G-?Work Session$/i, 'Easiest').replace(/ Sess(?:ion)?\.?$/i, '');
  if (!gg.includes(settAperto)) settAperto = null;
  gg.forEach(k => {
    const pass = k < oggi, l = routineFor(k), ch = childrenOf(k), r = bt('gr' + (settAperto === k ? ' on' : '') + (k === oggi ? ' oggi' : pass ? ' passato' : ''), '', () => { settAperto = settAperto === k ? null : k; tutto(); }), evDi = i => ch[i].filter(e => !e.task && !e.mancata), w = el('span', 'gg');
    r.setAttribute('aria-expanded', settAperto === k); r.dataset.k = k; if (k === oggi) r.setAttribute('aria-current', 'date'); w.appendChild(el('b', null, corto(k).split(' ')[0])); w.appendChild(document.createTextNode(' ' + +k.slice(8)));
    /* solo se quel giorno ha dei cambi: lo rimette come nella Routine fissa (Simone, 27 dicembre 2026) */
    let rip = null; if (!pass && aMano(k)) { const q = rip = el('span', 'rip', '↺'), fa = ev => { ev.stopPropagation(); ev.preventDefault(); ripristina(k); }; q.setAttribute('role', 'button'); q.tabIndex = 0; q.setAttribute('aria-label', 'Rimetti ' + lungo(k) + ' come nella Routine fissa'); q.title = 'Rimetti il giorno come nella Routine fissa'; q.addEventListener('click', fa); q.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') fa(ev); }); z.classList.add('conrip'); }
    r.appendChild(w);
    /* le sessioni, e gli impegni veri di quel giorno al loro posto: il video a Pavia si', la cena spostata no (Simone, 27 dicembre 2026) */
    const nuovi = new Set(((PV.date[k] || {}).agg || []).filter(t => (t.g == null || t.imp) && !t.linea && !t.np && !notoB(t.t)).map(t => t.id)), mie = l.filter(t => vuoleRap(t) || nuovi.has(t.id)); r.style.setProperty('--col', mie.map(t => (vuoleRap(t) ? 'minmax(0,1fr)' : 'minmax(0,1.28fr)')).join(' ') || 'minmax(0,1fr)');      /* un impegno e' un po' piu' largo: l'orario sta su una riga */ r.classList.toggle('fitta', mie.length > 4);
    const com = pass ? puntiDel(k) : [], quante = i => { if (pass) return contoPassato(com.find(p => p.i === i)); const v = ch[i].filter(e => e.task); return [v.filter(e => dayChecks(k)[e.id]).length, v.length]; };
    /* il numero: quante sono, e «fatte/quante» nei giorni passati o appena se ne spunta una; accanto, l'icona se c'e' un evento */
    const conto = (q, i, f, n, no) => { const v = i < 0 ? [] : evDi(i); if (!n && !v.length && !no) return; const s = el('span', 'gc', !n ? (v.length ? '' : no) : pass || f ? f + '/' + n : String(n)); if (v.length) s.appendChild(segnoCal(v)).classList.toggle('solo', !n); q.appendChild(s); };
    { const v = l.flatMap((t, i) => (mie.includes(t) ? [] : evDi(i))); if (v.length) w.appendChild(segnoCal(v)); }
    for (const T of mie) {
      if (!vuoleRap(T)) { const q = el('span', 'gq gimp'), i = l.indexOf(T), [f, n] = quante(i); if (lavoro(T)) q.dataset.s = T.id; q.appendChild(el('small', 'gn', oreP(T.da, fineTappa(l, i)))); q.appendChild(el('small', 'gi', nomeTappa(T))); conto(q, i, f, n); r.appendChild(q); continue; }
      const g = T.gws;
      const i = l.findIndex(t => t.gws === g), [f, n] = i < 0 ? [0, 0] : quante(i), q = el('span', 'gq' + (i < 0 ? ' manca' : n ? ' p1' : '')); if (i >= 0) q.dataset.s = T.id; q.appendChild(el('small', 'gn', breve(nomeTappa(l[i])))); if (k <= oggi) q.appendChild(el('small', 'gh', oreP(T.da, fineTappa(l, i))));      /* oggi e i giorni passati dicono anche l'ora vera di quella giornata */
      conto(q, i, f, n, '·'); r.appendChild(q);
    }
    if (rip) r.appendChild(rip);      /* in fondo a destra, lontano dal giorno e dalle sessioni: non si tocca per sbaglio */
    z.appendChild(r);
    if (settAperto === k && pass) { const d = el('div', 'gap'), q = el('div', 'gio riq'); q.appendChild(corpoGiorno(k)); d.appendChild(q); z.appendChild(d); }
    else if (settAperto === k) { const d = el('div', 'gap'), q = el('div', 'vgr'); d.appendChild(sessGiorno(k)); q.appendChild(bt('pb', 'Vai al giorno ›', () => { chiudiTutto(); goTo(new Date(k + 'T00:00:00')); window.scrollTo(0, 0); })); if (PV.ver[wdDi(k)]) q.appendChild(tastoWC(k)); d.appendChild(q); z.appendChild(d); }
  });
  c.appendChild(z); trascinabili(z);
}
/* La review e' sempre quella dell'ultima domenica: i sei giorni prima, da lunedi' a sabato. La domenica in corso non c'e';
   quella di sette giorni prima si aggiunge con un tasto, e resta scritto in PV.revDom[lunedi'] */
const revD = () => kPiu(oggiK(), -wdDi(oggiK())), revLun = () => kPiu(revD(), -6), revPrima = () => kPiu(revD(), -7);
const conDom = () => { const d = PV.revDom[revLun()]; return d == null ? !!PV.pareri[revPrima()] : d; };
const giorniRev = () => (conDom() ? [revPrima()] : []).concat([0, 1, 2, 3, 4, 5].map(n => kPiu(revLun(), n)));
const gMese = k => +k.slice(8) + ' ' + MESI_IT[+k.slice(5, 7) - 1], tratto = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) : gMese(a)) + ' – ' + gMese(b);
/* quello che in un giorno non e' andato: i punti (se quel giorno ho spuntato qualcosa), le task e gli appuntamenti */
function mancatiDi(k) {
  const punti = [], cose = []; for (const p of puntiDel(k)) {
    if (!p.fatto && traccia(k)) punti.push(p);
    for (const x of p.task) if (!x.fatto && !x.tolta) cose.push(x.nome);
    for (const e of p.eventi) { const se = statoEv(e.evId); if (!se || se.s !== 'ok') cose.push(e.title + (se ? ' (saltato)' : '')); }
  }
  return { punti: punti, cose: cose };
}
/* com'e' andata: cosa penso della settimana, i suoi giorni uno per uno, e in fondo cosa e' saltato piu' spesso */
function revAndata(c) {
  const gg = giorniRev(), con = gg.filter(k => tally(k).total), M = new Map(gg.map(k => [k, mancatiDi(k)])), m = {}, t = [], prima = revPrima();
  c.appendChild(campoPar('parx sett', 'Il mio parere sulla settimana ' + tratto(revLun(), revD()), 'Il mio parere sulla settimana', 'pareriS', revLun()));
  const b = el('div', 'revn'); b.appendChild(el('b', null, con.filter(completo).length + '/' + (con.length || gg.length))); b.appendChild(el('span', null, 'giorni con tutta la checklist')); b.appendChild(el('em', null, tratto(gg[0], gg[gg.length - 1]))); c.appendChild(b);
  if (!conDom()) c.appendChild(bt('pb revpiu', 'Aggiungi ' + lungo(prima), () => { PV.revDom[revLun()] = true; salvaPV(); tutto(); }));
  for (const k of gg) c.appendChild(giornoRev(k, M.get(k), k === prima));
  for (const k of gg) { for (const p of M.get(k).punti) { const n = nomeTappa(p.t); m[n] = (m[n] || 0) + 1; } for (const n of M.get(k).cose) { const v = t.find(y => y[0] === n), q = corto(k).split(' ')[0]; if (v) v[1] += ', ' + q; else t.push([n, q]); } }
  const l = Object.entries(m).sort((x, y) => y[1] - x[1]);
  c.appendChild(el('h3', null, 'Punti mancati')); if (!l.length) c.appendChild(el('p', 'nt', 'Nessuno'));
  for (const [n, q] of l) { const r = el('div', 'manc'); r.appendChild(el('span', null, n)); const z = el('i'); z.style.width = q * 22 + 'px'; r.appendChild(z); r.appendChild(el('b', null, q === 1 ? '1 volta' : q + ' volte')); c.appendChild(r); }
  c.appendChild(el('h3', null, 'Task non fatte')); if (!t.length) c.appendChild(el('p', 'nt', 'Nessuna'));
  for (const [n, q] of t) { const r = el('div', 'manc'); r.appendChild(el('span', null, n)); r.appendChild(el('b', null, q)); c.appendChild(r); }
}
/* un giorno della review: il conto, quello che ho mancato e il mio parere. Un tocco sulla data e si apre, ora per ora */
function giornoRev(k, x, dom) {
  const ap = !!revAperti[k], apri = () => { revAperti[k] = !ap; tutto(); }, box = el('div', 'gio riq revg'), h = bt('giot', '', apri), r = el('div', 'revh'); box.dataset.k = k; h.setAttribute('aria-expanded', ap);
  h.appendChild(el('span', null, lungo(k))); h.appendChild(el('em', null, (completo(k) ? '✓' : contoT(k)) + (ap ? '  ▴' : '  ▾'))); r.appendChild(h);
  if (dom) r.appendChild(bt('tk', '×', () => { PV.revDom[revLun()] = false; salvaPV(); tutto(); }, null, 'Togli ' + lungo(k))); box.appendChild(r);
  const v = x.punti.map(p => p.nome).concat(x.cose), ro = rosseNo(k);
  if (ap) box.appendChild(corpoGiorno(k)); else if (v.length || ro) { const p = bt('revm', '', apri, null, 'Mancati: ' + v.concat(ro || []).join(', ')); for (const n of v.slice(0, v.length > 7 ? 6 : 7)) p.appendChild(el('span', null, '○ ' + n)); if (v.length > 7) p.appendChild(el('span', null, '+' + (v.length - 6))); if (ro) p.appendChild(el('span', 'rosno', '✕ ' + ro)); box.appendChild(p); }
  /* il tasto della storia sta a destra del parere; quelle collegate, sotto (Simone, 27 dicembre 2026) */
  const pr = el('div', 'parr'), st = storieGiorno(k, true); pr.appendChild(campoPar('parx', 'Il mio parere di ' + lungo(k), 'Il mio parere', 'pareri', k)); pr.appendChild(st.querySelector('.stgp')); box.appendChild(pr); if (st.childNodes.length) box.appendChild(st); return box;
}
/* la procedura: i passi che faccio per la review. Con la matita si cambiano, uno per riga */
const PASSI = ['Guardo quello che ho fatto nella settimana', 'Scrivo il parere sui giorni e sulla settimana', CHECK_VIS ? 'Controllo i clienti: task, visibilità, problemi' : 'Controllo i clienti: task e problemi', 'Organizzo la settimana dopo'];
const passi = () => { const v = (PV.proc || '').split('\n').map(x => x.replace(/^\s*(?:\d+[.)]|[-•])\s*/, '').trim()).filter(Boolean); return v.length ? v : PASSI; };
function revProcedura(c) {
  const r = el('div', 'procr'), b = bt('tk', procMod ? '✓' : '', () => { procMod = !procMod; tutto(); if (procMod) { const x = $('pag').querySelector('textarea'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } } }, procMod ? null : 'pe', procMod ? 'Fine' : 'Cambia i passi');
  if (procMod) r.appendChild(campoLibero('parx', 'I passi della review, uno per riga', 'Un passo per riga', 'proc', () => (PV.proc == null ? PASSI.join('\n') : PV.proc), v => { PV.proc = v; }));
  else { const l = el('ol', 'proc'); for (const x of passi()) l.appendChild(el('li', null, x)); r.appendChild(l); }
  r.appendChild(b); c.appendChild(r);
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
  const b = document.querySelector('.stb'), q = window.visualViewport, nav = suPC.matches ? 0 : $('pnav').offsetHeight, h = (q ? q.height : innerHeight) - cmB.offsetHeight - nav, su = q ? q.offsetTop : 0; if (!b) return;
  b.style.maxHeight = h - 20 + 'px'; b.style.top = su + Math.max(10, Math.round((h - b.offsetHeight) / 2)) + 'px';
}
if (window.visualViewport) for (const n of ['resize', 'scroll']) visualViewport.addEventListener(n, postoSotto);
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (wkPieno()) chiudiWkPieno(); else if (stb) chiudiSotto(); else if (pagina && $('pag').dataset.ed) chiudiPagina(); else if (modL && !pagina) matita(); });
/* il resoconto si scrive anche qui: quando finisci, le cose dette si spuntano da sole. Annulla toglie le spunte, il testo resta */
const mettiRap = (k, id, v) => { const r = PV.rapporti[k] = PV.rapporti[k] || {}; if (v) r[id] = v; else delete r[id]; };
function resoconto(k, t) {
  const q = el('textarea', 'rap'), leggi = () => (PV.rapporti[k] || {})[t.id] || ''; q.rows = 1; q.value = leggi(); q.placeholder = 'Resoconto'; q.setAttribute('aria-label', 'Resoconto di ' + nomeTappa(t)); let era = leggi();
  q.addEventListener('focus', () => { era = leggi(); });
  q.addEventListener('input', () => { mettiRap(k, t.id, q.value.trim()); salvaPV(); postoSotto(); });
  q.addEventListener('change', () => {
    render(); const v = q.value.trim(), prima = era, nuovo = prima && v.startsWith(prima) ? v.slice(prima.length).trim() : v; era = v; if (!nuovo || v === prima || !conRap(t) || k > oggiK() || !isEditable(k)) return;
    const manda = () => (occupato() ? setTimeout(manda, 300) : (cm.coda.push({ t: nuovo, c: { tipo: 'rapporto', k: k, id: t.id }, scritto: v, era: prima }), gira())); setTimeout(manda, 260);
  }); return q;
}
function disSotto() {
  const a = stb, k = a.k, l = routineFor(k), i = l.findIndex(t => t.id === a.id); if (i < 0) return chiudiSotto();
  const t = l[i], c0 = dayChecks(k), puo = canSchedule(k) && lavoro(t), spunta = k <= oggiK() && isEditable(k), dx = el('span', 'tks');
  if (puo && !a.mod) dx.appendChild(bt('pb', 'Dalla pool', () => openPesca(t.gws, k)));
  if (puoEd(k)) { const m = bt('pb' + (a.mod ? ' si' : ''), a.mod ? 'Fatto' : 'Modifica', () => { a.mod = !a.mod; tutto(); }); m.setAttribute('aria-pressed', !!a.mod); dx.appendChild(m); }
  let v = $('stbv'); if (!v) { v = el('div'); v.id = 'stbv'; v.addEventListener('click', ev => { if (ev.target === v && stb && !(performance.now() - stb.ore < 400)) chiudiSotto(); });   /* il tocco che l'ha aperta dall'editor non la richiude */ document.body.appendChild(v); }
  const vecchia = v.querySelector('.stc'), y0 = vecchia ? vecchia.scrollTop : 0, b0 = el('div', 'stb'), h0 = el('div', 'sth'), c = el('div', 'stc'), n0 = el('h2', null, visto(k, t)); b0.setAttribute('role', 'dialog'); b0.setAttribute('aria-label', visto(k, t));
  n0.appendChild(el('small', null, (k === oggiK() ? '' : lungo(k) + ' · ') + orario(l, i))); dx.appendChild(bt('tk chiu', '×', chiudiSotto, null, 'Chiudi la bolla')); h0.appendChild(n0); h0.appendChild(dx); b0.appendChild(h0); b0.appendChild(c); v.textContent = ''; v.appendChild(b0);
  if (a.mod) { c.appendChild(valePer(k)); c.appendChild(blocco(k, i, a, c)); if (allena(t) && k <= oggiK()) c.appendChild(resoconto(k, t)); postoSotto(); c.scrollTop = y0; return; }
  const figli = inOrdine(childrenOf(k)[i], l, i), box = el('div', 'stv');
  const salva = () => { segnaPer(); touch(); saveLocal(); salvaPV(); tutto(); };
  const cas = (key, nome) => { const on = !!c0[key], b = bt('scas' + (on ? ' si' : ''), '✓', () => { riconta(k, (ch, q) => q.id === t.id, () => setCheck(k, key, !on)); salva(); }, null, nome); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', on); b.disabled = !spunta; return b; };
  /* qui si cambiano solo le task: il rapporto si fa e si rilegge dalla sua icona */
  if (descr(k, t)) c.appendChild(rigaDescr(k, t));
  for (const r of inVista(k, t)) { const d = el('div', 'sr'); d.appendChild(cas(chiaveNota(t.id, r), r)); d.appendChild(el('span', 'sn', r)); box.appendChild(d); }
  /* l'ordine: la stessa maniglia della matita, sulle task senza un orario. Quelle con l'orario stanno al posto della loro ora */
  const libera = e => e.task && !oraDi(e.task, l, i), tira = lavoro(t) && puoEd(k) && figli.filter(libera).length > 1; if (tira) for (const d of box.children) d.prepend(el('span', 'man'));
  for (const e of figli) {
    const d = el('div', 'sr'); box.appendChild(d);
    if (tira) d.appendChild(!libera(e) ? el('span', 'man') : maniglia(d, c, y => { const v = [...box.querySelectorAll('.sr')].filter(q => q._id && q !== d); return [box, dopoY(v, y, d) || v[v.length - 1].nextSibling]; }, (z, qui) => {
      const f = foto(), v = [...z.children].filter(q => q === qui || (q._id && q !== d)).map(q => q === qui ? e.task.id : q._id); v.forEach((id, n) => { PV.ordine[id] = n; }); salvaEd(); annullabile('Spostata', f);
    }));
    if (e.mancata) { d.appendChild(puoEd(k) && lavoro(t) ? bt('scas', '✓', () => { const f = foto(); fattaQui(k, t, e.mancata.nome, e.mancata); salvaTutto(); annullabile('Fatta ieri', f); }, null, 'Fatta: ' + e.mancata.nome) : el('span', 'scas')); d.appendChild(el('span', 'sn', e.mancata.nome)); d.appendChild(el('span', 'sm', 'non fatta')); continue; }
    if (!e.task) { const se = statoEv(e.evId); d.appendChild(el('span', 'scas' + (se && se.s === 'ok' ? ' si' : ''), '✓')); const n = bt('sn', e.title, () => { if (k <= oggiK()) foglioEsito({ ev: e.evId, nome: e.title, k: k }); }); d.appendChild(n); if (se && se.s === 'no') d.classList.add('salt'); d.appendChild(el('span', 'sm', se && se.s === 'no' ? 'saltato' : txtB(e.txt))); continue; }
    /* un tocco sulla riga apre l'editor della task, quello di tutta l'app; chiuso, si torna qui */
    const x = e.task, o = PV.orari[x.id], c1 = !!findTask(x.id), n = c1 ? bt('sn', x.nome) : el('span', 'sn', x.nome); if (libera(e)) d._id = x.id; d.appendChild(cas(e.id, x.nome)); if (c0[e.id]) d.classList.add('fatta'); d.appendChild(n);
    if (c1) d.addEventListener('click', ev => { if (ev.target === n || !ev.target.closest('button')) openEditor(x.id); });
    const m = [clienteCorto(x.cliente), oraDi(x, l, i) && oraT(o)].filter(Boolean).join(' · '); if (m) d.appendChild(el('span', 'sm', m)); d.appendChild(rango(x.rank, x.id));
    if (lavoro(t) && isEditable(k)) d.appendChild(bt('tk canc', '×', () => { const f = foto(); if (!viaDaSess(x.id, l, i)) return; segnaPer(); salvaTutto(); annullabile('Tolta dalla sessione', f); }, null, 'Togli dalla sessione: ' + x.nome));
  }
  if (puo || (lavoro(t) && puoEd(k))) {
    const d = el('div', 'sr nuova'), n = el('input', 'sn'); n.placeholder = puo ? 'Nuova sotto-task' : 'Aggiungi, già fatta'; n.maxLength = 200; n.setAttribute('aria-label', 'Nuova sotto-task');
    const ag = () => { const v = n.value.trim(); if (!v) return n.focus(); doppie = []; if (giaC(v, k, t)) return avvisa(doppie[0]); if (!puo) fattaQui(k, t, v); else tstore.tasks.push({ id: newId(), nome: maiu(v), desc: '', rank: 'A', cliente: null, giorno: k, gws: [t.gws], creata: new Date().toISOString() }); salva(); const q = document.querySelector('.stv .nuova input'); if (q) q.focus(); };
    n.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ag(); } }); d.appendChild(n); d.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); box.appendChild(d);
  }
  c.appendChild(box); if (conRap(t) && !lavoro(t) && k <= oggiK()) c.appendChild(resoconto(k, t));
  postoSotto(); c.scrollTop = y0;
}
/* ---- l'editor a mano ----
   Un punto si cambia nella sua bolla, con «Modifica»; tutta la giornata nell'editor sui giorni veri, piu' sotto.
   Si scrive sul nome, si trascina dalla maniglia, si toglie con la ×. Orari, nomi e righe della routine valgono
   solo per le date scelte: quel giorno, quella settimana, o quel giorno per N settimane. Da qui la base non si tocca
   mai: quella si cambia solo nell'editor. Le task sono sempre di quel giorno. */
const vale = { k: '', v: 'g', n: 2 };      /* riparte sempre da «solo quel giorno» */
const quale = k => vale.k === k && k >= oggiK() ? vale.v : 'g';
/* le date che un cambio tocca: 'g' quel giorno, 'w' quella settimana (da oggi alla domenica), 'n' quel giorno per N settimane */
function quando(k, v) {
  if (k < oggiK()) return [k];      /* ieri: solo quel giorno */
  if (v === 'n') return Array.from({ length: vale.n }, (_, i) => kPiu(k, 7 * i)); if (v !== 'w') return [k];
  const lun = kPiu(k, -((wdDi(k) + 6) % 7)); return [0, 1, 2, 3, 4, 5, 6].map(i => kPiu(lun, i)).filter(d => d === k || d >= oggiK());
}
const conPunto = (k, id, v) => quando(k, v).filter(d => d === k || puntoDi(d, id));
const idS = x => x.tid || x.id, wdDi = k => new Date(k + 'T00:00:00').getDay();
const cambiaV = (k, id, c, v) => cambiaPunto(k, id, c, v), togliV = (k, id, v) => togliPunto(k, id, v);
/* le righe: si cambia ogni giorno la sua lista, cosi' «Weekly Review» della domenica non sparisce */
function cambiaRighe(k, id, fn, v) { for (const d of conPunto(k, id, v)) cambiaUno(d, id, { nota: fn(righeP(d, id)).join('\n') }); }
function nuovoPunto(k, t, da, a, v) {
  if (BASE(v)) return nuovoBase(k, { t: t, da: da, a: a }, v);
  const id = newId(); for (const g of quando(k, v)) { const d = diData(g); (d.agg = d.agg || []).push({ id: id, da: da, a: a || da, t: t, g: null, linea: !(a > da), nota: '' }); }
}
/* un impegno detto a parole prende il suo posto (Simone, 27 dicembre 2026: «ha sovrapposto tutto, non va bene»). Solo in quel giorno: i
   punti che ci stanno sotto si tolgono, quelli coperti in parte si accorciano, quello che lo contiene tutto resta. PV.cop si ricorda
   com'erano: cancellando l'impegno tornano al loro posto */
function incastra(k, t, da, a) {
  const id = newId(), r = copre(k, da, a), d = diData(k);
  (d.agg = d.agg || []).push({ id: id, da: da, a: a, t: t, g: null, linea: false, nota: '' }); if (r.l.length) (PV.cop = PV.cop || {})[id] = Object.assign({ k: k }, r); prCache = {};
}
/* fa posto dalle «da» alle «a»; con `solo` guarda solo quei punti. Torna com'erano, e le task delle sessioni tolte */
function copre(k, da, a, solo) {
  const l = routineFor(k), d = diData(k), M = [], tk = [];
  l.forEach((x, i) => {
    if (solo && !solo.has(x.id)) return;
    const e = x.linea ? x.da : fineTappa(l, i); let c = null; if (x.linea ? x.da >= da && x.da < a : x.da >= da && e <= a) c = 'via'; else if (x.linea || e <= da || x.da >= a || (x.da < da && e > a)) return; else c = x.da < da ? { da: x.da, a: da, linea: false } : { da: a, a: e, linea: false };
    if (c !== 'via' && c.a - c.da < 10) c = 'via'; const ag = (d.agg || []).find(y => y.id === x.id), m = { id: x.id, agg: ag ? copiaDi(ag) : null, cam: copiaDi((d.cam || {})[x.id] || null), via: c === 'via' };
    if (c === 'via') { if (l.some(y => y !== x && norma(y.t) === norma(x.t))) m.due = 1; if (x.gws != null) for (const y of tstore.tasks) if (!y.evento && y.giorno === k && gwsDi(y.gws).includes(x.gws)) tk.push({ id: y.id, gws: copiaDi(y.gws) }); if (ag) d.agg = d.agg.filter(y => y !== ag); else (d.via = d.via || []).push(x.id); } else { scriviUno(k, x.id, c); m.poi = c; } M.push(m);
  });
  return { l: M, tk: tk };
}
/* un impegno che cambia orario libera il posto di prima e prende quello nuovo, solo in quel giorno (Simone, 30 dicembre 2026: «non mi ha rimesso
   la sessione prima»). Si rimette la giornata com'era sotto gli impegni, dall'ultimo al primo, poi si rifa' posto. Le sessioni che tornano
   sono vuote: le task le mette lui. Quello ripetuto in piu' giorni non ha mai fatto posto: cambia solo l'orario */
const impegnoUnico = (k, id) => { const x = ((PV.date[k] || {}).agg || []).find(y => y.id === id), o = (PV.cop || {})[id]; return !!x && (o ? o.k === k : !!x.imp && !Object.keys(PV.date).some(q => q !== k && (PV.date[q].agg || []).some(y => y.id === id))); };
/* con la matita inizio e fine si cambiano uno alla volta: una sessione coperta solo a meta' strada riprende le sue task. Si ricordano finche' resta
   aperta quella matita, o quell'editor del punto; chi era gia' coperto prima torna vuoto */
const mezzaVia = new WeakMap();
function spostaImpegno(k, id, c) {
  const qui = modL || stb, M = qui ? mezzaVia.get(qui) || mezzaVia.set(qui, new Map()).get(qui) : new Map(), sp = dayChecks(k), prima = routineFor(k).filter(lavoro).map(t => [k + '|' + t.id, tstore.tasks.filter(x => !x.evento && x.giorno === k && gwsDi(x.gws).includes(t.gws)).map(x => ({ id: x.id, gws: copiaDi(gwsDi(x.gws)), su: !!sp[chiaveTask(x, t.gws)] }))]);
  for (const [q] of prima) M.delete(q);      /* si vede gia', per esempio dopo un Annulla: niente da ridare */
  const x0 = diData(k).agg.find(x => x.id === id), ore = { da: 'da' in c ? c.da : x0.da, a: 'a' in c ? c.a : x0.a }, tutti = copDi(k).map(([i]) => i), era = {}, tornati = new Map();
  PV.cop = PV.cop || {}; for (const i of tutti.slice().reverse()) era[i] = ridai(i, tornati); prCache = {};
  scriviUno(k, id, Object.assign({}, c, ore)); const toccati = new Set(tornati.keys());
  for (const i of tutti.filter(q => q !== id).concat(id)) {
    const d = diData(k), x = (d.agg || []).find(y => y.id === i), e = era[i] || { o: { tk: [] }, nuovi: new Map() }, num = v => gwsDi(v).map(q => e.nuovi.get(q) ?? q); let r = { l: [], tk: [] };
    if (x && !x.linea && x.a > x.da) { d.agg = d.agg.filter(y => y !== x); prCache = {}; r = copre(k, x.da, x.a, i === id ? null : toccati); (d.agg = d.agg || []).push(x); prCache = {}; }
    /* tolto l'impegno tornano anche le task di prima: la lista si allunga, e per la stessa task vale l'ultimo posto */
    const tk = (e.o.tk || []).map(y => Object.assign({}, y, { gws: num(y.gws) }, y.qui ? { qui: num(y.qui) } : {})); for (const y of r.tk) { const v = tk.find(z => z.id === y.id); if (v) v.gws = y.gws; else tk.push(y); }
    if (r.l.length || tk.length || i === id) PV.cop[i] = { k: k, l: r.l, tk: tk };
  }
  const vivi = new Set(routineFor(k).map(t => t.id)), tk = PV.cop[id].tk, resa = new Set();
  for (const t of routineFor(k)) { const q = k + '|' + t.id, l = M.get(q); if (!l) continue; M.delete(q); resa.add(t.id); for (const o of l) {
    const x = findTask(o.id); if (!x || (x.giorno && (x.giorno !== k || !gwsDi(x.gws).every(g => o.gws.includes(g))))) continue;      /* intanto l'ha messa altrove */
    x.gws = [...new Set((x.giorno ? gwsDi(x.gws) : []).concat(t.gws))].sort((a, b) => a - b); x.giorno = k; if (o.su) setCheck(k, chiaveTask(x, t.gws), true);
  } }
  for (const [q, l] of prima) if (!vivi.has(q.slice(k.length + 1))) M.set(q, l);
  for (const [i, t] of tornati) if (t.via && t.g != null && t.g === t.n && vivi.has(i) && !resa.has(i)) for (const y of tstore.tasks) if (!y.evento && y.giorno === k && gwsDi(y.gws).includes(t.g)) {
    let v = tk.find(z => z.id === y.id); if (!v) tk.push(v = { id: y.id, gws: copiaDi(y.gws) }); v.qui = [...new Set((v.qui || []).concat(t.g))]; y.gws = gwsDi(y.gws).filter(g => g !== t.g); if (!y.gws.length) { togliSpunte(y); y.giorno = null; y.gws = null; }
  }
  if (!PV.cop[id].l.length && !tk.length) delete PV.cop[id]; prCache = {};
}
/* un punto aggiunto col nome di una sessione e' una sessione vera, con le task (Simone, 27 dicembre 2026). Il numero e' quello che ha negli
   altri giorni; se quel giorno e' gia' preso, il primo libero */
const NOMES = /(?<![a-zà-ú])(?:g\s*-?\s*work|golden\s*hours?)(?![a-zà-ú])/i;
/* un punto aggiunto che nella routine c'e' gia' (Cena, Wing Chun) non e' un impegno nuovo (Simone, 27 dicembre 2026): se quel giorno ce l'ha
   si sposta il suo, se no prende colore e righe da quello degli altri giorni. Cosi' non finisce nella griglia della settimana */
const baseDi = k => baseIeri(k) ? baseIeri(k).s : (haWC(k) ? PV.gioWC : settimana().sess).filter(x => x.day === wdDi(k)), notoB = t => { const n = norma(t); return settimana().sess.concat(PV.gioWC).find(x => norma(x.t) === n); };
/* un punto aggiunto di ieri che non ho toccato resta com'era: non lo cambia la Routine fissa di adesso */
const fermoIeri = (k, x) => k < oggiK() && (PV.forme[PV.giornate[k]] || []).some(t => t.id === x.id && t.da === x.da && nomeTappa(t) === String(x.t).trim() && !!t.linea === !!x.linea);
function puntiNoti() {
  let si = false;
  for (const k in PV.date) if (puoEd(k)) {
    const d = PV.date[k];
    for (const x of (d.agg || []).slice()) {
      if (x.linea || x.suo || fermoIeri(k, x)) continue; const v = baseDi(k).filter(y => !y.linea && norma(y.t) === norma(x.t)), id = v.length === 1 && idS(v[0]);
      if (id && !d.agg.some(y => y !== x && norma(y.t) === norma(x.t))) {
        d.agg = d.agg.filter(y => y !== x); if (!d.agg.length) delete d.agg; if (d.via) { d.via = d.via.filter(y => y !== id); if (!d.via.length) delete d.via; }
        const z = { da: x.da, a: x.a, linea: false }; if (v[0].da === x.da && v[0].a === x.a) { if (d.cam) { delete d.cam[id]; if (!Object.keys(d.cam).length) delete d.cam; } } else (d.cam = d.cam || {})[id] = z;
        if (PV.cop) { delete PV.cop[x.id]; for (const o of Object.values(PV.cop)) if (o.k === k) o.l = o.l.filter(m => m.id !== id); } if (x.g != null && v[0].g != null && x.g !== v[0].g) if (numeriDi(k, id).has(v[0].g)) (d.cam = d.cam || {})[id] = Object.assign({}, (d.cam || {})[id], { g: x.g }); else for (const t of tstore.tasks) if (t.giorno === k && gwsDi(t.gws).includes(x.g)) t.gws = gwsDi(t.gws).map(q => (q === x.g ? v[0].g : q));
        prCache = {}; si = true; continue;
      }
      const b = notoB(x.t); if (b && !x.cat && b.cat) { x.cat = b.cat; if (!x.nota && b.nota) x.nota = b.nota; prCache = {}; si = true; }
    }
    if (!Object.keys(d).length) delete PV.date[k];
  }
  return si;
}
/* ---- in un giorno due sessioni non hanno mai lo stesso numero, se no le task di una si leggono anche nell'altra (Simone, 29 dicembre 2026).
   Contano anche le sessioni coperte da un impegno: tolto l'impegno tornano col loro. La Routine fissa non si tocca: il numero diverso sta
   nel cambio di quel giorno (cam.g) ---- */
/* i punti di quel giorno come sono scritti: { id, b: quello della Routine fissa, ag: quello aggiunto, r: com'e' adesso } */
const viveB = k => baseDi(k).filter(x => baseIeri(k) || !(k < PV.dal[idS(x)]));
const grezzi = k => { const d = PV.date[k] || {}; return viveB(k).filter(x => !(d.via || []).includes(idS(x))).map(x => ({ id: idS(x), b: x, r: Object.assign({}, x, (d.cam || {})[idS(x)]) })).concat((d.agg || []).map(x => ({ id: x.id, ag: x, r: Object.assign({}, x) }))); };
const conG = r => !r.linea && Number.isInteger(r.g), copDi = k => Object.entries(PV.cop || {}).filter(([, o]) => o.k === k), copertoR = (k, m) => (m.agg ? Object.assign({}, m.agg) : Object.assign({}, baseDi(k).find(x => idS(x) === m.id), m.cam));
const nascosti = (k, meno) => copDi(k).filter(([id]) => id !== meno).flatMap(([, o]) => o.l.filter(m => m.via).map(m => copertoR(k, m))).filter(conG).map(r => r.g);
const numeriDi = (k, meno) => new Set(grezzi(k).filter(x => x.id !== meno && conG(x.r)).map(x => x.r.g).concat(nascosti(k)));
/* il primo numero libero: gli impegni dall'alto, le sessioni dal 4, senza prendere quelli che la Routine fissa ha in quel giorno */
function libero(k, usati, imp) { const no = new Set(viveB(k).map(x => x.g)), l = Array.from({ length: 24 }, (_, n) => (imp ? 23 - n : n < 20 ? n + 4 : 23 - n)); return l.find(n => !usati.has(n) && !no.has(n)) ?? l.find(n => !usati.has(n)) ?? null; }
/* tiene il numero il punto aggiunto, che le task le aveva gia'; lo cambia quello della Routine fissa che e' tornato dopo */
function numeriUnici(k) {
  const d = PV.date[k], l = grezzi(k).filter(x => conG(x.r)), usati = new Set(); let si = false; l.sort((a, b) => !!b.ag - !!a.ag);
  for (const x of l) { if (!usati.has(x.r.g)) { usati.add(x.r.g); continue; } const g = libero(k, new Set([...numeriDi(k), ...usati]), x.r.imp); if (g == null || (x.b && !l.some(y => y.ag && y.r.g === x.r.g) && !(d.cam || {})[x.id])) continue; if (x.ag) x.ag.g = g; else (d.cam = d.cam || {})[x.id] = Object.assign({}, (d.cam || {})[x.id], { g: g }); usati.add(g); si = true; }
  if (si) prCache = {}; return si;
}
function sessioniAgg() {
  let si = puntiNoti(); const base = settimana().sess.concat(PV.gioWC).filter(x => x.g != null), n0 = t => norma(t).replace(/^\d+\s+/, '');
  for (const k in PV.date) if (puoEd(k)) for (const x of PV.date[k].agg || []) {
    if (x.linea || fermoIeri(k, x)) continue; const b = base.find(y => norma(y.t) === norma(x.t)); if (x.imp && (b || NOMES.test(x.t))) { delete x.imp; prCache = {}; si = true; } if (x.g != null) continue;
    if (!b && !NOMES.test(x.t)) {      /* un impegno: un numero suo, dall'alto, cosi' non si scontra con le sessioni */
      if (!(x.a > x.da) || x.np || notoB(x.t) || nomeRou(x.t)) continue; const occ = new Set(routineFor(k).filter(lavoro).map(t => t.gws).concat(base.map(y => y.g), nascosti(k))); let g = 23; while (g > 3 && occ.has(g)) g--; if (g < 4) continue; x.g = g; x.imp = true; prCache = {}; si = true; continue;
    }
    const usati = new Set(routineFor(k).filter(lavoro).map(t => t.gws).concat(nascosti(k))); let g = b ? b.g : null; if (g == null || usati.has(g)) for (g = 4; usati.has(g) || (!b && base.some(y => y.g === g)); g++) if (g > 22) break; if (g > 23) continue;
    x.g = g; if (b && !x.cat) x.cat = b.cat || ''; prCache = {}; si = true;
  }
  for (const k in PV.date) if (puoEd(k) && numeriUnici(k)) si = true;
  return si;
}
/* «mercoledì dalle 17:30 come lunedì»: da quell'ora in poi il giorno diventa uguale all'altro, con le stesse sessioni. `nomi` = quelli da
   cambiare. Vale solo per quella data */
const primoCambio = k => { const d = PV.date[k] || {}, ids = new Set(Object.keys(d.cam || {}).concat((d.agg || []).map(x => x.id))), v = routineFor(k).filter(t => ids.has(t.id)).map(t => t.da).concat(baseDi(k).filter(x => (d.via || []).includes(idS(x))).map(x => x.da), Object.keys(d.cam || {}).map(i => (baseDi(k).find(x => idS(x) === i) || { da: 1440 }).da)); return v.length ? Math.min(...v) : null; };
function comeGiorno(k, da, dal, nomi) {
  const src = routineFor(da), l = routineFor(k), wd = wdDi(k), nella = id => (haWC(k) ? PV.gioWC : settimana().sess).some(x => x.day === wd && idS(x) === id), d = diData(k), presi = src.map((t, i) => ({ t: t, fine: fineTappa(src, i) })).filter(o => o.t.da >= dal);
  /* un impegno che se ne va qui non deve far tornare quello che copriva: la giornata da quell'ora e' quella dell'altro giorno */
  const tolti = copDi(k).filter(([id]) => l.some(t => t.id === id && t.da >= dal) && (d.agg || []).some(x => x.id === id)); for (const [id, o] of tolti) { delete PV.cop[id]; for (const m of o.l) if (m.via) delete PV.cop[m.id]; }
  l.forEach((t, i) => { const e = t.linea ? t.da : fineTappa(l, i); if (t.da >= dal) { if ((d.agg || []).some(x => x.id === t.id)) d.agg = d.agg.filter(x => x.id !== t.id); else if (!(d.via || []).includes(t.id)) (d.via = d.via || []).push(t.id); } else if (e > dal) scriviUno(k, t.id, { da: t.da, a: dal, linea: false }); });
  prCache = {}; const ora = new Set(routineFor(k).map(t => t.id)), presiN = numeriDi(k), nG = g => { if (g == null) return null; if (presiN.has(g)) g = libero(k, new Set([...presiN, ...presi.map(o => o.t.gws)])); presiN.add(g); return g; };
  for (const { t, fine } of presi) {
    const nu = Object.entries(nomi || {}).find(([v]) => norma(v) === norma(nomeTappa(t)) || norma(v) === norma(visto(da, t))), nome = nu ? nu[1] : nomeTappa(t), campi = { da: t.da, a: t.linea ? t.da : fine, linea: !!t.linea };
    if (nella(t.id) && !ora.has(t.id)) { d.via = (d.via || []).filter(x => x !== t.id); if (!d.via.length) delete d.via; const z = (d.cam = d.cam || {})[t.id] = campi, b = (haWC(k) ? PV.gioWC : settimana().sess).find(x => x.day === wd && idS(x) === t.id); if (nome !== b.t) z.t = nome; if (b.g != null) { const g = nG(b.g); if (g !== b.g) z.g = g; } }
    else (d.agg = d.agg || []).push(Object.assign({ id: ora.has(t.id) ? newId() : t.id, t: nome, g: t.gws == null || t.imp ? null : nG(t.gws), cat: t.cat || '', nota: righeP(da, t.id).join('\n') }, campi));
  }
  prCache = {};
  /* le task delle sessioni coperte tornano nella sessione con lo stesso nome, se adesso c'e' */
  for (const [, o] of tolti) for (const y of o.tk) { const x = findTask(y.id), g = o.l.filter(m => m.via).map(m => copertoR(k, m)).filter(r => conG(r) && gwsDi(y.gws).includes(r.g)).flatMap(r => routineFor(k).filter(t => lavoro(t) && norma(nomeTappa(t)) === norma(r.t)).map(t => t.gws)); if (x && !x.giorno && !x.fatta && g.length) { x.giorno = k; x.gws = [...new Set(g)].sort((a, b) => a - b); } }
}
/* i punti che l'impegno `id` aveva coperto tornano com'erano; non quelli che intanto ho cambiato o rimesso io. `tornati` = quali */
function ridai(id, tornati) {
  const o = PV.cop[id], k = o.k, d = diData(k), nuovi = new Map(), vecchi = new Map(o.l.map(m => [m, m.via ? copertoR(k, m).g : null])), T = tornati || new Map(); delete PV.cop[id];
  for (const m of o.l) {
    if (m.via) {
      if (m.agg ? (d.agg || []).some(x => x.id === m.id) : !(d.via || []).includes(m.id)) continue;
      const g = vecchi.get(m), nome = norma(copertoR(k, m).t || ''); if (!m.due && !(m.agg && m.agg.suo) && (d.agg || []).some(x => !x.suo && !T.has(x.id) && norma(x.t) === nome)) continue; let n = g;
      if (g != null && numeriDi(k, m.id).has(g)) { n = libero(k, numeriDi(k)); nuovi.set(g, n); if (m.agg) m.agg.g = n; else (d.cam = d.cam || {})[m.id] = Object.assign({}, (d.cam || {})[m.id], { g: n }); }
      if (m.agg) (d.agg = d.agg || []).push(m.agg); else { d.via = d.via.filter(x => x !== m.id); if (!d.via.length) delete d.via; } T.set(m.id, { via: true, g: g, n: n }); continue;
    }
    const z = m.agg ? (d.agg || []).find(x => x.id === m.id) : (d.cam || {})[m.id]; if (!z || z.da !== m.poi.da || z.a !== m.poi.a) continue; if (!T.has(m.id)) T.set(m.id, {});
    if (m.agg) { Object.assign(z, { da: m.agg.da, a: m.agg.a, linea: m.agg.linea }); continue; }
    /* solo l'orario: il nome o le note cambiate intanto restano */
    for (const q of ['da', 'a', 'linea']) if (m.cam && q in m.cam) z[q] = m.cam[q]; else delete z[q]; if (!Object.keys(z).length) { delete d.cam[m.id]; if (!Object.keys(d.cam).length) delete d.cam; }
  }
  return { o: o, nuovi: nuovi };
}
/* tolto l'impegno, da qualunque parte, quello che aveva coperto torna com'era; non se intanto l'ho cambiato io */
function scopri() {
  sessioniAgg();
  for (const id in PV.cop || {}) {
    const o = PV.cop[id]; if (!o) continue; if (o.k < kPiu(oggiK(), -1)) { delete PV.cop[id]; continue; } const d = diData(o.k); if ((d.agg || []).some(x => x.id === id)) continue;
    if (copDi(o.k).some(([, q]) => q.l.some(m => m.via && m.id === id))) continue;      /* l'impegno c'e' ancora, sotto un altro */
    const { nuovi } = ridai(id); prCache = {}; const num = v => gwsDi(v).map(q => nuovi.get(q) ?? q);
    if (o.k >= oggiK()) for (const y of o.tk) {
      const x = findTask(y.id), g = num(y.gws); if (!x) continue; if (!x.giorno && !x.fatta) { x.giorno = o.k; x.gws = [...new Set(g.concat(num(y.qui)))].sort((p, q) => p - q); }
      else if (x.giorno && y.piu) for (const q of g) portaIn(x.id, selDi(x.id, { k: o.k, g: q })); else if (x.giorno === o.k && y.qui && x.gws != null) x.gws = [...new Set(gwsDi(x.gws).concat(num(y.qui)))].sort((p, q) => p - q);
    }
    if (!Object.keys(d).length) delete PV.date[o.k];
  }
}
/* ---- «inverti martedì e mercoledì dalle 6:45 alle 17:15» (Simone, 29 dicembre 2026) ----
   I punti che cominciano in quella fascia passano nell'altro giorno, con righe, note, nomi e task. Un impegno aggiunto si porta dietro quello
   che aveva coperto. Un punto a cavallo del confine segue l'ora in cui comincia, e si accorcia solo dove andrebbe sopra a uno che resta.
   Vale solo per quelle due date: la Routine fissa non si tocca. Quello gia' fatto oggi resta dov'e': si scambia da li' in poi.
   Il workout resta la scheda del suo giorno: la da' il giorno della settimana, non il punto */
const fasciaT = (da, al) => (da > 0 || al < 1440 ? ', ' + (al < 1440 ? (da > 0 ? oraDa(da) + '–' : 'fino alle ') + oraDa(al) : 'dalle ' + oraDa(da)) : '');
/* oggi si comincia dopo l'ultima cosa fatta in quella fascia: { da, fatti } */
function fattoOggi(da, al) {
  const o = oggiK(), l = routineFor(o), c = dayChecks(o), ch = childrenOf(o), fatti = [];
  l.forEach((t, i) => { if (t.da < da || t.da >= al || !(c[t.id] || (PV.rapporti[o] || {})[t.id] || ch[i].some(e => e.task && c[e.id]) || righeN(t).some(r => c[chiaveNota(t.id, r)]))) return; fatti.push(t); });
  return { da: fatti.reduce((m, t) => Math.max(m, t.linea ? t.da : fineTappa(l, l.indexOf(t))), da), fatti: fatti };
}
function scambiaGiorni(A, B, da, al) {
  sessioniAgg(); prCache = {}; const o = oggiK(), fo = A === o || B === o ? fattoOggi(da, al) : { da: da, fatti: [] }; da = fo.da; const giu = new Set(fo.fatti.map(t => t.id));
  const fermo = (k, x) => (k === o ? giu.has(x.id) : fo.fatti.some(t => !!t.linea === !!x.r.linea && t.da === x.r.da && norma(nomeTappa(t)) === norma(x.r.t))), S = {}, altro = k => (k === A ? B : A);
  /* com'e' adesso ognuno dei due giorni: i punti che vanno, quelli che restano, quelli coperti da un impegno che va */
  for (const k of [A, B]) {
    const l = grezzi(k), rl = routineFor(k), va = l.filter(x => x.r.da >= da && x.r.da < al && !fermo(k, x)), ids = new Set(va.map(x => x.id)), cop = copDi(k), cv = cop.filter(([id]) => ids.has(id)), sess = g => rl.findIndex(t => t.gws === g);
    const cope = cv.flatMap(([id, c]) => c.l.filter(m => m.via).map(m => ({ id: m.id, m: m, r: copertoR(k, m), cop: true }))), ch = childrenOf(k);
    S[k] = { va: va, resta: l.filter(x => !ids.has(x.id)), cope: cope, cv: cv, cs: cop.filter(([id]) => !ids.has(id)), ids: ids, rl: rl, sess: sess, gVa: new Set(rl.filter(t => lavoro(t) && ids.has(t.id)).map(t => t.gws)), gQui: new Set(rl.filter(t => lavoro(t) && !ids.has(t.id)).map(t => t.gws)), gCop: new Set(cope.filter(x => conG(x.r)).map(x => x.r.g)), num: new Map(), numC: new Map(), nuovo: new Map(),
      ord: rl.map((t, i) => (lavoro(t) ? { g: t.gws, l: inOrdine(ch[i], rl, i).filter(e => e.task).map(e => e.task.id) } : null)).filter(Boolean) };
  }
  if (!S[A].va.length && !S[B].va.length) return null;
  /* i punti: prima si tolgono dal loro giorno, poi si mettono nell'altro */
  const nomi = []; for (const k of [A, B]) {
    const s = S[k], d = diData(k); d.agg = (d.agg || []).filter(x => !s.ids.has(x.id)); d.via = d.via || []; d.cam = d.cam || {};
    for (const x of s.va.concat(s.cope)) if (x.b || (x.m && !x.m.agg)) { if (!d.via.includes(x.id)) d.via.push(x.id); delete d.cam[x.id]; }
    for (const [id] of s.cv) delete PV.cop[id]; for (const [, c] of s.cs) c.l = c.l.filter(m => m.via || !s.ids.has(m.id));
    for (const x of s.va) { const q = 'p:' + k + '|' + x.id; if (PV.nomiO[q]) { nomi.push([k, x.id, PV.nomiO[q]]); delete PV.nomiO[q]; } }
  }
  for (const k of [A, B]) {
    const s = S[altro(k)], qui = S[k], d = diData(k), basi = viveB(k), presi = new Set(qui.resta.map(x => x.id).concat(qui.cs.flatMap(([, c]) => c.l.map(m => m.id)))), tutti = s.va.map(x => ({ x: x, r: x.r })).concat(s.cope.map(x => ({ x: x, r: x.r, cop: true }))), usati = new Set(qui.resta.filter(x => conG(x.r)).map(x => x.r.g).concat(qui.cs.flatMap(([, c]) => c.l.filter(m => m.via).map(m => copertoR(k, m))).filter(conG).map(r => r.g)));
    /* il confine: chi arriva non va sopra a chi resta dopo, chi e' rimasto a cavallo dell'inizio lascia il posto */
    const dopo = Math.min(1440, ...qui.resta.filter(x => x.r.da >= al).map(x => x.r.da)); for (const y of tutti) if (!y.cop && !y.r.linea && y.r.da < dopo && y.r.a > dopo) y.r = Object.assign({}, y.r, { a: dopo });
    const primo = Math.min(1440, ...s.va.filter(x => !x.r.linea).map(x => x.r.da)); for (const x of qui.resta) if (!x.r.linea && x.r.da < da && x.r.a > primo) scriviUno(k, x.id, { da: x.r.da, a: primo, linea: false });
    /* lo stesso punto della Routine fissa di quel giorno, se c'e': prima quello uguale, poi quello col suo nome, poi quello col suo id */
    for (const va of [(b, y) => idS(b) === y.x.id && norma(b.t) === norma(y.r.t), (b, y) => norma(b.t) === norma(y.r.t) && !!b.linea === !!y.r.linea, (b, y) => idS(b) === y.x.id]) for (const y of tutti) {
      if (y.b) continue; const c = basi.filter(b => !presi.has(idS(b)) && va(b, y)).sort((p, q) => Math.abs(p.da - y.r.da) - Math.abs(q.da - y.r.da))[0]; if (c) { y.b = c; presi.add(idS(c)); }
    }
    for (const y of tutti.filter(q => q.b).concat(tutti.filter(q => !q.b))) {
      let g = null; if (conG(y.r)) { g = [y.b && y.b.g, y.b || !basi.some(b => b.g === y.r.g) ? y.r.g : null].find(n => n != null && !usati.has(n)) ?? libero(k, usati, y.r.imp); usati.add(g); (y.cop ? s.numC : s.num).set(y.r.g, g); }
      y.g = g; if (y.b) {
        const b = y.b, id = idS(b), c = {}; for (const n of ['t', 'nota', 'cat', 'pasto']) if ((y.r[n] || '') !== (b[n] || '')) c[n] = y.r[n] || ''; if (y.r.da !== b.da || !!y.r.linea !== !!b.linea || (!y.r.linea && y.r.a !== b.a) || s.cv.some(([, q]) => q.l.some(m => !m.via && m.id === y.x.id))) Object.assign(c, { da: y.r.da, a: y.r.a, linea: !!y.r.linea }); if ((b.g ?? null) !== g) c.g = g;
        y.id = id; y.cam = Object.keys(c).length ? c : null; if (y.cam) d.cam[id] = c; else delete d.cam[id]; if (!y.cop) d.via = d.via.filter(q => q !== id);
      } else {
        const c = y.x.ag || (y.x.m && y.x.m.agg) ? Object.assign({}, y.r) : { da: y.r.da, a: y.r.a, t: y.r.t, linea: !!y.r.linea, nota: y.r.nota || '', cat: y.r.cat || '' }; if (y.r.pasto) c.pasto = y.r.pasto;
        c.g = g; c.id = y.id = presi.has(y.x.id) || basi.some(b => idS(b) === y.x.id) ? newId() : y.x.id; presi.add(c.id); delete c.suo; if (basi.some(b => norma(b.t) === norma(c.t))) c.suo = 1;      /* c'e' gia' un punto con questo nome, piu' tardi: restano due */
        if (g == null && !c.linea && !(y.x.ag || (y.x.m && y.x.m.agg))) c.np = 1;      /* un punto della Routine fissa resta un punto, non diventa un impegno */
        y.agg = c; if (!y.cop) d.agg.push(c);
      }
      if (!y.cop) s.nuovo.set(y.x.id, y.id);
    }
    s.posti = tutti;
  }
  for (const [k, id, v] of nomi) PV.nomiO['p:' + altro(k) + '|' + S[k].nuovo.get(id)] = v;
  /* le task. Ogni task ha una parte che va (le sessioni nella fascia) e una che resta; con la sua copia legata nell'altro giorno se ne fa una per giorno */
  const gruppi = new Map(), chi = new Map(), mosse = new Set();
  for (const k of [A, B]) for (const x of tstore.tasks) if (!x.evento && x.giorno === k) {
    const s = S[k], g = gwsDi(x.gws), va = g.filter(n => s.gVa.has(n)), c = dayChecks(k), ore = PV.orari[x.id], dentro = n => { const i = s.sess(n); return i >= 0 && oraDi(x, s.rl, i); };
    const cc = g.filter(n => !s.gVa.has(n) && !s.gQui.has(n) && s.gCop.has(n)); if (cc.length) for (const [, q] of s.cv) { const n = cc.filter(z => q.l.some(m => m.via && copertoR(k, m).g === z)); if (n.length && !q.tk.some(y => y.id === x.id)) q.tk.push({ id: x.id, gws: n }); }
    const numCop = q => new Set(q.l.filter(m => m.via).map(m => copertoR(k, m).g)), fermi = new Set(s.cs.flatMap(([, q]) => [...numCop(q)])); let qui = g.filter(n => s.gQui.has(n) || (!s.gVa.has(n) && fermi.has(n)));
    /* qui le resta solo una sessione coperta da un impegno: va di la', e se l'impegno se ne va ci torna anche */
    if (va.length && !qui.some(n => s.gQui.has(n))) { for (const [, q] of s.cs) { const h = numCop(q), n = qui.filter(z => h.has(z)); if (!n.length) continue; q.tk = q.tk.filter(y => y.id !== x.id).concat({ id: x.id, gws: n, piu: 1 }); } qui = []; }
    const u = { x: x, k: k, va: va, qui: qui, su: g.filter(n => c[chiaveTask(x, n)]), ore: ore, ord: PV.ordine[x.id], oreVa: ore ? va.some(dentro) || (!qui.some(dentro) && !qui.length) : false };
    let q = PV.serie[x.id] || x.id; while ((gruppi.get(q) || {})[k]) q += '+'; gruppi.set(q, Object.assign(gruppi.get(q) || {}, { [k]: u }));
  }
  for (const G of gruppi.values()) {
    const uu = [A, B].map(k => G[k]).filter(Boolean); if (!uu.some(u => u.va.length)) { for (const u of uu) if (u.qui.length) u.x.gws = u.qui; continue; }
    const pz = k => [G[k] && G[k].qui.length && { u: G[k], g: G[k].qui, da: G[k].qui, p: 'qui' }, G[altro(k)] && G[altro(k)].va.length && { u: G[altro(k)], g: G[altro(k)].va.map(n => S[altro(k)].num.get(n)), da: G[altro(k)].va, p: 'va' }].filter(Boolean), P = { [A]: pz(A), [B]: pz(B) }, liberi = new Set(uu.map(u => u.x)), H = {};
    for (const k of [A, B]) if (G[k] && G[k].qui.length) { H[k] = G[k].x; liberi.delete(H[k]); }
    for (const k of [A, B]) if (P[k].length && !H[k]) { const s = [G[altro(k)], G[k]].find(u => u && liberi.has(u.x)); if (s) { H[k] = s.x; liberi.delete(s.x); } }
    for (const u of uu) togliSpunte(u.x);
    for (const k of [A, B]) if (P[k].length && !H[k]) {
      const x = P[k][0].u.x, z = { id: newId(), nome: x.nome, desc: x.desc || '', rank: x.rank, cliente: x.cliente || null, giorno: k, gws: null, creata: new Date().toISOString() }; tstore.tasks.splice(tstore.tasks.indexOf(x) + 1, 0, z); H[k] = z;
      PV.serie[z.id] = PV.serie[x.id] = PV.serie[x.id] || 's' + newId(); if ((PV.speciali.report || {})[x.id]) PV.speciali.report[z.id] = 1; if (PV.nomiO['t' + x.id]) PV.nomiO['t' + z.id] = PV.nomiO['t' + x.id];
    }
    for (const k of [A, B]) if (P[k].length) {
      const h = H[k], l = P[k], o = l.find(p => p.u.ore && p.u.oreVa === (p.p === 'va')), n = l.find(p => p.u.ord != null); h.giorno = k; h.gws = [...new Set(l.flatMap(p => p.g))].sort((p, q) => p - q); delete h.fatta; mosse.add(h.id);
      if (o) PV.orari[h.id] = o.u.ore; else delete PV.orari[h.id]; if (n) PV.ordine[h.id] = n.u.ord; else delete PV.ordine[h.id];
      for (const p of l) { chi.set(p.u.k + '|' + p.u.x.id + '|' + p.p, h.id); p.da.forEach((g, i) => { if (p.u.su.includes(g)) setCheck(k, chiaveTask(h, p.g[i]), true); }); }
    }
    /* avanzata: nello stesso giorno le due copie sono diventate una */
    for (const x of liberi) {
      const z = H[A] || H[B]; for (const p of Object.values(PV.piani).flat()) { for (const c of p.cose) if (c.task === x.id) c.task = z.id; if (p.probK === x.id) p.probK = z.id; } if ((PV.speciali.report || {})[x.id]) { PV.speciali.report[z.id] = 1; delete PV.speciali.report[x.id]; }
      tstore.tasks = tstore.tasks.filter(y => y !== x); mosse.add(x.id); for (const n of ['orari', 'ordine', 'serie']) delete PV[n][x.id]; delete PV.nomiO['t' + x.id]; if (PV.serie[z.id] && serieDi(z.id).length < 2) delete PV.serie[z.id];
    }
  }
  /* l'impegno e quello che aveva coperto o accorciato: tolto l'impegno, torna nel giorno nuovo */
  PV.cop = PV.cop || {}; for (const k of [A, B]) {
    const s = S[k]; for (const [, c] of s.cs) for (const y of c.tk) if (y.piu) y.id = chi.get(k + '|' + y.id + '|va') || y.id; const di_ = m => s.posti.find(y => (m.via ? y.x.m === m : !y.cop && y.x.id === m.id));
    for (const [id, c] of s.cv) {
      const l = []; for (const m of c.l) {
        const y = di_(m); if (!y) continue; if (m.via) { l.push({ id: y.id, agg: y.agg || null, cam: y.cam || null, via: true }); continue; }
        const r0 = copertoR(k, m), poi = { da: y.r.da, a: y.r.a, linea: false }; if (y.agg) l.push({ id: y.id, agg: Object.assign({}, y.agg, { da: r0.da, a: r0.a, linea: !!r0.linea }), cam: null, via: false, poi: poi });
        else { const q = Object.assign({}, y.cam); for (const n of ['da', 'a', 'linea']) delete q[n]; if (r0.da !== y.b.da || r0.a !== y.b.a) Object.assign(q, { da: r0.da, a: r0.a, linea: !!r0.linea }); l.push({ id: y.id, agg: null, cam: Object.keys(q).length ? q : null, via: false, poi: poi }); }
      }
      const tk = c.tk.map(y => ({ id: chi.get(k + '|' + y.id + '|va') || y.id, gws: gwsDi(y.gws).filter(n => s.numC.has(n)).map(n => s.numC.get(n)), piu: 1 })).filter(y => y.gws.length); if (l.length) PV.cop[s.nuovo.get(id)] = { k: altro(k), l: l, tk: tk };
    }
  }
  const punti = new Set(); for (const k of [A, B]) { for (const x of S[k].va) { punti.add(k + '|' + x.id); punti.add(altro(k) + '|' + S[k].nuovo.get(x.id)); } }
  for (const k of [A, B]) { const d = PV.date[k]; for (const n of ['cam', 'via', 'agg']) if (!Object.keys(d[n]).length) delete d[n]; if (!Object.keys(d).length) delete PV.date[k]; } prCache = {}; settimanaCambiata();
  /* l'ordine dentro ogni sessione resta quello di prima */
  const catene = [A, B].flatMap(k => S[k].ord.map(s => { const va = S[k].gVa.has(s.g); return { va: va, k: va ? altro(k) : k, g: va ? S[k].num.get(s.g) : s.g, l: s.l.map(id => chi.get(k + '|' + id + '|' + (va ? 'va' : 'qui')) || id) }; })), vedo = c => { const l = routineFor(c.k), i = l.findIndex(t => t.gws === c.g); return i < 0 ? '' : inOrdine(childrenOf(c.k)[i], l, i).filter(e => e.task).map(e => e.task.id).join(); };
  /* l'ordine messo a mano e' uno per task: dove non torna piu' si riscrive, contando tutte le sessioni di quel giorno */
  for (const k of [A, B]) {
    const mie = catene.filter(c => c.k === k).sort((p, q) => p.va - q.va), fila = [], pr = new Map(), resta = new Set(mie.flatMap(c => c.l)), dopo = (p, q, v) => p === q || (pr.get(p) || []).some(x => !v.has(x) && v.add(x) && dopo(x, q, v));
    /* se due sessioni vogliono la stessa task in due ordini opposti, vale quella che non si e' mossa */
    for (const c of mie) c.l.forEach((id, i) => { if (i && !dopo(c.l[i - 1], id, new Set())) pr.set(id, (pr.get(id) || []).concat(c.l[i - 1])); });
    while (resta.size) { const id = [...resta].find(x => (pr.get(x) || []).every(p => !resta.has(p))) || [...resta][0]; fila.push(id); resta.delete(id); }
    for (let n = 0; n < 6; n++) { const no = mie.filter(c => vedo(c) !== c.l.join()); if (!no.length) break; for (const c of no) for (const id of c.l) PV.ordine[id] = fila.indexOf(id); }
  }
  const nomeDi = {}; for (const k of [A, B]) nomeDi[k] = new Map(S[k].rl.map(t => [t.id, nomeTappa(t)])); return { a: A, b: B, da: da, punti: punti, task: mosse, nomi: nomeDi, nuovo: { [A]: S[A].nuovo, [B]: S[B].nuovo }, ecc: [] };
}
/* le task di una sessione tolta tornano nella pool, non spariscono */
function inPool() { for (const x of tstore.tasks) if (!x.evento && x.giorno && x.giorno >= oggiK() && x.gws != null && !gwsDi(x.gws).some(g => routineFor(x.giorno).some(t => t.gws === g))) { togliSpunte(x); x.giorno = null; x.gws = null; }
  /* di ieri solo quelle della sessione che ho appena tolto */
  const i = kPiu(oggiK(), -1), era = baseIeri(i) && PV.forme[PV.giornate[i]]; if (era) for (const x of tstore.tasks) if (!x.evento && x.giorno === i && gwsDi(x.gws).some(g => era.some(t => t.gws === g)) && !gwsDi(x.gws).some(g => routineFor(i).some(t => t.gws === g))) { togliV_(x); x.giorno = null; x.gws = null; } }
/* salva; con «zitto» non ridisegna l'editor, cosi' non si perde il tocco dopo una scritta */
function salvaEd(zitto) {
  scopri(); prCache = {}; settimanaCambiata(); inPool(); segnaPer(); touch(); saveLocal(); salvaPV(); if (!zitto) return tutto(); if (modL) modL.zitto = true; render(); if (modL) modL.zitto = false; paintDrawer();
}
const piuGiorni = k => { const g = lungo(k).split(' ')[0]; return g === 'sabato' ? 'sabati' : g === 'domenica' ? 'domeniche' : g; };
/* un punto fatto a mano sta solo nel suo giorno: scelta «Questa settimana» o «Più mercoledì» si copia subito anche li' */
function estendi(k) {
  const id = stb && stb.k === k && stb.id, a = id && ((PV.date[k] || {}).agg || []).find(x => x.id === id), v = quale(k); if (!a || v === 'g' || tuttiB().some(x => idS(x) === id)) return false;
  const f = foto(), gg = quando(k, v), va = gg.filter(d => d !== k && !puntoDi(d, id) && !(a.g != null && !a.imp && routineFor(d).some(x => x.gws === a.g))), via = v === 'n' ? Object.keys(PV.date).filter(d => d > gg[gg.length - 1] && wdDi(d) === wdDi(k) && (PV.date[d].agg || []).some(x => x.id === id)) : []; if (!va.length && !via.length) return false;
  for (const d of va) (diData(d).agg = diData(d).agg || []).push(Object.assign({}, a, a.imp ? { g: null, imp: false } : {})); for (const d of via) PV.date[d].agg = PV.date[d].agg.filter(x => x.id !== id);
  salvaEd(); annullabile(nomeP(k, id) + ': ' + gg.filter(d => puntoDi(d, id)).length + ' giorni', f); return true;
}
function valePer(k) {
  const box = el('div'), z = el('div', 'vale'), io = quale(k), n = [['g', k === oggiK() ? 'Solo oggi' : k < oggiK() ? 'Solo ieri' : 'Solo ' + corto(k)]]; z.setAttribute('role', 'group'); z.setAttribute('aria-label', 'Il cambio vale');
  if (quando(k, 'w').length > 1) n.push(['w', kPiu(k, -((wdDi(k) + 6) % 7)) <= oggiK() ? 'Questa settimana' : 'Quella settimana']); if (k >= oggiK()) n.push(['n', 'Più ' + piuGiorni(k)]);
  for (const [v, t] of n) { const b = bt(io === v ? 'on' : '', t, () => { Object.assign(vale, { k: k, v: v }); if (!estendi(k)) tutto(); }); b.setAttribute('aria-pressed', io === v); z.appendChild(b); } box.appendChild(z);
  if (io === 'n') {
    const r = el('div', 'volte'), piu = q => () => { vale.n = Math.max(2, Math.min(26, vale.n + q)); if (!estendi(k)) tutto(); }; r.appendChild(bt('tk', '−', piu(-1), null, 'Una settimana in meno')); r.appendChild(el('b', null, vale.n + ' settimane')); r.appendChild(bt('tk', '+', piu(1), null, 'Una settimana in più'));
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
/* «Ripristina» nell'editor a mano di un giorno (Simone, 27 dicembre 2026): un punto cambiato torna come nella Routine fissa, una task
   rinominata riprende il suo nome, un punto tolto torna al suo posto. Si vede solo se c'e' qualcosa da rimettere */
const baseP = (k, id) => baseDi(k).find(x => idS(x) === id);
const cambiato = (k, id) => { const c = ((PV.date[k] || {}).cam || {})[id], b = baseP(k, id); return !!c && !!b && Object.keys(c).some(q => q !== 'g' && String(c[q] == null ? '' : c[q]) !== String(b[q] == null ? '' : b[q])); };
/* un punto accorciato o tolto da un impegno: rimesso a mano, togliendo l'impegno non si tocca piu' */
const fuoriCop = (k, id) => { for (const o of Object.values(PV.cop || {})) if (o.k === k && o.l) o.l = o.l.filter(m => m.id !== id); };
const rimettiP = (k, id, v) => { for (const g of [...new Set([k].concat(conPunto(k, id, v)))]) { fuoriCop(g, id); const c = (PV.date[g] || {}).cam; if (c && c[id] && 'g' in c[id]) c[id] = { g: c[id].g }; else if (c) delete c[id]; for (const q in PV.nomiO) if (q === 'p:' + g + '|' + id) delete PV.nomiO[q]; } prCache = {}; };
/* accorciato da un impegno: l'orario non l'ho cambiato io, e tolto l'impegno torna da solo */
const daImpegno = (k, id) => { const c = ((PV.date[k] || {}).cam || {})[id]; return !!c && Object.values(PV.cop || {}).some(o => o.k === k && (o.l || []).some(m => m.id === id && !m.via && m.poi && m.poi.da === c.da && m.poi.a === c.a)); };
/* una sessione a cui ho cambiato il nome o l'orario in quel giorno */
const ritoccata = (k, id) => { const c = ((PV.date[k] || {}).cam || {})[id], b = baseP(k, id); return !!c && !!b && ((c.t != null && c.t !== b.t) || (!daImpegno(k, id) && ((c.da != null && c.da !== b.da) || (c.a != null && c.a !== b.a)))); };
/* come «Ripristina», solo quel giorno; se sopra c'e' un impegno resta accorciata, e tolto l'impegno torna quella della Routine fissa */
function riportaP(k, id) {
  if (!daImpegno(k, id)) return rimettiP(k, id, 'g');
  const l = Object.values(PV.cop).filter(o => o.k === k).flatMap(o => o.l || []).filter(m => m.id === id && !m.via && m.poi), ore = c => Object.assign({ da: c.da, a: c.a, linea: !!c.linea }, 'g' in c ? { g: c.g } : {}), c = PV.date[k].cam;
  for (const m of l) if (m.cam) m.cam = l.some(y => y !== m && y.poi.da === m.cam.da && y.poi.a === m.cam.a) ? ore(m.cam) : null;
  c[id] = ore(c[id]); delete PV.nomiO['p:' + k + '|' + id]; prCache = {};
}
const dopoNome = () => setTimeout(() => { if ($('stbv') || modL) tutto(); }, 260);
const nomeVero = x => { const o = PV.nomiO['t' + x.id]; return o && o !== x.nome ? o : ''; };
const nomeNuovoT = (x, v) => { const o = PV.nomiO['t' + x.id] || x.nome; for (const y of serieDi(x.id)) { y.nome = v; if (o === v) delete PV.nomiO['t' + y.id]; else PV.nomiO['t' + y.id] = o; } };
function blocco(k, i, st, rad) {
  const l = routineFor(k), t = l[i], b = el('div', 'eb'), h = el('div', 'eh'), z = el('div', 'elis'), v = () => quale(k), n = nomeTappa(t); b._t = t;
  h.appendChild(campoE('en', n, 'Nome del punto', x => { cambiaV(k, t.id, { t: maiu(x) }, v()); salvaEd(true); dopoNome(); }));      /* si ridisegna: compare «Ripristina» */
  const ora = (lab, m) => { const w = oraE(lab + ' ' + n, m), q = w.campo; q.addEventListener('change', () => {
    const s = minV(da.value); let e = minV(al.value); if (s == null) { da.value = oreV(t.da); wa.dis(); return; } if (q === da && !t.linea && e != null && e <= s) e = Math.min(1439, s + fineTappa(l, i) - t.da); if (e != null && e <= s) e = null;
    cambiaV(k, t.id, { da: s, a: e || s, linea: !e }, v()); salvaEd(true); setTimeout(() => { if ($('stbv') || pagina || modL) tutto(); }, 260); }); return w; };
  const wa = ora('Inizio', t.da), wb = ora('Fine', t.linea ? null : fineTappa(l, i)), da = wa.campo, al = wb.campo; h.appendChild(wa); h.appendChild(wb);
  h.appendChild(bt('tk', '×', () => { const f = foto(), q = v(); togliV(k, t.id, q); if (stb) chiudiSotto(); salvaEd(); annullabile(n + ': tolto ' + dettoP(k, q), f); }, null, 'Togli il punto ' + n)); b.appendChild(h);
  if (cambiato(k, t.id)) { const o = baseP(k, t.id), q = bt('ripb ripi', '↺', () => { const f = foto(); rimettiP(k, t.id, v()); salvaEd(); annullabile(nomeTappa(o) + ': come nella Routine fissa', f); }, null, 'Ripristina ' + n); q.title = 'Ripristina: ' + nomeTappa(o) + ', ' + oreP(o.da, o.linea ? o.da : o.a); h.querySelector('.en').after(q); }
  if (descr(k, t)) b.appendChild(rigaDescr(k, t, r => { cambiaRighe(k, t.id, () => r, v()); salvaEd(true); }));
  const voci = (lavoro(t) ? [] : righeP(k, t.id)).map(x => ({ r: x })).concat(inOrdine(childrenOf(k)[i], l, i).filter(e => !e.mancata || k < oggiK()).map(e => (e.mancata ? { m: e.mancata } : e.task ? { x: e.task, key: e.id, e: e } : { ev: e })));
  for (const o of voci) {
    const d = el('div', 'er'); d._o = o; z.appendChild(d);
    if (o.m) { d.appendChild(el('span', 'man')); d.appendChild(el('span', 'en', o.m.nome)); d.appendChild(el('span', 'sm', 'non fatta')); d.appendChild(bt('tk', '×', () => { const f = foto(); viaMancata(k, o.m, t.gws); salvaEd(); annullabile('Tolta', f); }, null, 'Togli dalla sessione: ' + o.m.nome)); continue; }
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
        if (t2.id !== t.id) { const era = k < oggiK() && dayChecks(k)[o.key]; setCheck(k, o.key, false); o.x.gws = gwsDi(o.x.gws).filter(g => g !== t.gws && g !== t2.gws).concat(t2.gws); if (era) setCheck(k, chiaveTask(o.x, t2.gws), true); } y.forEach((q, m) => { PV.ordine[q] = m; });
      } else {
        const pr = prima.filter(q => q.r).map(q => q.r).pop(), metti = r => { r = r.filter(q => q !== o.r); r.splice(pr == null ? 0 : (r.indexOf(pr) + 1 || r.length), 0, o.r); return r; };
        if (t2.id !== t.id) cambiaRighe(k, t.id, r => r.filter(q => q !== o.r), vv); cambiaRighe(k, t2.id, metti, vv);
      }
      salvaEd(); annullabile('Spostata', f);
    }));
    d.appendChild(campoE('en', o.x ? o.x.nome : o.r, 'Nome', (x, era) => {
      if (o.x) { nomeNuovoT(o.x, x); dopoNome(); } else { cambiaRighe(k, t.id, r => r.map(q => (q === era ? x : q)), v()); if (dayChecks(k)[chiaveNota(t.id, era)]) { setCheck(k, chiaveNota(t.id, era), false); setCheck(k, chiaveNota(t.id, x), true); } o.r = x; dopoNome(); } salvaEd(true); }));
    if (o.x && nomeVero(o.x)) { const v0 = nomeVero(o.x); d.appendChild(bt('ripn ripi', '↺', () => { const f = foto(); nomeNuovoT(o.x, v0); salvaEd(); annullabile('Di nuovo «' + v0 + '»', f); }, null, 'Ripristina il nome: ' + v0)); }
    if (o.x && clienteCorto(o.x.cliente)) d.appendChild(el('span', 'sm', clienteCorto(o.x.cliente)));
    if (o.x) { const q = bt('rk', '', () => openEditor(o.x.id), null, 'Importanza, cliente, sessione e orario di ' + o.x.nome); q.appendChild(rango(o.x.rank, o.x.id)); d.appendChild(q); }
    d.appendChild(bt('tk', '×', () => { const f = foto(); if (o.x) { if (!viaDaSess(o.x.id, l, i)) return; } else cambiaRighe(k, t.id, r => r.filter(q => q !== o.r), v()); salvaEd(); annullabile(o.x ? 'Tolta dalla sessione' : 'Tolta', f); }, null, (o.x ? 'Togli dalla sessione: ' + o.x.nome : 'Togli ' + o.r)));
  }
  if (!allena(t) && !(lavoro(t) && !canSchedule(k) && !puoEd(k)) && !(st === modL && !lavoro(t) && !voci.length)) {
    /* in una sessione e' una task, una per ogni giorno scelto; altrove una riga della routine */
    const d = el('div', 'er agg'), q = el('input', 'en'); q.placeholder = k < oggiK() && lavoro(t) ? 'Aggiungi, già fatta' : 'Aggiungi'; q.maxLength = 200; q.setAttribute('aria-label', 'Aggiungi in ' + n);
    const ag = () => { const x = q.value.trim(); if (!x) return q.focus(); doppie = []; if (lavoro(t)) { for (const g of conPunto(k, t.id, v())) if (!giaC(x, g, puntoDi(g, t.id) || t)) g < oggiK() ? fattaQui(g, t, x) : tstore.tasks.push({ id: newId(), nome: maiu(x), desc: '', rank: 'A', cliente: null, giorno: g, gws: [t.gws], creata: new Date().toISOString() }); } else cambiaRighe(k, t.id, r => r.concat(maiu(x)), v()); if (doppie.length) avvisa(doppie[0]); q.blur(); salvaEd(); const m = [...document.querySelectorAll((stb ? '.stb' : '#list') + ' .eb')].find(y => y._t.id === t.id), m1 = m && m.querySelector('.agg input'); if (m1) m1.focus(); };
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); d.appendChild(el('span', 'man')); d.appendChild(q); d.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi')); z.appendChild(d);
  }
  b.appendChild(z); return b;
}
/* ---- la matita, in fondo di fianco ad «Apri tutto» ----
   Una sola per tutta la checklist (Simone, 25 dicembre 2026). Un tocco e ogni punto del giorno si cambia li' dov'e': nome, orari,
   sotto-task, ordine, via, nuovo. Ogni cambio si salva da solo; «Fatto» torna alle spunte. In alto si sceglie per quali giorni vale:
   la Routine fissa non si tocca. */
let modL = null;
const scriveIn = l => { const a = document.activeElement; return !!a && l.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'time')); };
/* chi scorre: sul telefono la pagina, sul PC la colonna. Il trascinamento ne ha bisogno per scorrere ai bordi */
const scorreL = () => { const l = $('list'); return /auto|scroll/.test(getComputedStyle(l).overflowY) && l.scrollHeight > l.clientHeight + 1 ? l : document.scrollingElement; };
const radL = { querySelectorAll: q => $('list').querySelectorAll(q), get scrollTop() { return scorreL().scrollTop; }, set scrollTop(v) { scorreL().scrollTop = v; }, getBoundingClientRect: () => ({ top: $('top').getBoundingClientRect().bottom, bottom: cmB.getBoundingClientRect().top }) };
/* c'e' solo nei giorni che si possono cambiare: oggi e quelli dopo */
/* la stessa matita, in fondo a tutto, anche nella Routine fissa (Giorno e Settimana): apre «Modifica i giorni» su quella data. Cambia solo il
   giorno, mai la base: la base si cambia dall'Editor (Simone, 27 dicembre 2026) */
const conMat = () => (fissa ? vista !== 'day' || puoEd(viewKey) : puoEd(viewKey));
function paintMat() { const b = $('mat'); if (!b) return; b.hidden = !conMat(); fondoL.classList.toggle('si', !!modL); if (b.classList.contains('si') === !!modL && b.childNodes.length) return; b.classList.toggle('si', !!modL); b.innerHTML = modL ? 'Fatto' : ico('pe'); b.setAttribute('aria-label', modL ? 'Fatto, torna alle spunte' : 'Modifica la checklist'); }
function matita() {
  /* resta sotto gli occhi il punto che stava guardando */
  const l = $('list'), su = radL.getBoundingClientRect().top, p = [...l.querySelectorAll('[data-tappa]')].find(x => x.getBoundingClientRect().bottom > su + 12), y = p && p.getBoundingClientRect().top, fermo = scorreL().scrollTop < 4;
  if (l.contains(document.activeElement)) document.activeElement.blur(); chiudiSotto(); descAperte.clear(); Object.assign(vale, { k: '', v: 'g', n: 2 });
  modL = modL ? null : { k: viewKey }; render(); const q = p && l.querySelector('[data-tappa="' + CSS.escape(p.dataset.tappa) + '"]'); if (q && !fermo) radL.scrollTop += q.getBoundingClientRect().top - y; else if (fermo) radL.scrollTop = 0;
}
function giornataMod(k, l, g, list) {
  if (modL.k !== k) modL = { k: k }; modL.dopo = false;
  const h = el('li', 'edv'); h.appendChild(valePer(k)); list.appendChild(h);
  l.forEach((t, i) => {
    const li = el('li', 'edp'), b = blocco(k, i, modL, radL), v = visto(k, t); li.dataset.tappa = t.id; if (norma(v) !== norma(nomeTappa(t))) b.querySelector('.eh').after(el('p', 'edn', v));
    li.appendChild(b); list.appendChild(li); rows.push({ t: t, el: li, evs: g[i] });
  });
  /* i punti tolti da questo giorno: si rimettono da qui */
  for (const id of [...new Set((PV.date[k] || {}).via || [])]) { const b = baseP(k, id); if (!b) continue; const li = el('li', 'edp tolto'), n0 = nomeTappa(b); li.appendChild(el('span', 'en', n0)); li.appendChild(el('span', 'sm', oreP(b.da, b.linea ? b.da : b.a)));
    li.appendChild(bt('ripn ripi', '↺', () => { const f = foto(), d = PV.date[k]; d.via = d.via.filter(q => q !== id); fuoriCop(k, id); prCache = {}; salvaEd(); annullabile(n0 + ': rimesso', f); }, null, 'Rimetti ' + n0)); list.appendChild(li); }
  /* un punto nuovo: nome e ora. Senza la fine e' una riga con la sola ora, come «Lavarsi i denti» */
  const n = modL.nuovo = modL.nuovo || { t: '', da: null, a: null }, li = el('li', 'edp nuovo'), d = el('div', 'eh'), q = el('input', 'en'), wa = oraE('Inizio del nuovo punto', n.da), wb = oraE('Fine del nuovo punto', n.a);
  q.placeholder = 'Nuovo punto'; q.maxLength = 200; q.value = n.t; q.setAttribute('aria-label', 'Nuovo punto'); q.addEventListener('input', () => { n.t = q.value; }); wa.campo.addEventListener('change', () => { n.da = minV(wa.campo.value); }); wb.campo.addEventListener('change', () => { n.a = minV(wb.campo.value); });
  const ag = () => {
    const x = maiu(q.value.trim()); if (!x) return q.focus(); if (n.da == null) { avvisa('A che ora?'); q.blur(); try { wa.campo.showPicker(); } catch (e) { wa.campo.focus(); } return; }
    const f = foto(), v = quale(k), da = n.da, a = n.a > n.da ? n.a : null; q.blur(); nuovoPunto(k, x, da, a, v); modL.nuovo = null; salvaEd(); annullabile(x + ', ' + (a ? oraDa(da) + '–' + oraDa(a) : oraDa(da)), f);
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ag(); } }); for (const x of [q, wa, wb, bt('tk', '', ag, 'pi', 'Aggiungi il punto')]) d.appendChild(x); li.appendChild(d); list.appendChild(li);
}
/* ---- «Perché questo cambio?» (Simone, 29 dicembre 2026): il punto esclamativo in fondo a sinistra, di fronte a «Fatto». Scritto il motivo, i punti
   che tocca da li' in poi, in quella modifica e per quella data, nella checklist hanno un bordino rosso o verde, e il motivo si legge in un
   riquadro piccolo sopra le task o sotto le Red Lines. PV.perche[giorno] = { m: { idMotivo: { t: testo, c: 'r'|'v', q: quando } }, s: { idPunto: { idMotivo:
   com'era prima } } }. «Com'era» e' una sigla: se il punto torna cosi', o come nella Routine fissa, il bordo se ne va da solo; 0 = non c'era. Le
   ultime scelte: PV.mod.perC il colore, PV.mod.perP il posto. a: '1' o '0' + idMotivo = il motivo che comanda il
   bottone, acceso o spento: si ricorda per quel giorno (Simone, 29 dicembre 2026). Acceso, ogni cambio prende il bordo, anche senza testo; f = colore scelto da lui ---- */
const perDi = k => { const d = (PV.perche || {})[k]; return d && d.m && d.s ? d : { m: {}, s: {} }; }, perPosto = () => (PV.mod.perP === 'sotto' ? 'sotto' : 'sopra'), perCol = c => (c === 'v' ? 'v' : 'r');
/* il motivo che comanda il bottone */
const perAtt = k => { const d = (PV.perche || {})[k], a = d && d.a, id = a && a.slice(1), m = id && d.m && d.m[id]; return m ? { id: id, m: m, on: a[0] === '1' } : null; };
/* scrive un motivo e chi comanda. E' una scelta sua: Annulla di una cosa fatta prima non la riporta indietro */
function perMetti(k, id, c, on) {
  const fai = () => { PV.perche = PV.perche || {}; const d = PV.perche[k] = PV.perche[k] || {}; d.m = d.m || {}; d.s = d.s || {}; d.m[id] = Object.assign({}, d.m[id], c); if (on != null) d.a = (on ? '1' : '0') + id; };
  if (!perDi(k).m[id]) c = Object.assign({ t: '', c: perCol(PV.mod.perC), q: Date.now() }, c); fai(); c = Object.assign({}, PV.perche[k].m[id]); const a = PV.perche[k].a; on = null; mano.set('per' + id, { n: ++manoN, fai: () => { fai(); PV.perche[k].a = a; } }); salvaPV();
}
const siglaP = x => { const f = JSON.stringify(x); let h = 5381; for (let i = 0; i < f.length; i++) h = (h * 33 ^ f.charCodeAt(i)) >>> 0; return h.toString(36) + f.length.toString(36); };
/* com'e' il giorno adesso: di ogni punto nome e ore, righe, task, appuntamenti suoi; e cosa hanno coperto gli impegni */
function improntaP(k) {
  const l = routineFor(k), ch = childrenOf(k), p = new Map(), cop = new Map();
  l.forEach((t, i) => {
    const o = { o: [t.t, t.linea ? null : t.a], r: righeP(k, t.id), x: new Map(), e: new Map() };
    for (const e of inOrdine(ch[i], l, i)) {
      if (e.task) o.x.set(e.task.id, JSON.stringify([e.task.nome, e.task.rank, e.task.cliente || '', e.task.desc || '', PV.orari[e.task.id] || 0]));
      else if (e.evId) { const y = PV.eventi.find(q => q.id === e.evId); if (y) o.e.set(y.id, JSON.stringify([y.title, y.start, y.end])); }
    }
    o.s = [siglaP([o.o, o.r]), siglaP([[...o.x], [...o.e]])]; p.set(t.id, o);
  });
  for (const id in PV.cop || {}) if (PV.cop[id].k === k) cop.set(id, (PV.cop[id].l || []).map(m => m.id));
  return { p: p, cop: cop };
}
/* il cambio c'e' ancora? */
function perVivo(k, id, era, ora) {
  if (!era && !ora) return false; if (!ora) return true; const base = !!baseP(k, id) && !cambiato(k, id);
  return era ? !((base || era[0] === ora.s[0]) && era[1] === ora.s[1]) : !base;
}
/* i motivi con almeno un cambio che c'e' ancora, dal primo. Nel riquadro vanno solo quelli scritti */
function motiviP(k, ora) {
  const d = perDi(k), v = Object.entries(d.m).filter(([, m]) => m); if (!v.length) return []; ora = ora || improntaP(k);
  return v.map(([id, m]) => ({ id: id, m: m, su: Object.keys(d.s).filter(p => id in d.s[p] && perVivo(k, p, d.s[p][id], ora.p.get(p))) })).filter(x => x.su.length).sort((a, b) => a.m.q - b.m.q);
}
/* dopo ogni salvataggio, con un motivo in uso: cosa e' cambiato rispetto a un attimo prima. Quello che si e' mosso per far posto a un impegno, o
   e' tornato togliendolo, non l'ha toccato lui. Una task portata altrove segna dove arriva, non da dove parte */
function segnaPer(prima) {
  prima = prima || perImp; if (!prima || prima.k !== viewKey || !prima.vivi) return; const k = prima.k, a = perAtt(k); if (!a || !a.on) return; const ora = improntaP(k), app = new Set(), tocco = [];
  for (const [x, y] of [[prima.cop, ora.cop], [ora.cop, prima.cop]]) for (const [id, l] of x) if (!y.has(id)) l.forEach(m => app.add(m));
  const tutti = (w, n) => { const m = new Map(); for (const o of w.p.values()) for (const [id, v] of o[n]) m.set(id, v); return m; }, eP = tutti(prima, 'e'), eO = tutti(ora, 'e'), nuove = (o, w, n) => (n === 'r' ? o.r.filter(r => !w || !w.r.includes(r)) : [...o.x.keys()].filter(q => !w || !w.x.has(q)));
  const arrivate = n => new Set([...ora.p].flatMap(([id, o]) => nuove(o, prima.p.get(id), n))), rA = arrivate('r'), xA = arrivate('x');
  for (const id of new Set([...prima.p.keys(), ...ora.p.keys()])) {
    const x = prima.p.get(id), y = ora.p.get(id); if (app.has(id)) continue; if (!x || !y) { tocco.push(id); continue; }
    const via = (nuove(x, y, 'r').some(r => !rA.has(r)) || nuove(x, y, 'x').some(q => !xA.has(q))), agg = nuove(y, x, 'r').length || nuove(y, x, 'x').length;
    const altro = !uguali(x.o, y.o) || [...y.x].some(([q, v]) => x.x.has(q) && x.x.get(q) !== v) || [...y.e].some(([q, v]) => eP.get(q) !== v) || [...x.e.keys()].some(q => !eO.has(q));
    const giro = !agg && x.r.length === y.r.length && x.x.size === y.x.size && !(uguali(x.r, y.r) && uguali([...x.x.keys()], [...y.x.keys()])); if (via || agg || altro || giro) tocco.push(id);
  }
  let d = perDi(k), si = false;
  for (const id of tocco) {
    const x = prima.p.get(id), s = d.s[id] || {}, era = s[a.id] !== undefined && prima.vivi.has(id + '|' + a.id) ? s[a.id] : x ? x.s : 0; if (!perVivo(k, id, era, ora.p.get(id))) continue;
    if (!si) { si = true; PV.perche = PV.perche || {}; PV.perche[k] = d; } (d.s[id] = s)[a.id] = era;
  }
}
let perImp = null; const fissaPer = () => { const k = viewKey, a = !fissa && puoEd(k) && perAtt(k); perImp = null; if (!a) return; const o = improntaP(k); o.k = k; o.vivi = new Set(motiviP(k, o).flatMap(x => x.su.map(p => p + '|' + x.id))); perImp = o; };
/* chiudendo la matita restano solo i motivi con un cambio vero; le giornate di piu' di un mese fa se ne vanno */
function pulisciPer(k) {
  const d = (PV.perche || {})[k]; let si = false; if (!PV.perche) return; const vivi = new Map(motiviP(k).map(x => [x.id, new Set(x.su)])), at = perAtt(k); if (at && !vivi.has(at.id) && ((at.m.t || '').trim() || at.m.f)) vivi.set(at.id, new Set());
  if (d) { for (const id in d.m || {}) if (!vivi.has(id)) { delete d.m[id]; mano.delete('per' + id); si = true; } for (const p in d.s || {}) { for (const id in d.s[p]) if (!vivi.has(id) || !vivi.get(id).has(p)) { delete d.s[p][id]; si = true; } if (!Object.keys(d.s[p]).length) delete d.s[p]; } if (d.a && !perAtt(k)) { delete d.a; si = true; } if (!Object.keys(d.m || {}).length) { delete PV.perche[k]; si = true; } }
  const lim = kPiu(oggiK(), -30); for (const g in PV.perche) if (g < lim) { delete PV.perche[g]; si = true; } if (si) salvaPV();
}
{ const _m = matita; matita = () => { if (modL) pulisciPer(modL.k); _m(); }; }
/* aperto dalla finestra della sessione, dalla matita o dal riepilogo: li' il nome e la descrizione si salvavano da soli, quindi chiudendo toccando fuori, tirandolo giu'
   o col tasto indietro restano. Annulla ed Esc buttano via (Simone, 29 dicembre 2026). Dagli altri posti fuori = Annulla, come prima */
{
  const _o = openEditor, D = $('editor'); let q = null; const via = () => { q = null; };
  openEditor = (...a) => { _o(...a); q = ed && ed.id && !ed.evento && (stb || modL || cm.aperto) ? { id: ed.id, n: $('tNome').value, d: $('tDesc').value } : null; };
  $('tAnnulla').addEventListener('click', via, true); D.addEventListener('keydown', e => { if (e.key === 'Escape') via(); }, true);
  D.addEventListener('close', () => { const p = q, x = !ed && p && findTask(p.id), n = $('tNome').value.trim(), d = $('tDesc').value; q = null; if (!x || (n === p.n && d === p.d)) return; if (n) x.nome = n; x.desc = d; touch(); saveLocal(); tutto(); });
}
/* quello che si cambia nell'editor della task conta uguale, da dovunque si apra. Si guarda alla fine, quando l'editor ha salvato tutto */
{ const _o = openEditor; let prima = null; openEditor = (...a) => { prima = perImp; _o(...a); }; $('editor').addEventListener('close', () => { const p = prima; prima = null; if (p) setTimeout(() => { if (viewKey !== p.k) return; const era = JSON.stringify(PV.perche); segnaPer(p); if (JSON.stringify(PV.perche) !== era) { salvaPV(); tutto(); } }); }); }
const segnoP = c => { const i = el('i', 'pmseg ' + perCol(c), '!'); i.setAttribute('aria-hidden', 'true'); return i; };
const perB = el('section', 'percb'), perP = el('div', 'perp'), perG = el('div', 'perg'); perB.setAttribute('aria-label', 'Perché questi cambi'); perB.hidden = perP.hidden = perG.hidden = true; fondoL.prepend(perP, perG);
new ResizeObserver(() => document.body.style.setProperty('--fsi', modL ? fondoL.offsetHeight + 'px' : '0px')).observe(fondoL);
/* il campo di un motivo: si salva mentre scrive, com'e' scritto. Annulla di una cosa fatta prima non cancella la correzione */
function campoPer(k, id, val, segna, dopo) {
  const x = el('textarea', 'estx'); x.rows = 1; x.maxLength = 300; x.value = val; x.placeholder = segna; x.setAttribute('aria-label', 'Perché questo cambio?'); x.enterKeyHint = 'done';
  x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); x.blur(); apriPer(false); } });
  x.addEventListener('focusout', e => { if (giu || (e.relatedTarget && fondoL.contains(e.relatedTarget))) return; setTimeout(() => { if (x.isConnected && document.activeElement !== x && x.value.trim()) apriPer(false); }); });      /* Invio o tastiera chiusa; col dito ci pensa il tocco fuori */
  x.addEventListener('input', () => { const v = x.value, c = !perDi(k).m[id]; if (c && !v.trim()) return; perMetti(k, id, { t: v }, c ? true : null); if (dopo) dopo(c); }); return x;
}
function togliPer(k, id) { const f = foto(), d = perDi(k); delete d.m[id]; for (const p in d.s) { delete d.s[p][id]; if (!Object.keys(d.s[p]).length) delete d.s[p]; } if (!Object.keys(d.m).length) delete PV.perche[k]; mano.delete('per' + id); if (!perAtt(k) && PV.perche[k]) delete PV.perche[k].a; modL.dr = null; salvaPV(); tutto(); disPer(true); annullabile('Motivo tolto', f); }
/* scritto il motivo il pannello si chiude da solo: resta una riga accanto a «Fatto», col motivo ancora in uso (Simone, 29 dicembre 2026). Colore e
   posto non lo chiudono; un tocco sulla giornata si'. Se il campo e' vuoto non resta niente */
let perT = 0;
function apriPer(si) {
  clearTimeout(perT); if (!modL || !!modL.perAp === si) return; const k = modL.k; modL.perAp = si;
  if (!si) { if (perP.contains(document.activeElement)) document.activeElement.blur(); const a = perAtt(k); modL.dr = null; if (a && !(a.m.t || '').trim() && !a.m.f) { mano.delete('per' + a.id); pulisciPer(k); } fissaPer(); }
  disPer(true); const q = perP.querySelector('.perq textarea'); if (si && q && !perAtt(k)) q.focus({ preventScroll: true });
}
{ const fuori = ms => e => { if (!modL || !modL.perAp || !e.target.closest || e.target.closest('.fondo,.undo,dialog')) return; clearTimeout(perT); perT = setTimeout(() => apriPer(false), ms); }; document.addEventListener('click', fuori(0), true); document.addEventListener('pointerup', fuori(350), true);
  /* la tastiera chiusa dal telefono lascia il campo attivo: vale come finito */
  let era = false; new MutationObserver(() => { const ora = document.body.classList.contains('tasti'), a = document.activeElement; if (era && !ora && a && a.tagName === 'TEXTAREA' && perP.contains(a)) a.blur(); era = ora; }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
/* il punto esclamativo: giorno pulito, apre; aperto, chiude; se no accende e spegne, senza aprire niente. La freccetta apre e chiude il pannello */
function disTastoP() {
  const k = modL.k, a = perAtt(k), qui = a && !modL.dr ? a : null, c = qui ? perCol(qui.m.c) : perCol(PV.mod.perC), t = a ? (a.m.t || '').trim() : ''; perG.textContent = '';
  const b = bt('mat perx' + (a ? (a.on ? ' on ' : ' su ') + perCol(a.m.c) : ''), '', () => { if (modL.perAp) return apriPer(false); if (!a) return apriPer(true); perMetti(k, a.id, {}, !a.on); fissaPer(); disPer(true); }, 'es', modL.perAp ? 'Chiudi: perché questo cambio?' : !a ? 'Perché questo cambio?' : a.on ? 'Segna i cambi: acceso' : 'Segna i cambi: spento'); if (a) b.setAttribute('aria-pressed', a.on); else b.setAttribute('aria-expanded', !!modL.perAp); perG.appendChild(b);
  if (modL.perAp) for (const [v, n] of [['r', 'Bordino rosso'], ['v', 'Bordino verde']]) { const q = bt('tin ' + v + (c === v ? ' on' : ''), '', () => { PV.mod.perC = v; const nu = !qui; perMetti(k, qui ? qui.id : modL.dr, { c: v, f: 1 }, nu ? true : null); modL.dr = null; fissaPer(); disPer(true); }, null, n); q.setAttribute('aria-pressed', c === v); perG.appendChild(q); }
  if (modL.perAp || a) { const f = bt('perl', '', () => apriPer(!modL.perAp), null, modL.perAp ? 'Chiudi il motivo' : 'Motivo: ' + (t || 'non scritto') + '. Apri'); f.setAttribute('aria-expanded', !!modL.perAp); if (!modL.perAp && t) f.appendChild(el('span', null, t)); perG.appendChild(f); }
}
function disPer(forza) {
  perG.hidden = !modL; perP.hidden = !modL || !modL.perAp; if (!modL) { perP.textContent = perG.textContent = ''; return; }
  if (!forza && perP.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
  const k = modL.k, at = perAtt(k); if (!perP.hidden && !at && !modL.dr) modL.dr = newId();
  disTastoP(); perP.textContent = ''; if (perP.hidden) return; const a = modL.dr ? null : at, m = perDi(k).m;
  for (const [id, x] of Object.entries(m).filter(([id]) => !a || id !== a.id).sort((p, q) => p[1].q - q[1].q)) {
    const r = el('div', 'perr'), c = bt('perc', '', () => { modL.dr = null; perMetti(k, id, {}, true); fissaPer(); disPer(true); }, null, 'Usa questo motivo: ' + (x.t || 'non scritto')); c.appendChild(segnoP(x.c));
    r.appendChild(c); r.appendChild(campoPer(k, id, x.t, 'Perché questo cambio?')); r.appendChild(bt('tk', '×', () => togliPer(k, id), null, 'Togli il motivo: ' + x.t)); perP.appendChild(r);
  }
  const id = a ? a.id : modL.dr, r = el('div', 'perq'), usato = !!a && motiviP(k).some(x => x.id === id); r.appendChild(campoPer(k, id, a ? a.m.t : '', 'Perché questo cambio?', nuovo => { modL.dr = null; if (nuovo) fissaPer(); disTastoP(); }));
  if (a) r.appendChild(bt('tk', '×', () => togliPer(k, id), null, 'Togli il motivo: ' + a.m.t)); perP.appendChild(r);
  if (usato) perP.appendChild(bt('pb', '+ Altro motivo', () => { modL.dr = newId(); disPer(true); const q = perP.querySelector('.perq textarea'); if (q) q.focus({ preventScroll: true }); }));
  const z = el('div', 'vale'); z.setAttribute('role', 'group'); z.setAttribute('aria-label', 'Dove si legge il motivo'); for (const [v, t] of [['sopra', 'Sopra le task'], ['sotto', 'Sotto le Red Lines']]) { const b = bt(perPosto() === v ? 'on' : '', t, () => { PV.mod.perP = v; salvaPV(); disPer(true); }); b.setAttribute('aria-pressed', perPosto() === v); z.appendChild(b); } perP.appendChild(z);
}
/* a ogni disegno della checklist: in modifica il punto esclamativo, se no i bordini e il riquadro */
function paintPer() {
  fissaPer(); disPer(); const v = modL || fissa ? [] : motiviP(viewKey), sc = v.filter(x => (x.m.t || '').trim()); perB.hidden = !sc.length; perB.textContent = ''; if (!v.length) return;
  for (const x of sc) { const p = el('p'); p.appendChild(segnoP(x.m.c)); p.appendChild(el('span', null, x.m.t.trim())); perB.appendChild(p); }
  for (const r of rows) { const x = v.filter(q => q.su.includes(r.t.id)).pop(); if (x) r.el.dataset.per = perCol(x.m.c); }
  if (perPosto() === 'sotto') boxR.after(perB); else $('list').before(perB);
}
/* ---- doppio tocco su un nome nella checklist: si cambia li' (Simone, 27 dicembre 2026). Vale solo per quel giorno; Invio o un tocco
   fuori salva, Esc lascia com'era. Il primo tocco fa quello di sempre, il secondo lo disfa e apre il nome ---- */
{
  let ult = { q: '', ora: 0 }; const L = $('list');
  const cosa = n => {
    if (fissa || modL || !puoEd(viewKey) || !n.closest) return null; const p = n.closest('.pt[data-tappa]'); if (!p) return null; const id = p.dataset.tappa, t = puntoDi(viewKey, id); if (!t) return null;
    const pn = n.closest('.pnome'); if (pn) return { q: 'p' + id, n: pn, val: nomeTappa(t), lab: 'Nome del punto', t: t, salva: v => cambiaV(viewKey, id, { t: v }, 'g') };
    return null;      /* solo i nomi delle sezioni e degli altri punti: una task si apre con un tocco */
  };
  /* il nome che c'era prima del primo cambio: PV.nomiO. «Ripristina» si vede solo col campo aperto, e solo se il nome e' stato cambiato */
  const chi = (o, v) => (o.q[0] === 'p' ? 'p:' + viewKey + '|' + o.q.slice(1) : o.q[0] === 'r' ? 'r:' + viewKey + '|' + o.riga + '|' + v : o.q);
  const primaDi = o => { const s = PV.nomiO[chi(o, o.val)]; if (s) return s; if (o.q[0] !== 'p') return ''; const b = baseDi(viewKey).find(x => idS(x) === o.q.slice(1)); return b ? nomeTappa(b) : ''; };
  const segnaPrima = (o, v, era) => {
    const S = PV.nomiO, o0 = primaDi(o) || o.val, via = kPiu(oggiK(), -9); delete S[chi(o, o.val)]; if (o.q[0] === 't') for (const z of serieDi(o.q.slice(1))) delete S['t' + z.id];
    if (!era && o0 !== v) { if (o.q[0] === 't') for (const z of serieDi(o.q.slice(1))) S['t' + z.id] = o0; else S[chi(o, v)] = o0; }
    for (const x in S) if (x[0] === 't' ? !findTask(x.slice(1)) : x[0] === 'e' ? !PV.eventi.some(z => 'e' + z.id === x) : x.slice(2, 12) < via) delete S[x];
  };
  const scrivi = o => {
    const i = el('input', 'rinomina'); i.value = o.val; i.maxLength = 200; i.setAttribute('aria-label', o.lab); let fatto = false;
    const orig = primaDi(o), chiudi = (si, era) => { if (fatto) return; fatto = true; const v = era ? orig : maiu(i.value.trim()); i.remove(); if (!si || !v || v === o.val) return render(); const f = foto(), k = viewKey; segnaPrima(o, v, era); o.salva(v); prCache = {}; segnaPer(); salvaTutto(); render(); annullabile('Ora si chiama «' + v + '»' + (o.t ? ', solo ' + quandoP(k) : ''), f); };
    i.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); chiudi(true); } else if (ev.key === 'Escape') { ev.preventDefault(); chiudi(false); } }); i.addEventListener('blur', () => chiudi(true)); i.addEventListener('click', ev => ev.stopPropagation());
    o.n.textContent = ''; const w = el('span', 'rinw'); w.appendChild(i);
    if (orig && orig !== o.val) { const b = bt('ripn', 'Ripristina', ev => { ev.stopPropagation(); chiudi(true, true); }, null, 'Ripristina il nome: ' + orig); b.type = 'button'; b.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); }); b.addEventListener('mousedown', ev => ev.preventDefault()); w.appendChild(b); }
    o.n.appendChild(w); i.focus(); i.select();
  };
  L.addEventListener('click', ev => {
    if (ev.target.closest && ev.target.closest('.rinw')) return; const o = cosa(ev.target), ora = performance.now(); if (!o) { ult.q = ''; return; }
    if (o.q !== ult.q || ora - ult.ora > 420) { ult = { q: o.q, ora: ora, aperti: JSON.stringify([aperti, PV.chiusi, [...lette]]) }; return; }
    ev.stopPropagation(); ev.preventDefault(); const q = ult; ult = { q: '', ora: 0 };
    if (o.t && infoDi(o.t, viewKey)) return avvisa('Qui si legge la dieta: si cambia da Workout, Dieta');
    /* quello che il primo tocco ha aperto o chiuso torna com'era */
    if (JSON.stringify([aperti, PV.chiusi, [...lette]]) !== q.aperti) { const [a, ch, le] = JSON.parse(q.aperti); aperti = a; PV.chiusi = ch; lette.clear(); for (const z of le) lette.add(z); salvaPV(); render(); }
    const sel = o.q[0] === 'p' ? L.querySelector('.pt[data-tappa="' + CSS.escape(o.q.slice(1)) + '"] .pnome') : [...L.querySelectorAll('li[data-cosa]')].find(z => z.dataset.cosa === (o.q[0] === 'r' ? o.val : o.q.slice(1))); o.n = o.q[0] === 'p' ? sel : sel && sel.querySelector('.x'); if (o.n) scrivi(o);
  }, true);
}
$('list').addEventListener('focusout', () => setTimeout(() => { if (modL && modL.dopo && !scriveIn($('list'))) tutto(); }, 300));
/* un appuntamento: nome, inizio, fine, via */
const inizioFine = (k, s, e) => ({ start: k + 'T' + oreV(s), end: k + 'T' + oreV(e > s ? e : Math.min(1439, s + 60)) });
function rigaEv(d, id, k) {
  const y = PV.eventi.find(q => q.id === id), wa = oraE('Inizio di ' + y.title, minV(y.start.slice(11))), wb = oraE('Fine di ' + y.title, minV(y.end.slice(11))); d.classList.add('app');
  const ora = q => () => { const s = minV(wa.campo.value); let e = minV(wb.campo.value); if (s == null) { wa.campo.value = y.start.slice(11, 16); wa.dis(); return; } if (q === wa && e != null && e <= s) e = s + minV(y.end.slice(11)) - minV(y.start.slice(11)); Object.assign(y, inizioFine(k, s, Math.min(1439, e))); caricaEventi(); salvaEd(true); setTimeout(() => { if ($('stbv') || pagina || modL) tutto(); }, 260); };
  wa.campo.addEventListener('change', ora(wa)); wb.campo.addEventListener('change', ora(wb));
  d.appendChild(el('span', 'man')); d.appendChild(campoE('en', y.title, 'Nome dell\'appuntamento', v => { y.title = v; caricaEventi(); salvaEd(true); })); d.appendChild(wa); d.appendChild(wb);
  d.appendChild(bt('tk', '×', () => { const f = foto(); PV.eventi = PV.eventi.filter(q => q !== y); caricaEventi(); salvaEd(); annullabile('Appuntamento tolto', f); }, null, 'Togli ' + y.title));
}
/* ---- l'editor sui giorni veri ----
   Si apre toccando l'orario di un punto. E' la stessa pagina dell'editor (routine-week.html), con le date al posto della
   settimana di base: quello che si sposta vale solo per quel giorno, e da li' si allarga ad altri giorni con un tocco.
   La Routine fissa resta l'editor blu, e ora e' una pagina come le altre: il campo in basso si vede e scrive nella base. */
let ED = { lun: lunediDi(oggiK()), k: oggiK(), id: null }, altriG = null;
const SETT_AV = 8, giornoEd = () => ED.k, giorniEd = () => [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(ED.lun, n));
function apriGiorni(k, id) { chiudiSotto(); ED = { lun: lunediDi(k), k: k, id: id || null }; chiudiTutto(); vai('modifica'); }
/* la pagina con la cornice: si crea una volta, poi si ridisegna da sola quando cambia qualcosa */
function cornice(tipo, tit) {
  let p = $('pag'); if (p && p.dataset.ed === tipo) return; if (p) p.remove();
  p = el('section', 'pag edi'); p.id = 'pag'; p.dataset.ed = tipo; p.setAttribute('aria-label', tit); const f = el('iframe', 'rtframe'); f.title = tit;
  if (window.PROVA) f.srcdoc = tipo === 'date' ? PROVA_R.replace('<head>', '<head><script>window.DATE_ED=1<\/script>') : PROVA_R; else f.src = 'routine-week.html' + (tipo === 'date' ? '?date=1' : '');
  p.appendChild(f); document.body.appendChild(p);
}
PAGINE.modifica = () => { cornice('date', 'Modifica i giorni'); for (const fn of dateAscolta) { try { fn(); } catch (e) { dateAscolta.delete(fn); } } };
PAGINE.fissa = () => cornice('fissa', 'Routine fissa');
window.apriRoutine = fuoco => { rtFuoco = fuoco || { day: view.getDay(), sid: null }; const v = vedeDopo; if (pagina) chiudiPagina(); vedeDopo = v; vai('fissa'); };
window.RoutineWeek.chiudi = () => { if (pagina && pagina.n === 'fissa') { chiudiPagina(); rtFuoco = null; render(); } };
const dateAscolta = new Set(), spezzaId = q => { const i = q.indexOf('|'); return [q.slice(0, i), q.slice(i + 1)]; }, oreP = (da, a) => (a > da ? oraB(da) + '–' + oraB(a) : oraB(da));
const puoEd = k => k >= oggiK() || !!baseIeri(k);
/* un punto passa a un altro giorno, con le sue task se e' una sessione */
function portaPunto(k, id, kk, da, a) {
  const l = routineFor(k), t = l.find(x => x.id === id), d = diData(kk), la = routineFor(kk), nu = la.some(x => x.id === id) ? newId() : id; let g = t.gws; if (g != null && la.some(x => x.gws === g)) { const giu = t.imp; g = giu ? 23 : 0; while (la.some(x => x.gws === g)) g += giu ? -1 : 1; }
  const mie = g == null ? [] : tstore.tasks.filter(x => x.giorno === k && !x.evento && gwsDi(x.gws).includes(t.gws)), base = settimana().sess.concat(PV.gioWC).find(x => idS(x) === id) || (diData(k).agg || []).find(x => x.id === id) || {};
  (d.agg = d.agg || []).push({ id: nu, da: da, a: a, t: nomeTappa(t), g: g, imp: !!t.imp, linea: !!t.linea, nota: righeP(k, id).join('\n'), cat: base.cat || '' }); prCache = {};
  if (t.pasto) d.agg[d.agg.length - 1].pasto = t.pasto; for (const x of mie) { togliSpunte(x); x.giorno = kk; x.gws = [g]; const o = PV.orari[x.id]; if (o) { o.da += da - t.da; if (o.a) o.a += da - t.da; } }
  togliPunto(k, id, 'g'); return nu;
}
/* dopo uno spostamento: dove vale, «Altri giorni» e Annulla */
function dopoEd(t, f, altri) {
  salvaEd(); annullabile(t, f); if (altri) $('undo').querySelector('.undob').after(bt('undob undoa', 'Altri giorni', () => { nascondiUndo(); apriAltri(altri, f); }));
}
{ const _m = mostraUndo; mostraUndo = (t, f) => { const x = document.querySelector('#undo .undoa'); if (x) x.remove(); _m(t, f); }; }
window.RoutineDate = {
  tema: window.RoutineWeek.tema, tinta: () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
  get: () => ({ cats: settimana().cats, settings: settimana().settings, k: ED.k, id: ED.id, prima: ED.lun > lunediDi(oggiK()), dopo: ED.lun < kPiu(lunediDi(oggiK()), 7 * SETT_AV),
    giorni: giorniEd().map(k => { const l = routineFor(k), ch = childrenOf(k), c = dayChecks(k), v = window.RoutineWeek.versioneDi(k);
      return { k: k, num: +k.slice(8), mese: fGc.format(new Date(k + 'T00:00:00')).split(' ')[2], oggi: k === oggiK(), puo: puoEd(k), ver: v, mano: aMano(k) > 0, sess: l.map((t, i) => ({ id: t.id, da: t.da, a: t.linea ? t.da : fineTappa(l, i), t: visto(k, t), linea: !!t.linea, col: t.col || 0,
        cose: inOrdine(ch[i], l, i).filter(e => !e.mancata).map(e => (e.task ? { t: e.task.nome, fatta: !!c[e.id] } : { t: txtB(e.txt.split('–')[0]) + ' ' + e.title, ev: true })) })) }; }) }),
  giorno: k => { ED.k = k; ED.id = null; disCampo(); }, settimana: n => { ED.lun = kPiu(ED.lun, 7 * n); ED.k = kPiu(ED.k, 7 * n); if (ED.lun <= oggiK() && oggiK() < kPiu(ED.lun, 7) && ED.k < oggiK()) ED.k = oggiK(); disCampo(); },
  versione: (k, si) => { if (k < oggiK()) return tutto(); const f = foto(); window.RoutineWeek.scegli(k, si); annullabile(maiu(lungo(k)) + ': ' + (si ? PV.ver[wdDi(k)].nome : 'base'), f); },
  base: k => { const f = foto(); for (const n of ['cam', 'via', 'agg']) delete diData(k)[n]; dopoEd('Tornata alla base', f); },
  sposta: (q, kk, da, a) => { const [k, id] = spezzaId(q), t = puntoDi(k, id); if (!t || !puoEd(k) || !puoEd(kk) || (kk !== k && (k < oggiK() || kk < oggiK()))) return tutto(); const f = foto(), n = visto(k, t); if (kk === k) cambiaUno(k, id, { da: da, a: a, linea: !!t.linea }); else portaPunto(k, id, kk, da, a);
    ED.k = kk; dopoEd((kk === k ? '' : quandoP(kk) + ' ') + oreP(da, a) + ', ' + n, f, kk === k && k >= oggiK() && { k: k, id: id, da: da, a: a, n: n }); },
  crea: (k, da, a) => { if (!puoEd(k)) return; const f = foto(), id = newId(); ED.k = k; diData(k).agg = (diData(k).agg || []).concat({ id: id, da: da, a: a, t: a > da ? 'Nuovo punto' : 'Nuova linea', g: null, linea: !(a > da), nota: '' }); dopoEd('Aggiunto, ' + oreP(da, a), f); scriviNome(k, id); },
  /* il + in alto: nel primo posto libero di quel giorno, poi si trascina dove serve */
  nuovo: (k, cosa) => { if (!puoEd(k)) k = oggiK(); const ora = new Date(), l = routineFor(k), dal = k === oggiK() ? Math.min(22, ora.getHours() + 1) * 60 : 480, pieno = m => l.some((t, i) => !t.linea && t.da < m + 60 && fineTappa(l, i) > m), liberi = Array.from({ length: 95 }, (_, i) => i * 15).filter(m => m >= dal && m <= 1380 && !pieno(m)), h = liberi.length ? liberi[0] : dal; if (cosa !== 'ev') return window.RoutineDate.crea(k, h, cosa === 'linea' ? h : h + 60);
    const f = foto(), id = newId(); ED.k = k; PV.eventi.push(Object.assign({ k: k, id: id, title: 'Nuovo appuntamento' }, inizioFine(k, h, h + 60))); caricaEventi(); dopoEd('Appuntamento, ' + oreP(h, h + 60), f); const i = childrenOf(k).findIndex(l => l.some(e => e.evId === id)); if (i >= 0) scriviNome(k, routineFor(k)[i].id, 'Nuovo appuntamento'); },
  togli: q => { const [k, id] = spezzaId(q), t = puntoDi(k, id); if (!t || !puoEd(k)) return; const f = foto(); togliPunto(k, id, 'g'); dopoEd(visto(k, t) + ': tolto ' + quandoP(k), f); },
  apri: q => { const [k, id] = spezzaId(q); apriSotto(k, id, puoEd(k)); if (stb) stb.ore = performance.now(); },
  chiudi: () => chiudiPagina(), ascolta: (fn, on) => { if (on === false) dateAscolta.delete(fn); else dateAscolta.add(fn); }
};
/* appena creato si scrive il nome: il testo e' gia' scelto, basta scrivere */
function scriviNome(k, id, nome) { apriSotto(k, id, true); if (stb) stb.ore = performance.now(); const v = [...document.querySelectorAll('#stbv input.en')].find(x => !nome || x.value === nome); if (v) { v.focus(); v.select(); } }
/* lo stesso cambio su altri giorni: si tocca e vale subito, Annulla riporta tutto com'era prima dello spostamento */
function apriAltri(o, f) {
  const lun = lunediDi(o.k), gg = [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(lun, n)).filter(k => k >= oggiK() && puntoDi(k, o.id)), su = new Set([o.k]), t0 = puntoDi(o.k, o.id), dopoF = foto(); let volte = 1;
  const applica_ = () => { statoDa(dopoF); const date = [...su].flatMap(k => Array.from({ length: volte }, (_, n) => kPiu(k, 7 * n))).filter(k => k !== o.k);
    for (const k of date) if (puntoDi(k, o.id)) cambiaUno(k, o.id, { da: o.da, a: o.a, linea: !!t0.linea }); salvaEd(); };
  const dis = () => {
    dlgV.textContent = ''; const b = el('div', 'chiusura-box altrig'), h = el('div', 'rie-t'); h.appendChild(el('h2', null, o.n)); h.appendChild(el('span', 'ptime', oreP(o.da, o.a))); b.appendChild(h);
    const z = el('div', 'altg'); for (const k of gg) { const c = bt('chip' + (su.has(k) ? ' on' : ''), corto(k).replace(/ \S+$/, ''), () => { if (k !== o.k) { if (su.has(k)) su.delete(k); else su.add(k); applica_(); dis(); } }); c.setAttribute('aria-pressed', su.has(k)); z.appendChild(c); } b.appendChild(z);
    const tutta = gg.every(k => su.has(k)), y = el('div', 'altg due'); if (gg.length > 1) y.appendChild(bt('chip' + (tutta ? ' on' : ''), 'Tutta la settimana', () => { if (tutta) { su.clear(); su.add(o.k); } else gg.forEach(k => su.add(k)); applica_(); dis(); }));
    const m = bt('chip' + (volte > 1 ? ' on' : ''), su.size > 1 ? 'Più settimane' : 'Più ' + piuGiorni(o.k), () => { volte = volte > 1 ? 1 : 2; applica_(); dis(); }); y.appendChild(m); b.appendChild(y);
    if (volte > 1) { const r = el('div', 'volte'), piu = q => () => { volte = Math.max(2, Math.min(26, volte + q)); applica_(); dis(); }; r.appendChild(bt('tk', '−', piu(-1), null, 'Una settimana in meno')); r.appendChild(el('b', null, volte + ' settimane')); r.appendChild(bt('tk', '+', piu(1), null, 'Una settimana in più')); r.appendChild(el('span', null, 'fino a ' + corto(kPiu([...su].sort().pop(), 7 * (volte - 1))))); b.appendChild(r); }
    const w = el('div', 'chiusura-btn'), chiudi = fn => () => { dlgV.oncancel = null; dlgV.close(); fn(); }, fatto = chiudi(() => annullabile(o.n + ', ' + oreP(o.da, o.a) + (su.size * volte > 1 ? ', ' + su.size * volte + ' giorni' : ''), f)); dlgV.oncancel = fatto;
    w.appendChild(bt('btn', 'Annulla', chiudi(() => rimetti(f)))); w.appendChild(bt('btn btn-ok', 'Fatto', fatto)); b.appendChild(w); dlgV.appendChild(b);
  };
  dis(); dlgV.showModal();
}
for (const n of ['editor', 'pesca']) $(n).addEventListener('close', () => { if (stb || revCli || pagina) tutto(); });
/* tre gruppi (Simone, 27 dicembre 2026): i miei, quelli in stand-by (PV.fermi: vecchi, per ora non pagano) e quelli che segue Gabriele
   (PV.spenti: tolti dalla bolla «Miei»), che nell'app non si vedono. Un cliente nuovo e' mio da solo. Task e dati restano sempre */
const mioCl = x => !x.mia && !PV.spenti[x.id], attivo = x => mioCl(x) && !PV.fermi[x.id];
/* le mie attivita' (HS Agency e le altre di My bus.) che voglio nella Weekly Review come un cliente: PV.mieRev[id] = 1, si accendono in
   «Scegli i clienti» (Simone, 28 dicembre 2026). Il nome del campo e' lo stesso nelle due app: i dati passano dall'una all'altra */
const inRev = x => (x.mia ? !!PV.mieRev[x.id] : attivo(x));
const mettiFermo = (id, via) => { delete PV.spenti[id]; if (via) PV.fermi[id] = 1; else delete PV.fermi[id]; };
/* dove si sceglie un cliente ci sono i miei e le mie attivita'; quello gia' scelto resta scritto */
window.clienteVisto = c => c.mia || attivo(c) || !!(ed && ed.cliente === c.id);
{ const _gc = gruppiCliente; gruppiCliente = (l, mie) => _gc(l, mie).filter(o => mie || o.tasks.length || attivo(CLIENTI.find(x => x.id === o.g.k))); }      /* chi ha ancora task da fare si vede lo stesso, se no si perdono */
/* una volta sola: nella r134 chi non era spuntato nella bolla finiva in stand-by. In stand-by ci vanno solo i due detti da Simone,
   riconosciuti da un numero perche' il codice e' pubblico; gli altri sono di Gabriele */
function separaClienti() {
  if (PV.mod.fermi || !CLIENTI.some(x => !x.mia)) return false; PV.mod.fermi = 1;
  const num = t => { let h = 2166136261; for (const q of t) h = Math.imul(h ^ q.charCodeAt(0), 16777619) >>> 0; return h; };
  for (const x of CLIENTI) if (PV.spenti[x.id] && [1847964679, 3561063984].includes(num(norma(x.nome)))) mettiFermo(x.id, true);
  salvaPV(); return true;
}
function standby(c, scrivi) {
  const v = CLIENTI.filter(mioCl), giu = v.filter(x => PV.fermi[x.id]), su = v.filter(attivo), sposta = (x, via) => { const f = foto(); mettiFermo(x.id, via); salvaPV(); scrivi(); annullabile(x.nome + (via ? ' in stand-by' : ' di nuovo attivo'), f); };
  const h = el('div', 'sbt'); h.appendChild(el('h3', null, 'In stand-by')); if (su.length) h.appendChild(bt('pb', 'Sposta qui un cliente', ev => apriTendina(ev.currentTarget, su.map(x => ({ k: x.id, lab: x.nome })), id => { const x = CLIENTI.find(y => y.id === id); if (x) sposta(x, true); }))); c.appendChild(h);
  for (const x of giu) { const r = el('div', 'cli fermo'); r.dataset.cl = x.id; r.appendChild(el('span', 'nomes', x.nome)); if (x.tag) r.appendChild(el('span', 'sm', x.tag)); r.appendChild(bt('pb', 'Riattiva', () => sposta(x, false), null, 'Riattiva ' + x.nome)); c.appendChild(r); }
  const r = el('div', 'cli nuovo'), n = el('input'); n.placeholder = 'Nuovo in stand-by'; n.maxLength = 60; n.setAttribute('aria-label', 'Nuovo cliente in stand-by');
  const ag = () => { const t = n.value.trim(); if (!t) return n.focus(); nuovoCliente(t, false); mettiFermo(CLIENTI[CLIENTI.length - 1].id, true); salvaPV(); scrivi(); };
  n.addEventListener('keydown', e => { if (e.key === 'Enter') ag(); }); r.appendChild(n); r.appendChild(bt('tk', '', ag, 'pi', 'Aggiungi in stand-by')); c.appendChild(r);
}
const dlgA = (() => { const d = el('dialog', 'chiusura voce'); d.id = 'attivi'; document.body.appendChild(d); d.addEventListener('close', () => tutto()); return d; })();
function scegliAttivi(mie) {      /* mie === true: dalla Weekly Review, in fondo anche le mie attivita' */
  const box = el('div', 'chiusura-box'), h = el('div', 'rtit'), n = el('b'), ul = el('ul', 'vaz rvoci'), v = CLIENTI.filter(x => !x.mia && (PV.spenti[x.id] || !PV.fermi[x.id])); h.appendChild(el('h2', 'chiusura-tit', 'Clienti gestiti da me')); h.appendChild(n); box.appendChild(h);
  const conta = () => { n.textContent = v.filter(attivo).length + ' su ' + v.length; };
  for (const x of v) {
    const li = el('li'), b = bt('rv', '', () => { if (attivo(x)) PV.spenti[x.id] = 1; else delete PV.spenti[x.id]; salvaPV(); dis(); }); b.setAttribute('role', 'checkbox'); b.appendChild(el('i', null, '✓')); b.appendChild(el('span', null, x.nome));
    const dis = () => { li.className = attivo(x) ? 'si' : ''; b.setAttribute('aria-checked', attivo(x)); conta(); }; dis(); li.appendChild(b); ul.appendChild(li);
  }
  const m = mie === true ? CLIENTI.filter(x => x.mia) : []; if (m.length) ul.appendChild(el('li', 'clin')).appendChild(el('b', null, 'Le mie attività'));
  for (const x of m) {
    const li = el('li'), b = bt('rv', '', () => { if (inRev(x)) delete PV.mieRev[x.id]; else PV.mieRev[x.id] = 1; salvaPV(); dis(); }); b.setAttribute('role', 'checkbox'); b.appendChild(el('i', null, '✓')); b.appendChild(el('span', null, x.nome));
    const dis = () => { li.className = inRev(x) ? 'si' : ''; b.setAttribute('aria-checked', inRev(x)); }; dis(); li.appendChild(b); ul.appendChild(li);
  }
  box.appendChild(ul); const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn btn-ok', 'Fine', () => dlgA.close())); box.appendChild(z); dlgA.textContent = ''; dlgA.appendChild(box); dlgA.showModal();
}
/* ---- il piano di due settimane di ogni cliente ----
   PV.piani[cliente] = [{ id, dal, ob, cose: [{ id, t, ok, task }], vis, visT, visQ, prob, probT }]. Un piano va fino al prossimo
   venerdi' del report ai clienti: da li' diventa «le scorse due settimane» e se ne apre uno nuovo. `vis` e `visT` sono il Check
   visibilita' e la situazione che ci ho scritto, `visQ` quando. L'obiettivo non si chiede piu': quelli gia' scritti restano. */
const giorniTra = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const finePiano = dal => kPiu('2026-12-25', 14 * Math.max(1, Math.floor(giorniTra('2026-12-25', dal) / 14) + 1));
const pianiDi = id => PV.piani[id] || [];
const pianoOra = id => pianiDi(id).find(p => finePiano(p.dal) > oggiK()) || null;
const pianoPrima = id => pianiDi(id).filter(p => finePiano(p.dal) <= oggiK()).pop() || null;
function apriPiano(id) { let p = pianoOra(id); if (!p) { p = { id: 'p' + finePiano(oggiK()), dal: oggiK(), ob: '', cose: [] }; (PV.piani[id] = pianiDi(id)).push(p); } return p; }
/* il giorno in cui la task di una cosa e' andata in archivio: per id, o per nome in quelle archiviate prima della r127 */
const archiviata = x => Object.keys(archivio).find(k => archivio[k].some(y => (y.id ? y.id === x.task : y.nome === x.t)));
/* fatta: lo dico io; se non l'ho detto, vale la spunta della task che ne ho tirato fuori */
function cosaFatta(x) {
  if (x.ok != null) return x.ok; if (!x.task) return false; const t = findTask(x.task);
  return t ? fattaMenu(t) || !!(t.giorno && taskFatta(t, dayChecks(t.giorno))) : !!archiviata(x);
}
/* una cosa del piano la cui task e' stata cancellata non c'e' piu' */
const viva = x => !x.task || !!taskDi(x) || cosaFatta(x);
/* il nome e il giorno di adesso: la task si cambia anche dalla pagina Task */
const nomeCosa = x => { const t = taskDi(x); if (t) return t.nome; const k = x.task && archiviata(x), y = k && archivio[k].find(z => z.id === x.task); return (y && y.nome) || x.t; };
const quandoCosa = x => { const t = taskDi(x); return t ? (fattaMenu(t) ? dayKey(new Date(t.fatta)) : t.giorno || null) : (cosaFatta(x) && (archiviata(x) || x.f)) || null; };
/* passata a un altro cliente, o cancellata: non e' piu' fra le sue */
const coseVive = (p, cid) => (p ? p.cose : []).filter(x => viva(x) && (!taskDi(x) || taskDi(x).cliente === cid));
/* un problema e' anche una task del cliente, «Risolvere: …», importanza A (Simone, 27 dicembre 2026). Spuntata la task, il problema e'
   risolto. probK = la task, probQ = quando l'ho scritto, probS = i problemi chiusi: [{ id, t, q, f }]. Si leggono in Storico › Clienti */
const RISOLVI = 'Risolvere: ', probTask = p => (p && p.probK ? { task: p.probK, t: RISOLVI + (p.probT || '') } : null);
const probOn = p => !!(p && p.prob) && !(p.probK && cosaFatta(probTask(p)));
function taskProb(cid) {
  const p = apriPiano(cid), t = (p.probT || '').trim(); if (!p.prob || !t) return false; if (!p.probQ) p.probQ = oggiK();
  const k = p.probK && taskDi(probTask(p)); if (k) { if (k.nome === RISOLVI + t) return false; k.nome = RISOLVI + t; } else { if (p.probK && cosaFatta(probTask(p))) return false; cosaCl(cid, RISOLVI + t, { rank: 'A' }); p.probK = p.cose[p.cose.length - 1].task; for (const x of p.cose) { const y = taskDi(x); if (y && y.nome === RISOLVI + t) p.probK = y.id; } }
  const x = p.cose.find(y => y.task === p.probK); if (x) x.t = RISOLVI + t; touch(); saveLocal(); return true;
}
/* il problema non c'e' piu': resta nello storico, e la sua task ancora da fare se ne va */
function chiudiProb(p) {
  const x = probTask(p), fatta = x && cosaFatta(x);
  if ((p.probT || '').trim()) (p.probS = p.probS || []).push({ id: newId(), t: p.probT.trim(), q: p.probQ || '', f: (fatta && quandoCosa(x)) || oggiK() });
  if (x && !fatta) { const y = findTask(p.probK); if (y) togliSpunte(y); tstore.tasks = tstore.tasks.filter(z => z.id !== p.probK); p.cose = p.cose.filter(z => z.task !== p.probK); touch(); saveLocal(); }
  p.prob = false; delete p.probT; delete p.probK; delete p.probQ;
}
function mettiProb(cid, t) { const p = apriPiano(cid); if (p.prob && !probOn(p)) chiudiProb(p); p.prob = true; if (t) p.probT = t; taskProb(cid); }
/* il giorno in cui una cosa e' stata scritta: sta nel suo id */
const natoIl = id => { const n = parseInt(String(id).slice(1, 9), 36); return n > 1.6e12 && n < 4e12 ? dayKey(new Date(n)) : ''; };
/* la scheda di un cliente nella Weekly Review (Simone, 27 dicembre 2026). Ci sono tutte le sue task, anche quelle nate altrove:
   rep = lasciate apposta per il Weekly report, finche' non le faccio, e nella review in cui le faccio; fatte = dalla review di sette
   giorni prima a oggi, con piu = in piu', non scritte qui; canc = cancellate negli stessi giorni; fare = quelle con un giorno;
   prog = non ancora messe in un giorno, sotto il campo; prima = fatte prima, nello stesso periodo del report. Ogni task sta in un posto solo */
function schedaCl(cid) {
  const da = revPrima(), D = revD(), gr = id => PV.serie[id] || id, inP = new Map(), S = { rep: [], fatte: [], canc: [], fare: [], prog: [], prima: [] }, ora = new Set((pianoOra(cid) || { cose: [] }).cose), dato = new Set(), metti = (n, x) => S[n].push(x);
  for (const p of pianiDi(cid)) for (const x of p.cose) if (x.task) inP.set(gr(x.task), x);
  for (const t of tstore.tasks) if (!t.evento && t.cliente === cid) {
    const x = inP.get(gr(t.id)), on = x && x.task === t.id && x.ok != null ? x.ok : fattaT(t), k = fattaMenu(t) ? dayKey(new Date(t.fatta)) : t.giorno || null, sp = inSp('report', t.id), r = { id: t.id, nome: t.nome, k: k, on: on, cosa: x, piu: !x && !sp }; dato.add(t.id);
    if (sp && (!on || k >= D)) metti('rep', r); else if (on) { if (k >= da) metti('fatte', r); else if (ora.has(x)) metti('prima', r); } else metti(t.giorno ? 'fare' : 'prog', r);
  }
  /* quelle gia' in archivio. Prima della r127 l'archivio non diceva di chi erano: ci pensano le cose del programma, qui sotto */
  for (const k in archivio) if (k >= da) for (const y of archivio[k]) if (y.cliente === cid && y.id && !dato.has(y.id)) { const x = inP.get(gr(y.id)); dato.add(y.id); metti('fatte', { id: y.id, nome: y.nome, k: k, on: true, cosa: x, piu: !x && !inSp('report', y.id) }); }
  for (const p of [pianoPrima(cid), pianoOra(cid)]) for (const x of coseVive(p, cid)) if (!x.task || !dato.has(x.task)) {
    const on = cosaFatta(x), k = quandoCosa(x), r = { id: x.task || x.id, nome: nomeCosa(x), k: k, on: on, cosa: x }; if (on && k >= da) metti('fatte', r); else if (ora.has(x)) metti(on ? 'prima' : 'prog', r);
  }
  for (const id in PV.cancl) { const x = PV.cancl[id]; if (x.c === cid && x.q >= da && !dato.has(id) && !findTask(id)) metti('canc', { id: id, nome: x.n, k: x.q, canc: true }); }
  /* una riga sola per una task messa in piu' sessioni, e per quella rifatta con lo stesso nome */
  const una = (l, nomi, ultimo) => { const v = []; for (const x of l) { const y = v.find(z => gr(z.id) === gr(x.id) || (nomi && norma(z.nome) === norma(x.nome))); if (!y) { v.push(x); continue; } y.on = y.on && x.on; y.piu = y.piu && x.piu; if (x.k && (!y.k || (ultimo ? x.k > y.k : x.k < y.k))) { y.k = x.k; y.id = x.id; } } return v; };
  const perK = (a, b) => ((a.k || '9') < (b.k || '9') ? -1 : (a.k || '9') > (b.k || '9') ? 1 : 0);
  for (const n in S) S[n] = una(S[n], ['fatte', 'canc', 'prima'].includes(n), n === 'fatte').sort(n === 'fatte' ? (a, b) => !!a.piu - !!b.piu || perK(a, b) : perK);
  const resta = S.fatte.concat(S.rep, S.fare, S.prog); S.canc = S.canc.filter(x => !resta.some(y => norma(y.nome) === norma(x.nome)));
  S.tot = S.fatte.length + S.fare.length + S.prog.length; return S;
}
/* fatta o da rifare, dalla scheda. Se era in programma piu' avanti l'ho fatta adesso: lascia quel giorno */
function spuntaCl(id, on) {
  const f = foto(), D = revD(); for (const y of serieDi(id)) { if (on === fattaT(y) || (!on && y.giorno && y.giorno < D)) continue; if (on && y.giorno && (y.giorno > oggiK() || !isEditable(y.giorno))) FAI.pool(y.id); FAI.task(y.id, on); }
  salvaTutto(); annullabile(on ? 'Fatta' : 'Da rifare', f);
}
/* il cliente nominato in una cosa nata dal rapporto di una sessione: nel nome, o nel pezzo di frase che ne parla */
function clNel(nome, testo) {
  const cerca = q => CLIENTI.filter(c => clienteVisto(c) && (' ' + norma(q) + ' ').includes(' ' + norma(c.nome) + ' ')), a = cerca(nome); if (a.length === 1) return a[0].id; if (a.length || !testo) return null;
  const v = new Set(testo.split(/[.;\n]+/).filter(x => norma(x).includes(norma(nome))).flatMap(cerca).map(c => c.id)); return v.size === 1 ? [...v][0] : null;
}
function testoReport(cl) {
  const p = pianoPrima(cl.id), o = pianoOra(cl.id) || { cose: [] }, r = [cl.nome], punti = l => l.map(x => '- ' + nomeCosa(x)), aPar = q => x => !q.probK || x.task !== q.probK;      /* il problema aperto si dice in fondo, non due volte */
  if (p) { const si = p.cose.filter(cosaFatta), no = p.cose.filter(x => !cosaFatta(x)).filter(aPar(p)); r.push('', 'Ultime due settimane' + (p.ob ? ': ' + p.ob : '')); if (si.length) r.push('Fatto:', ...punti(si)); if (no.length) r.push('Non fatto:', ...punti(no)); }
  const v = coseVive(o, cl.id).filter(x => !probOn(o) || aPar(o)(x)); if (o.ob || v.length) r.push('', 'Prossime due settimane' + (o.ob ? ': ' + o.ob : ''), ...punti(v));
  /* il giorno del report si apre un periodo nuovo: finche' non riscrivo visibilita' o problema valgono quelli del periodo appena chiuso */
  const V = o.vis || o.visT || !p ? o : p, B = probOn(o) ? o : probOn(p) ? p : null;
  if (CHECK_VIS) { r.push('', 'Check visibilità: ' + (V.vis || V.visT ? 'fatto' : 'da fare')); if (V.visT) r.push(V.visT.trim()); } else if (B) r.push(''); if (B) r.push('Problema' + (B.probT ? ': ' + B.probT : ''));
  return r.join('\n');
}
function copia(t) {
  const vecchio = () => { const a = el('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } finally { a.remove(); } };
  if (navigator.clipboard) navigator.clipboard.writeText(t).catch(vecchio); else vecchio();
}
/* le task di un cliente che sto scrivendo e non ho ancora mandato: restano su questo apparecchio */
const BOZZEK = window.PROVA ? 'prova-bozze-cl' : 'gwork-bozze-cl-v1', bozzeCl = readStore(BOZZEK);
const mettiBz = (id, t) => { if (t.trim()) bozzeCl[id] = t; else delete bozzeCl[id]; writeStore(BOZZEK, bozzeCl); };
let revCli = null, visAp = null; const tclAp = {}, scAp = {};
const campoTask = () => document.querySelector('.rc.ap .cmr textarea');
/* una riga, una task: passa dal campo in basso, cosi' il giorno e la sessione si capiscono come nel resto dell'app */
function mandaCl(cl, q) {
  const t = q.q.value.trim(); if (!t) return q.q.focus(); q.q.blur(); q.metti(''); mettiBz(cl.id, '');
  cm.coda.push({ t: t, c: { tipo: 'piano', id: cl.id, nome: cl.nome, solo: true } }); salvaB(); gira();
  if (topo.matches && !dlgV.open && campoTask()) campoTask().focus();
}
/* un gruppo della scheda: titolo piccolo e una riga bassa a testa. Il nome apre la finestra della task; la casella da spuntare c'e' solo
   in quelle del Weekly report, le altre si spuntano nella loro sessione (Simone, 27 dicembre 2026) */
const WRT = 'Weekly report task';
function elencoCl(d, cl, t, l) {
  if (!l.length) return; const u = el('ul', 'tcl'), id = (cl ? cl.id : '') + t, quante = l.length > 10 && !tclAp[id] ? 8 : l.length; if (t) d.appendChild(el('p', 'tclh', t));
  for (const x of l.slice(0, quante)) {
    const li = el('li', x.canc ? 'canc' : x.on ? 'si' : ''), tk = !x.canc && findTask(x.id), r = tk ? bt('tclr', '', () => openEditor(tk.id), null, 'Cambia: ' + x.nome) : el('div', 'tclr'), i = el('i', null, x.canc ? '×' : '✓'), n = el('span', null, x.nome); n.title = x.nome;
    if (!x.on && !x.canc && t !== WRT) { /* da fare: niente casella */ } else if (tk && t === WRT) { const b = bt('tcls', '', () => spuntaCl(x.id, !x.on), null, 'Fatta: ' + x.nome); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !!x.on); b.appendChild(i); li.appendChild(b); } else { if (x.canc) { i.setAttribute('role', 'img'); i.setAttribute('aria-label', 'Cancellata'); } li.appendChild(i); }
    if (x.piu && x.on) { const p = el('b', 'piu', '+ '); p.title = 'In più'; n.prepend(p); }
    r.appendChild(n); if (x.cli) r.appendChild(el('b', null, x.cli)); li.appendChild(r);
    /* scritta prima che ogni cosa da fare diventasse una task: si mette nella pool con un tocco */
    if (!x.canc && !x.on && !tk) li.appendChild(bt('pb', '+ task', () => { const f = foto(); x.cosa.task = newId(); tstore.tasks.push({ id: x.cosa.task, nome: x.nome, desc: '', rank: 'A', cliente: cl.id, giorno: null, gws: null, creata: new Date().toISOString() }); touch(); saveLocal(); salvaPV(); tutto(); annullabile('Task nella pool', f); }, null, 'Metti nella pool: ' + x.nome));
    else if (x.k || (!x.on && t !== WRT)) r.appendChild(el('b', null, x.k ? corto(x.k).split(' ').slice(0, 2).join(' ') : 'pool'));
    /* A, B e C sempre li' accanto: si tocca quella giusta (Simone, 27 dicembre 2026) */
    if (tk && !x.on && t !== WRT) { const g = el('span', 'abc'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Importanza di ' + x.nome); for (const q of RANKS) { const su = tk.rank === q, b = bt(su ? 'on' : '', '', () => { if (tk.rank === q) return; tk.rank = q; touch(); saveLocal(); tutto(); }, null, 'Importanza ' + q); b.setAttribute('aria-pressed', su); b.appendChild(su ? rango(q) : el('i', null, q)); g.appendChild(b); } li.appendChild(g); }
    u.appendChild(li);
  }
  d.appendChild(u); if (quante < l.length) d.appendChild(bt('pb tclp', 'Altre ' + (l.length - quante), () => { tclAp[id] = true; tutto(); }));
}
function revClienti(c) {
  const tc = CLIENTI.filter(x => (x.mia ? inRev(x) : PV.spenti[x.id] || !PV.fermi[x.id])), sc = bt('pb scegli', 'Scegli i clienti', () => scegliAttivi(true)); sc.appendChild(el('b', null, tc.filter(inRev).length + '/' + tc.length));
  const v = CLIENTI.filter(attivo).concat(CLIENTI.filter(x => x.mia && inRev(x))); if (!v.length) c.appendChild(el('p', 'nt', 'Nessun cliente attivo'));
  /* lasciate per il Weekly report, ma senza cliente o di uno che qui non ha la scheda: stanno in cima, se no si perdono */
  { const D = revD(), viste = new Set(), l = tstore.tasks.filter(x => !x.evento && inSp('report', x.id) && !v.some(y => y.id === x.cliente) && !viste.has(PV.serie[x.id] || x.id) && viste.add(PV.serie[x.id] || x.id)).map(x => ({ id: x.id, nome: x.nome, on: fattaT(x), k: fattaMenu(x) ? dayKey(new Date(x.fatta)) : x.giorno, cli: clienteCorto(x.cliente) })).filter(x => !x.on || x.k >= D); if (l.length) { const d = el('div', 'senzacl'); elencoCl(d, null, WRT, l); c.appendChild(d); } }
  for (const cl of v) {
    const ap = revCli === cl.id, p = pianoPrima(cl.id), o = pianoOra(cl.id), T = schedaCl(cl.id), su = T.tot ? T.fatte.length + ' su ' + T.tot : '', box = el('div', 'rc' + (ap ? ' ap' : '')), h = bt('rcl', '', () => { revCli = ap ? null : cl.id; visAp = null; tutto(); }); box.dataset.cl = cl.id;
    h.setAttribute('aria-expanded', ap); h.appendChild(el('span', 'pnome', cl.nome));
    if (probOn(o) || probOn(p)) h.appendChild(el('span', 'rcp', 'problema'));
    { const n = T.rep.filter(x => !x.on).length; if (n && !ap) h.appendChild(el('span', 'rcv', 'report ' + n)); }
    if (CHECK_VIS && o && o.vis) h.appendChild(el('span', 'rcv', 'visibilità ✓'));
    if (su) h.appendChild(el('span', 'rcn', su)); h.appendChild(el('em', null, ap ? '▴' : '▾')); box.appendChild(h); c.appendChild(box);
    if (!ap) continue;
    const d = el('div', 'rcd'), salva = () => salvaPV(), q = o || { ob: '', cose: [], dal: oggiK() };
    /* prima guardo, poi programmo: un campo solo, le task fino al prossimo report */
    elencoCl(d, cl, WRT, T.rep); elencoCl(d, cl, 'Fatte', T.fatte.concat(T.canc)); elencoCl(d, cl, 'Da fare', T.fare);
    d.appendChild(el('p', 'tclh', 'Prossime due settimane, fino a ' + lungo(finePiano(q.dal)))); const z = quadro('Scrivi le task', 'Le task di ' + cl.nome, () => mandaCl(cl, z)); z.metti(bozzeCl[cl.id] || ''); z.q.dataset.scrive = 'bozza' + cl.id; z.q.leggi = () => bozzeCl[cl.id] || ''; z.q.addEventListener('input', () => mettiBz(cl.id, z.q.value)); d.appendChild(z.z);
    elencoCl(d, cl, '', T.prog);
    const due = el('div', 'rcs'), sp = (t, k, cls, dopo) => { const su = k === 'prob' ? probOn(q) : !!q[k], b = bt('chk ' + cls + (su ? ' si' : ''), '', () => { const f = foto(), y = apriPiano(cl.id); if (k === 'prob') { const c = (y.probT || '').trim(); if (su) { chiudiProb(y); if (c) { salva(); tutto(); return annullabile('Problema risolto', f); } } else mettiProb(cl.id); salva(); tutto(); const n = document.querySelector('.rc.ap input.rcob'); if (n) n.focus(); return; } y[k] = !y[k]; if (dopo) dopo(y); salva(); tutto(); if (dopo && y[k]) fuocoVis(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', su); b.appendChild(el('i', null, k === 'prob' ? '!' : '✓')); b.appendChild(el('span', null, t)); due.appendChild(b); };
    /* Check visibilita': si tocca e si scrive la situazione. Finito di scrivere e' testo della pagina, cosi' Claude lo legge aprendo l'app */
    const fuocoVis = () => { const x = document.querySelector('.rc.ap .visx'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } };
    if (CHECK_VIS) sp('Check visibilità', 'vis', '', y => { visAp = y.vis ? cl.id : null; }); sp('C\'è un problema', 'prob', 'ros'); d.appendChild(due);
    if (!CHECK_VIS) { /* spento: niente campo e niente testo */ } else if (visAp === cl.id || (q.vis && !q.visT)) {
      const x = campoLibero('parx visx', 'La situazione della visibilità di ' + cl.nome, 'Com\'è la visibilità', 'visT' + cl.id, () => (pianoOra(cl.id) || {}).visT || '', v => { const y = apriPiano(cl.id); tieniVis(y); if (v) { y.visT = v; y.visQ = oggiK(); } else { delete y.visT; delete y.visQ; } }), s = el('p', 'solol', q.visT || '');
      x.addEventListener('input', () => { s.textContent = x.value; }); x.addEventListener('blur', () => { if (document.hasFocus()) { visAp = null; fermo = true; } }); d.appendChild(x); d.appendChild(s);
    } else if (q.visT) { const w = bt('vist', '', () => { visAp = cl.id; tutto(); fuocoVis(); }); w.appendChild(el('small', null, 'Visibilità' + (q.visQ ? ' · ' + lungo(q.visQ) : ''))); w.appendChild(el('p', null, q.visT)); d.appendChild(w); }
    if (probOn(q)) { const i = el('input', 'rcob'); i.value = q.probT || ''; i.placeholder = 'Quale problema'; i.maxLength = 160; i.setAttribute('aria-label', 'Quale problema'); i.dataset.scrive = 'probT' + cl.id; i.leggi = () => (pianoOra(cl.id) || {}).probT || ''; i.addEventListener('input', () => { const v = i.value; apriPiano(cl.id).probT = v; mano.set('probT' + cl.id, { n: ++manoN, fai: () => { apriPiano(cl.id).probT = v; } }); salva(); }); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
      /* finito di scrivere entra fra le task; si ridisegna un attimo dopo, per non spostare quello che si sta toccando */
      i.addEventListener('change', () => { if (taskProb(cl.id)) { salva(); setTimeout(tutto, 260); } }); const w = el('div', 'rcpr'); w.appendChild(i); d.appendChild(w);
      if (!(q.probK && taskDi(probTask(q)))) w.appendChild(bt('pb rcpt', 'Metti fra le task', () => { if (!i.value.trim()) return i.focus(); taskProb(cl.id); salva(); tutto(); })); }
    if (probOn(p)) { const r = el('div', 'rcob'); r.appendChild(el('span', null, 'Problema' + (p.probT ? ': ' + p.probT : ''))); r.appendChild(bt('tk', '×', () => { const f = foto(); chiudiProb(p); salva(); tutto(); annullabile('Problema risolto', f); }, null, 'Togli il problema')); d.appendChild(r); }      /* scritto nel periodo gia' chiuso e ancora aperto. Risolto: non va piu' nel report */
    /* in fondo: il report da copiare, e chiuso il periodo di prima */
    if (p || q.ob || q.cose.length || q.prob || (CHECK_VIS && q.vis)) {
      const z = el('div', 'rcfo'), su = !!scAp[cl.id]; z.appendChild(bt('pb rcc', 'Copia il report', e => { copia(testoReport(cl)); e.currentTarget.textContent = 'Copiato ✓'; })); d.appendChild(z);
      if (p || q.ob || T.prima.length) { const x = bt('rcf', (p ? 'Scorse due settimane ' : T.prima.length ? 'Fatte prima ' : 'Obiettivo ') + (su ? '▴' : '▾'), () => { scAp[cl.id] = !su; tutto(); }); x.setAttribute('aria-expanded', su); z.appendChild(x);
      if (su) {
        const usati = new Set(T.rep.concat(T.fatte, T.fare, T.prog).map(y => y.id)), l = coseVive(p, cl.id).filter(y => !usati.has(y.task || y.id)).concat(T.prima.map(y => y.cosa).filter(Boolean)), u = el('ul', 'rvoci piani');
        if (q.ob) { const r = el('div', 'rcob'); r.appendChild(el('span', null, 'Obiettivo: ' + q.ob)); r.appendChild(bt('tk', '×', () => { const f = foto(); q.ob = ''; salva(); tutto(); annullabile('Obiettivo tolto', f); }, null, 'Togli l\'obiettivo')); d.appendChild(r); }
        if (p) d.appendChild(el('p', 'tclh', dCorta(p.dal) + ' – ' + dCorta(finePiano(p.dal)))); if (p && p.ob) d.appendChild(el('p', 'rco', p.ob));
        for (const x of l) { const li = el('li', cosaFatta(x) ? 'si' : ''), b = bt('rv', '', () => { x.ok = !cosaFatta(x); salva(); tutto(); }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', cosaFatta(x)); b.appendChild(el('i', null, '✓')); b.appendChild(el('span', null, nomeCosa(x))); if (cosaFatta(x) && quandoCosa(x)) b.appendChild(el('em', null, corto(quandoCosa(x)))); li.appendChild(b); u.appendChild(li); } if (l.length) d.appendChild(u);
        if (CHECK_VIS && p && p.visT) d.appendChild(el('p', 'rco', 'Visibilità: ' + p.visT));
      } }
    }
    box.appendChild(d);
  }
  c.appendChild(sc);   /* in basso a destra, sotto l'ultimo cliente */
}
/* il foglio dopo un appuntamento: fatto o saltato, quanto e' durato e com'e' andato */
function foglioEsito(ctx) {
  const e = childrenOf(ctx.k).flat().find(x => x.evId === ctx.ev), se = statoEv(ctx.ev), a = { s: se ? se.s : null, min: (se && se.min) || (e ? durataEv(e) : 0) || 30 };
  const box = el('div', 'chiusura-box'), h = el('div', 'rtit'), due = el('div', 'esdue'), du = el('div', 'esdur'), ok = bt('btn btn-ok', 'Conferma', () => {
    const f = foto(); ricontaEv(ctx.k, ctx.ev, () => { PV.evst[ctx.ev] = a.s === 'ok' ? { s: 'ok', min: a.min } : { s: 'no' }; }); const w = q.value.trim(); if (w) PV.esiti[ctx.ev] = w; else delete PV.esiti[ctx.ev]; salvaTutto(); dlgV.close(); annullabile(a.s === 'ok' ? 'Esito salvato' : 'Segnato saltato', f);
  });
  box.tabIndex = -1; box.autofocus = true; box.style.outline = 'none';
  h.appendChild(el('h2', 'chiusura-tit', e ? e.title : ctx.nome)); if (e) h.appendChild(el('b', null, txtB(e.txt))); box.appendChild(h);
  const q = el('textarea', 'estx'); q.rows = 1; q.placeholder = 'Com\'è andato'; q.setAttribute('aria-label', 'Com\'è andato'); q.value = PV.esiti[ctx.ev] || '';
  const n = el('b'), passo = q => () => { a.min = Math.max(5, Math.min(600, (Math.round(a.min / 5) + q) * 5)); dis(); };
  const f = bt('esb', 'Fatto', () => { a.s = 'ok'; dis(); }), s = bt('esb no', 'Saltato', () => { a.s = 'no'; dis(); }); due.appendChild(f); due.appendChild(s); due.appendChild(du); box.appendChild(due);
  du.appendChild(bt('tk', '−', passo(-1), null, 'Meno')); du.appendChild(n); du.appendChild(bt('tk', '+', passo(1), null, 'Più'));
  const dis = () => { f.classList.toggle('on', a.s === 'ok'); s.classList.toggle('on', a.s === 'no'); f.setAttribute('aria-pressed', a.s === 'ok'); s.setAttribute('aria-pressed', a.s === 'no'); du.style.visibility = a.s === 'ok' ? '' : 'hidden'; n.textContent = durataP(a.min); ok.disabled = !a.s; }; dis();
  box.appendChild(q); const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn', 'Annulla', () => dlgV.close())); z.appendChild(ok); box.appendChild(z); dlgV.textContent = ''; dlgV.appendChild(box); if (!dlgV.open) dlgV.showModal();
}
/* Una cosa da fare di un cliente e' subito una task, col cliente gia' messo: con giorno e sessione se ci sono, se no nella pool.
   Se quella task c'e' gia', si collega a quella */
function cosaCl(cid, nome, o) {
  o = o || {}; const gia = tstore.tasks.find(y => !y.evento && y.cliente === cid && !fattaMenu(y) && norma(y.nome) === norma(nome)), id = gia ? gia.id : newId();
  if (gia && o.k && gia.giorno === o.k && gwsDi(gia.gws).includes(o.gws)) giaC(gia.nome, o.k, routineFor(o.k).find(t => t.gws === o.gws), cid);
  if (gia) { if (o.rank) gia.rank = o.rank; if (o.k) { togliSpunte(gia); gia.giorno = o.k; gia.gws = [o.gws]; } }
  else tstore.tasks.push({ id: id, nome: nome, desc: o.desc || '', rank: o.rank || 'A', cliente: cid, giorno: o.k || null, gws: o.k ? [o.gws] : null, creata: new Date().toISOString() });
  if (o.k && o.ore) PV.orari[id] = o.ore; const p = apriPiano(cid); if (!p.cose.some(x => x.task === id)) p.cose.push({ id: newId(), t: nome, task: id });
}
/* la situazione della visibilita', in fondo a quella che c'e' gia' */
/* riscritta un'altra settimana, quella di prima resta nello storico: visS = [{ id, t, q }] */
function tieniVis(p) { if (p.visT && p.visQ && lunediDi(p.visQ) !== lunediDi(oggiK())) { (p.visS = p.visS || []).push({ id: newId(), t: p.visT, q: p.visQ }); p.visQ = oggiK(); } }
function mettiVis(cid, t) { const p = apriPiano(cid); p.vis = true; if (!t) return; tieniVis(p); p.visT = [(p.visT || '').trim(), t].filter(Boolean).join('\n'); p.visQ = oggiK(); }
const taskDi = x => (x.task && findTask(x.task)) || null;
function togliCosa(q, x) { q.cose = q.cose.filter(y => y !== x); const t = taskDi(x); if (t && !cosaFatta(x)) { togliSpunte(t); tstore.tasks = tstore.tasks.filter(y => y !== t); delete PV.orari[t.id]; } }
/* «scrivere tre post, lunedì nella Golden Hour, importanza A» */
function azCosa(v, cid) {
  const c = CLIENTI.find(x => x.id === cid), a = { sel: null }; let k = null, id = null, ore = null, rank = null, desc = '', m;
  if ((m = /[,\s]*(?:con )?(?:importanza|priorit[aà]|rank)\s+([abc])\b/i.exec(v))) { rank = m[1].toUpperCase(); v = v.replace(m[0], ' '); }
  const g = giornoIn(v); if (g) { k = g.k; v = v.replace(g.m, ' '); } const P = puntiIn(v, k || oggiK()).filter(p => { const t = puntoDi(k || oggiK(), p.id); return t && lavoro(t); })[0]; if (P) { id = P.id; v = v.replace(P.m, ' '); k = k || oggiK(); }
  if (k && !canSchedule(k)) { desc = 'Per ' + lungo(k); k = id = null; } if (k && id && (ore = oreIn(v))) { v = v.replace(ore.m, ' '); ore = ore.a > ore.da ? { da: ore.da, a: ore.a } : { da: ore.da }; }
  const nome = pul(v.replace(/\s+/g, ' ').replace(/\s+(?:di|per|entro|il|la)\s*$/i, '')); if (!nome) return null;
  a.txt = c.nome + ': ' + nome + (rank ? ' · importanza ' + rank : '') + (k ? ' → ' + (id ? nomeP(k, id) + ', ' : '') + quandoP(k) + (id ? '' : ', in quale punto?') : ' → nella pool');
  if (k && !id) a.scelte = routineFor(k).filter(lavoro).map(t => [nomeTappa(t), t.id]);
  a.fai = () => { const t = k && puntoDi(k, a.scelte ? a.sel : id); cosaCl(cid, nome, { rank: rank, desc: desc, ore: ore, k: t ? k : null, gws: t ? t.gws : null }); }; return a;
}
/* «l'obiettivo e' X. Devo fare A, B e C» */
function azPianoCl(t, ctx) {
  /* dal campo delle task: se va a capo, ogni riga e' una task com'e' scritta. Una riga col solo giorno vale per quelle sotto */
  if (ctx.solo && /\n/.test(t)) {
    const out = []; let testa = ''; for (const r of t.split('\n')) {
      const x = r.replace(/^\s*(?:[-–•*]|\d+[.)])\s+/, '').trim(), g = giornoIn(x); if (!x) continue;
      if (g && soloQuando(x.replace(g.m, ' '))) { testa = ' ' + x.replace(/[\s:,.]+$/, ''); continue; }
      const a = azCosa(maiu(x) + (g ? '' : testa), ctx.id); if (a) out.push(a);
    }
    return out;
  }
  /* dentro un cliente, «programma per …» puo' nominarne un altro */
  const alt = /^(?:(?:ecco|fai|crea|segna|scrivi|nuovo)\s+)?(?:il\s+|un\s+)?(?:programma|piano)\s+(?:per|di|del|della|dello)\s+(?:il\s+)?(?:cliente\s+)?([^:,.;\n]{2,60})\s*:\s*/i.exec(t);
  if (alt && !giornoIn(alt[1])) { const c = trovaCl(alt[1]), r = t.slice(alt[0].length); if (c) return azPianoCl(r, { id: c.id, nome: c.nome }); const a = { txt: 'Non trovo il cliente «' + alt[1].trim() + '». Il programma di chi?', sel: null, frase: t, scelte: CLIENTI.filter(inRev).map(x => [x.nome, x.id]), fai: () => { for (const y of azPianoCl(r, { id: a.sel })) if (pronta(y)) y.fai(); } }; return [a]; }
  const m = /\b(?:l'|il\s+)?obiettivo(?:\s+(?:è|e'|sarà)(?:\s+(?:di|che))?)?[\s,:]+(.+?)(?=[.;\n]|,?\s+(?:e\s+)?(?:poi\s+)?(?:devo|dobbiamo|da fare|faccio|farò)\b|,\s*(?:e\s+)?(?:poi\s+)?(?:(?:entro|per)\s+)?(?:oggi|domani|dopodomani|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|[a-zà-ú]{2,}(?:are|ere|ire|urre|orre|arre))(?![a-zà-ú])|$)/i.exec(t), out = [];
  if (m) { const o = maiu(m[1].trim()); out.push({ txt: 'Obiettivo: ' + o, fai: () => { apriPiano(ctx.id).ob = o; } }); t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  t = t.replace(/\b(?:devo|dobbiamo|bisogna)\s+(?:fare\s+)?|\bda fare\b[\s:]*|\bcose\s*:|\b(?:faccio|farò)\b/gi, ' ');
  /* il giorno, la sessione e l'importanza dopo una virgola restano con la loro cosa */
  const D = '(?:(?:per|di|entro)\\s+)?(?:oggi|domani|dopodomani|' + GG.join('|') + ')§?', S = '(?:(?:nell[ao]|nel|in)\\s+)?(?:' + ALIAS.slice(0, 4).map(a => a[1]).join('|') + ')', I = '(?:con\\s+)?(?:importanza|priorit[aà])\\s+[abc]';
  const cod = new RegExp('\\s*,\\s*(?=(?:' + D + '|' + S + '|' + I + ')(?:\\s*,?\\s*(?:' + D + '|' + S + '|' + I + '|all[ea]\\s+\\d[\\d:.]*))*\\s*(?:[,.;\\n]|\\s+e\\s|$))', 'gi');
  /* le parole di chi pensa ad alta voce non sono task */
  const VUOTA = /^\W*(?:e|ma|poi|allora|dunque|ok|ecco|e+h+m*|a+h+|o+h+|m+h*|be+h|s[iì]|no|anzi|niente|vediamo|cos'altro|(?:che\s+)?cosa\s+c'era|dicevo|basta)(?:[\s,]+(?:s[iì]|no|ecco|poi|allora))*\W*$/i;
  for (const x of voci(t.replace(cod, ' '))) { if (VUOTA.test(x)) continue; const a = azCosa(maiu(x.replace(/^(?:i|il|lo|gli|un|uno)\s+|^l'/i, '')), ctx.id); if (a) out.push(a); }
  return out;
}
function disegnaWidget(w, primo) {
  const y = w.scrollTop, k = oggiK(), l = routineFor(k), a = adesso(true), c = dayChecks(k); w.textContent = '';
  l.forEach((t, i) => {
    const q = t.id === a, b = el('div', (q ? 'qui' : '') + (c[t.id] ? ' fatto' : '')), r = el('div', 'wr');
    r.appendChild(casella(k, t)); const wn = el('span', 'wn', visto(k, t)), wo = el('span', 'ptime', q ? orario(l, i) : oraB(t.da)); r.appendChild(wn); (q ? wn : r).appendChild(wo); b.appendChild(r);
    if (q) { const s = sotto(k, i, true); if (s.childNodes.length) b.appendChild(s); }
    w.appendChild(b);
  });
  if (primo) setTimeout(() => { const q = w.querySelector('.qui'); if (q) w.scrollTop = q.offsetTop - w.offsetTop - 60; }); else w.scrollTop = y;
}
function leggiFile(f, come, fn) { const r = new FileReader(); r.onload = () => fn(r.result); r[come](f); }
/* ---- una storia si collega a un giorno, dalla Weekly Review (Simone, 27 dicembre 2026): s.gg = { giorno: 1 }. Si legge anche nello
   Storico di quel giorno. Aperta da li', «indietro» torna dov'ero ---- */
let stRit = null;
const storieDi = k => PV.storie.filter(s => s.gg && s.gg[k]), nomeSt = s => s.titolo || titoloDa(s.testo) || 'Senza titolo';
function apriStoriaDa(id) { const q = document.querySelector('#pag .pagc'); stRit = { id: id, n: pagina.n, y: q ? q.scrollTop : 0 }; vai('storia', id); }
function tornaDaStoria() { const r = stRit; stRit = null; if (!r) return vai('storie'); vai(r.n); setTimeout(() => { const q = document.querySelector('#pag .pagc'); if (q) q.scrollTop = r.y; }); }
function storieGiorno(k, cambia) {
  const l = storieDi(k); if (!l.length && !cambia) return null; const z = el('div', 'stg');
  for (const s of l) {
    const r = el('div', 'stgr'), b = bt('stgn', '', () => apriStoriaDa(s.id), null, 'Apri la storia: ' + nomeSt(s)); b.appendChild(el('small', null, 'Storia')); b.appendChild(el('span', null, nomeSt(s))); r.appendChild(b);
    if (cambia) r.appendChild(bt('tk', '×', () => { const f = foto(); delete s.gg[k]; if (!Object.keys(s.gg).length) delete s.gg; salvaPV(); tutto(); annullabile('Storia scollegata', f); }, null, 'Scollega la storia: ' + nomeSt(s))); z.appendChild(r);
  }
  if (cambia) z.appendChild(bt('stgp', '+ Storia', ev => {
    /* prima una nuova, poi quelle scritte piu' vicino a quel giorno */
    const lon = s => Math.abs(giorniTra(s.q || k, k)), v = PV.storie.filter(s => !(s.gg && s.gg[k])).sort((a, b) => lon(a) - lon(b)); if (!v.length) return nuovaStoria('', 'scritta', null, k);
    dlgTend.classList.add('lunga');      /* prima di aprirla: cosi' si mette accanto al tasto */
    apriTendina(ev.currentTarget, [{ k: 'nuova', lab: 'Scrivi una storia nuova' }].concat(v.map(s => ({ k: s.id, lab: nomeSt(s) }))), id => {
      if (id === 'nuova') return nuovaStoria('', 'scritta', null, k); const s = PV.storie.find(x => x.id === id); if (!s) return; const f = foto(); (s.gg = s.gg || {})[k] = 1; salvaPV(); tutto(); annullabile('Storia collegata a ' + lungo(k), f); });
    dlgTend.addEventListener('close', () => dlgTend.classList.remove('lunga'), { once: true });
  }, null, 'Collega una storia a ' + lungo(k)));
  return z;
}
/* ---- leggere e scrivere una storia (Simone, 27 dicembre 2026). stMod = quella che sto scrivendo; `letta`: ci sono arrivato con
   «Modifica», e «indietro» torna a leggerla. Le parole non si toccano mai: qui si decide solo come si vedono ---- */
let stMod = null;
function scriviStoria(id) { const q = document.querySelector('#pag .pagc'), y = q ? q.scrollTop / Math.max(1, q.scrollHeight - q.clientHeight) : 0; stMod = { id: id, letta: true }; vai('storia', id); const x = $('pag').querySelector('.commento'); x.scrollTop = y * (x.scrollHeight - x.clientHeight); }
function leggiStoria() { const id = stMod && stMod.id; if (!id) return; finitaStoria(id); vai('storia', id); $('pag').querySelector('.pagc').scrollTop = 0; controllaStoria(id); }
/* smesso di scrivere: se non ha un titolo lo prende dalle prime parole */
function finitaStoria(id) { stMod = null; const s = PV.storie.find(x => x.id === id); if (s && s.testo.trim() && !s.titolo.trim()) { s.titolo = titoloDa(s.testo); s.proposto = true; salvaPV(); } }
/* la storia prende tutto lo schermo; mentre scrivo spariscono anche il campo in basso e le schede */
function vestiSt() { const on = !!pagina && pagina.n === 'storia', p = $('pag'), b = document.body.classList; b.toggle('stsc', on && !!stMod); if (on) b.add('edi'); if (p && !p.dataset.ed) p.classList.toggle('edi', on); }
{ const _pn = paintNav; paintNav = () => { _pn(); vestiSt(); if (stMod && stMod.vista && !(pagina && pagina.n === 'storia' && pagina.a === stMod.id)) { const id = stMod.id; finitaStoria(id); controllaStoria(id); } }; }
/* una riga di un elenco: «- », «• », «* », «– »; «1. », «1) », «1 - », «a) ». Un orario, «15 - 20» e «— Ciao — disse» non lo sono */
const PUNTO_ST = /^([ \t]*)(?:[-–•*·▪◦‣][ \t]+|—[ \t]+(?!.*[ \t]—)|[-•–](?=\p{L}))(\S.*)$/u, NUM_ST = /^([ \t]*)(\d{1,3}|[a-zA-Z](?=\)))(?:[ \t]?([.)])(?:[ \t]+|(?=\p{L}))|[ \t]?[-–:][ \t]+(?!\d))(\S.*)$/u;
function rigaEl(r) {
  const n = NUM_ST.exec(r); if (n) return { in: n[1], n: n[2] + (n[3] || '.'), t: n[4] };
  const p = PUNTO_ST.exec(r); return p && !/^\s*([-*])(?:[ \t]*\1){2,}\s*$/.test(r) ? { in: p[1], n: '', t: p[2] } : null;
}
/* il testo in pezzi: titoli, elenchi, paragrafi. `v` = quante righe vuote c'erano prima, e tante se ne vedono */
function blocchiSt(testo) {
  const R = String(testo || '').replace(/\r\n?/g, '\n').replace(/^\s*\n|\s+$/g, '').split('\n'), voci = R.map(rigaEl), out = []; let v = 0, gradini = [], sotto = false;
  /* «1 pane», «2 latte»: senza punto e' un elenco solo se i numeri vanno in fila da 1 */
  const nudo = R.map(r => /^([ \t]*)(\d{1,2})[ \t]+(\p{L}.*)$/u.exec(r));
  for (let i = 0; i < R.length; i++) { let n = 0; while (nudo[i + n] && +nudo[i + n][2] === n + 1) n++; if (n > 1) { for (let j = i; j < i + n; j++) voci[j] = { in: nudo[j][1], n: nudo[j][2] + '.', t: nudo[j][3] }; i += n - 1; } }
  const titolo = i => {
    const r = R[i].trim(), m = /^#{1,6}[ \t]+(\S.*)$/.exec(r) || /^\*\*([^*]+)\*\*:?$/.exec(r); if (m) return { k: 'tit', t: m[1] };
    let j = i + 1; while (j < R.length && !R[j].trim()) j++; if (r.length > 60 || voci[i]) return null;
    if (r.endsWith(':')) return j < R.length && j - i < 3 && voci[j] ? { k: 'tit', t: r } : null;
    if ((i && R[i - 1].trim()) || j >= R.length || r.split(/\s+/).length > 8 || !/^["«]?[\p{Lu}\d]/u.test(r) || /[.,;!?…:]["»]?$/.test(r)) return null;
    return voci[j] || R[j].trim().length > 80 || (/\p{L}{3}/u.test(r) && r === r.toUpperCase()) ? { k: 'tit', t: r } : null;
  };
  for (let i = 0; i < R.length; i++) {
    const r = R[i], u = out[out.length - 1], e = voci[i]; if (!r.trim()) { v++; continue; }
    if (e) {
      const w = e.in.replace(/\t/g, '    ').length, el = u && u.k === 'el' && (!v || !u.voci[u.voci.length - 1].n === !e.n) ? u : null; if (!el) { gradini = [w]; sotto = false; }
      while (gradini.length > 1 && w < gradini[gradini.length - 1]) gradini.pop(); if (w > gradini[gradini.length - 1]) { gradini.push(w); sotto = false; }
      /* trattini attaccati sotto un numero: sono suoi */
      const pr = el && el.voci[el.voci.length - 1]; if (e.n) sotto = false; else if (pr && pr.n && !v && pr.g === gradini.length) sotto = true;
      const x = { n: e.n, t: e.t, v: el ? v : 0, g: gradini.length, l: Math.min(4, gradini.length - 1 + (sotto ? 1 : 0)) }; if (el) el.voci.push(x); else out.push({ k: 'el', v: v, voci: [x] });
    } else {
      const t = titolo(i), c = /^\s*>[ \t]?(\S.*)$/.exec(r);
      if (/^\s*([-*_])(?:[ \t]*\1){2,}\s*$/.test(r)) out.push({ k: 'riga', v: v }); else if (t) out.push(Object.assign(t, { v: v }));
      else if (!v && u && u.k === 'el' && /^[ \t]{2,}/.test(r)) u.voci[u.voci.length - 1].t += '\n' + r.trim();
      else { const k = c ? 'cit' : 'p', q = c ? c[1] : r; if (!v && u && u.k === k) u.t += '\n' + q; else out.push({ k: k, v: v, t: q }); }
    }
    v = 0;
  }
  return out;
}
/* **grassetto**, *corsivo* e _corsivo_ dentro una riga */
function scrittaSt(n, t) {
  for (const p of t.split(/(\*\*(?=\S)[^*\n]*[^*\s]\*\*|(?<![\p{L}\d*])\*(?=\S)[^*\n]*[^*\s]\*(?![\p{L}\d*])|(?<![\p{L}\d_])_(?=\S)[^_\n]*[^_\s]_(?![\p{L}\d_]))/u)) if (p) n.appendChild(/^\*\*.+\*\*$/s.test(p) ? el('b', null, p.slice(2, -2)) : p.length > 2 && /^([*_])[^*_\s].*\1$/s.test(p) ? el('i', null, p.slice(1, -1)) : document.createTextNode(p));
  return n;
}
function disegnaSt(box, testo, tit) {
  const B = blocchiSt(testo); if (B[0] && B[0].k === 'tit' && norma(B[0].t) === norma(tit)) B.shift();      /* il titolo c'e' gia' in cima */
  B.forEach((b, i) => {
    let n; const su = (x, v) => x.style.setProperty('--v', Math.min(v, 6));
    if (b.k === 'el') {
      n = el(b.voci[0].n ? 'ol' : 'ul', 'st-el');
      for (const x of b.voci) { const li = scrittaSt(el('li', x.n ? 'num' : ''), x.t); if (x.n) { li.dataset.n = x.n; if (n.tagName === 'OL' && parseInt(x.n)) li.value = parseInt(x.n); } if (x.l) li.style.setProperty('--l', x.l); su(li, x.v); n.appendChild(li); }
    } else n = b.k === 'riga' ? el('hr') : scrittaSt(el({ tit: 'h2', cit: 'blockquote' }[b.k] || 'p'), b.t);
    if (i) su(n, b.v); box.appendChild(n);
  });
}
/* A capo dentro un elenco: il trattino o il numero dopo ci sono gia'. A capo su una voce vuota: l'elenco finisce e resta la riga vuota */
function continuaEl(x, e) {
  if (e.isComposing || !(e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph' || (e.inputType === 'insertText' && e.data === '\n'))) return;
  const a = x.selectionStart, v = x.value; if (v[a - 1] !== '\n') return; const da = v.lastIndexOf('\n', a - 2) + 1, r = v.slice(da, a - 1), S = /^([ \t]*)(?:([-–•*·])|(\d{1,3})([ \t]?[.)]|[ \t]?[-–:](?![ \t]+\d)))([ \t]+)/, m = S.exec(r); if (!m) return;
  if (r.length === m[0].length) { x.setRangeText('', da, a - 1, 'end'); return x.setSelectionRange(da + 1, da + 1); }
  const segno = n => m[1] + (m[2] || n + m[4]) + m[5]; let n = +m[3] + 1, z = v.indexOf('\n', a), dopo = '', fine = a; if (m[2]) return x.setRangeText(segno(), a, a, 'end');
  const su = segno(n); if (z < 0) z = v.length; const testa = v.slice(a, z); fine = z;      /* le voci sotto scalano di uno */
  while (fine < v.length) { let q = v.indexOf('\n', fine + 1); if (q < 0) q = v.length; const w = v.slice(fine + 1, q), k = S.exec(w); if (!k || k[1] !== m[1] || k[4] !== m[4] || +k[3] !== n) break; dopo += '\n' + k[1] + ++n + k[4] + k[5] + w.slice(k[0].length); fine = q; }
  x.setRangeText(su + testa + dopo, a, fine, 'end'); x.setSelectionRange(a + su.length, a + su.length);
}
/* l'inizio della storia su una riga, per la lista: senza trattini e numeri, e senza ripetere il titolo */
const inizioSt = s => { const l = blocchiSt((s.testo || '').slice(0, 600)).flatMap(b => (b.voci ? b.voci.map(x => x.t) : b.t ? [b.t] : [])); if (l.length > 1 && norma(l[0]) === norma(nomeSt(s))) l.shift(); return l.join(' · ').replace(/\*\*/g, '').replace(/\n/g, ' ') || (s.img ? 'Foto' : 'Vuota'); };
function nuovaStoria(testo, da, img, k) {
  const s = { id: newId(), titolo: titoloDa(testo), testo: testo, da: da, q: oggiK(), proposto: !!testo }; if (img) s.img = img; if (k) s.gg = { [k]: 1 };
  PV.storie.unshift(s); salvaPV(); if (!testo) stMod = { id: s.id }; if (k) apriStoriaDa(s.id); else vai('storia', s.id); if (da === 'scritta') $('pag').querySelector('.commento').focus(); if (testo) controllaStoria(s.id);
}
/* Claude guarda solo parole, punteggiatura e senso, e propone il titolo se non l'hai scritto tu. Senza chiave non succede niente */
const storieIn = new Set();
async function controllaStoria(id) {
  const di = () => PV.storie.find(x => x.id === id), s = di(), V = window.VoceIA, qui = () => pagina && pagina.n === 'storia' && pagina.a === id; if (!s || storieIn.has(id) || !(V && V.pronta && V.pronta()) || s.testo.trim().length < 40 || s.testo.length > 40000 || s.visto === s.testo) return;
  const t0 = s.testo; storieIn.add(id); if (qui() && !occupato()) tutto(); const r = await V.storia(t0).catch(() => ({ ko: 'la risposta non è valida' }));
  while (occupato() || (stMod && stMod.id === id)) await new Promise(ok => setTimeout(ok, 300)); storieIn.delete(id); const z = di(); if (!z) return; if (z.testo !== t0) return controllaStoria(id);
  const voci = t => blocchiSt(t).reduce((n, b) => n + (b.voci ? b.voci.length : 0), 0); if (!r.ko && voci(r.testo) < voci(t0)) r.ko = 'la correzione toglieva gli elenchi';
  if (r.ko) { if (qui()) { tutto(); dire('Storia salvata, ma non controllata: ' + r.ko, { male: true, nome: 'Riprova', fa: () => { dire(''); controllaStoria(id); } }); } return; }
  z.visto = r.testo; if (r.testo !== t0) { z.orig = t0; z.testo = r.testo; delete z.com; } if (r.titolo && (z.proposto || !z.titolo)) { z.titolo = r.titolo; z.proposto = false; } salvaPV();   /* un titolo solo: se poi aggiungi qualcosa resta quello */ if (qui()) tutto();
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
const titoloDa = t => maiu((t || '').trim().replace(/^(?:#{1,6}\s+|\*\*|[-–—•*·]\s*|\d{1,3}\s?[.)]\s*(?=\p{L}))/u, '').split(/[.\n!?]/)[0].split(/\s+/).slice(0, 6).join(' ').replace(/(?:[\s,]+(?:e|di|a|da|in|con|su|per|il|lo|la|i|gli|le|un|una|che|del|della|al|alla|ma|non))+$/i, ''));

/* ------------------------------------------------------ capire una frase --- */
const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9:]+/g, ' ').trim();
const maiu = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const GG = ['domenica', 'luned[iì]', 'marted[iì]', 'mercoled[iì]', 'gioved[iì]', 'venerd[iì]', 'sabato'];
const VUOTE = new Set('una uno gli per con del dei della delle nel nella dal dalla sul sulla che non poi questo questa quello cosa fare fatto ho task'.split(' '));
const parole = s => norma(s).split(' ').filter(x => x.length > 2 && !VUOTE.has(x) && !/^\d+$/.test(x)).map(x => x.length > 4 ? x.slice(0, -1) : x);
function simile(nome, frase) { const a = parole(nome), b = new Set(parole(frase)); return a.length ? a.filter(x => b.has(x)).length / a.length : 0; }
let settDopo = false;                    /* «la settimana prossima: lunedì…»: i giorni detti sono quelli di quella settimana */
const UNGIORNO = '(?:(?:il|per|di|la)\\s+)?(?:oggi|domani|dopodomani|' + GG.join('|') + ')(?![a-zà-ú])';
/* «lunedì …, martedì …»: ogni giorno detto comincia un pezzo nuovo. «lunedì, martedì e giovedì …» invece e' un elenco di giorni */
function aGiorni(s) {
  if (!new RegExp(UNGIORNO, 'i').test(s)) return s;
  const R = new RegExp('(?:\\s*[.,;:\\n]+\\s*(?:(?:e|poi|mentre|invece)\\s+)*|\\s+(?:e\\s+)?(?:poi|mentre)\\s+|\\s+e\\s+)(?=' + UNGIORNO + ')', 'gi'), fineG = new RegExp(UNGIORNO + '\\s*$', 'i'), G0 = new RegExp('^' + UNGIORNO, 'i'); let m, da = 0, out = '';
  while ((m = R.exec(s))) {
    const sx = s.slice(da, m.index).trim(), dx = s.slice(m.index + m[0].length); if (!sx || SOLO_GG.test(sx) || SOLO_GG.test(dx.trim())) continue;
    const pezzo = dx.split(/[,.;:\n]/)[0], verbo = new RegExp(UNGIORNO + PARTE + '?\\s+(?:aggiungi|inserisci|metti|togli|elimina|cancella|sposta|cambia|segna|salta|rimetti|niente|senza)(?![a-zà-ú])', 'i').exec(dx);
    /* «lunedì e giovedì nella golden hour» e' un elenco di giorni; «…, venerdì nella golden hour» dice quando fare la cosa di prima */
    if (!(verbo && !verbo.index)) { if (/^\s+e\s+$/i.test(m[0]) && fineG.test(sx)) continue; if (!new RegExp(UNGIORNO, 'i').test(sx) && (soloQuando(sx) || soloQuando(pezzo.replace(G0, '')))) continue; }
    out += s.slice(da, m.index) + '\n'; da = m.index + m[0].length;
  }
  return out + s.slice(da);
}
const PARTE = '(?:\\s+(?:(?:di|al|nel|la)\\s+)?(?:mattin[ao]|pomeriggio|sera))';
/* resta qualcosa oltre a punto, ora e importanza? */
const soloQuando = x => { RIP.lastIndex = 0; let y = ' ' + x.replace(RIP, ' '); const o = oreIn(y); if (o) y = y.replace(o.m, ' '); return !y.replace(/(?:con\s+)?(?:importanza|priorit[aà])\s+[abc]\b/gi, ' ').replace(new RegExp(PARTE, 'gi'), ' ').replace(/(?<![a-zà-ú])(?:e|poi|nell[ao]|nel|in|per|la|il|di)(?![a-zà-ú])/gi, ' ').replace(/[\s,:.;]+/g, ''); };
/* come si parla: «stasera», «domani mattina», «domani e venerdì», «nella seconda» */
const giornoN = n => new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(new Date(kPiu(oggiK(), n) + 'T12:00:00'));
function comeParla(s) {
  s = s.replace(/(?<![a-zà-ú])(?:stamattina|stamani|questa mattina)(?![a-zà-ú])/gi, 'oggi mattina').replace(/(?<![a-zà-ú])(?:stasera|questa sera)(?![a-zà-ú])/gi, 'oggi sera').replace(/(?<![a-zà-ú])questo pomeriggio(?![a-zà-ú])/gi, 'oggi pomeriggio').replace(/(?<![a-zà-ú])domattina(?![a-zà-ú])/gi, 'domani mattina');
  const V = '(oggi|domani|dopodomani)', T = '(?:oggi|domani|dopodomani|' + GG.join('|') + ')(?![a-zà-ú])', nome = w => giornoN(['oggi', 'domani', 'dopodomani'].indexOf(w.toLowerCase()));
  if (!settDopo) s = s.replace(new RegExp('(?<![a-zà-ú])' + V + '(?=\\s*(?:,|e|,\\s*e)\\s*' + T + ')', 'gi'), nome).replace(new RegExp('(?<=(?:' + GG.join('|') + ')\\s*(?:,|e)\\s*)' + V + '(?![a-zà-ú])', 'gi'), nome);
  if (/\bsession/i.test(s)) s = s.replace(/\bnella\s+(prima|seconda|terza|quarta)(?=\s*(?:[,:.;]|$)|\s+(?!session|g[- ]?work|settimana|parte|volta|met[aà])[a-zà-ú])/gi, 'nella $1 sessione');
  return s;
}
/* i giorni detti in fila vanno avanti nel tempo: di mercoledi', «lunedì …, martedì …, mercoledì …» finisce al mercoledi' dopo. § = una settimana piu' avanti */
function inFila(s) {
  if (settDopo || /(?<![a-zà-ú])(?:ogni|tutt[ie]|sempre|da ora in poi|settiman[ae])(?![a-zà-ú])|\bper\s+(?:\d|due|tre|quattro)/i.test(s)) return s; let pk = '', po = -1;
  return s.replace(new RegExp('(?<![a-zà-ú])(?:oggi|domani|dopodomani|' + GG.join('|') + ')(?![a-zà-ú])', 'gi'), w => { const g = giornoIn(w), o = (new Date(g.k + 'T12:00:00').getDay() + 6) % 7; let k = g.k, z = w; if (g.wd != null && pk && k < pk && o >= po) { k = kPiu(k, 7); z += '§'; } pk = k; po = o; return z; });
}
/* ogni pezzo dopo i giorni: la parte del giorno diventa la sua sessione, se ce n'e' una sola; «… e venerdì alle 20» parla della cosa di prima */
function pezziGiorno(s) {
  const l = s.split('\n'), DP = new RegExp('(' + UNGIORNO + ')\\s+(?:(?:di|al|nel|la)\\s+)?(mattin[ao]|pomeriggio|sera)(?![a-zà-ú])', 'i');
  for (let i = 0; i < l.length; i++) {
    let x = l[i], m = DP.exec(x);
    if (m) {
      const q = /^m/i.test(m[2]) ? 0 : /^p/i.test(m[2]) ? 1 : 2, senza = x.slice(0, m.index) + m[1] + x.slice(m.index + m[0].length), g = giornoIn(m[1]); let y = senza;
      if (q) y = y.replace(/(\b(?:dall|all)[ea]\s+(?:ore\s+)?)(\d{1,2})(?!\d)/gi, (z, a, h) => (+h >= (q === 1 ? 1 : 5) && +h < 12 ? a + (+h + 12) : z));
      /* conta solo la cosa detta li': «martedì mattina la call, nella sessione 2 il sito» */
      const v = y.slice(m.index), a = v.split(/[,;]/), z = y.slice(0, m.index) + (a[1] && soloQuando(a[1]) ? v : a[0]);
      if (g && !oreIn(z) && !puntiIn(z, g.k).length && !/\b(?:workout|allenamento)\b/i.test(z)) { const c = routineFor(g.k).filter(t => vuoleRap(t) && (t.da < 780 ? 0 : t.da < 1140 ? 1 : 2) === q); if (c.length === 1) y = x.slice(0, m.index) + m[1] + ' nella ' + ({ golden: 'golden hour', s2: 'sessione 2', s3: 'sessione 3', s4: 'quarta sessione' }[c[0].id] || nomeTappa(c[0])) + x.slice(m.index + m[0].length); }
      x = y;
    }
    const g = i && giornoIn(x), r = g && x.replace(g.m, ' ').trim(), o = r && oreIn(r);
    if (o && !r.replace(o.m, '').replace(/[\s,.]+/g, '')) { const p = l[i - 1], h = giornoIn(p), P = puntiIn(p, h ? h.k : oggiK()).pop(), w = /\b(?:workout|allenamento)\b/i.exec(p), e = !P && !w && /\b(?:incontro|appuntamento|call|chiamata|riunione)\b/i.test(p) && [h && h.m, (oreIn(p) || {}).m].filter(Boolean).reduce((a, b) => a.replace(b, ' '), p).trim(); const cosa = P ? P.m : w ? w[0] : e; if (cosa) x = g.m.trim() + ' ' + cosa + ' ' + r; }
    l[i] = x;
  }
  return l.join('\n');
}
/* via l'intestazione: «il programma di domani:», «la settimana prossima:» */
function senzaTesta(s) {
  const g = new RegExp(UNGIORNO, 'i').test(s); let m;
  if (g && (m = /^(?:(?:allora|ecco|ok|guarda|senti)[\s,]+)*(?:(?:il\s+|un\s+)?(?:programma|piano)\s+)?(?:(?:di|del|della|per|la)\s+)*(settimana prossima|prossima settimana|questa settimana|settimana)\s*[:,.;\n]*\s*/i.exec(s)) && m[0].length < s.length) { settDopo = /prossima/i.test(m[1]); return s.slice(m[0].length); }
  if (g && (m = /\b(?:(?:del)?la\s+)?(?:settimana prossima|prossima settimana)\b/i.exec(s))) { settDopo = true; return s.replace(m[0], ' '); }
  return s.replace(new RegExp('^(?:(?:allora|ecco|ok|guarda|senti)[\\s,]+)*(?:il\\s+|un\\s+)?(?:programma|piano)\\s+(?:(?:di|del|della|per|dei)\\s+)?(?=' + UNGIORNO + ')', 'i'), '');
}
const MESI_ = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
function giornoIn(s) {
  let m;
  /* la data scritta, col nome del giorno o senza: «giovedì 31 dicembre». Vale la prima che viene, anche l'anno dopo */
  if ((m = new RegExp('(?<![a-zà-ú\\d])(?:(?:per|di|entro)\\s+)?(?:il\\s+)?(?:(?:' + GG.join('|') + ')§?\\s+)?(\\d{1,2}|primo)\\s+(' + MESI_.join('|') + ')(?![a-zà-ú])', 'i').exec(s))) {
    const g = /primo/i.test(m[1]) ? 1 : +m[1], me = MESI_.indexOf(m[2].toLowerCase()), t0 = today(), d = new Date(t0.getFullYear(), me, g); if (d.getMonth() === me && g) { if (giorniTra(dayKey(d), oggiK()) > 31) d.setFullYear(d.getFullYear() + 1); return { k: dayKey(d), m: m[0] }; }
  }
  if ((m = /\bdopodomani\b/i.exec(s))) return { k: kPiu(oggiK(), 2), m: m[0] };
  if ((m = /\b(per |di )?domani\b/i.exec(s))) return { k: kPiu(oggiK(), 1), m: m[0] };
  if ((m = /\b(per |di )?oggi\b/i.exec(s))) return { k: oggiK(), m: m[0] };
  if ((m = /\b(di )?ieri\b/i.exec(s))) return { k: kPiu(oggiK(), -1), m: m[0] };
  for (let i = 0; i < 7; i++) if ((m = new RegExp('(^|[\\s,])(per |di |al |ogni )?(' + GG[i] + ')(?![a-zà-ú])( prossim[ao])?(§)?', 'i').exec(s)))
    return { k: settDopo ? kPiu(lunediDi(oggiK()), 7 + (i + 6) % 7) : kPiu(oggiK(), (i - today().getDay() + 7) % 7 + (m[5] ? 7 : 0)), m: m[0], wd: i };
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
const ALIAS = [['golden', 'golden\\s*hours?|prima\\s+session[ei](?![a-zà-ú])(?!\\s+del\\s+pomeriggio)|prima\\s+g[- ]?work\\s+session\\w*|g[- ]?work\\s+session\\w*\\s+(?:1|uno)\\b'], ['s2', 'seconda\\s+(?:g[- ]?(?:work\\s+)?)?session\\w*(?:\\s+work)?|(?:g[- ]?work\\s+)?session\\w*\\s+(?:2|due)\\b|prima (?:sessione )?del pomeriggio'],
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
const pul = s => maiu(s.replace(/§/g, '').replace(PRE, '').replace(/[\s,;:.]+$/, '').replace(/\s+(e|poi|e poi|in|nel|nella|per)$/i, '').trim());
const gia = x => { const q = parole(x); return !!q.length && tstore.tasks.some(t => { const n = parole(t.nome); return n.length === q.length && n.every(y => q.includes(y)); }); };
function voci(s) {
  return s.split(/\s*[,;\n]\s*|\.\s+|\s+e poi\s+|\s+poi\s+|\s+e\s+(?=\d|[a-zà-ú]+(?:are|ere|ire|arci|armi)\b|(?:la|il|le|i|un|una)\s)/i)
    .reduce((a, x, i, l) => a.concat((i === l.length - 1 && l.length > 1) || x.split(/\s+e\s+/).some(gia) ? x.split(/\s+e\s+/) : [x]), []).map(pul).filter(x => x.length > 1);
}
const nomeP = (k, id) => { const t = puntoDi(k, id); return t ? nomeTappa(t) : ''; };
const dettoP = (k, v) => v === 'w' ? 'per la settimana' : v === 'n' ? 'per ' + vale.n + ' settimane' : quandoP(k);
const quandoP = k => k === oggiK() ? 'oggi' : k === kPiu(oggiK(), 1) ? 'domani' : lungo(k);
const ko = t => ({ ko: true, txt: t });
/* il giorno come lo capisce giornoIn: serve a rimettere nel campo una frase che vale ancora lo stesso giorno */
const giornoF = k => { const n = giorniTra(oggiK(), k), g = lungo(k).split(' ')[0]; return n === 0 ? 'oggi' : n === 1 ? 'domani' : n === -1 ? 'ieri' : n > 1 && n < 7 ? g : lungo(k); };
const fraseTask = (nome, k, rank, cl, ore) => (k ? giornoF(k) + ' ' : '') + nome + (ore ? (ore.a ? ' dalle ' + oraDa(ore.da) + ' alle ' + oraDa(ore.a) : ' alle ' + oraDa(ore.da)) : '') + (rank ? ' importanza ' + rank : '') + (cl ? ' cliente ' + cl.nome : '');
/* la sessione di lavoro in cui cade quell'ora */
const sessAlle = (k, o) => { const l = routineFor(k); return l.find((y, j) => lavoro(y) && y.da <= o.da && o.da < fineTappa(l, j) && (!o.a || o.a <= fineTappa(l, j))); };
/* la stessa task nella stessa sessione dello stesso giorno non si mette due volte. Lo stesso nome per due clienti diversi sono due task */
let doppie = [];
function giaC(nome, k, t, cl) {
  const x = k && t && tstore.tasks.find(y => !y.evento && y.giorno === k && gwsDi(y.gws).includes(t.gws) && norma(y.nome) === norma(nome) && !(cl && y.cliente && y.cliente !== cl)); if (!x) return null;
  doppie.push(x.nome + ': c\'è già in ' + nomeTappa(t) + (k === oggiK() ? '' : ', ' + quandoP(k))); return x;
}

/* una task: quello che non e' detto non si inventa. Se manca il punto, lo chiede. */
function azTask(nome, k, id, rank) {
  const m = /[,\s]*(?:con )?(?:importanza|priorit[aà]|rank)\s+([abc])\b/i.exec(nome);
  if (m) { rank = m[1].toUpperCase(); nome = nome.replace(m[0], ''); }
  /* «client work dalle 14 alle 15:30»: l'orario vale solo dentro una sessione */
  let ore = null, senzaS = ''; if (k && !id && canSchedule(k)) { const o = oreIn(nome), s = o && sessAlle(k, o); if (s) id = s.id; else if (o) senzaS = oraDa(o.da); }   /* detta solo l'ora: la sessione e' quella */
  const P0 = k && id && puntoDi(k, id);
  if (P0 && lavoro(P0) && (ore = oreIn(nome))) { const i = routineFor(k).indexOf(P0), f = fineTappa(routineFor(k), i); if (ore.da >= 720 && ore.da - 720 >= P0.da && ore.da >= f) { ore.da -= 720; if (ore.a > 720) ore.a -= 720; } nome = nome.replace(ore.m, ' ').replace(/\s+/g, ' ');
    if (ore.da < P0.da || ore.da >= f || (ore.a && ore.a > f)) return ko('«' + pul(nome) + '»: ' + oraT(ore) + ' è fuori da ' + nomeTappa(P0) + ' (' + orario(routineFor(k), i) + ')');
    const x = tstore.tasks.find(y => y.giorno === k && gwsDi(y.gws).indexOf(P0.gws) >= 0 && norma(y.nome) === norma(pul(nome))), o = ore.a > ore.da ? { da: ore.da, a: ore.a } : { da: ore.da };
    if (x) return { txt: 'Orario: ' + x.nome + ' · ' + oraT(o), fai: () => { PV.orari[x.id] = o; } }; ore = o; }
  const cl = /\bcliente\b/i.test(nome) && CLIENTI.filter(x => norma(nome).includes('cliente ' + norma(x.nome))).sort((x, y) => y.nome.length - x.nome.length)[0];
  if (cl) nome = nome.replace(new RegExp('[,\\s]*(?:per |del |di )?(?:il )?cliente\\s+' + cl.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  nome = pul(nome); if (!nome) return null;
  if (k && !cl && eReport(nome)) { const r = azReport(k, id, ore); if (r) return r; }
  const a = { txt: 'Task: ' + nome + (rank ? ' · importanza ' + rank : '') + (cl ? ' · ' + cl.nome : '') + (ore ? ' · ' + oraT(ore) : ''), sel: null };
  if (k && !canSchedule(k)) return fuori(nome, k);
  if (k && id && puntoDi(k, id) && lavoro(puntoDi(k, id))) a.txt += ' → ' + nomeP(k, id) + ', ' + quandoP(k);
  else if (k) { a.txt += ' → ' + quandoP(k) + (senzaS ? ': alle ' + senzaS + ' non c\'è una sessione' : '') + ', in quale punto?'; a.torna = fraseTask(nome, k, rank, cl); a.kk = k; a.scelte = routineFor(k).filter(lavoro).map(t => [nomeTappa(t), t.id]); }
  else a.txt += ' → nella pool, senza data';
  a.fai = () => { const p = k && puntoDi(k, a.scelte ? a.sel : id); if (giaC(nome, k, p, cl && cl.id)) return;
    const nid = newId(); if (ore) PV.orari[nid] = ore;
    tstore.tasks.push({ id: nid, nome: nome, desc: '', rank: rank || 'A', cliente: cl ? cl.id : null, giorno: p ? k : null, gws: p ? [p.gws] : null, creata: new Date().toISOString() }); };
  return a;
}
const conOre = s => s.replace(/\b(\d{1,2}) e mezz[ao]\b/gi, '$1:30').replace(/\b(\d{1,2}) e un quarto\b/gi, '$1:15')
  .replace(/(all[ea]\s+\d{1,2}(?:[:.]\d{2})?)\s+e\s+(?=[a-zà-ú])/gi, '$1, ').replace(/\s+e\s+(?=dall[ea]\s+\d)/gi, ', ');
function elencoTask(s, k0, id0) {
  s = conOre(s);
  s = s.replace(/\s*,\s*(?=(?:con |per il |del )?(?:importanza|priorit[aà]|rank|cliente)\b)/gi, ' ');
  const g = giornoIn(s), k = g ? g.k : k0; if (g) s = s.replace(g.m, ' ');
  { const nc = CLIENTI.map(x => x.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '-', U = '(?:(?:con |di )?(?:importanza|priorit[aà]|rank)\\s+[abc]|(?:per (?:il )?|del )?cliente\\s+(?:' + nc + '))', cd = new RegExp('[\\s,]+' + U + '(?:[\\s,]+' + U + ')?[\\s.]*$', 'i').exec(s), q = cd && puntiIn(s.slice(0, cd.index), k).pop(); if (q && q.i > 0 && !pul(s.slice(q.f, cd.index)) && pul(s.slice(0, q.i))) s = s.slice(0, q.i).replace(/[\s,]+$/, '') + ' ' + cd[0].replace(/^[\s,]+/, '') + ' ' + s.slice(q.i, cd.index); }
  const p = puntiIn(s, k).filter(x => { const t = puntoDi(k, x.id); return t && lavoro(t); }), out = [];
  const met = (t, id) => { for (const v of voci(t)) { const a = azTask(v, k, id); if (a) out.push(a); } };
  if (!p.length) met(s, id0);
  /* «nella golden hour X» oppure «X nella golden hour» */
  else if (pul(s.slice(0, p[0].i)) && !pul(s.slice(p[p.length - 1].f))) { let da = 0; for (const x of p) { met(s.slice(da, x.i), x.id); da = x.f; } }
  else { met(s.slice(0, p[0].i), id0); p.forEach((x, i) => met(s.slice(x.f, i + 1 < p.length ? p[i + 1].i : s.length), x.id)); }
  return out;
}

/* cambi alla checklist: solo quel giorno, quella settimana, per N settimane, o sempre (la Routine fissa) */
const PERSEMPRE = /\b(sempre|da ora in poi|d'ora in poi|da l[iì] a seguire|da qui in poi|tutti i giorni|ogni giorno|ogni|(?:nella |alla )?(?:routine )?fiss[ao]|nella base)\b/i;
const NUMS = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8 }, TEMPO = /\b(?:solo )?(?:per )?(?:tutta )?questa settimana\b|\bper (?:le prossime )?(\d{1,2}|due|tre|quattro|cinque|sei|sette|otto) settimane\b/i;
let inBase = false;                      /* si scrive dall'editor della Routine fissa: li' un cambio vale sempre, se non dice altro */
const CONGG = new RegExp('(?:^|[^a-zà-ú])(?:' + GG.join('|') + ')(?![a-zà-ú])', 'i');
let soloSett = false, baseNo = false;      /* baseNo: scritto fuori dall'editor: la Routine fissa non si tocca mai */
function azCambio(txt, k, detto, frase, fn, vv) {
  const a = { txt: txt, sel: null }, m = TEMPO.exec(frase); let n = 0; const sc = modL && !pagina && modL.k === k && !(detto && giornoIn(frase)) ? quale(k) : '', uno = lungo(k).split(' ')[0], blocca = baseNo && !inBase; n = m && m[1] ? Math.max(2, Math.min(26, NUMS[m[1].toLowerCase()] || +m[1])) : sc === 'n' ? vale.n : 0;
  let v = vv || (m ? (n ? 'n' : 'w') : PERSEMPRE.test(frase) ? (/\b(?:tutti i giorni|ogni giorno)\b/i.test(frase) ? 't' : CONGG.test(frase) ? 'o' : 's') : inBase ? (/\b(?:oggi|domani|dopodomani)\b/i.test(frase) ? 'g' : CONGG.test(frase) ? 'o' : 's') : sc || (detto || blocca ? 'g' : ''));   /* se non dice per quanto vale quel giorno solo, senza chiedere: la base non si tocca. Con la matita aperta vale quello scelto in alto */
  /* «sempre» e «tutti i giorni» valgono questa settimana, «ogni martedì» quattro settimane: la base resta com'e' (Simone, 27 dicembre 2026) */
  if (blocca && BASE(v)) { n = v === 'o' ? 4 : 0; v = v === 'o' ? 'n' : 'w'; }
  if (v) a.txt += ' · ' + ({ g: 'solo ' + quandoP(k), n: 'per ' + n + ' settimane', w: 'questa settimana', s: 'sempre', t: 'tutti i giorni', o: 'ogni ' + uno })[v];
  else a.scelte = [['Solo ' + quandoP(k), 'g'], ['Questa settimana', 'w']].concat([2, 3, 4].map(q => [q + ' ' + piuGiorni(k), 'n' + q]), blocca ? [] : [['Ogni ' + uno, 'o'], ['Sempre', 's']]);
  a.fai = () => { const x = v || a.sel, era = vale.n; if (x[0] === 'n') vale.n = n || +x.slice(1); try { fn(x[0]); } finally { vale.n = era; } prCache = {}; };
  return a;
}
const diData = k => PV.date[k] = PV.date[k] || {};
function togliPunto(k, id, v) {
  if (BASE(v)) return togliBase(k, id, v);
  for (const g of conPunto(k, id, v)) { const d = diData(g); if ((d.agg || []).some(x => x.id === id)) d.agg = d.agg.filter(x => x.id !== id); else (d.via = d.via || []).push(id); }
}
/* da qui passa ogni cambio di un punto in un giorno: se e' l'orario di un impegno, il resto della giornata si rimette a posto */
function cambiaUno(k, id, c) {
  if (k >= oggiK() && ('da' in c || 'a' in c) && impegnoUnico(k, id)) { const x = PV.date[k].agg.find(y => y.id === id); if (('da' in c && c.da !== x.da) || ('a' in c && c.a !== x.a)) return spostaImpegno(k, id, c); }
  scriviUno(k, id, c);
}
function scriviUno(k, id, c) {
  const d = diData(k), a = (d.agg || []).find(x => x.id === id); if (a) Object.assign(a, c); else { d.cam = d.cam || {}; d.cam[id] = Object.assign(d.cam[id] || {}, c); }
}
/* le righe cambiate in un giorno si riportano sugli altri senza perdere quelle che ha solo quel giorno */
function cambiaPunto(k, id, c, v) {
  if (BASE(v)) return cambiaBase(k, id, c, v);
  const era = c.nota != null ? righeP(k, id) : null, ora = era && c.nota.split('\n').filter(Boolean), via = era && era.filter(r => !ora.includes(r)), nuove = era && ora.filter(r => !era.includes(r));
  for (const d of conPunto(k, id, v)) {
    if (!era || d === k) { cambiaUno(d, id, c); continue; }
    const r = righeP(d, id); let i = 0; const q = r.map(x => via.includes(x) ? nuove[i++] : x).filter(x => x != null); cambiaUno(d, id, Object.assign({}, c, { nota: q.concat(nuove.slice(i).filter(x => !q.includes(x))).join('\n') }));
  }
}
/* ---- «sempre»: il cambio va nella Routine fissa. 's' dove il punto era uguale a quello di quel giorno, 't' tutti i giorni,
   'o' ogni quel giorno della settimana. Vale anche per la seconda versione; un cambio a mano di oggi o dei giorni dopo lascia
   il posto alla base ---- */
const BASE = v => v === 's' || v === 'o' || v === 't', righeB = x => (x.nota || '').split('\n').filter(Boolean);
const tuttiB = () => settimanaDaScrivere().sess.concat(PV.gioWC), dopoOggi = (id, gg, fn) => { for (const d in PV.date) if (d >= oggiK() && gg.has(wdDi(d))) fn(PV.date[d], d); };
function fineBase() { const w = settimanaDaScrivere(); tstore.routine.week = validWeek(w) || w; settimanaCambiata(); prCache = {}; }
function nuovoBase(k, o, v, id) {
  id = id || newId(); const gg = v === 'o' ? [wdDi(k)] : [0, 1, 2, 3, 4, 5, 6], a = o.a > o.da ? o.a : o.da; PV.dal[id] = PV.dal[id] || oggiK();
  const nu = d => ({ id: newId(), tid: id, day: d, da: o.da, a: a, t: o.t, cat: '', nota: o.nota || '', linea: a === o.da, group: gg.length > 1 ? 'g-' + id : '', g: null });
  for (const d of gg) { settimanaDaScrivere().sess.push(nu(d)); if (PV.ver[d]) PV.gioWC.push(nu(d)); } fineBase();
}
function cambiaBase(k, id, c, v) {
  const l0 = routineFor(k), i = l0.findIndex(x => x.id === id), t = l0[i], wd = wdDi(k); if (!t) return;
  const du = t.linea ? 0 : fineTappa(l0, i) - t.da, era = c.nota != null ? righeP(k, id) : null, ora = era && c.nota.split('\n').filter(Boolean), via = era && era.filter(r => !ora.includes(r)), nuove = era && ora.filter(r => !era.includes(r));
  const l = tuttiB().filter(x => idS(x) === id && (v !== 'o' || x.day === wd));
  if (!l.length) {                       /* un punto che stava solo in quel giorno entra nella base */
    const g = (diData(k).agg || []).find(x => x.id === id); if (!g) return; const o = Object.assign({}, g, c);
    for (const d in PV.date) if (d >= oggiK() && PV.date[d].agg) PV.date[d].agg = PV.date[d].agg.filter(x => x.id !== id); return nuovoBase(k, o, v, id);
  }
  const io = l.find(x => x.day === wd && PV.gioWC.includes(x) === haWC(k)) || l.find(x => x.day === wd) || l[0], da0 = io.da, a0 = io.a, tempo = c.da != null || c.a != null, sua = c.da != null && du > 0 && c.a - c.da === du, toccati = new Set();
  for (const x of l) {
    if (tempo && (v !== 's' || (x.da === da0 && (c.da != null || x.a === a0)))) {
      const d = x.a - x.da; toccati.add(x.day);
      if (c.da != null) { x.da = c.da; if (c.linea || !(c.a > c.da)) { x.linea = true; x.a = c.da; } else { x.a = sua && !x.linea ? Math.min(1439, c.da + d) : c.a; x.linea = false; } } else if (c.a > x.da) { x.a = c.a; x.linea = false; }
    }
    if (c.t) { x.t = c.t; toccati.add(x.day); }
    if (era) { let n = 0; const r = righeB(x).map(q => (via.includes(q) ? nuove[n++] : q)).filter(q => q != null); x.nota = r.concat(nuove.slice(n).filter(q => !r.includes(q))).join('\n'); toccati.add(x.day); }
  }
  dopoOggi(id, toccati, d => { const y = d.cam && d.cam[id]; if (!y) return; for (const n of ['t', 'nota']) if (c[n] != null) delete y[n]; if (tempo) for (const n of ['da', 'a', 'linea']) delete y[n]; if (!Object.keys(y).length) delete d.cam[id]; });
  fineBase();
}
function togliBase(k, id, v) {
  const wd = wdDi(k), via = x => !(idS(x) === id && (v !== 'o' || x.day === wd)), w = settimanaDaScrivere(); w.sess = w.sess.filter(via); PV.gioWC = PV.gioWC.filter(via);
  dopoOggi(id, new Set(v === 'o' ? [wd] : [0, 1, 2, 3, 4, 5, 6]), d => { if (d.cam) delete d.cam[id]; if (d.agg) d.agg = d.agg.filter(x => x.id !== id); }); fineBase();
}
/* la nota scritta nella routine, senza la riga del report che si aggiunge da sola */
const righeP = (k, id) => (puntoDi(k, id).nota || '').split('\n').filter(x => x && !(x === REPORT && repRiga(k)));

const SOLO_GG = new RegExp('^(?:(?:e|il|la|di|per|ogni|sempre|da ora in poi|d\'ora in poi|tutti i giorni|questa settimana|,|' + GG.join('|') + ')§?\\s*)+$', 'i');
/* «…, cena alle 21», «… e niente workout», «… e incontro con Mario alle 15»: parlano d'altro, sono un pezzo a parte */
const PUNTOORA = '(?:(?:la|il)\\s+)?(?:' + ALIAS.map(a => a[1]).join('|') + ')\\s+(?:dall|all)[ea]\\s+\\d', EVORA = '(?:un\\s+)?(?:incontro|appuntamento|call|riunione)(?![a-zà-ú])[^,;.\\n]*?\\sall[ea]\\s+\\d', NIENTE = '(?:niente|senza)\\s';
const ALTRO = new RegExp('(?:\\s*,\\s*(?:e\\s+)?|\\s+e\\s+)(?=' + PUNTOORA + '|' + EVORA + '|' + NIENTE + ')', 'gi');
function spezza(s) {
  s = s.replace(ALTRO, '\n');
  /* «nella golden hour metti X»: il punto e il verbo restano insieme */
  s = s.replace(new RegExp('(' + RIP.source + ')\\s+(?:metti(?:ci)?|aggiungi|inserisci)\\s+', 'ig'), '$1: ');
  return s.split(/[;\n]+|\.\s+|(?<!\b(?:la|una|le))[,\s]+(?:e\s+)?(?:poi\s+)?(?=(?:aggiungi|inserisci|metti|togli|elimina|cancella|sposta|cambia|modifica|sostituisci|segna(?:mi)?|rimuovi|salta|rinomina|spunta|rimetti|riporta)\s)/i).map(x => x.trim().replace(/[.,]$/, '')).filter(x => x && !/^(e|poi|ok|guarda)$/i.test(x))
    /* «lunedì e giovedì» da solo va col pezzo dopo */
    .reduce((a, x) => { if (a.length && (SOLO_GG.test(a[a.length - 1]) || /^(?:nell[ao]|per l[ao])\s+preparazione\b/i.test(a[a.length - 1]))) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
}
const VERBO = /^(?:e\s+|poi\s+|ok\s+|guarda\s+|allora\s+)*/i;
const NG = '((?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabat[oi]|domenic(?:a|he))(?![a-zà-ú])§?)';
const piani = s => s.replace(new RegExp('\\bper\\s+(?:i\\s+|le\\s+)?(?:prossim[ie]\\s+)?(\\d{1,2}|due|tre|quattro|cinque|sei|sette|otto)\\s+' + NG, 'gi'), '$2 per $1 settimane').replace(new RegExp('\\b(?:tutt[ie]\\s+)?(?:i|le)\\s+' + NG, 'gi'), 'ogni $1').replace(/(ogni\s+)?\bsabati\b/gi, 'ogni sabato').replace(/(ogni\s+)?\bdomeniche\b/gi, 'ogni domenica');
/* «lunedì e giovedì sposta il workout alle 13»: un cambio per ogni giorno detto */
const PIUGG = new RegExp('((?:(?:il|di|al|ogni|per|la)\\s+)*)' + NG + '(?:\\s*(?:,|e)\\s*(?:(?:il|di|al|ogni|la)\\s+)?' + NG + ')+', 'i');
const RESTO = /(?<![a-zà-ú])(?:l[aeo]|il|i|gli|l'|è|e'|va|a|da|e|si\s+fa|facci(?:o|amo)|fai|fammi|comincia|inizia|parte|metti(?:l[ao]|mi)?|sposta(?:l[ao])?|anticipa|posticipa|solo|per|poi|ora|invece|voglio|sarà)(?![a-zà-ú])/gi;
/* una cosa da fare: comincia con un verbo all'infinito */
const COSA = /^(?:devo |dobbiamo |bisogna |ricordami di |ricordarmi di |ricordati di )?[a-zà-ú]{2,}(?:[aei]re|[aei]r(?:si|mi|lo|la|li|le|gli|ci)|rre)(?![a-zà-ú?])/i, RICORDA = /^(?:bisogna|ricordami di|ricordarmi di|ricordati di)\s+/i;
function capisci(frase, ctx) { const era = inBase; inBase = !!ctx.base; try { return capisci_(piani(frase), ctx); } finally { inBase = era; } }
/* il primo giorno, da oggi, in cui c'e' quel punto */
const dovE = id => [0, 1, 2, 3, 4, 5, 6].map(n => kPiu(oggiK(), n)).find(d => puntoDi(d, id));
const nonCe = (k, p) => { const d = dovE(p.id), n = maiu(p.m.replace(/^(?:(?:nell[ao]|nel|in|all[ao]|al|dall[ao]|dal|per|l[ao]|il|i)\s+|(?:nell|all|dall|l)'\s*)/i, '')); return ko(n + (d ? ': ' + quandoP(k) + ' non c\'è. C\'è ' + quandoP(d) : ': non c\'è nella tua routine')); };
function capisci_(frase, ctx) {
  const out = []; let kD = ctx.k || null, detto = !!ctx.k && ctx.tipo !== 'punto', tolti = [], parole_ = '';
  out.push = (...v) => { for (const a of v) if ((a.ko || a.scelte) && !a.torna) a.torna = parole_; return Array.prototype.push.apply(out, v); };   /* le parole di un dubbio, col loro giorno */
  const pezzi = spezza(frase); for (let q = 0; q < pezzi.length; q++) {
    let s = pezzi[q]; parole_ = s.replace(/§/g, ''); { const z = togliTask(ctx, s.replace(/§/g, ''), { certo: true, k: kD && detto && !giornoIn(s) ? kD : null }); if (z) { out.push(...z); continue; } } if (!ctx.solo) { const p = azApp(s, ctx); if (p) { out.push(...[].concat(p)); continue; } }
    { const p = !(/wing\s*ch[uo]n/i.test(s) && ctx.tipo !== 'workout') && azPiano(s, ctx); if (p) { out.push(p); continue; } }
    { const m = PIUGG.exec(s); if (m) { pezzi.splice(q + 1, 0, ...m[0].match(new RegExp(NG, 'gi')).map(d => s.replace(m[0], (m[1] || '') + d))); continue; } }
    const s0 = s, g = giornoIn(s); if (g) { kD = g.k; detto = true; s = s.replace(g.m, ' ').replace(/^[\s,]+/, '').trim(); } else if (kD && detto && kD !== ctx.k) parole_ = giornoF(kD) + ' ' + parole_;
    /* «sempre» e «questa settimana» valgono per il pezzo in cui sono detti; se quel pezzo non dice quando, per tutta la frase */
    const cosa = TEMPO.test(s0) || PERSEMPRE.test(s0) || g ? s0 : frase, c = s.replace(VERBO, '').replace(/^(?:sempre|da ora in poi|d'ora in poi|da qui in poi|tutti i giorni|ogni giorno|(?:per )?(?:tutta )?questa settimana|ogni)(?=[\s,])[\s,:]*/i, ''), ore = oreIn(c); let k = kD || oggiK(), P = puntiIn(c, k), m;
    if (!c) continue;
    if (/\breport\b/i.test(c) && !ctx.solo && !inBase) { const r = P.filter(p => puntoDi(k, p.id)).reduce((a, p) => a.replace(p.m, ' '), ore ? c.replace(ore.m, ' ') : c).replace(/\s+(?:(?:lo|li)\s+(?:faccio|mando|preparo)|a|al|per)\s*$/i, ' ').replace(/[\s,.:]+/g, ' ').trim(), a = eReport(r) || ((g || ore || P.length) && REPDI.test(r)) ? azReport(g || (detto && kD) ? k : null, (P.find(p => puntoDi(k, p.id)) || {}).id, ore) : null; if (a) { out.push(a); continue; } }
    /* la Routine fissa: se il punto oggi non c'e' si guarda il primo giorno che ce l'ha */
    if (!g && (inBase || PERSEMPRE.test(cosa))) { if (!P.length) { const j = [1, 2, 3, 4, 5, 6].map(n => kPiu(oggiK(), n)).find(d => puntiIn(c, d).length); if (j) { k = j; P = puntiIn(c, k); } } if (P.length && !P.some(p => puntoDi(k, p.id))) k = dovE(P[0].id) || k; }
    if (!P.length && (m = /(?:\b(?:il|al|nel)\s+|\bl')?\b(?:workout|allenamento)\b/i.exec(c)) && (ore || /^(?:togli|elimina|cancella|rimuovi|salta|sposta|anticipa|posticipa|niente|senza|non)\b/i.test(c)) && !(ctx.tipo === 'workout' && ctx.solo)) { const w = routineFor(k).filter(t => t.slot != null && t.id !== 'wc');
      if (w.length === 1) P = [{ id: w[0].id, i: m.index, f: m.index + m[0].length, m: m[0] }]; else if (w.length) { const a = { txt: 'Quale workout?', sel: null, scelte: w.map(t => [nomeTappa(t), t.id]) }, z = ALIAS.find(x => x[0] === w[0].id) && c; a.fai = () => { for (const y of capisci_(z.replace(m[0], a.sel === w[0].id ? 'il primo workout' : 'il secondo workout'), Object.assign({}, ctx, { k: k, tipo: 'centrale' }))) if (pronta(y)) y.fai(); }; out.push(a); continue; } }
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
    if (ctx.solo) { out.push(ko('Non ho trovato l\'esercizio o la scheda: «' + c + '»')); continue; }
    /* «domani alle 15 chiamare Mario»: prima l'ora, poi la cosa da fare */
    if (ore && !P.length && !/\?$/.test(s0)) {
      const v = conOre(c).split(/(?:,\s*(?:e\s+|poi\s+)*|\s+e\s+(?:poi\s+)?)(?=(?:all[ea]|dall[ea]|ore)\s+(?:ore\s+)?\d)/i).map(x => { const o = oreIn(x), r = o && x.trim().startsWith(o.m) ? x.replace(o.m, ' ').replace(/^[\s,:]+/, '').trim() : ''; return COSA.test(r) ? [r.replace(RICORDA, ''), o] : null; });
      if (v.every(Boolean)) { for (const [r, o] of v) { const a = detto ? azTask(r + ' ' + o.m.trim(), k, null) : ko('«' + maiu(r) + '» alle ' + oraDa(o.da) + ': che giorno?'); if (a) out.push(a); } continue; }
    }
    /* cambi al punto aperto (o nominato): ora, durata, nome, via */
    const qui = ctx.tipo === 'punto' && !P.length ? ctx.id : P.length === 1 && puntoDi(k, P[0].id) ? P[0].id : null;
    if (qui && puntoDi(k, qui)) {
      const l = routineFor(k), i = l.findIndex(x => x.id === qui), n = nomeP(k, qui), du = l[i].linea ? 0 : fineTappa(l, i) - l[i].da;
      /* «la cena alle 21», «golden hour dalle 8 alle 11» */
      if (P.length === 1 && ore && !/[a-zà-ú0-9]/i.test(c.replace(P[0].m, ' ').replace(ore.m, ' ').replace(TEMPO, ' ').replace(PERSEMPRE, ' ').replace(RESTO, ' '))) { out.push(azCambio(n + (ore.a ? ' ' + oraDa(ore.da) + '–' + oraDa(ore.a) : ' alle ' + oraDa(ore.da)), k, detto, cosa, f => cambiaPunto(k, qui, { da: ore.da, a: ore.a || ore.da + du }, f))); continue; }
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
      const T = oggettoTogli(s0) || { q: m[1], lv: true };
      /* «togli X dalla Golden Hour»: X, mai tutta la sessione */
      { const da = P.find(p => /^(?:dall?|nell?)/i.test(p.m) && puntoDi(k, p.id) && lavoro(puntoDi(k, p.id))); if (da && parole(m[1].replace(da.m, ' ')).length) { out.push(...(togliTask(ctx, s0, Object.assign({ k: detto && kD && !g ? kD : null }, T)) || [ko('Non trovo la task «' + pul(m[1].replace(da.m, ' ')) + '»')])); continue; } }
      const l = P.filter(p => puntoDi(k, p.id));
      if (l.length) { for (const p of l) { tolti.push(p.id); out.push(azCambio('Tolgo il punto ' + nomeP(k, p.id), k, detto, cosa, f => togliPunto(k, p.id, f))); } continue; }
      { const z = togliTask(ctx, s0, Object.assign({ k: detto && kD && !g ? kD : null }, T)); if (z && z.some(a => !a.ko || !/^Non trovo/.test(a.txt))) { out.push(...z); continue; } }
      out.push(P.length ? nonCe(k, P[0]) : ko('Non trovo cosa togliere: «' + m[1] + '»')); continue;
    }
    /* spostare: una task in un punto, o un punto a un'altra ora */
    if ((m = /^sposta\s+(.+)/i.exec(c))) {
      const dest = P.length ? P[P.length - 1] : null, t = trovaTask(dest && dest.i > 8 ? c.slice(6, dest.i) : m[1]);
      if (t && !(ore && dest)) {
        const kk = detto ? k : t.giorno || oggiK(), lk = routineFor(kk), suo = ore && !dest && lk.find((y, j) => lavoro(y) && y.da <= ore.da && ore.da < fineTappa(lk, j)), p = suo || (dest && puntoDi(kk, dest.id)), a = { txt: 'Sposto «' + t.nome + '» → ' + (p ? nomeTappa(p) + ', ' : '') + quandoP(kk) + (suo ? ' alle ' + oraDa(ore.da) : '') };
        if (!canSchedule(kk)) { out.push(fuori(t.nome, kk)); continue; }
        if (!p || !lavoro(p)) { a.kk = kk; a.txt += ', in quale punto?'; a.scelte = routineFor(kk).filter(lavoro).map(x => [nomeTappa(x), x.id]); }
        a.fai = () => { togliSpunte(t); const x = findTask(t.id); x.giorno = kk; x.gws = [puntoDi(kk, a.scelte ? a.sel : p.id).gws]; delete x.fatta; if (suo) PV.orari[x.id] = ore.a > ore.da ? { da: ore.da, a: ore.a } : { da: ore.da }; else if (kk !== t.giorno) delete PV.orari[x.id]; }; out.push(a); continue;
      }
      if (dest && ore && puntoDi(k, dest.id)) {
        const l = routineFor(k), i = l.findIndex(x => x.id === dest.id), du = l[i].linea ? 0 : fineTappa(l, i) - l[i].da;
        out.push(azCambio(nomeP(k, dest.id) + ' alle ' + oraDa(ore.da), k, detto, cosa, f => cambiaPunto(k, dest.id, { da: ore.da, a: ore.a || ore.da + du }, f))); continue;
      }
      out.push(dest && ore && !puntoDi(k, dest.id) ? nonCe(k, dest) : ko('Non trovo cosa spostare, o dove: «' + m[1] + '»')); continue;
    }
    /* cambiare un elemento o il nome di un punto */
    if ((m = /^(?:cambia|sostituisci|modifica|rinomina|chiama)\s+(.+?)\s+(?:con|in)\s+(.+)/i.exec(c))) {
      m[2] = m[2].replace(TEMPO, ' ').replace(PERSEMPRE, ' ').replace(/[\s,]+(?:solo|per)?\s*$/i, '');
      const dove = ctx.tipo === 'punto' ? [ctx.id] : routineFor(k).filter(t => !lavoro(t) && t.nota).map(t => t.id); let b = [0];
      for (const id of dove) for (const r of righeP(k, id)) { const v = simile(r, m[1]); if (v > b[0]) b = [v, id, r]; }
      if (b[0] >= .5) { const nu = pul(m[2]); out.push(azCambio(nomeP(k, b[1]) + ': «' + b[2] + '» diventa «' + nu + '»', k, detto, cosa, f => cambiaPunto(k, b[1], { nota: righeP(k, b[1]).map(x => x === b[2] ? nu : x).join('\n') }, f))); continue; }
      const tt = !(P.length && !parole(m[1].replace(P[0].m, ' ')).length) && trovaTask(m[1].replace(/^(?:la |il )?(?:nome (?:a|al|alla|di|della) )?(?:la )?task\s+/i, '')); if (tt) { const nu = pul(m[2]); out.push({ txt: '«' + tt.nome + '» diventa «' + nu + '»', fai: () => { const x = findTask(tt.id); if (x) x.nome = nu; } }); continue; }
      if (P.length && puntoDi(k, P[0].id)) { const nu = pul(m[2]); out.push(azCambio('«' + nomeP(k, P[0].id) + '» diventa «' + nu + '»', k, detto, cosa, f => cambiaPunto(k, P[0].id, { t: nu }, f))); continue; }
      out.push(ko('Non trovo «' + m[1] + '»')); continue;
    }
    /* aggiungere un elemento a una routine, o un punto nuovo */
    const rou = P.find(p => { const t = puntoDi(k, p.id); return t && !lavoro(t); }) || (ctx.tipo === 'punto' && !P.length ? { id: ctx.id, m: '' } : null);
    const nudo = x => pul(x.replace(TEMPO, ' ').replace(PERSEMPRE, ' ').replace(/\s+/g, ' ').replace(/^\s*(?:un[ao]?|nuov[oa])\s+/i, '')), nuovoP = (t, o, li, sì) => { if (o.da >= 720 && o.da < 1140 && /svegli|mattin|alba|colazion/i.test(c)) o = { da: o.da - 720, a: o.a ? (o.a >= 720 ? o.a - 720 : o.a) : 0 };
      return azCambio((li ? 'Nuova linea: ' : 'Nuovo punto: ') + t + ', ' + oraDa(o.da) + (!li && o.a > o.da ? '–' + oraDa(o.a) : ''), k, sì, cosa, f => nuovoPunto(k, t, o.da, li ? o.da : o.a > o.da ? o.a : o.da + 30, f)); };
    if ((m = /^(?:aggiungi|inserisci|metti|crea)\s+(?:un[ao]?\s+|il\s+|la\s+)?(?:nuov[oa]\s+)?(punto|linea)\s+(?:chiamat[oa]\s+|di nome\s+)?(.+)/i.exec(c))) {
      const li = /linea/i.test(m[1]), t = nudo(ore ? m[2].replace(ore.m, ' ') : m[2]); out.push(ore ? nuovoP(t, ore, li, detto) : ko((li ? 'La linea' : 'Il punto') + ' «' + t + '»: a che ora?')); continue;
    }
    /* «aggiungi una passeggiata dalle 15 alle 16»: dentro una sessione e' una task con l'orario; fuori, o nell'editor, un punto nuovo */
    if (ore && !P.length && !/\btask\b/i.test(c) && /^(?:aggiungi|inserisci|metti|crea|segna)/i.test(c)) {
      const v = voci(conOre(c)), l = routineFor(k); if (v.length && v.every(x => oreIn(x))) { for (const x of v) { const o = oreIn(x), i = ctx.base || ctx.ed ? -1 : l.findIndex((y, j) => lavoro(y) && y.da <= o.da && o.da < fineTappa(l, j) && (o.a || 0) <= fineTappa(l, j)); out.push(i >= 0 ? azTask(x, k, l[i].id) : nuovoP(nudo(x.replace(o.m, ' ')), o, false, detto || !ctx.base)); } continue; }
    }
    if (rou && (/^(aggiungi|inserisci|metti)/i.test(c) || (rou.i === 0 && c[rou.f] === ':'))) {
      const t = pul(c.replace(rou.m, ' ').replace(/^\s*(?::|aggiungi|inserisci|metti)\s*/i, '').replace(TEMPO, ' ').replace(PERSEMPRE, ' ')); out.push(azCambio('Aggiungo «' + t + '» a ' + nomeP(k, rou.id), k, detto, cosa, f => cambiaPunto(k, rou.id, { nota: righeP(k, rou.id).concat(t).join('\n') }, f))); continue;
    }
    if (/^(aggiungi|inserisci|metti|segna|crea)|\btask\b/i.test(c) || P.length) { const e = elencoTask(c, detto ? k : P.some(p => { const t = puntoDi(k, p.id); return t && lavoro(t); }) ? k : null); if (e.length) { out.push(...e); continue; } }
    /* una cosa da fare detta e basta: «chiamare Luca domani» */
    if (COSA.test(c) && !/\?$/.test(s0)) { const e = elencoTask(c.replace(RICORDA, ''), detto ? k : null); if (e.length) { out.push(...e); continue; } }
    out.push(ko('Non ho capito: «' + s + '»'));
  }
  return out;
}
/* ---- «togli X» detto a parole, ovunque: la stessa regola del rapporto (28 dicembre 2026) ----
   «Togli» la leva dalla sessione e non elimina mai; si elimina solo con «cancella», «elimina», «non serve più» o «togli dalla pool».
   Se sta in piu' posti vale quella di oggi, se no si sceglie. Con `certo` risponde solo se quella task c'e' davvero e la frase non parla
   d'altro (un punto, un cliente, una storia…): torna le azioni, o null */
const TOGLI_V = '(?:tog(?:li|lli|le|gli|i)|tolgi|tolgo|lev[ao]|rimuov[io])(?:mi)?', ELIMINA_V = '(?:canc?ell[ao]|elimm?in[ao])(?:mi)?', PRE_V = '^(?:(?:e|poi|ok|allora|guarda|senti|per\\s+favore|puoi|mi|ora|adesso|quindi|anche|no|anzi)[\\s,]+)*';
const ALTRO_T = /(?<![a-zà-ú])(?:red\s*-?\s*lines?|line[ae]\s+ross[ae]|weekly|(?:report|rapporto)\s+settimanale|spunta|storia|storie|cliente|clienti|pasto|dieta|scheda|schede|esercizi[oa]?|preparazione|workout|allenamento|titolo|importanza|priorit[aà]|orari[oa]|integrator[ei]|supplements?|colore|tema|med|appuntamento|impegno)(?![a-zà-ú])/i;
const oggettoTogli = s => { let m; const c = s.trim().replace(/[\s.!?]+$/, '').replace(/[\s,]+(?:per favore|grazie)$/i, '').replace(/^(?:mi\s+)?(?:puoi|potresti)\s+(?:mi\s+)?(?:(togliere|levare|rimuovere)|cancellare|eliminare)(?:mi)?\s+/i, (_, t) => (t ? 'togli ' : 'cancella ')).replace(/\s+dalla\s+(?:mia\s+)?giornata(?=\s+di\s|$)/i, ''), P = x => x.replace(/^\s*(?:pure\s+|anche\s+)?(?:(?:la|le|una|il|i|gli|lo|quella|questa)\s+)?task\s+(?:(?:chiamata|che\s+si\s+chiama|di|del|della)\s+)?/i, '');
  if (/(?<![a-zà-ú])non\s+(?:mi\s+|l[aoei]\s+)?(?:tog|tolg|lev|rimuov|cancell|elimin)/i.test(c)) return null;
  if ((m = new RegExp(PRE_V + '(?:(' + TOGLI_V + ')|' + ELIMINA_V + ')(?:\\s+via)?\\s+(.+)$', 'i').exec(c))) return { q: P(m[2]), lv: !!m[1], task: /(?<![a-zà-ú])task(?![a-zà-ú])/i.test(m[2]) };
  if ((m = /^(.+?)[\s,:]+(?:(tog(?:li|lli)l[aoei]|lev(?:a|o)l[aoei]|rimuovil[aoei])|cancellal[aoei]|eliminal[aoei])(?:\s+(.+))?$/i.exec(c))) return { q: P(m[1] + ' ' + (m[3] || '')), lv: !!m[2] };
  if ((m = /^(.+?)[\s,]+non\s+(?:mi\s+|ci\s+)?serv\w*\s+più(?:\s+(.+))?$/i.exec(c)) || (m = /^non\s+(?:mi\s+|ci\s+)?serv\w*\s+più\s+(.+)$/i.exec(c))) return { q: P(m[1]), lv: false };
  return null; };
/* i posti dove sta quella task da oggi in poi: { x, g } per sessione, prima quelli ancora da fare */
const postiT = l => { const v = l.filter(x => x.giorno && x.giorno >= oggiK()).flatMap(x => gwsDi(x.gws).map(g => ({ x: x, g: g, on: !!dayChecks(x.giorno)[chiaveTask(x, g)] }))), f = v.filter(p => !p.on); return (f.length ? f : v).sort((a, b) => (a.x.giorno < b.x.giorno ? -1 : a.x.giorno > b.x.giorno ? 1 : 0)); };
const daDove = p => doveB([{ k: p.x.giorno, g: p.g }]), restaT = p => gwsDi(p.x.gws).some(g => g !== p.g) || serieDi(p.x.id).some(q => q !== p.x && q.giorno && q.giorno >= oggiK());
const viaPosto = (id, g) => { const y = findTask(id); if (!y || !y.giorno) return; const l = routineFor(y.giorno), j = l.findIndex(t => t.gws === g); if (j >= 0) viaDaSess(id, l, j); else FAI.pool(id); };
const eliminaT = id => { const x = findTask(id); if (!x) return; if (serieDi(id).length < 2) segnaCanc(x); togliSpunte(x); tstore.tasks = tstore.tasks.filter(y => y !== x); delete PV.orari[id]; delete PV.ordine[id]; delete PV.serie[id]; };
/* quale posto: quello di oggi, o del giorno aperto; se restano piu' posti si sceglie */
function levaDa(l, ctx) {
  let v = postiT(l); const nome = l[0].nome; if (!v.length) return ko('«' + nome + '» è già nella pool. Per eliminarla: «cancella ' + nome + '»');
  if (v.length > 1 && ctx.k && ctx.id) { const t = puntoDi(ctx.k, ctx.id), q = t && v.filter(p => p.x.giorno === ctx.k && p.g === t.gws); if (q && q.length) v = q; } for (const k of [ctx.k, oggiK()]) if (v.length > 1 && k) { const q = v.filter(p => p.x.giorno === k); if (q.length) v = q; }
  if (v.length > 1) { const a = { txt: 'Da dove tolgo «' + nome + '»?', sel: null, scelte: v.map(p => [daDove(p), p.x.id + '|' + p.g]), torna: 'togli ' + nome }; a.fai = () => { const [id, g] = a.sel.split('|'); viaPosto(id, +g); }; return a; }
  const p = v[0]; return { txt: 'Tolgo «' + nome + '» da ' + daDove(p) + (restaT(p) ? '' : ' → pool'), fai: () => viaPosto(p.x.id, p.g) };
}
/* le task con quel nome, anche detto a meta' o con una lettera sbagliata */
function taskDette(l, q, certo) {
  const uguali_ = x => l.filter(y => norma(y.nome) === norma(x.nome)), una = x => { const v = uguali_(x), g = new Set(v.map(y => y.cliente || '')); return g.size > 1 && clNel(q) ? v.filter(y => y.cliente === clNel(q)) : v; }; if (!parole(q).length && !norma(q)) return [];
  const prova = z => { const a = l.find(x => norma(x.nome) === norma(z)); if (a) return una(a); const b = taskCome(l, z); if (b) return una(b); const c = l.filter(x => coperte(z, x.nome) === parole(z).length && parole(z).length); return c.length && new Set(c.map(x => norma(x.nome))).size === 1 ? una(c[0]) : []; };
  let r = prova(q); if (r.length) return r; { const corta = q.split(/\s+(?:che|perch[eé]|visto|tanto|cos[iì]|per\s+ora|per\s+oggi|adesso|ora)(?![a-zà-ú])/i)[0]; if (corta !== q) { r = taskDette(l, corta, true); if (r.length) return r; } } const w = [...new Set(l.flatMap(x => norma(x.nome).split(' ')))].filter(x => x.length > 3), z = norma(q).split(' ').map(x => (x.length < 4 || w.includes(x) ? x : w.find(y => dista1(x, y)) || x)).join(' ');
  if (z !== norma(q)) { r = prova(z); if (r.length) return r; } if (certo) return []; const b = l.map(x => [simile(x.nome, q), x]).sort((x, y) => y[0] - x[0])[0]; return b && b[0] >= .6 ? una(b[1]) : [];
}
function togliTask(ctx, s, o) {
  o = o || {}; if (ctx.base || ctx.solo || ['rapporto', 'storie'].includes(ctx.tipo)) return null; const O = o.q != null ? o : oggettoTogli(s); if (!O || !O.q.trim()) return null; const vive = tstore.tasks.filter(x => !x.evento && !fattaMenu(x) && (!x.giorno || x.giorno >= oggiK()));
  const det = dettato(O.q), pool = POOL_R.test(det), lv = O.lv && !pool, esatta = vive.some(x => norma(x.nome) === norma(O.q)), pul_ = det.replace(POOL_R, ' ').replace(DAQUI_R, ' ').trim(); if (/(?<![a-zà-ú])(?:in|nella|alla)\s+pool\s*$/i.test(det)) return null;
  /* «togli X e mettila domani»: si sposta */
  const mv = /^(.+?)[\s,]+(?:e\s+)?(?:poi\s+)?(?:ri)?(?:mett(?:i|er)|porta(?:r)?|sposta(?:r)?)l[aoei]\s+(.+)$/i.exec(pul_), sorg = mv ? mv[1] : pul_, qui = ctx.k && ctx.id ? { k: ctx.k, id: ctx.id } : { k: '', id: '' };
  const d = esatta && !mv ? { sp: { kk: [], ss: [] }, resto: O.q } : dettoDove(sorg, null), daSess = !esatta && (z => { SESS_R.lastIndex = 0; let m; while ((m = SESS_R.exec(z))) if (/^\s*(?:e\s+)?(?:d(?:all?[ao]?|a)|nell?[ao]?|in)(?![a-zà-ú])/i.test(m[0])) { SESS_R.lastIndex = 0; return true; } return false; })(' ' + sorg + ' '), resto = d.resto.replace(/^[\s,]*(?:task|di|del|della)\s+/i, '').replace(/(?<![a-zà-ú])d(?:a|al|alla|all')\s*$/i, '').trim();
  if (!parole(resto).length && !norma(resto)) return null; const k1 = d.sp.kk[0] || (d.sp.ss.length ? ctx.k || o.k || oggiK() : o.k || null), detto = !!(d.sp.kk.length || d.sp.ss.length || o.k), s1 = d.sp.ss[0], t1 = s1 && ['gold', 'easy', 'num', 'nome'].includes(s1.s) ? sessDetta(k1, s1) : null;
  if (certo_() && !esatta) return null;
  function certo_() { if (!o.certo) return false; if (!O.task && ALTRO_T.test(O.q)) return true; const w = parole(resto), g = k1 && k1 >= oggiK() ? k1 : oggiK(); return !O.task && !daSess && routineFor(g).some(t => !vuoleRap(t) && w.length && coperte(resto, nomeTappa(t)) === w.length); }
  const nomi = (l => (l.length > 1 && l.every(q => taskDette(vive, q, true).length) ? l : [resto]))(resto.split(/\s*,\s*(?:e\s+)?|\s+e\s+/i).filter(x => x.trim())), out = [];
  for (const q of nomi) {
    const dove = detto && lv ? vive.filter(x => x.giorno === k1 && (!s1 || (t1 && gwsDi(x.gws).includes(t1.gws)))) : pool ? vive.filter(x => !x.giorno) : detto ? vive.filter(x => x.giorno === k1 && (!t1 || gwsDi(x.gws).includes(t1.gws))) : vive; let l = taskDette(dove, q, o.certo);
    if (!l.length && pool) l = taskDette(vive, q, o.certo); if (!l.length && detto && !daSess && !d.sp.ss.length && o.k && !d.sp.kk.length) l = taskDette(vive, q, o.certo);
    if (!l.length) { const altrove = detto && taskDette(vive, q, true); if (altrove && altrove.length) { out.push(ko('«' + altrove[0].nome + '» non è ' + (s1 ? 'in ' + (t1 ? doveB([{ k: k1, g: t1.gws }]) : 'quella sessione') : quandoP(k1)))); continue; } if (o.certo) return null; if (daSess && t1) { const r = righeP(k1, t1.id).find(x => simile(x, q) >= .5); if (r) return null; } out.push(ko('Non trovo la task «' + q + '»')); continue; }
    if (mv) { const w = risolvi(dettoDove(mv[2], null).sp, qui), v = postiT(l), p = v.find(y => y.x.giorno === (ctx.k || oggiK())) || v[0], y = p ? p.x : l[0]; if (w.no || !w.dove.length && !w.pool) { out.push(ko('«' + y.nome + '»: ' + (w.no || 'dove la metto?'))); continue; } out.push({ txt: '«' + y.nome + '» → ' + doveB(w.dove), fai: () => { const z = findTask(y.id); if (!z) return; const g = p ? gwsDi(z.gws).filter(n => n !== p.g) : []; if (g.length) { setCheck(z.giorno, chiaveTask(z, p.g), false); z.gws = g; mettiDove(z, w.dove, true); } else mettiDove(z, w.dove, false); } }); continue; }
    if (lv) { if (t1 && detto) { const p = postiT(l).find(y => y.x.giorno === k1 && y.g === t1.gws) || { x: l[0], g: t1.gws }; out.push({ txt: 'Tolgo «' + p.x.nome + '» da ' + daDove(p) + (restaT(p) ? '' : ' → pool'), fai: () => viaPosto(p.x.id, p.g) }); } else out.push(levaDa(l, detto ? { k: k1 } : ctx)); continue; }
    /* eliminata: una sola; quella di oggi, o si sceglie fra due diverse con lo stesso nome */
    const v = postiT(l), oggi_ = v.filter(p => p.x.giorno === (ctx.k || oggiK())), c = pool ? l.filter(x => !x.giorno) : oggi_.length ? [...new Set(oggi_.map(p => p.x))] : l, u = (c.length ? c : l).slice().sort((a, b) => ((a.giorno || '9') < (b.giorno || '9') ? -1 : 1)).filter((x, i, w) => w.findIndex(y => (PV.serie[y.id] || y.id) === (PV.serie[x.id] || x.id)) === i);
    if (u.length > 1) { const a = { txt: 'Quale «' + u[0].nome + '» elimino?', sel: null, scelte: u.map(x => [[x.giorno ? daDove({ x: x, g: gwsDi(x.gws)[0] }) : 'pool', (CLIENTI.find(y => y.id === x.cliente) || {}).nome].filter(Boolean).join(' · '), x.id]), torna: s }; a.fai = () => eliminaT(a.sel); out.push(a); } else out.push({ txt: 'Elimino la task: ' + u[0].nome, fai: () => eliminaT(u[0].id) });
  }
  return out.length ? out : null;
}
/* tutta la frase e' un «togli» che si capisce da sola: non serve Claude */
const soloTogli = (ctx, t) => { if (!ctx || /\n/.test(t.trim()) || t.length > 200 || restaQui(ctx)) return null; const v = spezza(t); if (!v.length || !v.every(s => oggettoTogli(s))) return null; const r = v.map(s => togliTask(ctx, s, { certo: true })); return r.every(Boolean) ? r.flat() : null; };
/* Claude vuole togliere tutta una sessione, ma la frase dice «dalla…» e nomina una task che ci sta dentro: si toglie quella */
function daSessione(k, id, frase) {
  const t = puntoDi(k, id); if (!t || !lavoro(t) || !/(?<![a-zà-ú])d(?:all?[ao]?|a)\s+/i.test(frase)) return []; const l = tstore.tasks.filter(x => !x.evento && x.giorno === k && gwsDi(x.gws).includes(t.gws) && simile(x.nome, dettato(frase)) >= .6);
  return l.map(x => { const e = dettoPer(x.nome, frase) === 'e', p = { x: x, g: t.gws }; return e ? { txt: 'Elimino la task: ' + x.nome, fai: () => eliminaT(x.id) } : { txt: 'Tolgo «' + x.nome + '» da ' + daDove(p) + (restaT(p) ? '' : ' → pool'), fai: () => viaPosto(x.id, t.gws) }; });
}
/* cosa ha chiesto per quella task: 't' toglierla, 'e' eliminarla, 'n' non toccarla, '' non si capisce. Serve a ricontrollare Claude */
function dettoPer(nome, frase) {
  let st = '', r = '', nominata = false; const tutti = new Set(); for (const p of dettato(frase || '').split(/[.;,\n]+|\s+e\s+|\s+ma\s+|\s+poi\s+/i)) { if (!p.trim()) continue; const to = /(?<![a-zà-ú])(?:tog(?:li|lli|gli|i)|tolg|tolt|lev[aoi]|rimuov)/i.test(p); if (NONTOGLI_R.test(p)) st = 'n'; else if (POOL_R.test(p) || (ELIMINA_R.test(p) && !to)) st = 'e'; else if (to) st = 't'; if (st) tutti.add(st); if (coperte(nome, p)) { nominata = true; r = st; } else if (nominata && /l[aoei](?![a-zà-ú])/i.test(p) && !/\s\S+\s\S+\s\S+/.test(p.trim())) r = st; }
  return r || (tutti.size === 1 ? [...tutti][0] : '');
}
function trovaTask(q) { let b = [0]; for (const x of tstore.tasks) if (!x.evento) { const v = simile(x.nome, q); if (v > b[0] || (v && v === b[0] && x.giorno && b[1].giorno > x.giorno)) b = [v, x]; } return b[0] >= .6 ? b[1] : null; }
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
const soglia = (tot, rou) => tot === 3 ? 2 / 3 : rou ? (tot === 2 ? .5 : .6) : QUOTA;      /* eccezione: 2 su 3 va bene uguale; nelle due routine e nelle sessioni dal 60% in su, e 1 su 2 (Simone, 29 dicembre 2026) */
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
      if (!a.on && !a.via) return; if (a.on && puoEd(k)) return fattaQui(k, t, x.nome, x);
      mancate[k] = (mancate[k] || []).filter(y => y !== x); const q = tstore.tasks.find(y => !y.evento && !y.giorno && y.nome === x.nome);
      if (a.on) (archivio[k] = archivio[k] || []).push(Object.assign({ nome: x.nome, rank: x.rank, gws: [t.gws] }, q ? { id: q.id } : {}, q && q.cliente ? { cliente: q.cliente } : {}));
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
/* «follow up no», «il resto no», «no outreach»: il no vale solo per quella cosa. Torna i pezzi in ordine: una stringa si legge come prima,
   { neg } e' una cosa non fatta, { si } una fatta. dubbio = c'e' un no che non si capisce a cosa si riferisce */
const FATTA = new RegExp('(?<![a-zà-ú])(?:ho|abbiamo|' + FATTO + ')(?![a-zà-ú])', 'i'), RESTO_NO = /^(?:e\s+)?(?:(?:tutt[oaie]\s+)?(?:il resto|gli altri|le altre|l'altr[oa])|tutt[oaie]|niente|nulla|altro)$/i;
function conNo(s) {
  const pezzi = []; let dubbio = /\bnon\s+(?:proprio\s+)?tutt[oaie](?![a-zà-ú])/i.test(s); const met = x => { if (typeof x === 'string' && typeof pezzi[pezzi.length - 1] === 'string') pezzi[pezzi.length - 1] += x; else pezzi.push(x); };
  for (const c of s.split(/([.,;\n]|\bma\b|\bper[oò]\b|\binvece\b)/i)) {
    let m, r; if (!c) continue;
    if ((m = /^\s*(?:e\s+)?no\s+(?!show\b)(\S.*)$/i.exec(c)) && !FATTA.test(m[1]) && !/^(?:non|nient|nulla)/i.test(m[1])) { met({ neg: m[1] }); continue; }
    if ((m = /^(.*\S)\s+s[iì]\s*$/i.exec(c)) && !/\b(?:di|che|se|e)$/i.test(m[1])) { met({ si: m[1] }); continue; }
    if ((m = /^\s*(\S.*?)\s+no(?:\s+(?:perch[eéè]|per|causa|purtroppo)(?![a-zà-ú]).*)?\s*$/i.exec(c)) && !/\b(?:di|che|se|credo|penso)$/i.test(m[1])) {
      const y = m[1];
      if (!FATTA.test(y)) met({ neg: y });
      else if ((r = /^(.*?\S)\s+((?:e\s+)?(?:tutt[oaie]\s+)?(?:il resto|gli altri|le altre))$/i.exec(y)) || ((r = /^(.*\S)\s+e\s+(\S.*)$/i.exec(y)) && !FATTA.test(r[2]))) { met(' ' + r[1]); met({ neg: r[2] }); }
      else if ((r = new RegExp('^(.+(?<![a-zà-ú])(?:' + FATTO + '))\\s+(.+)$', 'i').exec(y)) && !FATTA.test(r[2]) && r[1].split(/\s+/).some(w => !FATTA.test(w))) { met(' ' + r[1]); met({ neg: r[2] }); }
      else { dubbio = true; met({ neg: y }); }
      continue;
    }
    if (/\S\s+no(?![a-zà-ú])(?!\s+show)/i.test(c) && !/\b(?:di|che|se|credo|penso)\s+no\b/i.test(c)) dubbio = true;
    met(c);
  }
  return { pezzi: pezzi, dubbio: dubbio };
}
/* il workout: si scrivono le sensazioni e si spunta, a meno che non dica che e' saltato */
function azSensazioni(testo, k, t) {
  const W = "(?:\\s+(?:il\\s+|l')?(?:workout|allenamento|wing chun|palestra))?\\s*(?:[.,;]|$|perch|oggi|\\bma\\b)", no = new RegExp("(?:\\b(?:è|e')\\s+saltat[oa]\\b|\\b(?:saltat[oa]|annullat[oa]|non\\s+(?:l'ho|ho)\\s+(?:proprio\\s+)?fatto)" + W + "|\\bnon\\s+(?:mi\\s+sono\\s+allenat|sono\\s+andat)[oa]\\b|^\\W*(?:oggi\\s+)?(?:(?:il\\s+|l')?(?:workout|allenamento|wing chun|palestra)\\s+)?(?:oggi\\s+)?no\\W*$)", 'i').test(testo);
  const az = [{ txt: 'Salvo il resoconto di ' + visto(k, t), fai: () => { const r = PV.rapporti[k] = PV.rapporti[k] || {}; r[t.id] = [r[t.id], testo.trim()].filter(Boolean).join('\n'); } },
    { txt: no ? 'Non fatto' : 'Fatto', fai: () => setCheck(k, t.id, !no) }]; az.diretto = true; return az;
}
/* ---- il rapporto di una sessione (Golden Hour, G Work): una pagina piccola, le parole restano quelle dette ---- */
let rapSalva = false;
{ const _sc = setCheck; setCheck = (k, id, on) => { if (!rapSalva && !/[@:]/.test(id)) { const t = puntoDi(k, id); if (t && soloRap(t)) return; } _sc(k, id, on); }; }      /* la spunta di una sessione la mettono solo «Salva» e la quota */
const BOZZE_R = 'gwork-bozze-rapporto', dlgRap = (() => { const d = el('dialog', 'chiusura rapp'); d.id = 'rapporto'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); return d; })();
const bozzeR = () => { try { return JSON.parse(localStorage.getItem(BOZZE_R)) || {}; } catch (e) { return {}; } }, bozzaR = (q, v) => { const b = bozzeR(); if (v == null) delete b[q]; else b[q] = v; localStorage.setItem(BOZZE_R, JSON.stringify(b)); };
/* ---- il rapporto esegue quello che gli dico (Simone, 28 dicembre 2026) ----
   Qui si leggono le frasi senza Claude, e si ricontrolla quello che Claude risponde. Sei significati, gli stessi scritti a Claude in voce.js:
   1 fatta: si spunta; se qui non c'era entra gia' fatta (lavoroDetto). 2 prosegue: spuntata qui, la stessa task anche la'. 3 rimandata: tolta da qui senza spunta, la stessa task va la'.
   4 non fatta: resta com'e'. 5 tolta («togli»): via da questa sessione, come la ×, e se non
   sta altrove torna nella pool; si elimina solo se lo dice («cancella», «elimina», «non serve più», «togli dalla pool»). 6 nuova: si crea. Se la stessa task riceve due ordini vale l'ultimo.
   Un ordine e' { modo: 'continua' | 'sposta' | 'nuova' | 'leva' (tolta) | 'via' (eliminata) | 'cambia' (importanza, cliente) | 'altro' (la giornata), nome, c, id, sp }:
   sp = dove, com'e' detto; risolvi() dice la sessione vera */
const eGold = t => /golden/i.test(nomeTappa(t)), eEasy = t => /easiest/i.test(nomeTappa(t)), numS = t => +(/\d+/.exec(nomeTappa(t)) || [0])[0], adessoM = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const stessaP = (a, b) => a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) > 3 && Math.abs(a.length - b.length) < 3 && (a.startsWith(b) || b.startsWith(a))) || (/^scri/.test(a) && /^scri/.test(b));
const coperte = (a, b) => { const q = parole(b); return parole(a).filter(x => q.some(y => stessaP(x, y))).length; };
/* «scrittura video» e' «Scrivere video per le Meta ads»; «controllare il cambio dominio» non e' «Cambio dominio» */
const stessaT = (nome, q) => { const a = parole(nome).length, b = parole(q).length, n = coperte(q, nome), m = coperte(nome, q); return norma(nome) === norma(q) || (!!a && !!b && ((n === b && m / a >= .5) || (n / b >= .75 && m / a >= .75))); };
const taskCome = (l, q) => l.find(x => norma(x.nome) === norma(q)) || l.filter(x => stessaT(x.nome, q)).sort((x, y) => coperte(y.nome, q) / parole(y.nome).length - coperte(x.nome, q) / parole(x.nome).length)[0] || null;
/* quando finisce (e comincia) quello che dice dopo «dopo», in quel giorno: un punto, un impegno aggiunto, un appuntamento o un'ora.
   n = quante parole servono a dirlo, cosi' il resto della frase resta il nome della task */
function fineDi(k, txt) {
  const s = txt.trim(), o = /^(?:le|l'|alle|all')\s*(\d{1,2})(?:[:.](\d{2}))?(?!\d)/i.exec(s); if (o) { const m = minu(o[1], o[2], null, true); return { a: m, da: m, n: o[0].split(/\s+/).length }; }
  const w0 = s.split(/[,;:]/)[0].split(/\s+/).slice(0, 9), j0 = w0.findIndex((q, i) => i && /[a-z]{2}(?:are|ere|ire)$/i.test(q)), w = j0 > 0 ? w0.slice(0, j0) : w0, l = routineFor(k), v = l.map((t, i) => ({ nome: nomeTappa(t), da: t.da, a: t.linea ? t.da : fineTappa(l, i), imp: !!t.imp }));
  for (const e of childrenOf(k).flat()) if (!e.task && !e.mancata) { const [a, b] = String(e.txt || '').split('–'), da = minutesOf(a); if (da != null && !isNaN(da)) v.push({ nome: e.title, da: da, a: b ? minutesOf(b) : da + 30, imp: true }); }
  let best = null; for (let n = 1; n <= w.length; n++) { const q = w.slice(0, n).join(' '); for (const x of v) { const c = coperte(x.nome, q), r = c / (parole(x.nome).length || 1); if (c && (!best || c > best.c || (c === best.c && n === best.n && r > best.r))) best = { c: c, r: r, n: n, a: x.a, da: x.da, imp: x.imp }; } }
  return best;
}
/* «dopo il workout»: quello che viene dopo questa sessione, non quello della mattina gia' passato */
const WK_DETTO = /^(?:work\s?out|allenament[oi]|palestra|allenarmi|essermi\s+allenato|wing\s*chun)(?![a-zà-ú])/i;
function dopoWk(k, q, qui) {
  if (!WK_DETTO.test(q.trim()) || parole(q.replace(WK_DETTO, '')).length) return null;
  const l = routineFor(k), i = k === qui.k ? l.findIndex(t => t.id === qui.id) : -1, j = l.findIndex((t, n) => n > i && !lavoro(t) && !t.linea && (allena(t) || /work\s?out|allenament|palestra/i.test(nomeTappa(t)))); return j < 0 ? null : { a: fineTappa(l, j), da: l[j].da };
}
/* una sessione detta: { k, g } oppure { no } col perche'. La Golden Hour non e' una G Work. Senza giorno e' oggi; la prossima e la prima
   libera, se oggi non ce n'e' piu', sono nei giorni dopo */
function sessDest(q, qui) {
  const o = oggiK(), detta = ['gold', 'easy', 'id'].includes(q.s) || (q.s === 'num' && !(q.n === 1 && (q.dopo || q.prima)));
  const prova = k => {
    const l = routineFor(k), ora = k === o ? adessoM() : -1, V = l.map((t, i) => ({ t: t, da: t.da, f: fineTappa(l, i) })).filter(x => vuoleRap(x.t)), G = V.filter(x => !eGold(x.t)), mio = k === qui.k ? V.find(x => x.t.id === qui.id) : null, si = x => ({ k: k, g: x.t.gws });
    if (q.s === 'id') { const c = V.find(x => x.t.id === q.id); return !c ? { k: k, no: 'non c\'è' } : c.f <= ora ? { k: k, no: corteS(nomeTappa(c.t)) + ' già passata' } : si(c); }
    if (detta) {
      const c = q.s === 'gold' ? V.find(x => eGold(x.t)) : q.s === 'easy' ? V.find(x => eEasy(x.t)) : G.find(x => numS(x.t) === q.n) || (q.n === 1 ? G[0] : G.some(x => numS(x.t)) ? null : G[q.n - 1]), n = q.s === 'gold' ? 'Golden' : q.s === 'easy' ? 'Easiest' : q.n + '° GW';
      return !c ? { k: k, no: n + ' non c\'è' } : c.f <= ora ? { k: k, no: corteS(nomeTappa(c.t)) + ' già passata' } : si(c);
    }
    if (q.ore && !q.s) { const s = sessAlle(k, q.ore); if (s && vuoleRap(s)) return fineTappa(l, l.indexOf(s)) <= ora ? { k: k, no: corteS(nomeTappa(s)) + ' già passata' } : si({ t: s }); }
    const p = q.prima ? fineDi(k, q.prima) : null; let d = q.dopo ? dopoWk(k, q.dopo, qui) || fineDi(k, q.dopo) : null; const ok = x => x.f > ora && x !== mio && (!d || x.da >= d.a) && (!p || x.f <= p.da) && (!q.parte || (x.da >= q.parte[0] && x.da < q.parte[1])) && (q.s !== 'pros' || !mio || x.da >= mio.f);
    if (d && !G.some(ok)) d = fineDi(k, q.dopo) || d;      /* dopo quel workout non ce n'e' piu': come prima */
    const v = G.filter(ok), c = q.s === 'ult' ? v[v.length - 1] : v[0] || (q.parte && !q.s ? V.find(ok) : null), av = (q.dopo && !d && q.dopo) || (q.prima && !p && q.prima) || '';
    return c ? Object.assign(si(c), av ? { av: 'non trovo «' + av.split(/\s+/).slice(0, 3).join(' ') + '»' } : {}) : { k: k, no: 'nessuna GW ' + (d ? 'dopo' : p ? 'prima' : 'libera') };
  };
  if (q.k) return canSchedule(q.k) ? prova(q.k) : { k: q.k, no: q.k < o ? 'giorno passato' : 'troppo avanti' };
  if (detta) return prova(o); const gg = [0, 1, 2, 3, 4, 5, 6, 7].map(n => kPiu(o, n)).filter(canSchedule), con = q.dopo ? gg.find((k, n) => { const f = fineDi(k, q.dopo); return f && (!n || f.imp); }) : null; if (con) return prova(con);
  const r = prova(o); if (!r.no || q.parte) return r; for (const k of gg.slice(1)) { const x = prova(k); if (!x.no) return x; } return r;
}
/* sp = { kk: giorni, ss: sessioni, dopo, prima, parte, ore, pool } → { dove: [{ k, g }], no, av } */
function risolvi(sp, qui) {
  if (!sp || sp.pool) return { dove: [], pool: true }; const kk = sp.kk.length ? sp.kk : [null], ss = sp.ss.length ? sp.ss : [{ s: '' }], cp = kk.length === ss.length ? kk.map((k, i) => [k, ss[i]]) : kk.flatMap(k => ss.map(s => [k, s])), out = { dove: [], no: '', av: '' };
  for (const [k, s] of cp) { const r = sessDest({ k: k, s: s.s, n: s.n, id: s.id, dopo: sp.dopo, prima: sp.prima, parte: sp.parte, ore: sp.ore }, qui); if (r.no) { out.no = out.no || r.no; continue; } if (r.av) out.av = r.av; if (!out.dove.some(d => d.k === r.k && d.g === r.g)) out.dove.push({ k: r.k, g: r.g }); } return out;
}
const PROSS = () => ({ kk: [], ss: [{ s: 'pros' }], dopo: '', prima: '', parte: null, ore: null, pool: false, def: true });      /* senza dire dove: la prossima sessione */
const vuotoSp = sp => !sp.kk.length && !sp.ss.length && !sp.dopo && !sp.prima && !sp.parte && !sp.pool && !sp.ore;
/* gli errori di dettatura che contano: i giorni («Dpmani») e la G Work, che diventa sempre «gwork» */
const G_DET = ['domani', 'dopodomani', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'domenica'];
function dista1(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); }
function dettato(v) {
  v = v.replace(/[’`]/g, '\'').replace(/[a-zà-ú]{5,11}/gi, w => { const z = norma(w); if (/^(?:domini|domati|romani|domanda)$/.test(z)) return w; const g = G_DET.find(d => z !== norma(d) && dista1(z, norma(d))); return g || w; });
  v = v.replace(/(?<![a-zà-ú])(?:g|gi|ji|gì|jay)[\s.\-]{0,2}(?:wor[kdlc]?s?|uor[kc]s?|vorks?|w[ao]rk?s?|worck)(?=session|sess\b|[^a-zà-ú]|$)/gi, 'gwork ').replace(/((?:\d\s?[°ªº]?|prima|seconda|terza|quarta|prossima)\s+)works?(?=\s+(?:session|sess\b|di\b|e\b|disponibile|libera|dopo)|\s*(?:[.,;]|$))/gi, '$1gwork').replace(/(?<![a-zà-ú])works?\s+(?=sessio)/gi, 'gwork ').replace(/gwork[ ]{2,}/g, 'gwork ').replace(/gwork (?=[.,;:!?])/g, 'gwork');
  v = v.replace(new RegExp('(^|[.;\\n]\\s*)(' + UNGIORNO + ')\\s*:\\s*(?=[a-zà-ú]+(?:are|ere|ire)(?![a-zà-ú]))', 'gi'), '$1aggiungi $2 ');      /* «per domani: chiamare Marco, …» */
  v = v.replace(/(?<![a-zà-ú])g\s?w(?=\s*(?:[1-4](?![\d:.]*\d)|[^a-zà-ú\d\s]|$|\s[a-zà-ú]))/gi, 'gwork');
  const era = settDopo; settDopo = false; try { v = comeParla(v); } finally { settDopo = era; } return v;
}
const PZ = '(?:(?:all[aeo]?|nell[aeo]?|dell[aeo]?|dall[aeo]?|sull[aeo]|quell[ao]|per\\s+l[ao]|nel|al|la|il|le|in|a|di|per|e)\\s*\'?\\s*)*', ORDW = '[1-4]\\s?(?:[°ªº^]|[ao](?![a-zà-ú]))?|prim[ao]|second[ao]|terz[ao]|quart[ao]|ultim[ao]|prossim[ao]|successiv[ao]|due|tre|quattro', LIBW = '(?:disponibile|liber[ao]|utile|possibile)';
const SESS_R = new RegExp('(?<![a-zà-ú\\d:.])' + PZ + '(?<![a-zà-ú\\d:.])(?:(golden(?:\\s+(?:hours?|our|auer|ora|h))?(?:\\s+session\\w*)?)|((?:easiest|easyest|isiest|easy)(?:\\s+gwork)?(?:\\s+sess\\w*)?|quarta\\s+sess\\w*|(?:gwork|session\\w*)\\s+(?:pi[uù]\\s+)?facile)|(?:(' + ORDW + ')\\s+)?(?:(' + LIBW + ')\\s+)?(gwork(?:\\s+sess(?:ion\\w*)?)?|session\\w*(?:\\s+di\\s+lavoro)?)(?:\\s+(?:numero\\s+|n\\.?\\s*)?([1-4]|uno|due|tre|quattro)(?![\\d:.]*\\d|[a-zà-ú]|\\s+(?:ore|minuti|volte|giorni)))?(?:\\s+(' + LIBW + '|dopo|successiva|prossima)(?![a-zà-ú]))?)(?![a-zà-ú])', 'gi');
const ORDN = w => { w = (w || '').toLowerCase(); return /^\d/.test(w) ? +w[0] : /^(?:prim|uno)/.test(w) ? 1 : /^(?:second|due)/.test(w) ? 2 : /^(?:terz|tre)/.test(w) ? 3 : /^quat?tr|^quart/.test(w) ? 4 : 0; };
const RIEMPI = /^(?:che|torn\w+|rientr\w+|sono|avr[òo]|aver\w*|essere|ho|abbiamo|finit\w*|finisc\w*|finir\w*|fatt\w|fa(?:re|ccio)|il|lo|la|l'|i|gli|le(?!\s*\d)|di|da|dal|dall[aoe]?'?|del|dell[aoe]?'?|mio|mia|nostro|quello|quella)(?=[\s']|$)\s*/i;
/* «domani», «nella 2 G work», «dopo che torno da Pavia», «alle 15», «nella pool»: torna il dove e la frase senza quelle parole */
function dettoDove(s, kPrima) {
  const sp = { kk: [], ss: [], dopo: '', prima: '', parte: null, ore: null, pool: false }; let m; s = ' ' + s + ' '; const taglia = x => { s = s.replace(x, ' '); }, NP = '(?<![a-zà-ú])', era = settDopo;
  if ((m = new RegExp(NP + '(?:(?:nell|all|per\\s+l|l)[ao]\\s+|in\\s+)pool(?![a-zà-ú])|' + NP + 'senza\\s+(?:giorno|data)(?![a-zà-ú])', 'i').exec(s))) { sp.pool = true; taglia(m[0]); }
  if ((m = new RegExp(NP + '(?:pi[uù]\\s+tardi|in\\s+seguito|alla\\s+prossima(?:\\s+volta)?|la\\s+prossima\\s+volta|dopo)[\\s,]*$', 'i').exec(s)) && !/gwork\s+$|sess\w*\s+$/i.test(s.slice(0, m.index))) { sp.ss.push({ s: 'pros' }); taglia(m[0]); }
  try {
    if ((m = new RegExp(NP + '(?:(?:del)?la\\s+)?(?:settimana prossima|prossima settimana)(?![a-zà-ú])', 'i').exec(s))) { settDopo = true; taglia(m[0]); if (!giornoIn(s)) sp.kk.push(kPiu(lunediDi(oggiK()), 7)); }
    if ((m = new RegExp(NP + '(?:tra|fra)\\s+(\\d+|un|una|due|tre|quattro|cinque|sei|sette)\\s+(giorn[oi]|settiman[ae])(?![a-zà-ú])', 'i').exec(s))) { sp.kk.push(kPiu(oggiK(), (/^\d/.test(m[1]) ? +m[1] : NUM[m[1].toLowerCase()] || 1) * (/^s/i.test(m[2]) ? 7 : 1))); taglia(m[0]); }
    s = s.replace(new RegExp(NP + '(?:nell|all|d)[ao\']?\\s*(?:ella\\s+)?giornata\\s+(?=di\\s|d\'|domani|oggi)', 'gi'), ' ');
    for (let g, n = 0; n < 4 && (g = giornoIn(s)); n++) { if (!sp.kk.includes(g.k)) sp.kk.push(g.k); const i = s.indexOf(g.m); let a = s.slice(0, i), b = s.slice(i + g.m.length), q; if ((q = /^\s+\d{1,2}(?![\d:.]*\d|\s*[°ªº]?\s*(?:gwork|session))/.exec(b)) && g.wd != null) b = b.slice(q[0].length); if (/(?<![a-zà-ú])(?:e|per|di|a|da)\s*$/i.test(a)) a = a.replace(/(?<![a-zà-ú])(?:e|per|di|a|da)\s*$/i, ''); if ((q = /^\s*(?:(?:di|al|nel|la)\s+)?(mattin[ao]|pomeriggio|sera)(?![a-zà-ú])/i.exec(b))) { sp.parte = /^m/i.test(q[1]) ? [0, 780] : /^p/i.test(q[1]) ? [780, 1140] : [1140, 1440]; b = b.slice(q[0].length); } s = a + ' ' + b; }
  } finally { settDopo = era; }
  if (!sp.parte && (m = new RegExp(NP + '(?:nel|di|al|questo)\\s+(pomeriggio)(?![a-zà-ú])|' + NP + '(?:in|di)\\s+(serata|sera)(?![a-zà-ú])', 'i').exec(s))) { sp.parte = m[1] ? [780, 1140] : [1140, 1440]; taglia(m[0]); }
  const kD = sp.kk[0] || kPrima || null, gg = kD ? [kD] : [0, 1, 2, 3, 4, 5, 6, 7].map(n => kPiu(oggiK(), n));
  for (const [R, campo] of [[/(?<![a-zà-ú])(?:e\s+)?(?:subito\s+)?(dopo|appena|quando|una\s+volta)(?![a-zà-ú])\s*/gi, 'dopo'], [/(?<![a-zà-ú])(prima)\s+(?=d(?:i|el|ell[ao']|'))/gi, 'prima']]) {
    let x; while (!sp[campo] && (x = R.exec(s))) {
      let r = s.slice(x.index + x[0].length), n = 0, y; const r0 = r; while ((y = RIEMPI.exec(r))) { r = r.slice(y[0].length); n++; } if ((!n || !/^(?:che\s+)?(?:torn|rientr|sono|ho|finisc|finit)/i.test(r0)) && !/^(?:dopo|prima)$/i.test(x[1])) continue;
      SESS_R.lastIndex = 0; const z = SESS_R.exec(r); SESS_R.lastIndex = 0; let f = null, det = '';
      if (z && !z.index && !(z[5] && !z[3] && !z[6])) { const k = kD || oggiK(), d = z[1] ? { s: 'gold' } : z[2] ? { s: 'easy' } : { s: 'num', n: ORDN(z[3] || z[6]) }, l = routineFor(k).filter(vuoleRap), t = d.s === 'gold' ? l.find(eGold) : d.s === 'easy' ? l.find(eEasy) : l.filter(q => !eGold(q)).find((q, i) => numS(q) === d.n || (!i && d.n === 1)); if (t) { det = nomeTappa(t); f = { n: z[0].trim().split(/\s+/).length }; } }
      if (!f) { r = r.replace(/^\s+/, ''); for (const k of gg) if ((f = fineDi(k, r))) break; if (f) det = r.split(/\s+/).slice(0, f.n).join(' '); }
      if (!f && WK_DETTO.test(r)) { det = WK_DETTO.exec(r)[0]; f = { n: det.split(/\s+/).length }; }
      if (!f) { if (!/^che\s+(?:torn|rientr|sono|ho|finisc)/i.test(r0) && campo !== 'prima') continue; const w = r.split(/[,;:]/)[0].trim(); det = (/^\S+(?:\s+(?:di|del|dell[aoe]?'?|dal|a)\s+\S+)?/i.exec(w) || [''])[0]; if (!det) continue; f = { n: det.split(/\s+/).length }; }
      sp[campo] = det; r = r.replace(/^\s+/, ''); s = s.slice(0, x.index) + ' ' + r.replace(new RegExp('^(?:\\S+\\s*){' + f.n + '}'), ' '); break;
    }
  }
  s = s.replace(new RegExp(NP + '(' + ORDW + ')\\s+e\\s+(?:(?:all|nell)[ao]\\s+)?(?=(?:' + ORDW + ')\\s+(?:gwork|session))', 'gi'), '$1 gwork e ');
  s = s.replace(SESS_R, (t, gold, easy, ord, lib, nome, num, suf) => {
    if (!gold && !easy && !/^gwork/i.test(nome) && !ord && !lib && !num && !suf) return t; const o = (ord || '').toLowerCase(), n = ORDN(ord) || ORDN(num);
    sp.ss.push(gold ? { s: 'gold' } : easy ? { s: 'easy' } : /^ultim/.test(o) ? { s: 'ult' } : /^(?:prossim|successiv)/.test(o) || /^(?:dopo|succ|pross)/i.test(suf || '') ? { s: 'pros' } : lib || (suf && !(n > 1)) || !n ? { s: 'lib' } : { s: 'num', n: n }); return ' ';
  });
  if (!sp.ss.length && (m = new RegExp(NP + '(?:all|nell)a\\s+(' + ORDW + ')(?=\\s*(?:$|[,;:]))', 'i').exec(s))) { const n = ORDN(m[1]), o = /^(?:pross|succ)/i.test(m[1]); if (n || o) { sp.ss.push(o ? { s: 'pros' } : { s: 'num', n: n }); taglia(m[0]); } }
  if (sp.kk.length || sp.ss.length || kPrima) { const o = oreIn(s); if (o) { sp.ore = o.a > o.da ? { da: o.da, a: o.a } : { da: o.da }; taglia(o.m); } }
  return { sp: sp, resto: s.replace(/\s+/g, ' ').trim() };
}
/* i verbi dei sei significati (fatta e non fatta le legge leggiRap): presente, futuro, imperativo e infinito. Il passato racconta, non ordina.
   Il pronome («aggiungila», «la rimando») parla dell'ultima cosa nominata. `metti` e' nuova se dice una cosa che qui non c'e' */
const VERBI_RAP = { metti: 'aggiung(?:i|o|iamo|ere|er)|mett(?:i|o|iamo|ere|er|er[òo])|inseri(?:sci|sco|amo|re|r)|segn(?:a|o|are|ar)|cre(?:a|o|are|ar)|programm(?:a|o|are|ar)|pianific(?:a|o)|ripet(?:i|o)|rimett(?:i|o|ere|er)|riport(?:a|o)|ricorda',
  sposta: 'spost(?:a|o|iamo|are|ar|er[òo])|rimand(?:a|o|iamo|are|ar|er[òo])|rinvi(?:a|o|are|ar)|posticip(?:a|o|are|ar)|anticip(?:a|o)|port(?:a|o|ar)|pass(?:a|o|ar)|tengo|tieni|slitt(?:a|ano|are|er[àa])|salta(?=\\s+a\\s+(?:dom|dopo|lun|mar|mer|gio|ven|sab))', togli: 'cancell(?:a|o|iamo|are|ar)|elimin(?:a|o|iamo|are|ar)|togli(?:amo|ere|er)?|tolgo|rimuov(?:i|o|iamo|ere|er)|lev(?:a|o|ar)|annull(?:a|o|are|ar)|scart(?:a|o|ar)|lasci(?:a|o|amo)\\s+(?:perdere|stare)',
  spunta: 'spunt(?:a|o|iamo|are|ar)', altro: 'cambia|modifica|rinomina|salta|allunga|accorcia',
  cont: 'fini(?:r[òo]|sco|amo|re|r)|complet(?:o|er[òo]|are|ar)|conclud(?:o|er[òo]|ere|er)|termin(?:o|er[òo]|are|ar)|continu(?:o|a|er[òo]|are|ar)|riprend(?:o|er[òo]|ere|er)|prosegu(?:o|i|ir[òo]|ire|ir)|prolung(?:o|a|are|ar)|(?:va|vado|andr[òo]|andare)\\s+avanti|far[òo]|faccio|fare|far' };
const VERBO_R = new RegExp('(?<![a-zà-ú\'])(?:(l[aoie])\\s+|(l\')\\s*)?(?:(devo|dovr[òo]|voglio|posso|vorrei)\\s+(?:(?:ancora|solo|poi)\\s+)?)?(?:' + Object.keys(VERBI_RAP).map(c => '(?<' + c + '>' + VERBI_RAP[c] + ')').join('|') + ')(?<en>m[ei]l[aoie]|cel[aoie]|mi|ci|gli|l[aoie]|ne)?(?![a-zà-ú])', 'gi');
const STACCO = '(?:^|[,:]\\s*|(?<![a-zà-ú])(?:e|poi|quindi|allora|ok|per[òo]|ma|anche|inoltre|ora|adesso|infine|cos[iì]|per favore|puoi|anzi|no|invece)\\s+)$';
const DEVO_R = new RegExp('(?<![a-zà-ú])(?<!(?<![a-zà-ú])(?:che|non|cosa|cui|se|quanto|l[aoie]|mi|ci)\\s+)(?:' + UNGIORNO + '(?:\\s+(?:mattina|pomeriggio|sera))?\\s+)?(?:(?:poi|anche)\\s+)?(?:devo|dobbiamo|dovr[òo]|dovrei|bisogna|c\'è\\s+da)\\s+(?!dire|ammettere|capire)', 'gi');
const RACCONTO_R = /(?:(?:,\s*|\s+)(?:e|poi|mentre|invece|per[òo]|ma)\s+(?:(?:poi|invece|anche)\s+)?|,\s*|(?<!(?<![a-zà-ú])(?:che|quando|se|non|ce|gi[àa]|dopo|appena|l[aeio]|cosa|quello|quanto|e|poi|ma|anche|invece))\s+)(?=(?:non\s+)?(?:l'|l[aei]\s+)?(?:ho|abbiamo)(?![a-zà-ú])|(?:il resto|il|lo|la|le|gli|i)\s+(?:\S+\s+){0,3}?non\s+(?:ce\s+)?(?:l'|l[aei]\s+)?ho(?![a-zà-ú]))/gi;
const RIPENSO_R = /(?<![a-zà-ú])(?:no[\s,]+)?(?:anzi|scusa|mi correggo|meglio(?=\s+(?:domani|oggi|dopodomani|nella|alla)))(?:[\s,]+no(?![a-zà-ú]))?[\s,]*/gi;
const NUOVA_R = /(?<![a-zà-ú])(?:nuov[ao]|un'altra|crea|creami|una\s+task)(?![a-zà-ú])/i;
/* non ho fatto niente di quella cosa: «la finisco domani» allora la rimanda. «Non sono riuscito a finirla» invece e' a meta' */
const NIENTE_R = /(?<![a-zà-ú])è\s+(?:\S+\s+)?ferm[oa](?![a-zà-ú])|(?<![a-zà-ú])niente(?=\s+[a-zà-ú])|(?<![a-zà-ú])(?:ancora|devo)\s+(?:da\s+)?(?:iniziar|cominciar)|(?<![a-zà-ú])non\s+(?:ce\s+)?(?:l'|l[aei]\s+)?(?:ho|sono|abbiamo)\s+(?:(?:ancora|proprio|neanche|nemmeno|neppure|mai|più)\s+)?(?:fatt|iniziat|cominciat|toccat|guardat|avut|trovat|mandat|chiamat|riuscit[oa]\s+(?:a|ad)\s+(?!fin|complet|termin|conclud))/i;
/* una frase, divisa in racconto e ordini: [{ tipo, pron, t, grezzo }] */
function pezziRap(s) {
  const ev = []; let m;
  VERBO_R.lastIndex = 0; while ((m = VERBO_R.exec(s))) {
    const G = m.groups, tipo = Object.keys(VERBI_RAP).find(c => G[c]), v = G[tipo].toLowerCase(), pre = s.slice(0, m.index), en = (G.en || '').toLowerCase(), inf = /(?:are|ere|ire|ar|er|ir)$/.test(v), stacco = new RegExp(STACCO, 'i').test(pre); let pron = m[1] || m[2] || (/l[aoie]$/.test(en) || en === 'gli' ? en.slice(-2) : '');
    if (!pron && /^(?:sposta|cont)$/.test(tipo) && /[oò]$/.test(v) && /(?<![a-zà-ú])che\s+$/i.test(pre) && !/^fa/.test(v)) pron = 'che';      /* «tranne il video che sposto a domani» */
    if (tipo === 'spunta' && m[1] && v === 'spunta') continue;      /* «togli la spunta» */
    if (/(?:ar|er|ir)$/.test(v) && !en) continue; if (/(?<![a-zà-ú])(?:non|che|si|ha|se|cui|come|riuscit[oa]\s+ad?)\s+$/i.test(pre) && !(/che\s+$/i.test(pre) && pron)) continue;
    if (tipo === 'metti' && /^\s+a\s+posto/i.test(s.slice(m.index + m[0].length))) continue;
    if (tipo === 'cont') { const fare = /^fa/.test(v); if (fare && !pron) continue; if (inf && !m[3] && !stacco && !/(?<![a-zà-ú])(?:da|per|a|devo)\s+$/i.test(pre)) continue; const u = ev[ev.length - 1]; if (inf && u && u.tipo === 'metti' && !u.pron) continue; }
    else if (m[3] ? tipo === 'metti' && !pron : inf && !stacco && !/^(?:slitt|rimand|spost)/.test(v)) continue;
    else if (/^(?:pass|ten|tie)/.test(v) && !pron) continue; else if (!(tipo === 'sposta' && /^salt/.test(v)) && /^(?:segn|cre|programm|pianific|ripet|ricord|lev|salt|cambi|modific|port|allung|accorc|scart)/.test(v) && !stacco && !pron && pre.trim()) { const d = dettoDove(pre.split(/[,;]/).pop()); if (vuotoSp(d.sp) || d.resto.replace(/(?<![a-zà-ú])(?:e|poi|quindi)(?![a-zà-ú])/gi, '').trim()) continue; }
    ev.push({ i: m.index, f: m.index + m[0].length, tipo: tipo, v: v, pron: pron, inf: inf, ric: /^ricord/.test(v) });
  }
  DEVO_R.lastIndex = 0; while ((m = DEVO_R.exec(s))) { const i = m.index, f = i + m[0].length; if (!ev.some(e => e.f > i && e.i <= f && /devo|dovr/i.test(s.slice(e.i, e.f)))) ev.push({ i: i, f: f, tipo: 'devo', pron: '', davanti: m[0] }); if (!m[0].length) DEVO_R.lastIndex++; }
  RACCONTO_R.lastIndex = 0; while ((m = RACCONTO_R.exec(s))) { if (m.index) ev.push({ i: m.index, f: m.index + m[0].length, tipo: 'dico' }); if (!m[0].length) RACCONTO_R.lastIndex++; }
  RIPENSO_R.lastIndex = 0; while ((m = RIPENSO_R.exec(s))) ev.push({ i: m.index, f: m.index + m[0].length, tipo: 'ripenso' });
  ev.sort((a, b) => a.i - b.i); const out = [], testa = s.slice(0, ev.length ? ev[0].i : s.length); if (testa || !ev.length) out.push({ tipo: 'dico', t: testa, grezzo: testa });
  ev.forEach((e, n) => { const f = n + 1 < ev.length ? ev[n + 1].i : s.length; out.push(Object.assign(e, { t: (e.davanti || '') .replace(/(?:devo|dobbiamo|dovr[òo]|dovrei|bisogna|c'è\s+da|poi|anche)\s+/gi, ' ') + s.slice(e.f, f), grezzo: s.slice(e.i, f) })); });
  /* «…alla 2 G work e il cambio dominio lo faccio dopo»: la cosa nominata in fondo e' del verbo dopo */
  for (let n = 0; n + 1 < out.length; n++) { const a = out[n], b = out[n + 1]; if (['dico', 'ripenso'].includes(a.tipo) || !(b.pron || /^(?:slitt|salt)/.test(b.v || ''))) continue; const q = /(?:,|\s(?:e|poi|ma|mentre))\s+((?:(?:poi|invece|anche)\s+)?(?:il|lo|la|l'|i|gli|le)[\s']\s*[^,]{2,60})$/i.exec(a.t); if (!q) continue; a.t = a.t.slice(0, q.index); a.grezzo = a.grezzo.slice(0, a.grezzo.length - q[0].length); out.splice(n + 1, 0, { tipo: 'dico', t: q[0], grezzo: q[0] }); n++; }
  /* «domani nella 2 G work aggiungi X»: il giorno detto prima del verbo e' suo. Dopo «anzi» si corregge l'ordine di prima */
  for (let n = 0; n < out.length; n++) {
    const a = out[n], b = out[n + 1]; if (a.tipo === 'ripenso') { if (a.t.trim() || !b) a.tipo = 'solo'; else { a.muto = true; b.ripenso = true; } continue; } if (!b || a.tipo !== 'dico' || ['dico', 'ripenso'].includes(b.tipo)) continue;
    const soloQ = x => { const d = dettoDove(x); return !vuotoSp(d.sp) && !d.resto.replace(SOLO_R, '').trim(); }; const ma = a.t.search(/(?<![a-zà-ú])ma\s/i); if (soloQ(a.t) && !(ma > 0 && soloQ(a.t.slice(ma)))) { b.testa = a.t; b.t = a.t + ' ' + b.t; a.muto = true; continue; }
    const j = Math.max(a.t.lastIndexOf(','), a.t.search(/\sma\s(?!.*\sma\s)/i)); if (j > 0 && soloQ(a.t.slice(j + 1))) { b.testa = a.t.slice(j + 1); b.t = b.testa + ' ' + b.t; const g = a.grezzo.length - a.t.length; a.t = a.t.slice(0, j); a.grezzo = a.grezzo.slice(0, g + j); }
  }
  return out;
}
const PULITO = x => { let s = x.replace(/^[\s,:;.]+|[\s,:;.]+$/g, ''), era; do { era = s; s = s.replace(/^(?:(?:e|ma|poi|quindi|anche|pure|per favore|mi|ti|altr[ae]|nuov[aoe]|task|chiamat[ao]|che|si chiama|devo|di|da|per|ricordar\w*|alla|nella|in|a|invece|al\s+suo\s+posto)(?=[\s,:]|$)|(?:una?|un'|la|le|delle|due|tre|quattro|quest[aeo])\s*(?=(?:altr[ae]|nuov[ae]|task)(?![a-zà-ú]))|(?:una?|il|lo|la|le|i|gli|un|l'|un')(?=[\s']|$|(?<=')))[\s,:]*/i, '').replace(/\s+(?:e|poi|in|nel|nella|alla|a|per|di|cos[iì]|per favore|che|no|anche|quindi|invece|ma)$/i, '').replace(/[\s,:;.]+$/, ''); } while (s !== era); return maiu(s.trim()); };
const nomiDi = s => s.split(/\s*[,;]\s*(?:e\s+)?(?!(?:che|perch[eé]|cos[iì]|se|quando|ma|con|per|dove|visto|e)(?![a-zà-ú]))|\s+e\s+(?:poi\s+)?(?=(?:[a-zà-ú]+(?:are|ere|ire|arl[aoie]|erl[aoie]|irl[aoie]))(?![a-zà-ú]))/i).map(PULITO).filter(x => parole(x).length || norma(x).length > 2);
const attributi = s => { const r = { rank: '', cl: null, resto: s }; let m; if ((m = /[\s,]*(?:(?:con|di|a|ad)\s+)?(?:l')?(?:importanza|priorit[aà]|rank)\s+(?:a\s+)?([abc])(?![a-zà-ú])/i.exec(r.resto))) { r.rank = m[1].toUpperCase(); r.resto = r.resto.replace(m[0], ' '); }
  for (const c of CLIENTI.slice().sort((a, b) => b.nome.length - a.nome.length)) { const q = new RegExp('[\\s,]*(?:(?:per|del|al|di|a|come)\\s+)*(?:il\\s+)?cliente\\s+' + c.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-zà-ú])', 'i').exec(r.resto); if (q) { r.cl = c.id; r.resto = r.resto.replace(q[0], ' '); break; } } return r; };
const QUESTA_R = /^(?:(?:anche|pure|invece)\s+)?(?:quest[ao]|quell[ao]|la stessa|lo stesso|stessa)(?:\s+(?:task|cosa|qui|attivit[aà]))?$/i, SEGUITO_R = /^(?:anche\s+)?(?:la\s+|il\s+|l')?(?:continuazione|seguito|resto|fine|(?:altra|seconda)\s+(?:met[aà]|parte)|met[aà]|parte\s+che\s+manca)(?:\s+(?:d(?:i|el|ell[ao']|ei|elle)\s*)(.+))?$/i, ILRESTO_R = /^(?:tutt[oaie]|(?:tutto\s+)?il resto|(?:tutte\s+)?le altre(?:\s+task)?|gli\s+altri(?:\s+(?:\d+|due|tre|quattro|cinque))?|quelle non fatte|tutto quello che (?:manca|resta))$/i;
const SOLO_R = /(?<![a-zà-ú])(?:e|poi|quindi|allora|per|invece|ma|ok|no|magari|la|a)(?![a-zà-ú])|[,:]/gi;
/* «togli» non elimina mai, a meno che non dica dalla pool: nel dubbio vince il togliere, che non perde niente (28 dicembre 2026) */
const LEVA_V = /^(?:togli|tolg|lev|rimuov)/i, POOL_R = /(?<![a-zà-ú])d(?:alla|al|ella)\s+pool(?![a-zà-ú])/i, DAQUI_R = /(?<![a-zà-ú])(?:da\s+(?:qui|qua|quest[ao](?:\s+(?:sessione|gwork|golden(?:\s+hour)?|lista))?)|dal(?:la|l')?\s*(?:sessione|lista|elenco|rapporto))(?![a-zà-ú])(?!\s*(?:numero\s*)?(?:\d|uno|due|tre|quattro|dopo))/gi;
const ELIMINA_R = /(?<![a-zà-ú])(?:cancell|elimin|annull|scart|butt|lasci\w*\s+(?:perdere|stare)|non\s+(?:mi\s+|ci\s+)?(?:serv|interess)|non\s+(?:\S+\s+){1,3}più(?![a-zà-ú])|dalla\s+pool)/i, NONTOGLI_R = /(?<![a-zà-ú])non\s+(?:l[aoei]\s+|l')?(?:devi\s+|voglio\s+)?(?:togli|tolg|lev|rimuov|cancell|elimin)/i;
/* la sessione nominata in «togli X dalla 2 G work di domani», anche se e' gia' passata */
const sessDetta = (k, s) => { const V = routineFor(k).filter(vuoleRap), G = V.filter(t => !eGold(t)); return s.s === 'gold' ? V.find(eGold) : s.s === 'easy' ? V.find(eEasy) : s.s === 'num' ? G.find(t => numS(t) === s.n) || (s.n === 1 ? G[0] : null) : s.s === 'nome' ? V.find(t => norma(nomeTappa(t)) === norma(s.nome)) : null; };
/* 1 bis, il lavoro fatto che qui non era previsto: «ho lavorato a X», «ho fatto X», «ho (pro)seguito / portato avanti / finito X». Se la task c'e'
   (ieri, pool, altri giorni) entra lei, se no nasce, sempre gia' fatta. I racconti («ho lavorato bene», «tre ore») no (Simone, 29 dicembre 2026) */
const LAV_V = '(?:lavorato|(?:pro)?seguito|continuato|(?:portato|mandato|andat[oa])\\s+avanti|fatto|finito|terminato|completato|concluso|scritto|mandato|preparato|registrato|montato)(?![a-zà-ú])', LAV_AVV = '(?:(?:poi|anche|già|invece|ancora|pure|finalmente|inoltre|oggi|stamattina)\\s+)*';
const LAV_R = new RegExp('^(.*?)(?<![a-zà-ú\'])(?:ho|abbiamo|sono(?=\\s+(?:\\S+\\s+)?andat))\\s+' + LAV_AVV + '(' + LAV_V + ')\\s*(.*)$', 'i'), LAV_NUDO = new RegExp('^\\s*(?:e\\s+|ho\\s+)?' + LAV_AVV + '(' + LAV_V + ')\\s*(.*)$', 'i'), LAV_ART = '(?:il|lo|la|i|gli|le|una?|uno)\\s+|(?:l|un)\'\\s*', LAV_PREP = '(?:ad?|al|allo|alla|ai|agli|alle|su|sul|sullo|sulla|sui|sugli|sulle)\\s+|(?:all|sull)\'\\s*';
const LAV_DURA = '(?:per\\s+)?(?:circa\\s+)?(?:(?:un|mezz)\'?\\s*ora|\\S+\\s+or[ae]|\\S+\\s+minuti)(?:\\s+e\\s+(?:mezz[ao]|un\\s+quarto))?|tutt[ao]\\s+(?:l[ao]\\s+|il\\s+)?(?:tempo|mattin[ao]|mattinata|pomeriggio|giorno|giornata|sera|sessione)', LAV_TESTA = new RegExp('^(?:(?:' + LAV_DURA + '|bene|male|molto|tanto|poco|parecchio|solo|soltanto|ancora|anche|poi|oggi|stamattina|un\\s+(?:po\'?|pochino|sacco))(?=\\s|$)|a\\s+lavorare(?=\\s))\\s*', 'i'), LAV_CODA = new RegExp('\\s+(?:' + LAV_DURA + '|bene|male|molto|tanto|oggi|stamattina|stamani|adesso|insieme|un\\s+po\'?|e\\s+basta|e|poi|anche|in\\s+questa\\s+sessione|nella\\s+golden(?:\\s+hour)?)\\s*$', 'i');
const LAV_NO = /^(?:(?:buon|ottim|gran|bel|piccol|brev|altr|tant|molt|divers|poc|mi|tutt|sol|po'?|un)[a-z]*\s+)*(?:casa|lungo|fondo|massimo|meglio|computer|pc|ritmo|rilento|distanza|mano|sacco|po'?|or[ae]|minut[oi]|mattin[ao]|mattinata|pomeriggio|sera|serata|notte|giorn[oi]|giornata|tempo|tard[io]|presto|prima|bene|male|pausa|colazione|pranzo|cena|merenda|doccia|fatica|schifo|casino|finta|error[ei]|sbaglio|possibile|passi?|progressi|sforz[oi]|giro|confusione|così|niente|nulla|metà|quasi|cos[ae]|task|attività|lavor[oi]|lavorare|resto|tutt[oaie]|quell[oaie]|quest[oaie]|sessione|golden|gwork|consigli[oi]?|istruzioni)(?![a-zà-ú])/i;
const LAV_IERI = /\s*(?<![a-zà-ú])(?:(?:che\s+)?(?:avevo\s+)?(?:iniziat|cominciat|lasciat|rimast)[oa]\s+)?(?:(?:di|da)\s+)?ieri(?![a-zà-ú])/i, LAV_TASK = /^(?:(?:stess[ao]|mi[ao]|altr[ao])\s+)?(?:task|attivit[aà]|lavoro|cosa)(?:\s+(?:(?:che\s+si\s+chiama|d(?:i|el|ella|ello|ei|elle|egli)|sul?|sulla|sulle|per)\s+|(?:dell|sull)')|\s*$)/i;
/* scritto, mandato…: il verbo resta nel nome («Scritto il copione»). Un messaggio a qualcuno, il caffe' o la borsa non sono task */
const LAV_AZ = /^(?:scri|mand|invi|prepar|registr|mont)/i, LAV_AZNO = /^(?:(?:messagg\w*|vocal[ei]|whatsapp|sms|e-?mail|mail)(?:\s+(?:ad?|al|allo|alla|ai|agli|alle)\s.*|\s+all'.*)?|(?:via|giù|fuori|caffè|borsa|zaino|valigi[ae]|letto|tavola|mangiare)(?![a-zà-ú]).*)$/i, azLav = w => w.slice(0, 3).toLowerCase().replace('inv', 'man');
/* «il preventivo l'ho fatto»: la cosa detta prima del verbo */
const LAV_PRON = /^\s*(?:poi\s+|invece\s+)?(?:l'|l[aeio]\s+)\s*(?:ho|abbiamo)\s+(?:(?:poi|già|anche|invece|finalmente)\s+)*(fatt|finit|terminat|completat|conclus|scritt|mandat|preparat|registrat|montat|portat)[oaie](\s+avanti)?(?![a-zà-ú])/i, LAV_ART0 = /^(?:il|lo|la|i|gli|le|un[ao]?)\s|^(?:l|un)'/i;
function lavoroPrima(p0, p) {
  const m = p0 && p0.tipo === 'dico' && LAV_PRON.exec(p.grezzo); if (!m) return []; let c = p0.grezzo; const nega = /(?<![a-zà-ú])(?:non|è|sono|parte|metà)(?![a-zà-ú])/i;
  if (FATTA.test(c) || !/^\s*l[ei]\s/i.test(p.grezzo)) c = c.split(/[,:]|\s+(?:e|poi|ma|mentre)\s+/i).pop(); c = c.replace(/^[\s,]*(?:(?:e|poi|ma|anche|invece)\s+)*/i, '').trim(); return !LAV_ART0.test(c) || FATTA.test(c) || nega.test(c) ? [] : lavoroDetto('ho ' + m[1] + 'o' + (m[2] || '') + ' ' + c);
}
/* torna [{ q: la cosa, v: scritto/mandato…, n: il nome, ieri, fin }] */
function lavoroDetto(s) {
  s = s.replace(/(?<![a-zà-ú'])([a-zà-ú]+)(?:\s+\1)+(?![a-zà-ú'])/gi, '$1').trim(); const m = LAV_R.exec(s), n = m || LAV_NUDO.exec(s); if (!n) return [];
  if (m && /(?<![a-zà-ú])(?:non|né|mai|neanche|nemmeno|ieri)(?![a-zà-ú])|(?:(?<![a-zà-ú])(?:che|quando|se|dopo|appena|cosa|quello|quanto|come|dove|cui|l[aoei]|ci|ne|mi|ce)|')\s*$/i.test(m[1])) return [];
  let v = m ? m[2] : n[1], o = (m ? m[3] : n[2]).split(/\s+(?:ma|per[òo]|perch[eé]|quindi|cos[iì]|mentre|anche\s+se|al\s+posto|invece|tranne|(?:e\s+)?(?:(?:mi|ci|si)\s+)?(?:sono|è|era|va|devo|manca))(?![a-zà-ú])/i)[0]; const lista = /^\s*:/.test(o), out = []; o = o.replace(/^\s*:?\s*(?:e\s+)?/i, '');
  if (/(?<![a-zà-ú])ieri\s*$/i.test(o) && !/(?:di|da|iniziat\w|cominciat\w|lasciat\w)\s+ieri\s*$/i.test(o)) return [];
  for (const [j, p] of o.split(new RegExp('\\s*,\\s*(?:e\\s+)?|\\s+(?:e|poi)\\s+(?=' + LAV_AVV + '(?:' + LAV_V + '|' + LAV_ART + '|' + LAV_PREP + '))', 'i')).entries()) {
    let q = p.trim(), era; const w = new RegExp('^' + LAV_AVV + '(' + LAV_V + ')\\s*', 'i').exec(q); if (w) { v = w[1]; q = q.slice(w[0].length); } const lav = /^(?:lavor|continu|andat)/i.test(v), vero = new RegExp('^(?:' + LAV_ART + '|' + LAV_PREP + ')', 'i');
    if (lav) do { era = q; q = q.replace(LAV_TESTA, ''); } while (q !== era); if (j && !w && !lista && !vero.test(q)) break;
    const pr = new RegExp('^(?:' + LAV_PREP + (/^andat/i.test(v) ? '|(?:con|col)\\s+' : '') + ')', 'i').exec(q), nudaA = pr && /^(?:a|su)\s/i.test(pr[0]); if (lav && !lista && !pr && !vero.test(q)) break; if (pr && !lav && !w && !j) break;
    if (pr) { q = q.slice(pr[0].length); if (/^(?:mi[aeo]|miei|nostr\w)\s/i.test(q)) q = ({ a: 'la ', e: 'le ', i: 'i ' }[/^\S*?(a|e|i)?\s/.exec(pr[0])[1]] || 'il ') + q; }
    q = q.replace(/^di\s+(?=[a-zà-ú]+(?:are|ere|ire|rre)(?![a-zà-ú]))/i, ''); const ieri = LAV_IERI.test(q); q = q.replace(LAV_IERI, ' ').trim(); do { era = q; q = q.replace(LAV_CODA, ''); } while (q !== era); const piena = q, az = LAV_AZ.test(v) && !/avanti/i.test(v);
    const nuda = q.replace(new RegExp('^(?:' + LAV_ART + ')', 'i'), ''), senza = nuda.replace(LAV_TASK, '').replace(new RegExp('^(?:' + LAV_ART + ')', 'i'), ''); if (senza !== nuda) q = senza; else if (!/^(?:mi[aeo]|miei|nostr\w)\s/i.test(nuda)) q = nuda; q = q.replace(/[\s.,;:!?]+$/, '');
    if (!q && !ieri) continue; if (q && ((az && LAV_AZNO.test(q)) || (LAV_NO.test(senza) && !(nudaA && /^gwork/i.test(senza))) || VAGO.test(q) || !parole(q).length || /^(?:di|da|in|con|per|a|che)\s/i.test(q))) { if (lista) continue; break; } out.push({ q: q, v: az ? v : '', n: az && q ? v + ' ' + (senza === nuda ? piena : q) : q, ieri: ieri, fin: az || /^(?:fatto|finito|term|compl|concl)/i.test(v) });
  }
  return out;
}
/* la task gia' scritta di cui parla: ieri, la pool, oggi in un'altra sessione, gli altri giorni. `q` vuoto = «la task di ieri» */
function cercaLavoro(d, qui) {
  const k1 = kPiu(qui.k, -1), g0 = (puntoDi(qui.k, qui.id) || {}).gws, altro = x => !!d.v && LAV_AZ.test(x.nome) && /^\S+(?:are|ere|ire)(?![a-zà-ú])/i.test(x.nome) && azLav(x.nome) !== azLav(d.v), T = tstore.tasks.filter(x => !x.evento && !altro(x) && !(x.giorno === qui.k && gwsDi(x.gws).includes(g0))), nn = new Set((mancate[k1] || []).map(x => norma(x.nome))), di = x => x.giorno === k1 || (!x.giorno && nn.has(norma(x.nome))), ap = T.filter(x => !fattaT(x)), I = [ap.filter(di), T.filter(x => di(x) && fattaT(x))];
  if (d.ieri) for (const l of I) { if (!d.q) { if (l.length === 1) return l[0]; continue; } const n = parole(d.q).length, c = l.map(x => [coperte(d.q, x.nome), x]).sort((a, b) => b[0] - a[0]), y = taskCome(l, d.q); if (y) return y; if (c.length && c[0][0] / n >= .6 && (!c[1] || c[1][0] < c[0][0])) return c[0][1]; }
  if (!d.q) return null; for (const l of [I[0], ap.filter(x => !x.giorno), T.filter(x => x.giorno === qui.k), ap.filter(x => x.giorno > qui.k).sort((a, b) => (a.giorno < b.giorno ? -1 : 1)), ap]) { const y = taskCome(l, d.q) || (d.v && taskCome(l, d.n)); if (y) return y; } return null;
}
/* l'ordine che la porta qui, fatta. Se e' in programma piu' avanti e non dice di averla finita, resta anche la' */
function ordLavoro(d, y, v, qui) {
  const l = routineFor(qui.k), i = l.findIndex(t => t.id === qui.id), g = /(?<![a-zà-ú])(?:g|gi|ji|gì|jay)[\s.\-]{0,2}w[a-z]*(?![a-zà-ú])/i.exec(v), nome = y ? y.nome : maiu((d.n || d.q).replace(/gwork/g, g ? g[0] : 'G Work')), poi = !!y && !fattaT(y) && (y.giorno > qui.k || (y.giorno === qui.k && gwsDi(y.gws).some(w => l.findIndex(t => t.gws === w) > i)));
  return { modo: 'nuova', fatta: true, detta: true, nome: nome.slice(0, 200), c: '+' + norma(nome), sua: y ? y.id : null, anche: !!y && (fattaT(y) || (poi && !d.fin)), sp: null, frase: nome };
}
/* ---- la riserva, quando Claude non c'e': «non l'ho fatta» e «non ho fatto nulla» (Simone, 29 dicembre 2026) ----
   Il rapporto come lo leggono le regole: gli stessi fatti, con la dettatura rimessa a posto («non lo fatta», «non l ho finita») e un punto
   dove una cosa finisce e ne comincia un'altra. Serve solo a leggere: le parole scritte da me non cambiano */
const PART_R = '(?:' + FATTO + '|terminat[oaie]|conclus[oaie]|iniziat[oaie]|cominciat[oaie]|toccat[oaie])(?![a-zà-ú])', AVV_R = '(?:(?:ancora|proprio|più|mai|neanche|nemmeno|neppure|poi|purtroppo|oggi|già|anche|invece|manco|tutt[oaie])\\s+)*';
const NIENTE_W = '(?:niente|nulla|un\\s+(?:cazzo|tubo|accidente)|una\\s+mazza|nessun[ao]?\\s+(?:task|cosa|attività)|nessun[ao]?(?=\\s*(?:[.,;\\n]|$))|zero)(?![a-zà-ú])', NULLA_R = new RegExp('(?<![a-zà-ú])non\\s+(?:ci\\s+)?(?:ho|abbiamo|sono|siamo)\\s+(?:(?:fatt[oa]|fare|finit[oa]|finire|conclus[oa]|concludere|combinat[oa]|combinare|completat[oa]|completare|terminat[oa]|portat[oa]|portare|a\\s+termine|avanti|lavorat[oa]|lavorare|spuntat[oa]|proprio|ancora|praticamente|assolutamente|quasi|poi|oggi|davvero|più|avuto|il|tempo|modo|di|per|riuscit[oaie]|in|mai|potuto|purtroppo|su|a|qui)\\s+)*' + NIENTE_W, 'gi');
function piana(v) {
  let s = v.replace(/[’`]/g, '\'').replace(/(?<![a-zà-ú])nn(?![a-zà-ú])/gi, 'non').replace(new RegExp('(?<![a-zà-ú])non\\s+(?:l\\s*\'?\\s*h?o|la)\\s+(?=' + AVV_R + PART_R + ')', 'gi'), 'non l\'ho ').replace(new RegExp('(?<![a-zà-ú])non\\s+o\\s+(?=' + AVV_R + PART_R + ')', 'gi'), 'non ho ');
  s = s.replace(/(?<![a-zà-ú])non\s+(ho|abbiamo)\s+fatto\s+(?:altro|niente|nulla)\s+(?:altro\s+)?(?:che|oltre\s+a)\s+/gi, '$1 fatto ').replace(new RegExp('(' + NULLA_R.source + ')\\s*,?\\s*(?:tranne|eccetto|a\\s+parte|salvo|se\\s+non|solo|soltanto)\\s+(?!ho\\s)', 'gi'), '$1. Ho fatto ').replace(new RegExp('(?<![a-zà-ú])(?:a\\s+parte|tranne|eccetto|oltre\\s+a)\\s+([^.,;\\n]{3,60}?)\\s*,?\\s+(?=' + NULLA_R.source + ')', 'gi'), 'Ho fatto $1. ');
  s = s.replace(/\s*\n\s*(?=(?:d(?:i|el|ello|ella|ei|egli|elle)|per|con|ad?|su)\s|(?:dell|all|sull)')/g, ' ').replace(/(\s(?:no|sì|si))\s+(?=(?:il|lo|la|i|gli|le)\s|l')/gi, '$1, ');
  return s.split(/([.,;!?\n]+)/).map((x, n) => {
    if (n % 2) return x; let out = '', m; const R = /(?<![a-zà-ú'])(?:non\s+)?(?:ce\s+)?(?:l'|(l[ei])\s+)\s*(?:ho|abbiamo)(?![a-zà-ú])/gi;
    while ((m = R.exec(x))) {
      const testa = x.slice(0, m.index), f = FATTA.exec(testa); if (f) { let j = -1, q; const N = /\s+(?:(?:e|poi|ma)\s+)*(?=(?:il|lo|la|i|gli|le)\s+[a-zà-ú]|l'(?!ho))/gi; while ((q = N.exec(testa))) { if (!/(?<![a-zà-ú])(?:di|a|da|in|con|su|per|tra|fra|ad|tutt[oaie])$/i.test(testa.slice(0, q.index)) && parole(testa.slice(f.index + f[0].length, q.index).replace(new RegExp(PART_R + '|(?<![a-zà-ú])(?:pro)?seguit[oaie]|continuato|ho(?![a-zà-ú])', 'gi'), ' ')).length && !(m[1] && j >= 0 && /\se\s/i.test(q[0]))) j = q.index; } if (j > 0) { out += testa.slice(0, j) + '. '; x = x.slice(j).replace(/^\s+(?:(?:e|poi|ma)\s+)*/i, ''); R.lastIndex = 0; continue; } }
      const c = new RegExp('^' + AVV_R + PART_R + '(?=\\s+(?:il|lo|la|i|gli|le|ho|poi|e\\s+(?:ho|poi)|' + FATTO + ')(?![a-zà-ú])|\\s+l\')', 'i').exec(x.slice(m.index + m[0].length).trimStart());
      if (c && parole(testa).length) { const z = m.index + m[0].length + /^\s*/.exec(x.slice(m.index + m[0].length))[0].length + c[0].length; out += x.slice(0, z) + '. '; x = x.slice(z).trimStart(); R.lastIndex = 0; }
    } return out + x;
  }).join('');
}
/* «non ho fatto nulla»: 2 lo dice chiaro, 1 una parola sola («niente», «zero», «saltata»), che da sola vale tutto e in mezzo a una frase no.
   «Nulla di X» vale solo per X, «nient'altro» non vale niente */
function nullaDetto(v) {
  const s = piana(v), GEN = /^\s+di\s+(?:che|buono|utile|concreto|nuovo|speciale|importante|quell[oaie]|quest[oaie]|ciò|quanto|niente|previsto|tutto)(?![a-zà-ú])/i; let m; NULLA_R.lastIndex = 0;
  while ((m = NULLA_R.exec(s))) { const d = s.slice(m.index + m[0].length); if (/quasi/i.test(m[0])) return 0; if (!/^\s*(?:'\s*)?altr[oa]/i.test(d) && (!/^\s+(?:d(?:i|el|ello|ella|ei|egli|elle)\s|dell'|sul|sull[ao']|per\s+(?:il|la|lo|l'|i|gli|le)\s*(?!momento|resto))/i.test(d) || GEN.test(d))) { NULLA_R.lastIndex = 0; return 2; } }
  if (/(?<![a-zà-ú])(?:il\s+resto|le\s+altre(?:\s+task)?|gli\s+altri)\s+(?:no|niente|nulla|non\s+(?:l'|l[ei]\s+)\s*ho\s+(?:fatt|toccat|iniziat))/i.test(s) || /(?<![a-zà-ú])non\s+ho\s+(?:fatto\s+(?:la|questa)\s+sessione|(?:proprio\s+)?lavorato\s*(?:[.,;\n]|$))|(?<![a-zà-ú])(?:ho\s+)?saltat[oa]\s+(?:tutt[oa]|(?:tutta\s+)?(?:la|questa)\s+(?:sessione|gwork|g\s*-?\s*work))|(?<![a-zà-ú])sessione\s+(?:è\s+|l'ho\s+)?saltata|(?<![a-zà-ú])(?:la|questa)\s+sessione\s+non\s+l'ho\s+fatta/i.test(s)) return 2;
  return s.split(/[.,;!?\n]+/).some(x => /^\s*(?:(?:oggi|allora|e|beh|purtroppo|è|stavolta|tutt[oa]|fatt[oa])\s+)*(?:niente|nulla|zero|nada|saltat[oa]|nessuna|nulla\s+di\s+fatto|niente\s+di\s+niente)(?:\s+(?:oggi|tutt[oa]|task|fatt[oa]|purtroppo|di\s+(?:fatto|niente|nulla)))*\s*$/i.test(x)) ? 1 : 0;
}
/* ne ha fatta una parte: «metà», «iniziata», «quasi». Allora «non l'ho finita, continuo dopo» prosegue, se no e' rimandata */
const PARTE_R = /(?<![a-zà-ú])(?:met[aà](?!\s+ads)|quasi|iniziat\w|cominciat\w|una\s+parte|un\s+po'?|avanti|in\s+parte|\S+\s+su\s+(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci))(?![a-zà-ú])/i, aMeta = (v, nome) => v.split(/[.;!?\n]+/).some(f => coperte(nome, f) && PARTE_R.test(f.replace(/(?<![a-zà-ú])non\s+(?:\S+\s+){0,3}?(?:iniziat|cominciat)\w*/gi, ' ')));
/* il cliente detto nella frase non e' quello dell'appuntamento: «ho fatto la call e mandato il contratto a Rossi» non e' la call con un altro */
const altroNome = (fr, nome) => { const l = [...fr.matchAll(/(?<![a-zà-ú])(?:a|ad|con|di|del|per|da)\s+([A-ZÀ-Ú][a-zà-ú]{2,})/g)].map(m => m[1]).concat(CLIENTI.map(c => c.nome).filter(n => (' ' + norma(fr) + ' ').includes(' ' + norma(n) + ' '))).filter(n => parole(n).length && !(typeof GW_IO === 'object' && norma(GW_IO.nome) === norma(n))); return l.length > 0 && !l.some(n => coperte(n, nome)); };
/* legge il rapporto: { resto: la parte che racconta, su: spuntate, togli, ord, no: non capite, tutte: le non fatte vanno la' } */
function leggiOrdini(v, qui, salvato) {
  const R = { resto: v, su: new Set(), giu: new Set(), togli: [], ord: [], no: [], tutte: null }, i = routineFor(qui.k).findIndex(x => x.id === qui.id); if (i < 0) return R;
  const righe = previste(qui.k, i).filter(r => !r.ferma), frasi_ = x => dettato(x).split(/([.;!?\n]+(?!\d)\s*)/), vecchie = new Set(salvato ? frasi_(salvato).map(norma).filter(Boolean) : []), niente = new Set(), avviate = new Set(), AVVIATA_R = /(?<![a-zà-ú])(?:met[aà](?!\s+ads)|quasi|iniziat\w|cominciat\w|una\s+parte|un\s+po'?|\S+\s+su\s+(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)|non\s+(?:ho|sono)\s+(?:\S+\s+){0,3}?(?:fini|complet|termin)\w*)(?![a-zà-ú])/i; let ultimoP = null, restoP = false, ultimoG = null, tema = null, resto = '', toccato = false, ultimo = null;
  const quale_ = s => { const l = righe.map(r => [coperte(r.nome, s), coperte(r.nome, s) / (parole(r.nome).length || 1), r]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || b[1] - a[1]); return l.length && (!l[1] || l[1][0] < l[0][0] || l[1][1] < l[0][1]) ? l[0][2] : null; };
  const riga = r => ({ nome: r.nome, c: norma(r.nome), r: r, non: niente.has(norma(r.nome)) }), metti = o => { R.ord.push(o); tema = o; ultimo = () => { R.ord = R.ord.filter(y => y !== o); }; return o; }, ordDi = c => R.ord.find(y => y.c === c && y.qui), senzaOrd = c => { R.ord = R.ord.filter(y => y.c !== c || !y.qui); };
  /* «no anzi, domani»: resta quello che non ha ridetto */
  const unisci = (a, b, piu) => { if (!a || a.def || b.pool || a.pool) return b; if (piu) return { kk: b.kk.length && b.kk[0] !== a.kk[0] ? a.kk.concat(b.kk) : a.kk, ss: a.ss.concat(b.ss), dopo: b.dopo || a.dopo, prima: b.prima || a.prima, parte: b.parte || a.parte, ore: b.ore || a.ore, pool: false }; return { kk: b.kk.length ? b.kk : a.kk, ss: b.ss.length ? b.ss : b.dopo || b.parte ? [] : a.ss, dopo: b.dopo || (b.kk.length || b.ss.length ? '' : a.dopo), prima: b.prima, parte: b.parte, ore: b.ore || null, pool: false }; };
  /* due ordini sulla stessa task: vale l'ultimo. L'importanza e il cliente si aggiungono a quello che c'e' */
  const diRiga = (r, o) => {
    const c = norma(r.nome), g = ordDi(c); R.togli = R.togli.filter(n => norma(n) !== c); const prima = g && Object.assign({}, g); if (!g) return metti(Object.assign({ nome: r.nome, c: c, qui: true }, o));
    if (o.modo !== 'cambia') { g.sp = o.modo === g.modo && !o.ripenso ? unisci(g.sp, o.sp, o.piu && !stessoSp(g.sp, o.sp, qui)) : unisci(g.modo === 'cambia' ? null : g.sp, o.sp); g.modo = o.modo; g.spunta = o.spunta; } if (o.rank) g.rank = o.rank; if (o.cl) g.cl = o.cl; tema = g; ultimo = () => { Object.assign(g, prima); }; return g;
  };
  const leva_ = r => { const c = norma(r.nome); R.togli = R.togli.filter(n => norma(n) !== c); senzaOrd(c); metti({ modo: 'leva', nome: r.nome, c: c, qui: true, sp: null }); };
  const cancella = r => { const c = norma(r.nome); senzaOrd(c); R.togli = R.togli.filter(n => norma(n) !== c); R.togli.push(r.nome); tema = Object.assign(riga(r), { tolta: true }); ultimo = () => { R.togli = R.togli.filter(n => norma(n) !== c); }; };
  /* «il video e il follow up»: due cose, se sono tutte e due qui */
  const nomiQui = s => { const l = s.split(/\s*,\s*(?:e\s+)?|\s+e\s+/i).map(PULITO).filter(Boolean); return l.length > 1 && l.every(q => { const r = quale_(q); return r && coperte(q, r.nome) === parole(q).length; }) ? l : nomiDi(s); };
  const l0 = frasi_(v); for (let n = 0; n < l0.length; n += 2) {
    const fr = l0[n], sep = l0[n + 1] || ''; if (!fr.trim()) { resto += fr + sep; continue; } const vecchia = vecchie.has(norma(fr)); let kFr = null, dico = ''; const via = () => { toccato = true; }, prima = vecchia && { ord: R.ord.map(o => [o, Object.assign({}, o)]), no: R.no.slice(), togli: R.togli.slice(), tutte: R.tutte };
    const pezzi_ = pezziRap(fr); for (const p of pezzi_) {
      if (p.muto) { via(); continue; }
      if (p.tipo === 'dico') {
        /* porta qui il lavoro detto, se non e' gia' una riga */
        const porta = l => { for (const d of l) {
          const q1 = d.q.replace(/(?<![a-zà-ú\d])(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)(?![a-zà-ú\d])/gi, ' '); if (d.q && (righe.some(r => parlaDi(r, d.q) || (parole(q1).length && coperte(q1, r.nome) === parole(q1).length)) || taskCome(righe, d.q) || (d.v && taskCome(righe, d.n)) || routineFor(qui.k).some(t => !vuoleRap(t) && coperte(d.q, nomeTappa(t)) === parole(d.q).length))) continue;
          const y = cercaLavoro(d, qui); if (!d.q && !y) { if (!vecchia) R.no.push(p.grezzo); continue; } const o = ordLavoro(d, y, v, qui); if (!R.ord.some(e => e.c === o.c)) metti(o);
        } };
        const n1 = pezzi_[pezzi_.indexOf(p) + 1], p0 = pezzi_[pezzi_.indexOf(p) - 1]; if (ultimoP && !ultimoP.g) porta(lavoroPrima(p0, p));
        const tieni = []; ultimoP = null; restoP = false; if (tema && tema.fatta && /(?<!non\s+)(?<![a-zà-ú])(?:l'|l[aeio]\s+)\s*ho\s+(?:\S+\s+)?(?:finit|terminat|completat|conclus|chius)/i.test(p.grezzo) && !fattaT(findTask(tema.sua) || {})) tema.anche = false;
        for (const y of p.grezzo.split(/([,]|(?<![a-zà-ú])(?:e|poi|ma|per[òo]|mentre)(?![a-zà-ú]))/i)) {
          if (!y.trim() || /^(?:,|e|poi|ma|per[òo]|mentre)$/i.test(y.trim())) { tieni.push(y); continue; }
          const g = quale_(y), nega = /(?<![a-zà-ú])non(?![a-zà-ú])/i.test(y), quasi = AVVIATA_R.test(y), daF = /(?<![a-zà-ú])(?:va|vanno|andr[àa]|deve\s+essere)\s+[a-zà-ú]+(?:at|it|ut|tt|us)[oaie](?![a-zà-ú])/i.test(y), fatto = FATTA.test(y) && !nega && !daF, lho = !g && fatto && !quasi && /^\s*(?:invece\s+)?(?:l'|l[aei]\s+)\s*(?:ho|abbiamo)(?![a-zà-ú])/i.test(y); if (g) tema = riga(g); const c = tema && tema.c;
          ultimoP = { t: y, g: g }; restoP = ILRESTO_R.test(y.trim().replace(/^(?:invece|allora)\s+/i, ''));
          if (tema && quasi && !NIENTE_R.test(y)) avviate.add(c); if (tema && NIENTE_R.test(y)) { tema.non = true; niente.add(c); avviate.delete(c); } else if (g && fatto) { tema.non = false; niente.delete(c); }
          if (g && fatto && !quasi && !(g.ev && altroNome(fr, g.nome))) { const w = parole(y).filter(q => !/^(?:complet|finit|fatt|termin|ogg|anch)/.test(q)); if (w.length && coperte(w.join(' '), g.nome) / w.length >= .5) R.su.add(c); }
          if (lho && tema && tema.r) { R.su.add(c); tema.non = false; niente.delete(c); via(); } if (tema && (p.ripenso || g || lho) && fatto && !quasi) { const o = ordDi(c); if (o && (p.ripenso || o.modo === 'sposta')) { senzaOrd(c); R.su.add(c); via(); } R.togli = R.togli.filter(q => norma(q) !== c); }
          const D = dettoDove(y), sD = D.sp, futuro = sD.kk.some(k => k > oggiK()) || sD.ss.length || !!sD.parte; if (sD.kk.length && sD.kk[0] > oggiK()) kFr = sD.kk[0];
          if (!g && !fatto && sD.kk.some(k => k >= oggiK()) && /(?<![a-zà-ú])(?!(?:dopo|sono|solo|questo|tardi|mercoled|sabato|primo|secondo|pomeriggio|tempo|giorno|lavoro)(?![a-zà-ú]))[a-zà-ú]{3,}o(?![a-zà-ú])/i.test(D.resto) && !nega) { R.no.push(y); continue; } if (!tema || !tema.r) { tieni.push(y); continue; }
          /* «X non serve piu'» e' tolta; «X rimandato a domani», «X domani» e «non ce l'ho fatta, domani» e' rimandata */
          if (/(?<![a-zà-ú])non\s+(?:mi\s+|ci\s+)?(?:serv\w+|interessa)(?:\s+più(?![a-zà-ú])|\s*$)|(?<![a-zà-ú])non\s+(?:l[aoei]\s+)?(?:faccio|facciamo|devo\s+fare?|si\s+fa)\w*\s+più(?![a-zà-ú])/i.test(y)) { via(); cancella(tema.r); continue; }
          if (g && /(?<![a-zà-ú])(?:tolt|cancellat|eliminat)[oa](?![a-zà-ú])/i.test(y) && !nega) { via(); if (/(?<![a-zà-ú])tolt/i.test(y) && !POOL_R.test(y)) leva_(tema.r); else cancella(tema.r); continue; } if (g && daF && futuro) { via(); const m = /(?:finit|complet|termin|conclus)/i.test(y) ? 'continua' : 'sposta'; diRiga(tema.r, { modo: m, sp: sD, spunta: m === 'continua' }); continue; }
          const r = D.resto.replace(SOLO_R, ' ').trim(), solaCoda = !g && tema.non && futuro && !r, nudo = g && futuro && !nega && !fatto && parole(r).length && coperte(r, g.nome) === parole(r).length;
          if (solaCoda || nudo || (g && futuro && /(?<![a-zà-ú])(?:rimandat|spostat|rinviat|slittat|posticipat)[oaie](?![a-zà-ú])/i.test(y) && !/(?<![a-zà-ú])non\s+(?:l'|l[aei]\s+)?(?:ho|è|sono)\s+(?:stat\w\s+)?(?:rimandat|spostat|rinviat)/i.test(y))) { via(); diRiga(tema.r, { modo: 'sposta', sp: sD }); continue; }
          if (g && futuro && !fatto && !nega) { via(); R.no.push(y); continue; } tieni.push(y);
        }
        /* «…e il preventivo lo rimando»: quel nome e' del verbo dopo. «Ieri ho lavorato a» non e' di questa sessione */
        const suoT = ultimoP && ultimoP.g ? tema : null, lav = p0 && /(?<!(?<![a-zà-ú])d[ia]\s)(?<![a-zà-ú])ieri(?:\s+[a-zà-ú]+)?\W*$/i.test(p0.grezzo) ? '' : n1 && (n1.pron || /^\s*(?:non\s+)?(?:l'|l[aeio]\s+)\s*ho(?![a-zà-ú])/i.test(n1.grezzo)) ? p.grezzo.replace(/(?:,|\s(?:e|poi|ma|mentre))\s+(?:(?:poi|invece|anche)\s+)?(?:il|lo|la|l'|i|gli|le)[\s']\s*[^,]{2,60}$/i, '') : p.grezzo;
        porta(lavoroDetto(lav));
        if (suoT) tema = suoT;
        ultimoG = tieni; dico += tieni.join(''); continue;
      }
      const d = dettoDove(p.t, kFr), at = attributi(d.resto); let sp = d.sp; if (!sp.ore && ['metti', 'sposta', 'cont', 'devo'].includes(p.tipo) && !routineFor(sp.kk[0] || oggiK()).some(t => !vuoleRap(t) && parole(at.resto).length && coperte(nomeTappa(t), at.resto) && !taskCome(righe, PULITO(at.resto.replace((oreIn(at.resto) || { m: '' }).m, ' '))))) { const o = oreIn(at.resto); if (o) { sp.ore = o.a > o.da ? { da: o.da, a: o.a } : { da: o.da }; at.resto = at.resto.replace(o.m, ' '); } } if (sp.kk.length) kFr = p.tipo === 'devo' ? sp.kk[0] : null; else if (kFr && !sp.pool && (p.tipo === 'metti' || p.tipo === 'devo' || !vuotoSp(sp)) && !(p.pron && vuotoSp(sp))) sp.kk = [kFr];
      const ogg = PULITO(at.resto), grezza = at.resto.replace(/^[\s,:;.]+|[\s,:;.]+$/g, '').replace(/^(?:e|poi)\s+/i, '').replace(/\s+(?:e|poi|invece|quindi|ma)$/i, ''), detto = !vuotoSp(sp), pr = p.pron || QUESTA_R.test(grezza) || (!parole(ogg).length && norma(ogg).length < 3), anche = /(?<![a-zà-ú])anche(?![a-zà-ú])/i.test(p.grezzo), invece = /(?<![a-zà-ú])invece(?![a-zà-ú])/i.test(p.grezzo), seg = SEGUITO_R.exec(grezza), nuovaD = NUOVA_R.test(p.grezzo);
      if (p.tipo === 'solo') {
        via(); if (/(?<![a-zà-ú])(?:lascia\w*|niente|fa\s+niente|non)(?![a-zà-ú])|no[\s,]*$/i.test(p.grezzo) && !detto) { if (/(?<![a-zà-ú])ho(?![a-zà-ú])/.test(p.t)) dico += ' ' + p.t; else if (ultimo) { ultimo(); ultimo = null; } }
        else if (detto && R.ord.length) { const u = R.ord.includes(tema) ? tema : R.ord[R.ord.length - 1]; u.sp = unisci(u.sp, sp); } else if (p.t.trim()) dico += ' ' + p.t; continue;
      }
      if (p.tipo === 'metti' && !p.pron && /(?<![a-zà-ú])come\s+(?:fatt|finit|complet)[a-z]*\s*$/i.test(at.resto)) { const r = quale_(at.resto); if (r) { via(); R.su.add(norma(r.nome)); tema = riga(r); continue; } }
      if (p.tipo === 'spunta') { via(); const r = pr ? tema && tema.r : taskCome(righe, ogg) || quale_(ogg); if (r) { R.su.add(norma(r.nome)); R.giu.delete(norma(r.nome)); tema = riga(r); tema.non = false; } else if (tema && tema.qui) R.su.add(tema.c); else R.no.push(p.grezzo); continue; }
      /* «togli la spunta al follow up»: resta qui, da fare */
      if (p.tipo === 'togli' && /(?<![a-zà-ú])la\s+spunta(?![a-zà-ú])/i.test(at.resto)) { via(); const q = PULITO(at.resto.replace(/(?<![a-zà-ú])la\s+spunta(?:\s+(?:a|da|di|al|dal|del|all[aoe']?|dall[aoe']?|dell[aoe']?)(?![a-zà-ú]))?/i, ' ')), r = parole(q).length ? taskCome(righe, q) || quale_(q) : tema && tema.r; if (r) { R.giu.add(norma(r.nome)); R.su.delete(norma(r.nome)); tema = riga(r); } else R.no.push(p.grezzo); continue; }
      if (p.tipo === 'togli' && /(?<![a-zà-ú])(?:dal|nel)\s+(?:weekly|report|rapporto\s+settimanale)/i.test(at.resto)) { via(); const f = p.grezzo.replace(/^[\s,]*(?:(?:e|poi)\s+)*/i, '').replace(/[\s,]+$/, ''); R.ord.push({ modo: 'altro', frase: f, c: 'altro ' + norma(f) }); continue; }
      /* un cambio della giornata, non una task: «sposta la cena alle 21», «metti domani dalle 10 alle 12 riunione» */
      const kG = sp.kk[0] || oggiK(), punti = kG < oggiK() ? [] : routineFor(kG).filter(t => !vuoleRap(t)).map(nomeTappa), qT = !p.pron && parole(ogg).length ? taskCome(righe, ogg) || (z => (z && coperte(ogg, z.nome) === parole(ogg).length ? z : null))(quale_(ogg)) : null, ogS = (o => PULITO(o ? at.resto.replace(o.m, ' ') : at.resto))(oreIn(at.resto)), suPunto = !p.pron && !qT && parole(ogS).length && punti.some(x => coperte(ogS, x) / parole(ogS).length >= .75);
      if ((p.tipo === 'altro' && !at.rank && !at.cl) || (!p.pron && ((['sposta', 'togli', 'metti'].includes(p.tipo) && suPunto && !/(?<![a-zà-ú])task(?![a-zà-ú])/i.test(p.grezzo) && (p.tipo !== 'metti' || !!oreIn(p.t))) || (p.tipo === 'metti' && sp.ore && sp.ore.a && !sp.ss.length)))) {
        via(); SESS_R.lastIndex = 0; const G = routineFor(kG).filter(q => vuoleRap(q) && !eGold(q)), f = p.grezzo.replace(/^[\s,]*(?:(?:e|poi|quindi)\s+)*/i, '').replace(SESS_R, (t, a, b, c, l, nm, num) => { const z = !a && !b && (c || num) && (G.find(q => numS(q) === ORDN(c || num)) || (ORDN(c || num) === 1 && G[0])); return z ? ' ' + ({ s2: 'sessione 2', s3: 'sessione 3', s4: 'quarta sessione' }[z.id] || nomeTappa(z)) : t; }).replace(/[\s,.;]+$/, '').trim();
        const o = { modo: 'altro', frase: f.replace(/^(\S+)\s*/, (_, w) => w + ' ' + (p.testa ? p.testa.trim() + ' ' : sp.kk.length && !giornoIn(f) ? giornoF(sp.kk[0]) + ' ' : '')), c: 'altro ' + norma(p.grezzo) }; R.ord.push(o); ultimo = () => { R.ord = R.ord.filter(y => y !== o); }; continue;
      }
      if (p.tipo === 'togli') {
        via(); const pool = POOL_R.test(p.t), lv = LEVA_V.test(p.v) && !pool, fuori_ = lv ? leva_ : cancella, testo = at.resto.replace(POOL_R, ' ').replace(DAQUI_R, ' ').replace(/(?<![a-zà-ú])d(?:a|al|alla|all')\s*$/i, ' '), og2 = PULITO(testo), pr2 = p.pron || QUESTA_R.test(testo.trim()) || (!parole(og2).length && norma(og2).length < 3);
        if (lv && ILRESTO_R.test(testo.trim())) { R.tutte = { leva: true }; continue; }
        if (pr2) { if (tema && tema.r) fuori_(tema.r); else if (tema && tema.qui) { const r = righe.find(y => norma(y.nome) === tema.c); if (r) fuori_(r); } else if (tema && R.ord.includes(tema)) R.ord = R.ord.filter(y => y !== tema); else R.no.push(p.grezzo); continue; }
        if (lv) {
          /* dove la tolgo: qui, o nella sessione o nel giorno che ha detto */
          const k1 = sp.kk[0] || (sp.ss.length ? oggiK() : null), t1 = k1 && sp.ss.length ? sessDetta(k1, sp.ss[0]) : null, li = k1 && (k1 !== qui.k || (sp.ss.length && (!t1 || t1.id !== qui.id)));
          for (const q of nomiQui(testo)) {
            const r = !li && (taskCome(righe, q) || migliore(righe, y => y.nome, q) || (z => (z && coperte(q, z.nome) === parole(q).length ? z : null))(quale_(q))); if (r) { leva_(r); continue; }
            const x = li && sp.ss.length && !t1 ? null : taskCome(tstore.tasks.filter(y => !y.evento && y.giorno && y.giorno >= oggiK() && !fattaT(y) && (!li || (y.giorno === k1 && (!t1 || gwsDi(y.gws).includes(t1.gws))))), q);
            if (x) metti({ modo: 'leva', nome: x.nome, id: x.id, c: '#' + x.id, g: t1 && li ? t1.gws : null, sp: null }); else { const y = taskCome(tstore.tasks.filter(e => !e.evento && !e.giorno && !fattaMenu(e)), q); R.no.push(y ? '=' + y.nome + ': è già nella pool' : p.grezzo); }
          } continue;
        }
        for (const q of nomiQui(testo)) {
          if (pool) { const x = taskCome(tstore.tasks.filter(y => !y.evento && !y.giorno && !fattaMenu(y)), q); if (x) { metti({ modo: 'via', nome: x.nome, id: x.id, c: '#' + x.id, sp: null }); continue; } }
          const r = !detto && (taskCome(righe, q) || migliore(righe, y => y.nome, q) || (z => (z && coperte(q, z.nome) === parole(q).length ? z : null))(quale_(q))); if (r) { cancella(r); continue; }
          const dv = detto ? risolvi(sp, qui).dove : [], x = taskCome(tstore.tasks.filter(y => !y.evento && !fattaT(y) && (!dv.length || dv.some(z => z.k === y.giorno && (!sp.ss.length || gwsDi(y.gws).includes(z.g))))), q); if (x) metti({ modo: 'via', nome: x.nome, id: x.id, c: '#' + x.id, sp: null }); else R.no.push(q);
        } continue;
      }
      const cont = p.tipo === 'cont', sposta = p.tipo === 'sposta', solo = !detto && (at.rank || at.cl), farla = cont && /^fa/.test(p.v), agg = { sp: detto ? sp : null, rank: at.rank, cl: at.cl, piu: anche, ripenso: p.ripenso };
      /* prosegue o rimandata: conta quello che ha detto di averci fatto. «Anche» prosegue, «invece» rimanda */
      const senso = T => (T && (T.modo === 'leva' || T.tolta) ? (cont && !farla && avviate.has(T.c) ? 'continua' : 'sposta') : sposta || (invece && !cont) ? 'sposta' : anche ? 'continua' : T && T.modo && T.modo !== 'cambia' ? (cont && !farla ? 'continua' : T.modo) : cont ? (farla || (T && T.non) ? (T && avviate.has(T.c) ? 'continua' : 'sposta') : 'continua') : T && T.non ? 'sposta' : 'continua');
      const ordina = (T, r) => { const m = solo ? 'cambia' : senso(T), q = detto || solo ? agg : Object.assign(agg, { sp: PROSS() }); diRiga(r, Object.assign({}, q, { modo: m, spunta: m === 'continua' && !(anche && T && T.non) })); };
      if (p.tipo !== 'devo' && !p.ric && !nuovaD && (pr || seg)) {
        const r = seg && seg[1] ? taskCome(righe, seg[1]) || quale_(seg[1]) : null; if (r) tema = riga(r); else if (p.pron && !seg && parole(ogg).length) { const y = quale_(ogg); if (y && coperte(ogg, y.nome) === parole(ogg).length) tema = riga(y); } via();
        const pz = p.pron && !parole(ogg).length ? ultimoP : null; ultimoP = null;
        if (pz && restoP && !(tema && avviate.has(tema.c)) && (cont || sposta)) { restoP = false; dico = dico.slice(0, dico.length - ultimoG.join('').length) + ultimoG.slice(0, ultimoG.lastIndexOf(pz.t)).join(''); R.tutte = detto ? sp : PROSS(); continue; }
        if (pz && restoP && ultimoG.includes(pz.t)) dico = dico.slice(0, dico.length - ultimoG.join('').length) + ultimoG.slice(0, ultimoG.lastIndexOf(pz.t)).join('');
        if (pz && !pz.g && !restoP && (detto || sposta) && /^\s*(?:invece\s+)?(?:il|lo|la|l'|i|gli|le|un[ao]?)[\s']/i.test(pz.t) && !FATTA.test(pz.t) && !AVVIATA_R.test(pz.t) && !/(?<![a-zà-ú])(?:non|è|parte)(?![a-zà-ú])/i.test(pz.t) && parole(pz.t).length && parole(pz.t).length < 6) {
          const q = PULITO(pz.t), y = taskCome(tstore.tasks.filter(e => !e.evento && !fattaT(e)), q); metti(Object.assign({}, agg, y ? { modo: 'sposta', nome: y.nome, id: y.id, c: '#' + y.id } : { modo: 'nuova', nome: q, c: '+' + norma(q), frase: fr }, { sp: detto ? sp : PROSS() })); continue;
        }
        if (ILRESTO_R.test(grezza) && (sposta || !tema)) { R.tutte = detto ? sp : PROSS(); continue; }
        if (!tema) { if (!cont) R.no.push(p.grezzo); continue; }
        if (!detto && !solo && !sposta && !(cont && !p.inf)) { if (!cont && !tema.modo) R.no.push(p.grezzo); continue; }
        if (tema.fatta) { tema.poi = unisci(tema.poi, detto ? sp : PROSS()); if (at.rank) tema.rank = at.rank; if (at.cl) tema.cl = at.cl; continue; }
        if (tema.modo && !tema.qui) { const o = tema, era = Object.assign({}, o); ultimo = () => Object.assign(o, era); if (detto || sposta) o.sp = unisci(o.sp, detto ? sp : PROSS(), anche && detto && !stessoSp(o.sp, sp, qui)); if (at.rank) o.rank = at.rank; if (at.cl) o.cl = at.cl; continue; }
        const rr = tema.r || righe.find(y => norma(y.nome) === tema.c); if (rr) ordina(tema, rr); else R.no.push(p.grezzo); continue;
      }
      if (sposta && ILRESTO_R.test(grezza)) { via(); R.tutte = detto ? sp : PROSS(); continue; }
      const nomi = nomiQui(at.resto); if (!nomi.length) { if (p.tipo !== 'devo') { via(); R.no.push(p.grezzo); } continue; }
      for (let q of nomi) {
        const suo = p.tipo === 'devo' ? righe.find(y => norma(y.nome) === norma(q) && niente.has(norma(q))) : !nuovaD && !p.ric && (taskCome(righe, q) || (r => (r && coperte(q, r.nome) === parole(q).length ? r : null))(quale_(q))); if (suo) { via(); const g = ordDi(norma(suo.nome)), T = g || riga(suo); tema = T; if (detto || solo || sposta || (cont && !p.inf)) ordina(p.tipo === 'devo' ? { non: true } : T, suo); else if (!cont) R.ord.push({ modo: 'nuova', nome: suo.nome, c: '+' + norma(suo.nome), sp: null }), R.ord.pop(); continue; }
        if (sposta || (solo && p.tipo !== 'devo')) { const x = taskCome(tstore.tasks.filter(y => !y.evento && !fattaT(y)), q); if (x) { via(); metti(Object.assign({}, agg, { modo: solo ? 'cambia' : 'sposta', nome: x.nome, id: x.id, c: '#' + x.id, sp: detto ? sp : solo ? null : PROSS() })); } else if (/^port/.test(p.v)) dico += p.grezzo; else { via(); R.no.push(p.grezzo); } continue; }
        if (cont) { if (!detto && !/devo|dovr/i.test(p.grezzo.slice(0, 8))) { dico += p.grezzo; continue; } const gr = at.resto.replace(/^[\s,]*(?:(?:e|poi|a|di)\s+)*|[\s,.]+$/gi, ''); if (nomi.length === 1 && gr) q = gr; q = maiu((/^(?:continu|riprend|prosegu)/.test(p.v) ? 'continuare ' : /^(?:complet)/.test(p.v) ? 'completare ' : 'finire ') + q[0].toLowerCase() + q.slice(1)); }
        /* «domani devo controllare» da solo parla dell'ultima cosa nominata */
        if (p.tipo === 'devo' && parole(q).length === 1 && /(?:are|ere|ire)$/i.test(q) && tema) q += ' ' + tema.nome[0].toLowerCase() + tema.nome.slice(1);
        via(); metti(Object.assign({}, agg, { modo: 'nuova', nome: q.slice(0, 200), c: '+' + norma(q), devo: p.tipo === 'devo', detta: nuovaD || p.tipo === 'devo', nuovaD: /(?<![a-zà-ú])(?:nuov[ao]|un'altra)(?![a-zà-ú])/i.test(p.grezzo), frase: fr, sp: detto || p.tipo !== 'devo' ? agg.sp : { kk: [], ss: [], pool: true } }));
      }
    }
    if (vecchia) { R.ord = prima.ord.map(([o, e]) => Object.assign(o, e)); R.no = prima.no; R.togli = prima.togli; R.tutte = prima.tutte; } resto += dico + sep;
  }
  /* «domani devo controllare, aggiungi … controllare che il cambio sia avvenuto»: e' una cosa sola */
  R.ord = R.ord.filter(o => !(o.devo && R.ord.some(y => y !== o && y.modo === 'nuova' && !y.devo && y.frase === o.frase && parole(o.nome).length && stessaP(parole(o.nome)[0], parole(y.nome)[0] || ''))));
  if (toccato) R.resto = resto; return R;
}
const stessoSp = (a, b, qui) => { if (!a || !b) return false; const x = risolvi(a, qui).dove, y = risolvi(b, qui).dove; return y.every(d => x.some(z => z.k === d.k && z.g === d.g)); };
/* dove va, corto: «oggi · 1° GW» */
const giornoB = k => (k === oggiK() ? 'oggi' : k === kPiu(oggiK(), 1) ? 'domani' : k === kPiu(oggiK(), -1) ? 'ieri' : corto(k).split(' ').slice(0, 2).join(' '));
const doveB = l => { if (!l.length) return 'pool'; const d = l[0], t = routineFor(d.k).find(x => x.gws === d.g); return giornoB(d.k) + ' · ' + (t ? corteS(nomeTappa(t)) : '?') + (l.length > 1 ? ' +' + (l.length - 1) : ''); };
/* mette una task dove ho detto. `anche` = resta pure dov'e': nello stesso giorno e' la stessa task con una sessione in piu', in un altro
   giorno una sua copia legata da PV.serie, come fa mettiSessioni */
function mettiDove(y, dove, anche) {
  const per = new Map(); for (const d of dove) per.set(d.k, [...new Set((per.get(d.k) || []).concat(d.g))]);
  const nata = k => { const z = { id: newId(), nome: y.nome, desc: y.desc || '', rank: y.rank, cliente: y.cliente || null, giorno: k, gws: null, creata: new Date().toISOString() }; tstore.tasks.push(z); PV.serie[z.id] = PV.serie[y.id] = PV.serie[y.id] || 's' + newId(); if ((PV.speciali.report || {})[y.id]) PV.speciali.report[z.id] = 1; return z; };
  let mia = !anche; if (mia) { togliSpunte(y); delete PV.orari[y.id]; delete PV.ordine[y.id]; y.giorno = null; y.gws = null; delete y.fatta; } if (!per.size) { if (anche && !serieDi(y.id).some(z => !z.giorno && !z.fatta)) nata(null); return; }
  for (const [k, g] of per) { let z = serieDi(y.id).find(q => q.giorno === k); if (!z) { z = mia ? y : nata(k); mia = false; z.giorno = k; z.gws = null; } z.gws = [...new Set(gwsDi(z.gws).concat(g))].sort((a, b) => a - b); delete z.fatta; }
  if (mia) { tstore.tasks = tstore.tasks.filter(z => z !== y); delete PV.serie[y.id]; }
}
/* i cambi della giornata detti nel rapporto passano dalle regole del campo. La Routine fissa non si tocca */
function altroRap(o, az) {
  baseNo = true; try { az = az || regole({ tipo: 'centrale' }, o.frase); } catch (e) { az = [ko('')]; } finally { baseNo = false; }
  return az.filter(a => !a.muta).map((a, n) => { if (SENZA_S(a)) mettiSubito(a, o.frase || ''); if (!pronta(a)) return { ko: true, txt: a.ko && a.txt ? a.txt : 'Non ho capito: «' + (o.frase || a.txt || '') + '»' }; const m = / · (?:solo )?([^·]+)$|, (oggi|domani|[a-zì]+ \d+ [a-z]+)$/.exec(a.txt); return { nome: m ? a.txt.slice(0, m.index) : a.txt, dove: m ? (m[1] || m[2]).replace(/^([a-zì]{3})[a-zì]* (\d+) [a-z]+$/, '$1 $2') : '', c: o.c + ' ' + n, az: a }; });
}
/* la task con quel nome che sta nella pool, se c'e' */
const poolCon = n => tstore.tasks.find(x => !x.evento && !x.giorno && !fattaMenu(x) && norma(x.nome) === norma(n));
/* detto a parole nel rapporto («cancella», «non serve piu'», «togli dalla pool»): se sta anche in altre sessioni resta li', se no si elimina */
function levaTask(k, t, e) {
  const y = e.task, g = gwsDi(y.gws).filter(w => w !== t.gws); if (!g.length) segnaCanc(y); setCheck(k, e.id, false);
  if (g.length) y.gws = g; else { tstore.tasks = tstore.tasks.filter(w => w !== y); delete PV.orari[y.id]; delete PV.ordine[y.id]; delete PV.serie[y.id]; } prCache = {};
}
/* quello che risponde Claude diventa gli stessi ordini. Vale la sua lettura, non si somma a quella delle regole (Simone, 29 dicembre 2026):
   qui si controlla solo che stia nei limiti. Gli id devono esistere, la sessione libera la trova il codice, si elimina solo se l'ho detto
   chiaro, una «nuova» con lo stesso nome di una task di qui e' quella, e la sessione si chiude solo con la sua quota */
function ordiniClaude(D, L, qui, v) {
  const righe = previste(qui.k, routineFor(qui.k).findIndex(x => x.id === qui.id)).filter(r => !r.ferma), out = { stati: new Map(Object.entries(D.stati || {}).map(([n, s]) => [norma(n), s])), togli: [], ord: [], no: [], tutte: null, resto: v }, su = c => out.ord.find(o => o.c === c && o.qui);
  const frasiDi = n => v.split(/[.;!?\n]+/).filter(f => coperte(n, f)), nonDetto = n => frasiDi(n).some(f => NONTOGLI_R.test(f)), elimina = (n, c, id) => { const l = L.ord.find(o => (id ? o.id === id : o.qui && o.c === c)); if (l) return l.modo === 'via'; return L.togli.some(y => norma(y) === c) || frasiDi(n).some(f => ELIMINA_R.test(f) && !/(?<![a-zà-ú])(?:togli|tolg|lev[ao]|rimuov)/i.test(f)); };
  const levaQui = r => { const c = norma(r.nome); if (!su(c)) out.ord.push({ modo: 'leva', nome: r.nome, c: c, qui: true, sp: null }); };
  for (const n of D.togli || []) { if (nonDetto(n)) continue; if (elimina(n, norma(n))) out.togli.push(n); else { const r = righe.find(y => norma(y.nome) === norma(n)); if (r) levaQui(r); } }
  const dove = x => { const t = x.punto && (puntoDi(x.giorno || oggiK(), x.punto) || {}), s = x.dopo || x.libera || !x.punto ? [] : [{ s: 'id', id: x.punto }]; if (x.punto && !x.dopo && !x.libera && !(t && lavoro(t))) return x.giorno ? { kk: [x.giorno], ss: [], dopo: '', prima: '', parte: null, ore: null } : null; if (!x.giorno && !s.length && !x.dopo && !x.libera && !x.da) return null; const da = minutiR(x.da), a = minutiR(x.a); return { kk: /^\d{4}-\d\d-\d\d$/.test(x.giorno) ? [x.giorno] : [], ss: x.libera && !x.dopo ? [{ s: 'lib' }] : s, dopo: x.dopo || '', prima: '', parte: null, ore: da == null ? null : a > da ? { da: da, a: a } : { da: da }, pool: false }; };
  for (const x of D.azioni || []) {
    const T = /^task_/.test(x.tipo), y = T && x.id ? tstore.tasks.find(z => z.id === x.id && !z.evento) : null, r = T && (y ? righe.find(z => norma(z.nome) === norma(y.nome) && y.giorno === qui.k) : x.nome && x.tipo !== 'task_nuova' ? taskCome(righe, x.nome) : null), at = { rank: /^[ABC]$/.test(x.importanza) ? x.importanza : '', cl: CLIENTI.some(c => c.id === x.cliente) ? x.cliente : null };
    if (x.tipo === 'domanda') { out.no.push(x.nome || x.testo); continue; } if (x.tipo === 'resoconto' || (/^spunta/.test(x.tipo) && x.punto === qui.id)) continue;
    /* una riga di qui, detta anche fra le azioni: vale lo stato che le ha dato */
    if (r && (x.tipo === 'task_fatta' || x.tipo === 'task_riapri')) { const c = norma(r.nome); if (!/^(?:non_)?fatta$/.test(out.stati.get(c))) out.stati.set(c, x.tipo === 'task_fatta' ? 'fatta' : 'non_fatta'); continue; }
    /* lavoro fatto qui che non era in elenco: la task sua, o una nuova gia' fatta. «Prosegue» detto di una task di altrove: fatta qui, e anche la' */
    if (!r && ((x.tipo === 'task_fatta' && (y || x.nome)) || (x.tipo === 'task_continua' && y))) {
      const o = ordLavoro({ q: x.nome, fin: x.tipo === 'task_fatta' }, y || cercaLavoro({ q: x.nome }, qui), v, qui), p = x.tipo === 'task_continua' && !(x.giorno === qui.k && x.punto === qui.id) ? dove(x) : null; if (p) o.poi = p; if (!out.ord.some(e => e.c === o.c)) out.ord.push(Object.assign(o, at.rank && { rank: at.rank }, at.cl && { cl: at.cl })); continue;
    }
    if (x.tipo === 'task_nuova') {
      const nome = maiu(String(x.nome || '').trim().slice(0, 200)); if (!nome) continue; const ris = righe.find(q => norma(q.nome) === norma(nome)), frase = v.split(/[.;\n]+/).filter(f => coperte(nome, f)).join(' ');
      if (ris && !NUOVA_R.test(frase)) { const c = norma(ris.nome); if (!su(c)) out.ord.push(Object.assign({ modo: 'continua', nome: ris.nome, c: c, qui: true, sp: dove(x) || PROSS() }, at)); continue; }
      out.ord.push(Object.assign({ modo: 'nuova', nome: nome, c: '+' + norma(nome), sp: x.punto === qui.id && (!x.giorno || x.giorno === qui.k) && !x.dopo && !x.libera ? null : dove(x) || { pool: true }, nuovaD: /(?<![a-zà-ú])(?:nuov[ao]|un'altra)(?![a-zà-ú])/i.test(frase), desc: String(x.testo || '').slice(0, 2000), rep: (x.elenco || []).some(q => /^weekly/i.test(q)), frase: frase }, at)); continue;
    }
    const modo = { task_continua: 'continua', task_sposta: 'sposta', task_pool: 'sposta', task_togli: 'via', task_via: 'leva' }[x.tipo];
    if ((modo === 'via' || modo === 'leva') && nonDetto(r ? r.nome : y ? y.nome : '')) continue;
    if (modo) {
      const sp = x.tipo === 'task_pool' ? { pool: true } : dove(x) || PROSS();
      if (r) { const c = norma(r.nome); out.ord = out.ord.filter(o => o.c !== c || !o.qui); out.togli = out.togli.filter(n => norma(n) !== c); if (modo === 'leva' || (modo === 'via' && !elimina(r.nome, c))) levaQui(r); else if (modo === 'via') out.togli.push(r.nome); else out.ord.push(Object.assign({ modo: modo, nome: r.nome, c: c, qui: true, spunta: modo === 'continua', sp: sp }, at)); continue; }
      if (!y) { out.no.push(x.nome || 'task'); continue; } if (modo === 'leva' || (modo === 'via' && !elimina(y.nome, norma(y.nome), y.id))) { const t1 = x.punto && y.giorno && puntoDi(y.giorno, x.punto); if (!y.giorno) out.no.push('=' + y.nome + ': è già nella pool'); else if (!out.ord.some(o => o.id === y.id)) out.ord.push({ modo: 'leva', nome: y.nome, id: y.id, c: '#' + y.id, g: t1 && gwsDi(y.gws).includes(t1.gws) ? t1.gws : null, sp: null }); continue; } out.ord.push(Object.assign({ modo: modo, nome: y.nome, id: y.id, c: '#' + y.id, sp: modo === 'via' ? null : sp }, at)); continue;
    }
    let az = []; baseNo = true; try { az = [].concat(VoceIA.una(x, { tipo: 'centrale' })).filter(Boolean); } catch (e) { az = []; } finally { baseNo = false; } if (az.length) out.ord.push({ modo: 'altro', c: 'altro ' + x.tipo + norma([x.id, x.nome, x.punto, x.giorno, x.testo].join(' ')), az: az, frase: x.nome || '' });
  }
  return out;
}
const minutiR = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
function apriRapporto(k, t, detto) {
  const id = t.id, solo = diRou(t), qui = { k: k, id: id }, i = routineFor(k).findIndex(x => x.id === id), q = k + '|' + id; if (i < 0 || k > oggiK() || !isEditable(k)) return;
  const salvato = (PV.rapporti[k] || {})[id] || '', boz = bozzeR()[q], mano = new Map(), ferme = new Set(), leva = new Set(), scelte = new Map(), gira = new Map(), box = el('div', 'chiusura-box'), x = el('textarea', 'rapx'), ul = el('ul', 'vaz rvoci rapl'), st = el('p', 'rapst'), z = el('div', 'chiusura-btn'); let det = null, giro = 0, timer = null, attesa = null, letto = null, t0 = null;
  x.value = [boz != null ? boz : salvato, detto].filter(Boolean).join('\n'); x.placeholder = 'Detta o scrivi cosa hai fatto'; x.setAttribute('aria-label', 'Rapporto di ' + nomeTappa(t));
  const prime = previste(k, i).map(y => norma(y.nome)), posto = r => { const n = prime.indexOf(r.c); return n < 0 ? 999 : n; }, mia = [{ k: k, g: t.gws }];      /* l'elenco non si muove mentre parlo */
  /* gli ordini detti: si leggono una volta per testo, non a ogni tocco */
  const leggi = (v, D) => { if (letto && letto.v === v && letto.D === D) return letto.R; const L = leggiOrdini(piana(v), qui, piana(salvato)), R = D ? ordiniClaude(D, L, qui, v) : L; for (const o of R.ord) if (o.modo === 'altro') o.righe = altroRap(o, o.az); letto = { v: v, D: D, R: R }; return R; };
  const doveO = o => { const p = scelte.get(o.c); if (p) return { dove: p }; if (o.poi) { const w = risolvi(o.poi, qui); return Object.assign({}, w, { pool: false, dove: mia.concat(w.dove) }); } return o.sp ? risolvi(o.sp, qui) : { dove: mia }; };
  /* le spunte seguono il testo: quelle messe dal rapporto si tolgono se non lo dice piu', quelle messe a mano restano. Quali vengono dal testo
     e' scritto in PV.rapS; per un rapporto salvato prima si guarda se ne parla (Simone, 29 dicembre 2026) */
  const delTesto = r => { const s = ((PV.rapS || {})[k] || {})[id]; if (s) return s.includes(norma(r.nome)); if (!salvato) return false; t0 = t0 || new Set(leggiRap(piana(salvato), { k: k, id: id, da0: true }).filter(y => y.tg && y.on).map(y => norma(y.nome))); return t0.has(norma(r.nome)) || simile(r.nome, salvato) >= .5; };
  const frasiN = s => s.split(/[.;!?\n]+/).map(norma).filter(Boolean), resta = (r, v) => { const f = frasiN(salvato), g = f.filter(y => coperte(r.nome, y)), n = new Set(frasiN(v)); return (g.length ? g : f).every(y => n.has(y)); };
  const statoR = r => (r.ferma ? 'fatta, non si cambia' : !r.on ? 'da fare' : delTesto(r) ? 'spuntata dal rapporto di prima' : 'spuntata a mano');
  /* come sara' la sessione dopo «Salva»: com'era, piu' quello che ho detto, e per ultimo quello che ho toccato a mano */
  const righe = () => {
    const v = x.value.trim(), nuovo = v !== salvato.trim(), D = det && det.t === v ? det : null, zero = v && nuovo && !D ? nullaDetto(v) : 0, era = new Map(previste(k, i).map(r => [norma(r.nome), !!r.on])); let o = v && nuovo ? leggi(v, D) : { togli: [], ord: [], no: [], resto: v }; if (solo) o = { stati: o.stati, su: o.su, giu: o.giu, togli: [], ord: [], no: [], resto: o.resto };      /* nelle routine il testo spunta le righe e basta: niente ordini, niente task */
    const l = !v || !nuovo || D ? previste(k, i) : leggiRap(o.resto.trim() || ' ', { k: k, id: id, da0: true }).filter(r => r.tg && !(solo && r.nuova));
    /* quello che dice il testo di ogni riga: st = vera fatta, falsa non fatta, niente se non ne parla. Se Claude ha risposto lo dice lui */
    /* una frase finita fra gli ordini («non ce l'ho fatta a finire X») si rilegge nel testo intero */
    if (v && nuovo && !D && o.resto !== v) for (const y of leggiRap(piana(v), { k: k, id: id, da0: true })) { const r = y.tg && y.nega && l.find(e => e.nome === y.nome); if (r && r.nega === undefined && !r.on) r.nega = true; }
    const letta = l.some(r => r.on) || (o.su && o.su.size);
    for (const r of l) {
      r.c = norma(r.nome); if (solo) r.via = false; if (r.ferma) continue; const c0 = !!era.get(r.c);
      if (!nuovo) { r.daT = c0 && delTesto(r); continue; }
      if (D) r.st = { fatta: true, non_fatta: false }[o.stati.get(r.c)]; else if (v) r.st = o.giu && o.giu.has(r.c) ? false : r.nega ? false : r.on || (o.su && o.su.has(r.c)) ? true : zero === 2 || (zero && !letta) ? false : undefined;
      const suo = c0 && delTesto(r); r.on = r.st != null ? r.st : c0 && (!suo || (!D && !!v && resta(r, v))); r.daT = r.on && (suo || !c0);
    }
    for (const n of o.togli) { const a = norma(n), r = l.find(y => y.c === a) || migliore(l, y => y.nome, n); if (r && !r.ferma && !r.fissa && !r.ev) r.togli = true; }
    const ord = o.ord.flatMap(y => { const g = gira.get(y.c); if (!g) return [y]; const n = Object.assign({}, y); if (g === 'nuova') { return [Object.assign(n, { modo: 'nuova', c: '+' + y.c, qui: false, detta: true, nuovaD: true, era: y.c })]; } const w = l.find(e => e.c === g); return [Object.assign(n, { modo: 'continua', spunta: true, nome: w ? w.nome : y.nome, c: g, qui: true, era: y.c, id: null })]; });
    if (o.tutte) for (const r of l) if (!r.on && !r.togli && !r.ferma && !r.fissa && !r.ev && !ord.some(y => y.c === r.c)) ord.push(o.tutte.leva ? { modo: 'leva', nome: r.nome, c: r.c, qui: true, sp: null } : { modo: 'sposta', nome: r.nome, c: r.c, qui: true, sp: o.tutte });
    for (const y of ord) {
      if (y.modo === 'altro') { for (const a of y.righe) if (a.ko) l.push({ nome: a.txt, c: 'no ' + a.txt, muta: true }); else if (!ferme.has(a.c)) l.push({ nome: a.nome, c: a.c, altro: a.az, lab: a.dove }); continue; }
      if (ferme.has(y.c)) continue; const w = ['via', 'cambia', 'leva'].includes(y.modo) ? { dove: [] } : doveO(y);
      if (y.qui) { const r = l.find(e => e.c === y.c); if (!r || r.ferma || (y.modo === 'leva' && (r.fissa || r.ev))) continue; r.ord = y; r.w = w; r.togli = false; if (y.modo === 'leva') { r.leva = true; r.on = false; } else if (y.modo === 'sposta') r.on = false; else if (r.st === false && (D || (y.spunta && !aMeta(v, r.nome)))) { r.ord = Object.assign({}, y, { modo: 'sposta', spunta: false }); r.on = false; } else if (y.spunta) r.on = r.daT = true; continue; }
      if (y.id) { const e = findTask(y.id); if (e) l.push({ nome: e.nome, c: y.c, id: y.id, ord: y, w: w, togli: y.modo === 'via' }); continue; }
      const quiS = y.fatta ? w.dove.some(d => d.k === k && d.g === t.gws) : !w.no && !w.pool && w.dove.length === 1 && w.dove[0].k === k && w.dove[0].g === t.gws, gia = quiS && !y.nuovaD && l.find(e => e.c === norma(y.nome)); if (gia) { gia.togli = false; if (y.fatta && gia.st !== false) gia.on = gia.daT = true; continue; }
      const p = y.nuovaD ? null : 'sua' in y ? (y.sua ? findTask(y.sua) : null) : poolCon(y.nome) || (/^\S+(?:are|ere|ire)(?![a-zà-ú])/i.test(y.nome) ? null : taskCome(tstore.tasks.filter(e => !e.evento && !e.giorno && !fattaMenu(e)), y.nome)), c2 = w.dove.length && !y.nuovaD ? tstore.tasks.find(e => !e.evento && norma(e.nome) === norma(y.nome) && w.dove.every(d => e.giorno === d.k && gwsDi(e.gws).includes(d.g))) : null; if (c2 && salvato) continue;
      l.push({ nome: p ? p.nome : y.nome, c: y.c, on: !!y.fatta && quiS, daT: true, nuova: true, quiS: quiS, pool: p ? p.id : null, gia: !!c2, ord: y, w: w });
    }
    for (const n of o.no) l.push({ nome: n[0] === '=' ? n.slice(1) : 'Non ho capito: «' + maiu(n.replace(/^[\s,]*(?:(?:e|poi|quindi)\s+)*/i, '').replace(/[\s,.;]+$/, '')) + '»', c: 'no ' + n, muta: true });
    for (const r of l) { if (r.muta || r.altro) continue; if (leva.has(r.c) && !r.togli) { r.leva = true; r.ord = null; r.on = false; } const m = mano.get(r.c); if (m && !(m.on && m.v !== v && r.st === false)) { r.on = m.on; r.daT = false; if (r.on) { r.togli = false; if (r.leva) { r.leva = false; r.ord = null; } } } if (ferme.has(r.c)) { r.togli = false; if (r.nuova || r.id) r.salta = true; } if (r.on) r.salt = false; if (r.togli) r.on = false; }
    return l.filter(r => !r.salta).sort((a, b) => posto(a) - posto(b));
  };
  /* la × la toglie da qui: sta anche in un'altra sessione, o torna nella pool? */
  const suaT = r => childrenOf(k)[i].find(y => y.task && norma(y.task.nome) === r.c), restaIn = r => { const e = suaT(r), y = e && e.task; return !y || gwsDi(y.gws).some(g => g !== t.gws) || serieDi(y.id).some(q => q !== y && q.giorno && q.giorno >= oggiK()); };
  /* accanto al nome: «→» la stessa task va anche la', «+» una nuova; se il posto detto non c'e' lo dice */
  const viaId = r => { const y = findTask(r.id), g = gwsDi(y.gws), resta = (r.ord.g != null && g.some(q => q !== r.ord.g)) || serieDi(y.id).some(q => q !== y && q.giorno && q.giorno >= oggiK()); return resta ? 'via da ' + doveB((r.ord.g != null ? [r.ord.g] : g).map(q => ({ k: y.giorno, g: q }))) : '→ pool'; };
  const scritta = r => { if (r.altro) return r.lab; if (r.togli) return 'si cancella'; if (r.ord && r.ord.modo === 'leva' && r.id) return viaId(r); if (r.leva) return restaIn(r) ? '' : '→ pool'; const o = r.ord, w = r.w; if (!o) return ''; const piu = [w.dove.length && !w.no && o.sp && o.sp.ore && dentroOre(o.sp.ore, w.dove[0]) ? oraT(o.sp.ore) : '', o.rank, o.cl && (CLIENTI.find(c => c.id === o.cl) || {}).nome].filter(Boolean).join(' · '); if (o.modo === 'cambia') return piu; return (r.nuova && !(o.fatta && (o.sua || o.poi)) ? '+ ' : '→ ') + [doveB(o.poi && w.dove.length > 1 && !scelte.has(o.c) ? w.dove.slice(1) : w.dove), w.no || w.av || (r.gia ? 'c\'è già' : ''), piu].filter(Boolean).join(' · '); };
  const dentroOre = (ore, d) => { const l = routineFor(d.k), j = l.findIndex(y => y.gws === d.g); return j >= 0 && ore.da >= l[j].da && ore.da < fineTappa(l, j); };
  /* un tocco su dove va: la griglia delle sessioni che c'e' gia', e se somiglia a una di qui si sceglie se e' la stessa o una nuova */
  const scegli = r => {
    const o = r.ord, sel = selDi(null), c0 = el('div', 'chiusura-box'), z0 = el('div', 'chiusura-btn'), si = bt('btn btn-ok', '', () => { dlgPS.close(); const p = [...sel].flatMap(([d, g]) => [...g].sort((a, b) => a - b).map(n => ({ k: d, g: n }))); if (nu !== !!r.nuova) { const c1 = o.era || o.c; if (o.era) gira.delete(c1); else gira.set(c1, nu ? 'nuova' : sua.c); scelte.set(c1, p); scelte.set((nu ? '+' : '') + (nu ? c1.replace(/^\+/, '') : sua ? sua.c : c1), p); } else scelte.set(o.c, p); dis(); });
    let nu = !!r.nuova; const sua = r.nuova ? previste(k, i).filter(y => !y.ferma && !y.fissa && !y.ev && coperte(y.nome, r.nome)).map(y => ({ nome: y.nome, c: norma(y.nome) })).sort((a, b) => coperte(b.nome, r.nome) - coperte(a.nome, r.nome))[0] : r.ord.qui ? { nome: r.nome, c: r.c } : null;
    for (const d of r.w.dove) { if (!sel.has(d.k)) sel.set(d.k, new Set()); sel.get(d.k).add(d.g); }
    const conta = () => { const n = [...sel.values()].reduce((a, v) => a + v.size, 0); si.textContent = n ? 'Metti in ' + n + (n === 1 ? ' sessione' : ' sessioni') : 'Nella pool'; };
    c0.appendChild(el('h2', 'chiusura-tit', r.nome)); c0.appendChild(el('p', 'chiusura-day', 'Tocca tutte le sessioni che vuoi'));
    if (sua) { const w = el('div', 'psc rapsn'), b = [['Stessa task', false], ['Task nuova', true]].map(([n, val]) => { const e = bt('chip', n, () => { nu = val; pinta(); }, null, val ? n : 'Stessa task: ' + sua.nome); e.type = 'button'; w.appendChild(e); return [e, val]; }), pinta = () => { for (const [e, val] of b) { e.classList.toggle('sel', nu === val); e.setAttribute('aria-pressed', nu === val); } }; pinta(); c0.appendChild(w); }
    c0.appendChild(grigliaSess(sel, conta)); z0.appendChild(bt('btn', 'Annulla', () => dlgPS.close())); z0.appendChild(si); c0.appendChild(z0); conta(); dlgPS.textContent = ''; dlgPS.appendChild(c0); dlgPS.showModal();
  };
  /* le righe cambiate rispetto a com'erano */
  const tocca = () => { const era = previste(k, i); return righe().some(r => { const e = era.find(y => norma(y.nome) === r.c); return e && !!e.on !== !!r.on; }); };
  const dis = () => {
    ul.textContent = ''; for (const r of righe()) {
      if (r.muta) { ul.appendChild(el('li', 'nt', r.nome)); continue; }
      const va = r.leva || (r.ord && r.ord.modo === 'leva') || (r.ord && r.ord.modo === 'sposta' && !r.on), altrove = r.altro || r.id || (r.nuova && !r.quiS), ap = r.ord && r.w && !['cambia', 'via', 'leva'].includes(r.ord.modo) ? () => scegli(r) : null, li = el('li', (r.on ? 'si' : '') + (r.togli ? ' via' : '') + (va ? ' va' : ''));
      const b = bt('rv', '', () => { if (altrove) return ap && ap(); mano.set(r.c, { on: !r.on, v: x.value.trim() }); leva.delete(r.c); dis(); }); b.type = 'button'; if (!altrove) { b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !!r.on); } b.disabled = !!r.ferma; b.appendChild(el('i', null, '✓')); const s = el('span'); s.appendChild(el('u', null, r.nome)); b.appendChild(s);
      const d = scritta(r); if (d) { const e = el('small', ap && (r.w.no || r.w.av) ? 'no' : '', d); s.appendChild(document.createTextNode('\u2002 ')); s.appendChild(e); if (ap) { e.setAttribute('role', 'button'); e.tabIndex = 0; e.setAttribute('aria-label', r.nome + ' va in: ' + d.slice(2) + '. Cambia'); e.addEventListener('click', ev => { ev.stopPropagation(); ap(); }); e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); ap(); } }); } }
      li.appendChild(b);
      if (r.togli || r.leva || r.nuova || r.ord || r.altro) li.appendChild(bt('tk', r.nuova || r.altro ? '×' : '↺', () => { ferme.add(r.c); if (r.ord && r.ord.era) ferme.add(r.ord.era); leva.delete(r.c); dis(); }, null, (r.togli ? 'Non cancellare ' : r.nuova || r.altro ? 'Non aggiungere ' : 'Lascia com\'era ') + r.nome));
      else if (!r.ferma && !r.fissa && !r.ev) li.appendChild(bt('tk', '×', () => { leva.add(r.c); ferme.delete(r.c); mano.delete(r.c); dis(); }, null, 'Togli dalla sessione: ' + r.nome)); ul.appendChild(li);
    }
    if (!ul.childNodes.length) ul.appendChild(el('li', 'nt', 'Nessuna task in questa sessione')); ok.disabled = !!attesa || (!x.value.trim() && !salvato && (solo ? !tocca() && !previste(k, i).some(r => r.on) : !dayChecks(k)[id]) && !leva.size);
  };
  /* Claude dice cosa ho fatto e quali ordini ho dato: il testo non lo tocca, e non cambia niente finche' non salvo */
  let chiede = null; const claudeSi = () => (!solo || previste(k, i).length) && window.VoceIA && VoceIA.capisce() && VoceIA.nominate;
  const chiedi = () => { const v = x.value.trim(), g = giro; clearTimeout(timer); timer = null; st.textContent = 'Leggo quali task hai nominato…'; return (chiede = VoceIA.nominate(v, previste(k, i).map(y => Object.assign({ nome: y.nome, adesso: statoR(y) }, y.ev ? { appuntamento: true } : {})), tstore.tasks.filter(y => !y.evento && !y.giorno && !fattaMenu(y)).slice(0, 120).map(y => y.nome), { tipo: 'rapporto', k: k, id: id, salvato: salvato }).catch(() => null).then(r => { if (g !== giro) return; chiede = null; st.textContent = r && !r.ko ? '' : 'Claude non risponde: controlla le righe'; if (r && !r.ko) det = Object.assign({ t: v }, r); dis(); })); };
  const ascolta = () => { giro++; chiede = null; clearTimeout(timer); timer = null; st.textContent = ''; if (x.value.trim() && x.value.trim() !== salvato.trim() && claudeSi()) timer = setTimeout(chiedi, 900); };
  const scrivi = () => { let wk = false; const tutte = righe(); for (const r of tutte.filter(y => !y.altro).concat(tutte.filter(y => y.altro))) {
    if (r.ferma || r.muta) continue; if (r.altro) { r.altro.fai(); prCache = {}; if (r.altro.wk) wk = true; continue; }
    const o = r.ord, attr = y => { if (o.rank) y.rank = o.rank; if (o.cl) y.cliente = o.cl; if (o.desc) y.desc = [y.desc, o.desc].filter(Boolean).join('\n'); if (o.rep) mettiSp('report', y.id, true); const w = r.w.dove[0], ore = o.sp && o.sp.ore; if (ore && w && y.giorno === w.k && !gwsDi(y.gws).some(g => g !== w.g)) { if (dentroOre(ore, w)) PV.orari[y.id] = ore; else if (r.nuova && !r.pool) y.nome += ' ' + oraT(ore); } };
    if (r.nuova) { if (r.gia) continue; let y = r.pool && findTask(r.pool); if (!y) { y = { id: newId(), nome: r.nome, desc: '', rank: 'A', cliente: clNel(r.nome, o.frase || x.value), creata: new Date().toISOString(), giorno: null, gws: null }; tstore.tasks.push(y); } mettiDove(y, r.w.dove, !!(o.anche && r.pool)); if (o.anche) y = serieDi(y.id).find(e => e.giorno === k) || y; prCache = {}; attr(y); if (r.on && r.quiS) setCheck(k, chiaveTask(y, t.gws), true); continue; }
    if (r.id) { const y = findTask(r.id); if (!y) continue; if (r.togli) { if (serieDi(y.id).length < 2) segnaCanc(y); togliSpunte(y); tstore.tasks = tstore.tasks.filter(w => w !== y); delete PV.orari[y.id]; delete PV.ordine[y.id]; delete PV.serie[y.id]; } else if (o.modo === 'leva') { const l1 = routineFor(y.giorno); for (const g of o.g != null ? [o.g] : gwsDi(y.gws).slice()) { const j = l1.findIndex(q => q.gws === g); if (j >= 0) viaDaSess(y.id, l1, j); } } else { if (o.modo !== 'cambia') mettiDove(y, r.w.dove, false); attr(y); } prCache = {}; continue; }
    const e = suaT(r); if (r.leva && e) { const y = e.task; viaDaSess(y.id, routineFor(k), i); if (o && findTask(y.id)) attr(y); prCache = {}; continue; } if (r.leva) continue; if (r.togli && e) { levaTask(k, t, e); continue; }
    const era = previste(k, i).find(y => norma(y.nome) === r.c); if (era && !!era.on !== !!r.on) { r.scrivi(r); prCache = {}; }
    if (!o) continue; let y = e ? e.task : tstore.tasks.find(w => !w.evento && !w.giorno && norma(w.nome) === r.c); const anche = o.modo === 'continua' || r.on;
    if (o.modo !== 'cambia') {
      if (!y) { y = { id: newId(), nome: r.nome, desc: '', rank: 'A', cliente: clNel(r.nome, ''), creata: new Date().toISOString(), giorno: null, gws: null }; tstore.tasks.push(y); mettiDove(y, r.w.dove, false); }
      else if (anche) mettiDove(y, r.w.dove, !!y.giorno); else { const g = gwsDi(y.gws).filter(w => w !== t.gws); setCheck(k, chiaveTask(y, t.gws), false); if (g.length) { y.gws = g; mettiDove(y, r.w.dove, true); } else mettiDove(y, r.w.dove, false); }
    } if (y) attr(y); prCache = {};
  } return wk; };
  const ok = bt('btn btn-ok', 'Salva', async () => {
    /* se Claude sta ancora leggendo lo aspetto: vale la sua lettura, non quella provvisoria. Le regole solo se non risponde (il limite e' suo, in nominate) */
    if (timer && claudeSi()) chiedi(); if (chiede) { attesa = true; ok.textContent = 'Salvo…'; x.readOnly = true; dis(); await chiede; x.readOnly = false; giro++; attesa = null; ok.textContent = 'Salva'; if (!dlgRap.open) return; }
    const f = foto(), v = x.value, dalT = [...new Set(righe().filter(r => r.on && r.daT && !r.muta).map(r => norma(r.nome)))]; let wk = false; rapSalva = true; try { const mosse = solo && tocca(), vecchia = soloRap(t) && !!dayChecks(k)[id] && !chiusaQ(k, i); wk = scrivi(); mettiRap(k, id, v.trim() ? v : ''); { const s = PV.rapS = PV.rapS || {}; for (const g in s) if (g < kPiu(oggiK(), -1)) delete s[g]; (s[k] = s[k] || {})[id] = dalT; if (!v.trim()) delete s[k][id]; } if (!solo) { prCache = {}; setCheck(k, id, !!v.trim() && (!soloRap(t) || chiusaQ(k, i) || (vecchia && k < oggiK() && nullaDetto(v) < 2))); } else { prCache = {}; const si = contoP(k, i).preso; if (si) setCheck(k, id, true); else if (mosse) { setCheck(k, id, false); if (PV.auto[k]) delete PV.auto[k][id]; } } } catch (e) { console.error(e); rimetti(f); st.textContent = 'Qualcosa non ha funzionato: non ho cambiato niente'; return; } finally { rapSalva = false; } if (PV.auto[k] && !solo) delete PV.auto[k][id];
    bozzaR(q, null); salvaTutto(wk); dlgRap.close(); tutto(); annullabile(v.trim() ? 'Rapporto salvato' : salvato ? 'Rapporto tolto' : leva.size ? 'Tolta dalla sessione' : 'Salvato', f);
  });
  x.addEventListener('input', () => { bozzaR(q, x.value); ascolta(); dis(); });
  box.appendChild(el('h2', 'chiusura-tit', visto(k, t))); box.appendChild(el('p', 'chiusura-day', 'Rapporto' + (k === oggiK() ? '' : ' · ' + lungo(k)))); box.appendChild(x); box.appendChild(st); if (!solo || previste(k, i).length) box.appendChild(ul); z.appendChild(bt('btn', 'Chiudi', () => dlgRap.close())); z.appendChild(ok); box.appendChild(z);
  dlgRap.textContent = ''; dlgRap.appendChild(box); if (detto) bozzaR(q, x.value); dis(); if (!dlgRap.open) dlgRap.showModal(); x.focus(); x.setSelectionRange(x.value.length, x.value.length); ascolta();
}
/* un rapporto detto dal campo: si apre la sua pagina con quelle parole, e si salva da li' */
function azRapporto(testo, ctx, det) {
  const t = puntoDi(ctx.k, ctx.id); if (!t || !vuoleRap(t)) return leggiRap(testo, ctx, det);
  return [{ txt: 'Rapporto di ' + nomeTappa(t) + ': controlla e premi Salva', fai: () => setTimeout(() => apriRapporto(ctx.k, t, testo)) }];
}
function leggiRap(testo, ctx, det) {
  const k = ctx.k, l = routineFor(k), i = l.findIndex(t => t.id === ctx.id), t = l[i], righe = previste(k, i), nuove = []; if (allena(t)) return azSensazioni(testo, k, t); if (ctx.da0) for (const r of righe) if (!r.ferma) r.on = false;      /* solo quello che dice il testo, non le spunte di prima */
  /* «landing page di Aurora» non e' «Landing page di Bramante»: se un'altra riga ha le stesse parole dette e una in piu', e' quella */
  const dette = (r, p) => { const w = parole(p); return [...new Set(parole(r.nome))].filter(x => w.includes(x)); }, vince = (r, p) => { const a = dette(r, p), w = parole(p); return !a.length || (simile(r.nome, p) === 1 && a.some(x => w.filter(y => y === x).length > 1)) || !righe.some(z => { if (z === r) return false; const b = dette(z, p); return b.length > a.length && a.every(x => b.includes(x)); }); };
  const parla = (r, p) => lavoro(t) ? parlaDi(r, p) && vince(r, p) : righeDette(righe, p).indexOf(r) >= 0;
  /* «al posto di X», «invece di X»: X non l'ho fatta, e' stata sostituita */
  const s = det ? '' : testo.replace(/\b(?:al posto|invece)\s+(?:d(?:i|el|ello|ella|ei|egli|elle)\s+|dell')/gi, '; sostituendo ').replace(/\b(?:tranne|eccetto|a parte|salvo)\b/gi, '; niente ');
  const nuovaFatta = (n, sc) => ({ nome: n, on: true, nuova: true, scambio: sc, scrivi: a => {
    if (a.via || !a.on) return; const x = { id: newId(), nome: n, desc: '', rank: 'A', cliente: clNel(n, testo), giorno: k, gws: [t.gws], creata: new Date().toISOString() };
    tstore.tasks.push(x); setCheck(k, chiaveTask(x, t.gws), true);
  } });
  const pezzi = [], letti = conNo(s); let no = false, ma = false, segue = false, tutte = false, prec = '', dubbio = letti.dubbio;
  for (const z of letti.pezzi) {
    if (z.neg || z.si) { if (z.si && RESTO_NO.test(z.si.trim())) tutte = true; const c = righe.some(r => parla(r, z.neg || z.si)); if (z.neg && !c && !RESTO_NO.test(z.neg.trim())) dubbio = true; pezzi.push({ p: z.neg || z.si, no: !!z.neg, chiaro: true, sost: false, ma: false }); no = false; ma = false; segue = true; continue; }
  for (const p of z.split(/([.,;\n]|\bma\b|\bper[oò]\b|\binvece\b|\be\s+(?=non\b)|\bmentre\b|(?=\bnon\s+(?:ho|sono|abbiamo)\b)|(?<!\bnon\s+)(?=\bho\b))/i)) {
    if (!p || !p.trim()) continue;
    if (/^\s*(\.|\n|ma|però|pero|invece|mentre)\s*$/i.test(p)) { no = false; if (/[a-z]/i.test(p)) ma = true; else { ma = false; segue = false; } continue; }
    if (/^[\s,;]*$/.test(p)) continue;
    const sost = /\bsostituendo\b/i.test(p); if (/^\s*(?:solo|soltanto|solamente)\b/i.test(p)) no = false;      /* «niente outreach, solo i loom» */
    if (sost || SALTATO.test(p) || /\b(non|niente|manca\w*)\b/i.test(p)) no = true; else if (/\b(ho|fatt[oaie]|finit[oaie]|completat[oaie]|mandat[oaie])\b/i.test(p)) no = false;
    pezzi.push({ p: p, no: no, sost: sost, ma: ma });
    if (no) { segue = true; ma = false; continue; }
    if (dettoTutto(p) || (/^\s*ho\b/i.test(p) && dettoTutto(prec + p))) tutte = true; prec = p; if (!lavoro(t)) continue;
    /* quello che non somiglia a niente di previsto e' una cosa nuova */
    const note = righe.filter(r => parla(r, p)).map(r => r.nome);
    for (const q of p.split(/\s+e\s+(?:poi\s+)?|\s+poi\s+/i)) {
      if (note.some(n => simile(n, q) >= .5 || simile(q, n) >= .5)) { segue = true; continue; }
      const n = nomeNuovo(q, segue || ma); if (HOFATTO.test(q.trim())) segue = true;
      if (n && !lavoro(t) && !nuove.some(x => simile(x.nome, n) >= .8)) nuove.push(nuovaFatta(n, ma));      /* in una sessione il rapporto non crea task */
    }
    ma = false;
  } }
  const scambio = nuove.some(x => x.scambio);
  /* «…, non l'ho fatta»: senza nome parla dell'ultima cosa detta. Per ogni riga vale l'ultima parola: `nega` = detta non fatta */
  if (ctx.da0) { let ult = null; const Q = []; for (const p of pezzi) { const u = Q[Q.length - 1]; if (u && /(?:l'|(?<![a-zà-ú])l[aei])\s*$/i.test(u.p) && /^\s*(?:ho|abbiamo)(?![a-zà-ú])/i.test(p.p)) Q[Q.length - 1] = { p: u.p + p.p, no: /(?<![a-zà-ú])non(?![a-zà-ú])/i.test(u.p) || p.no }; else Q.push(p); }
    for (const p of Q) { let d = righe.filter(r => !r.ferma && parla(r, p.p)); if (!d.length) { const w = parole(p.p).filter(x => !/^(?:quell|fatt|finit|scritt|mandat|riuscit|avut|temp|ancor|finir|compl|termin|conclu|inizi|cominc|lavor|sono$|abbiam|stat)/.test(x)), y = w.length ? righe.filter(r => !r.ferma && coperte(w.join(' '), r.nome) === w.length) : []; if (y.length === 1) d = y; } if (d.length) ult = d; const q = d.length ? d : /^\s*(?:(?:e|ma|però|invece|poi)\s+)*(?:non\s+)?(?:ce\s+)?(?:l'|l[aei]\s+)\s*(?:ho|abbiamo)(?![a-zà-ú])/i.test(p.p) && ult || []; if (!/(?:rimandat|spostat|rinviat|cancellat|eliminat|tolt)[oaie](?![a-zà-ú])|(?<![a-zà-ú])non\s+(?:l[aoei]\s+|l'|mi\s+|ci\s+)?(?:devi\s+|voglio\s+)?(?:togli|tolg|lev|rimuov|cancell|elimin|aggiung|mett|spost|rimand|serv)/i.test(p.p)) for (const r of q) r.nega = p.no; } }
  for (const r of righe) {
    if (r.ferma) continue;
    const v = pezzi.filter(p => parla(r, p.p)); if (v.some(p => p.no && p.chiaro) && v.some(p => !p.no)) dubbio = true;      /* detta fatta e non fatta */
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
  if (tg.length) { out.rap = { k: k, id: ctx.id }; if (dubbio && !det) out.attesa = true; out.push({ muta: true, fai: () => { if (contoRap(tg, conMezza(t)).preso) setCheck(k, ctx.id, true); } }); }
  return out;
}
/* quante ne ho fatte: quelle tolte non contano, quelle nuove si' */
function contoRap(l, rou) { const v = l.filter(r => r.tg && !r.via), f = v.filter(r => r.on).length; return { fatte: f, tot: v.length, q: v.length ? f / v.length : 0, preso: v.length > 0 && f / v.length >= soglia(v.length, rou) - 1e-9 }; }
/* dopo l'esito di un appuntamento si rifa' il conto della sua sessione */
function ricontaEv(k, ev, cambia) { riconta(k, (ch, t) => lavoro(t) && ch.some(e => e.evId === ev), cambia); }
function riconta(k, quale, cambia) {
  const l = routineFor(k), pr = () => childrenOf(k).map((ch, i) => quale(ch, l[i]) && contoP(k, i).preso);
  prCache = {}; const prima = pr(); cambia(); prCache = {};
  /* si toglie solo la spunta che dipendeva da questo cambio */
  pr().forEach((si, i) => { if (soloRap(l[i]) && !(PV.rapporti[k] || {})[l[i].id]) return; if (si) segnaS(k, l[i].id, true); else if (prima[i]) segnaS(k, l[i].id, false); });
}
/* Golden Hour e G Work si chiudono come le due routine: il rapporto salvato, e fatto almeno il 60% delle task, o 1 su 2; senza task
   basta il testo (Simone, 29 dicembre 2026). Oggi si riguarda a ogni cambio: una task fatta, tolta, spostata o aggiunta la chiude o la riapre.
   I giorni prima non si rifanno mai: ieri cambia solo se tocco le sue task o il suo rapporto, e una chiusa con la regola di prima resta chiusa */
const conMezza = t => diRou(t) || soloRap(t), contoP = (k, i) => contoRap(previste(k, i).map(r => Object.assign(r, { tg: true })), conMezza(routineFor(k)[i]));
const chiusaQ = (k, i) => { const y = contoP(k, i); return y.tot ? y.preso : !nullaDetto((PV.rapporti[k] || {})[routineFor(k)[i].id] || ''); };      /* senza task «non ho fatto nulla» non la chiude */
function segnaS(k, id, on) { const p = rapSalva; rapSalva = true; try { setCheck(k, id, on); } finally { rapSalva = p; } }
function quotaOggi() {
  if (window.spunteDaLeggere ? window.spunteDaLeggere() : token && chiave) return; const k = oggiK();
  routineFor(k).forEach((t, i) => { if (!soloRap(t) || !(PV.rapporti[k] || {})[t.id]) return; const si = chiusaQ(k, i); if (si !== !!dayChecks(k)[t.id]) segnaS(k, t.id, si); });
}
/* il resoconto capito, gia' applicato: solo scritte, senza caselle, barra o colori (Simone: «lo preferivo come era prima»).
   Un tocco cambia la riga: si riparte da com'era e si rifa' tutto con le scelte nuove */
function foglioRapporto(g, box) {
  const az = g.rap.az, { k, id } = az.rap, h = el('div', 'rie-p'), ul = el('ul', 'vaz rsem'), y = contoRap(az, conMezza(puntoDi(k, id))), rifai = () => { if (g.attesa) return apriGiro(g);
    const sc = az.filter(a => a.tg).map(a => [a.on, a.via, a.salt, a.min]); statoDa(g.f); const nu = g.rap.crea(); nu.filter(a => a.tg).forEach((a, i) => { [a.on, a.via, a.salt, a.min] = sc[i]; }); for (const a of nu) { a.fai(); prCache = {}; } g.rap.az = nu; salvaTutto(); apriGiro(g); };
  h.appendChild(el('b', null, 'Resoconto di ' + nomeP(k, id))); box.appendChild(h); box.appendChild(ul); ul.dataset.conto = y.fatte + ' su ' + y.tot; ul.classList.toggle('preso', y.preso);
  for (const a of az) if (a.tg) {
    const li = el('li', a.via ? 'via' : a.on ? 'si' : a.salt ? 'salt' : ''), o = a.ev ? 'o' : 'a', b = bt('tg', (a.via ? '– tolta: ' : a.salt ? '– saltato: ' : a.on ? (a.nuova ? '✓ nuova: ' : '✓ fatt' + o + ': ') : '○ non fatt' + o + ': ') + a.txt + (a.ev && a.on && !a.via ? ' · ' + durataP(a.min) : ''), () => { if (a.via) a.via = false; else a.on = !a.on; if (a.on) a.salt = false; rifai(); });
    b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !a.via && !!a.on); b.disabled = !!a.ferma; li.appendChild(b); ul.appendChild(li);
    if (!a.fissa) li.appendChild(bt('tk', a.via || a.salt ? '↺' : '×', () => { if (a.ev) { a.salt = !a.salt; if (a.salt) a.on = false; } else a.via = !a.via; rifai(); }, null, (a.via || a.salt ? 'Rimetti ' : a.ev ? 'Saltato: ' : 'Togli ') + a.txt));
  }
}

/* ---- date, durate e numeri detti a parole ---- */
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
/* ---- i pareri detti dal campo in basso ----
   «parere di oggi: …», «parere di giovedì: …», «parere del 23 dicembre: …», «parere della settimana: …». Vanno nella Weekly Review
   com'e' scritto, in fondo a quello che c'e' gia', e non passano mai da Claude. Senza un giorno, una settimana o i due punti dopo
   «parere» e' una frase come le altre */
const PARERE = '(?:(?:segna|scrivi|aggiungi|metti|salva)(?:mi)?\\s+)?(?:(?:il|un|la|mio|nuovo)\\s+)*parer[ei](?![a-zà-ú])';
const PQUANDO = new RegExp('^\\s*(?:(?:di|del|della|dell[\'’]|su|sul|sulla|sull[\'’])\\s*)?(?:(?:la\\s+)?giornata\\s+(?:di\\s+|del\\s+)?)?(?:(oggi|ieri|domani|dopodomani|l[\'’]altro\\s+ieri|altro\\s?ieri|avantieri)|((?:questa|scorsa|passata|ultima|prossima)\\s+settimana|settimana(?:\\s+(?:scorsa|passata|prossima|in corso))?)' +
  '|(' + GG.join('|') + ')(?:\\s+(?:scors|passat)[oa])?(?:\\s+(\\d{1,2})(?![\\d:.,]*\\d))?(?:\\s+(' + MESI_IT.join('|') + '))?|(\\d{1,2})[°º]?(?:\\s+(' + MESI_IT.join('|') + ')|[/.](\\d{1,2}))(?:\\s+(20\\d{2}))?)(?![a-zà-ú\\d])\\s*([:,.\\-–]?)\\s*', 'i');
/* una data passata: { k }, { due: [oggi o sette giorni fa] }, { sett }, { dopo: deve ancora arrivare } */
function quandoPar(s) {
  const m = PQUANDO.exec(s); if (!m) return null; const o = oggiK(), a = +o.slice(0, 4), r = { f: m[0].length, segno: m[10] }, data = (g, me, y) => { const d = new Date(y, me, g); return d.getMonth() === me && d.getDate() === +g ? dayKey(d) : null; };
  if (m[1]) { const w = m[1].toLowerCase(); return Object.assign(r, /^d/.test(w) ? { dopo: true } : { k: kPiu(o, w === 'oggi' ? 0 : w === 'ieri' ? -1 : -2) }); }
  if (m[2]) return Object.assign(r, /prossima/i.test(m[2]) ? { dopo: true } : { sett: /questa|corso/i.test(m[2]) ? 'q' : /scorsa|passata/i.test(m[2]) ? 's' : '?' });
  if (m[3]) {
    const wd = GG.findIndex(g => new RegExp('^' + g + '$', 'i').test(m[3])), k = kPiu(o, -((wdDi(o) - wd + 7) % 7));
    if (m[4]) { for (let n = 0; n < 400; n += 7) { const q = kPiu(k, -n); if (+q.slice(8) === +m[4] && (m[5] ? +q.slice(5, 7) - 1 === MESI_IT.indexOf(m[5].toLowerCase()) : !n || m[10])) return Object.assign(r, { k: q }); if (!m[5] && n > 35) break; } return Object.assign(r, k === o ? { due: [k, kPiu(k, -7)] } : { k: k }, { f: s.indexOf(m[3]) + m[3].length, segno: '' }); }
    return Object.assign(r, k === o ? { due: [k, kPiu(k, -7)] } : { k: k });
  }
  const me = m[7] ? MESI_IT.indexOf(m[7].toLowerCase()) : +m[8] - 1; let k = data(m[6], me, +m[9] || a); if (!k) return null;
  if (k > o && !m[9] && giorniTra(o, k) > 60) k = data(m[6], me, a - 1) || k; return Object.assign(r, k > o || (!m[9] && giorniTra(k, o) > 300) ? { dopo: true } : { k: k });
}
/* i pareri dentro un testo: ognuno finisce dove comincia il prossimo. null = il testo non comincia con un parere */
function pezziPar(t) {
  const rx = new RegExp('(^|\\n|[.;!?…]\\s*|\\s)\\s*(?:(?:e|poi|ok|allora|ecco|senti|guarda)[\\s,]+)*' + PARERE, 'gi'), v = []; let m;
  while ((m = rx.exec(t))) {
    const r = t.slice(rx.lastIndex), q = quandoPar(r) || (/^\s*:/.test(r) ? { f: /^\s*:\s*/.exec(r)[0].length, chi: true } : null);
    if (q && (m.index === 0 || /\n/.test(m[1]) || q.segno === ':')) { if (v.length) v[v.length - 1].fine = m.index + (/[.!?…]/.test(m[1]) ? 1 : 0); else if (m.index) { if (/\S|\n/.test(m[1])) return { prima: m.index }; continue; } v.push(Object.assign(q, { da: m.index, i: rx.lastIndex + q.f, fine: t.length })); }
    else if (!v.length && m.index === 0) rx.lastIndex = Math.max(rx.lastIndex, 1);
  }
  return v.length ? v.map(x => Object.assign(x, { t: t.slice(x.i, x.fine).trim(), tutto: t.slice(x.da, x.fine).trim() })) : null;
}
/* ---- nella linguetta «Com'è andata» basta il nome del giorno: «Lunedì bene. Martedì male» ----
   Un giorno comincia un pezzo nuovo in cima, dopo un punto o una virgola, dopo «e», «ma», «poi», o quando subito dopo dico com'e' andato.
   «Lunedì e martedì bene» vale per tutti e due. Gli ordini restano ordini: { par, ordini }. null = non e' un testo di pareri */
const LEGA = '(?:e|ma|poi|mentre|invece|però|allora|ok|ecco)', ANDATO = '(?:bene|male|benino|benissimo|malissimo|così così|ok|ottim[oa]|pessim[oa]|buon[oa]|brutt[oa]|perfett[oa]|discret[oa]|stanc[oa]|andat[oaie])(?![a-zà-ú])';
const SUBITO = new RegExp('^[\\s,:]*(?:(?:è|molto|abbastanza|tutto|troppo|un po\'|stat[oa]|andat[oa]|giornata)\\s+)*' + ANDATO, 'i'), GIUDIZIO = new RegExp('(?<![a-zà-ú])' + ANDATO, 'i'), LEGAF = new RegExp('(?:(?<![a-zà-ú])' + LEGA + '[\\s,]+)*(?:(?<![a-zà-ú])il\\s+)?$', 'i'), RETTO = /(?<![a-zà-ú])(?:a|ad|al|d[ia]|del|dal|per|entro|fino|tra|fra|come|anche|ogni|su|in|con|verso)$/i;
/* «lunedì nella golden hour outreach», «lunedì alle 15 chiamare Mario»: e' un programma, a meno che non racconti com'e' andata */
const PASSATO = /(?<![a-zà-ú])(?:ho|abbiamo|sono|siamo|ero|era|non|mi|è)(?![a-zà-ú])/i, PIANOG = new RegExp('^\\S+\\s+(?:' + '(?:nella|nell\'|in|alla|per la)\\s*(?:' + RIP.source + ')|(?:alle|dalle|all\')\\s*[\\d:.]+\\s+(?:alle\\s+[\\d:.]+\\s+)?[a-zà-ú]+[aei]re(?![a-zà-ú]))', 'i');
const ordineRev = p => (PIANOG.test(p) && !PASSATO.test(p) && !GIUDIZIO.test(p)) || ORDINE.test(p) || DENTRO.test(p) || CHIARO.test(p) || (eOrdine(p) && !GIUDIZIO.test(p));
function pareriRev(t, dentro) {
  const rx = new RegExp('(?<![a-zà-ú])(' + GG.join('|') + ')(?![a-zà-ú])', 'gi'), P = []; let m;
  while ((m = rx.exec(t))) {
    const sx = t.slice(0, m.index), da = LEGAF.exec(sx).index, prima = t.slice(0, da).replace(/\s+$/, ''), dopo = t.slice(rx.lastIndex), u = P[P.length - 1];
    const frase = !prima || /[.;!?…]$/.test(prima) || /\n/.test(t.slice(prima.length, da)), pausa = /[,:]$/.test(prima) || LEGAF.exec(sx)[0].trim();
    if (!P.length && !dentro && prima) return null; if (dentro && (!prima || !frase)) continue;
    if (!frase && u) { if (/^\s*(?:[.;!?…]|$)/.test(dopo) || ordineRev(t.slice(u.da, da))) continue; if (pausa ? prima.length > u.nome && new RegExp('(?:' + GG.join('|') + ')$', 'i').test(prima) : RETTO.test(prima) || !SUBITO.test(dopo)) continue; }
    P.push({ da: da, i: m.index, nome: rx.lastIndex, wd: GG.findIndex(g => new RegExp('^' + g + '$', 'i').test(m[1])) });
  }
  if (!P.length) return null; const testa = t.slice(0, P[0].da).trim(), par = [], ordini = []; let ult = null, era = false;
  P.forEach((x, n) => {
    x.fine = n + 1 < P.length ? P[n + 1].da : t.length; const s = t.slice(x.i, x.fine), q = quandoPar(s), data = q && q.k && /\d/.test(s.slice(0, q.f));
    x.t = s.slice(q ? q.f : x.nome - x.i).replace(new RegExp('[\\s,]+(?:' + LEGA + '[\\s,]*)?$', 'i'), '').trim(); if (new RegExp('^' + LEGA + '$', 'i').test(x.t)) x.t = '';
    Object.assign(x, data ? { k: q.k } : x.wd ? { k: kPiu(revLun(), x.wd - 1) } : conDom() ? { k: revPrima() } : { due: [revD(), revPrima()] });
  });
  for (let n = 0; n < P.length; n++) {
    const g = [P[n]]; while (!P[n].t && P[n + 1]) g.push(P[++n]);      /* «lunedì, martedì e giovedì …»: il testo e' di tutti */
    const x = P[n], tutto = t.slice(g[0].da, x.fine).trim(), corpo = x.t;
    era = ordineRev(tutto.replace(LEGAF, '')) || (era && !GIUDIZIO.test(corpo) && !RACCONTA.test(corpo)); if (era) { ordini.push(tutto); continue; }
    /* un ordine detto dopo il parere, in una frase sua, si stacca */
    let k = -1; const fr = /[.;!?…]\s+|\n+/g; for (let f; k < 0 && (f = fr.exec(corpo));) if (ORDINE.test(corpo.slice(fr.lastIndex))) k = fr.lastIndex;
    if (k >= 0) { ordini.push(corpo.slice(k).trim()); era = true; }
    const mio = maiu((k < 0 ? corpo : corpo.slice(0, k)).trim()); for (const y of g) par.push({ k: y.k, due: y.due, t: mio, tutto: g.length > 1 ? lungoG(y) + ' ' + mio : k < 0 ? tutto : tutto.slice(0, tutto.length - corpo.length + k).trim() });
  }
  return par.length ? { testa: testa, par: par, ordini: ordini } : null;
}
const lungoG = y => ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'][y.wd];
/* anche dopo «Parere di lunedì: …» un giorno nuovo, in una frase sua, comincia il suo parere */
const pareriDi = (t, c) => { const v = pezziPar(t); if (!c || !c.rev) return v; if (!v) return (pareriRev(t) || { par: null }).par; return Array.isArray(v) ? v.flatMap(x => { const r = x.dopo ? null : pareriRev(x.t, true); return r && !r.ordini.length ? [Object.assign(x, { t: r.testa })].concat(r.par) : [x]; }) : v; };
const eParere = (c, t) => { if (c.tipo === 'rapporto' || c.solo) return false; const v = pezziPar(t); if (v || !c.rev) return Array.isArray(v); const r = pareriRev(t); return !!r && !r.ordini.length; };
/* un parere scritto dopo altre cose, a capo o in una frase nuova, si stacca: il resto puo' andare a Claude, lui no */
function staccaPar(c, t) { if (c.tipo === 'rapporto' || c.solo || eStorie(c)) return [t]; const q = pezziPar(t), r = !q && c.rev && pareriRev(t); if (r && r.ordini.length) return [r.ordini.join('\n'), r.par.map(x => x.tutto).join('\n')]; return q && q.prima ? [t.slice(0, q.prima).trim(), t.slice(q.prima).replace(/^[\s.;!?…]+/, '')].filter(Boolean) : [t]; }
const nomePar = (g, k) => (g === 'pareriS' ? 'Parere della settimana' : 'Parere di ' + (k === oggiK() ? 'oggi' : k === kPiu(oggiK(), -1) ? 'ieri' : lungo(k) + (k.slice(0, 4) === oggiK().slice(0, 4) ? '' : ' ' + k.slice(0, 4))));
function azParere(t, c) {
  const o = oggiK(), qui = lunediDi(o), suR = !!pagina && pagina.n === 'review', nS = l => tratto(l, kPiu(l, 6)) + (l === qui ? ' · questa' : '');
  return pareriDi(t, c).map(x => {
    const metti = (g, k) => { if (g === 'pareri' && k === revPrima() && PV.revDom[revLun()] === false) delete PV.revDom[revLun()];      /* scritto su una domenica nascosta: torna a vedersi */
      const y = (PV[g][k] || '').replace(/\s+$/, ''); mettiPar(g, k, y ? y + '\n' + x.t : x.t); }, uno = (g, k) => ({ txt: nomePar(g, k) + ': ' + x.t, fai: () => metti(g, k) });
    if (x.dopo) return Object.assign(ko('Il parere si scrive su un giorno passato o su oggi'), { frase: x.tutto }); if (!x.t) return Object.assign(ko('Il parere è vuoto'), { frase: x.tutto });
    if (x.k) return uno('pareri', x.k); if (x.sett === 'q') return uno('pareriS', qui); if (x.sett === 's') return uno('pareriS', kPiu(qui, -7)); if (x.sett && (suR || revLun() === qui)) return uno('pareriS', revLun());
    const sc = x.due ? x.due.map(k => [lungo(k) + (k === o ? ' · oggi' : ''), ['pareri', k]]) : x.sett ? [revLun(), qui].map(l => [nS(l), ['pareriS', l]]) : [['Oggi', ['pareri', o]], ['Ieri', ['pareri', kPiu(o, -1)]], ['La settimana ' + nS(revLun()), ['pareriS', revLun()]]];
    const a = { txt: x.due || !x.sett ? 'Di quale giorno è il parere?' : 'Di quale settimana è il parere?', sel: null, frase: x.tutto, scelte: sc, fai: () => metti(...a.sel) }; return a;
  });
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

/* ---- gli ordini che valgono da qualunque pagina: le parti dell'app che non sono giornata, task o workout.
   Ogni pezzo di frase passa prima di qui; se non e' roba sua torna null ---- */
const APRE = '^(?:(?:e|poi|ok|allora|ora|adesso|dai|senti|guarda|per favore|oggi|ieri|domani|dopodomani|sempre|da ora in poi|d\'ora in poi|' + GG.join('|') + ')[\\s,:]+)*';
const VERBI = '(?:sposta|togli|elimina|cancella|rimuovi|cambia|modifica|rinomina|sostituisci|salta|allunga|accorcia|spunta|rimetti|riporta|riapri|attiva|disattiva|assegna)(?:mi|l[oaie])?(?![a-zà-ú])';
const FORTE = new RegExp(APRE + VERBI, 'i'), ORDINE = new RegExp(APRE + '(?:' + VERBI + '|(?:aggiungi|inserisci|metti|crea|segna|fammi|imposta)(?:mi|ci|l[oaie])?(?![a-zà-ú]))', 'i');
const CHIARO = /^(?:allora|ok|ecco|guarda|senti)?[\s,]*(?:il |un |una |l'|la |nella |nuov[oa] )?(?:resoconto|rapporto|report|esito|storia|dieta|task|programma|piano|obiettivo|appuntamento|titolo|tema|red\s*lines?)(?![a-zà-ú])/i;
/* nelle Storie quello che scrivi e' un racconto, a meno che non sia un ordine */
const DENTRO = new RegExp('(?:' + RIP.source + ')[\\s,:]+(?:metti|aggiungi|inserisci|togli|segna)(?:mi|ci)?(?![a-zà-ú])', 'i');
const eOrdine = t => ORDINE.test(t) || DENTRO.test(t) || CHIARO.test(t) || (t.length < 160 && !!oreIn(t) && /\b(?:incontro|appuntamento|chiamata|call|riunione|visita|cena|pranzo|workout|sessione)\b/i.test(t) && !/\b(?:ho|abbiamo|ero|era|eravamo|erano|sono|siamo|mi)\b/i.test(t));
const eStorie = c => c.tipo === 'storie' || c.tipo === 'storia', eRacconto = (c, t) => eStorie(c) && !eOrdine(t);
const LROSSE = 'red\\s*-?\\s*lines?|line[ae] ross[ae]', TINTE = [['Oro', '#ecc978'], ['Verde', '#6fae8e'], ['Smeraldo', '#35c98a'], ['Acqua', '#45c1c9'], ['Azzurro', '#7fb2e6'], ['Blu', '#5b8def'], ['Viola', '#a78bfa'], ['Rosa', '#f08fb8'],
  ['Rosso', '#f0716a'], ['Arancio', '#f0954a'], ['Giallo', '#e6c04a'], ['Lime', '#a9c75a'], ['Sabbia', '#cdb08a'], ['Grigio', '#98a1ae']].concat(PREGIATI);
const migliore = (l, nome, q, m) => { const b = l.map(x => [norma(nome(x)) === norma(q) ? 2 : Math.max(simile(nome(x), q), simile(q, nome(x)) * .99), x]).sort((x, y) => y[0] - x[0])[0]; return b && b[0] >= (m || .6) ? b[1] : null; };
const trovaCl = q => CLIENTI.filter(c => (' ' + norma(q) + ' ').includes(' ' + norma(c.nome) + ' ')).sort((a, b) => b.nome.length - a.nome.length)[0] || migliore(CLIENTI, c => c.nome, q);
const trovaSt = q => migliore(PV.storie, s => s.titolo || '', q);
/* le azioni, uguali per le regole e per Claude */
const FAI = {
  rossa: (x, y) => { const l = rosse().slice(), i = x == null ? -1 : l.indexOf(x); if (x == null) l.push(maiu(y)); else if (i >= 0) { if (y) l[i] = maiu(y); else l.splice(i, 1); } scriviRosse(l); paintRosse(true); },
  pool: id => { const x = findTask(id); if (!x) return; togliSpunte(x); x.giorno = null; x.gws = null; delete x.fatta; delete PV.orari[id]; delete PV.ordine[id]; },
  /* la spunta di una task: con la data nella sua sessione, nella pool sulla task */
  task: (id, on) => { const y = findTask(id); if (!y) return; if (!y.giorno) { if (on) y.fatta = new Date().toISOString(); else delete y.fatta; return; } riconta(y.giorno, (ch, q) => lavoro(q) && gwsDi(y.gws).includes(q.gws), () => { for (const g of gwsDi(y.gws)) setCheck(y.giorno, chiaveTask(y, g), on); }); },
  punto: (k, id, on) => { const t = puntoDi(k, id); if (t && vuoleRap(t)) setTimeout(() => apriRapporto(k, t)); else if (t) spuntaPunto(k, t, on); },
  riga: (k, id, r, on) => riconta(k, (ch, q) => q.id === id, () => setCheck(k, chiaveNota(id, r), on)),
  cliente: (id, o) => { const c = CLIENTI.find(y => y.id === id); if (!c) return; if (o.nome) c.nome = maiu(o.nome); if (o.attivo != null) mettiFermo(id, !o.attivo); tstore.clienti = CLIENTI.map(y => Object.assign({}, y)); },
  scheda: (n, nome, v) => { const q = tstore.schede[n] = tstore.schede[n] || { es: [], rec: '' }, i = q.es.findIndex(r => norma(r[0]) === norma(nome)); if (v == null) { if (i >= 0) q.es.splice(i, 1); } else if (i >= 0) q.es[i][1] = v; else q.es.push([maiu(nome), v, [], '']); },
  pasto: (nome, da, v) => { const x = { id: 'p-' + newId(), nome: maiu(nome).slice(0, 40), da: da == null ? null : da }; (tstore.dieta.altri = tstore.dieta.altri || []).push(x); if (v) tstore.dieta[x.id] = v; },
  pastoVia: id => { tstore.dieta.altri = (tstore.dieta.altri || []).filter(y => y.id !== id); delete tstore.dieta[id]; for (const y of settimanaDaScrivere().sess.concat(PV.gioWC)) if (y.pasto === id) delete y.pasto; },
  tema: chiaro => { if (chiaroOra() !== chiaro) document.querySelector('#temaScelta [data-tema=' + (chiaro ? 'light' : 'dark') + ']').click(); },
  tinta: x => { PV.mod.tinta = x === ORO ? '' : x; paintMod(); }
};
const nomeSch = n => (n === 'Supplements' ? 'Integratori' : n);      /* nei dati resta il nome vecchio */
const SCHEDE_D = ['Supplements', 'Info'], rigaSch = q => { for (const n of SCHEDE_D) { const r = ((tstore.schede[n] || {}).es || []).find(y => y[0] && norma(y[0]) === norma(q)); if (r) return [n, r]; } return null; };
/* cosa vuol dire spuntare «q»: un punto, una task, o una riga di una routine */
function azSpunta(q, on, ctx) {
  const g = giornoIn(q); if (g) q = q.replace(g.m, ' ').trim(); const o = oggiK(), k = g ? (g.k > o ? kPiu(g.k, -7) : g.k) : ctx.k && ctx.k <= o ? ctx.k : o, l = routineFor(k), c = dayChecks(k), coda = k === o ? '' : ', ' + quandoP(k); if (!isEditable(k)) return ko('Quel giorno è troppo lontano per cambiarlo');
  { const z = /^(?:la\s+)?(mattina|sera)$/i.exec(q.trim()); if (z && puntoDi(k, z[1].toLowerCase())) { const id = z[1].toLowerCase(); return { txt: (on ? 'Fatto: ' : 'Da rifare: ') + nomeP(k, id) + coda, fai: () => FAI.punto(k, id, on) }; } }
  const P = puntiIn(q, k).filter(p => puntoDi(k, p.id)), solo = P.length === 1 && !parole(q.slice(0, P[0].i) + ' ' + q.slice(P[0].f)).length, fr = t => (on ? 'Fatto: ' : 'Da rifare: ') + t + coda;
  if (solo) { const id = P[0].id; return { txt: vuoleRap(puntoDi(k, id)) ? 'Apro il rapporto di ' + nomeP(k, id) : fr(nomeP(k, id)), fai: () => FAI.punto(k, id, on) }; }
  const T = tstore.tasks.filter(x => !x.evento && (x.giorno === k || !x.giorno)), x = migliore(T.filter(y => y.giorno), y => y.nome, q) || migliore(T, y => y.nome, q); if (x) return { txt: fr(x.nome), fai: () => FAI.task(x.id, on) };
  const R = l.flatMap(t => inVista(k, t).map(r => [t.id, r])), r = migliore(R, y => y[1], q); if (r) return { txt: fr(r[1]), fai: () => FAI.riga(k, r[0], r[1], on) };
  const u = migliore(l, t => nomeTappa(t), q); return u ? { txt: vuoleRap(u) ? 'Apro il rapporto di ' + nomeTappa(u) : fr(nomeTappa(u)), fai: () => FAI.punto(k, u.id, on) } : ko('Non trovo cosa ' + (on ? 'spuntare' : 'riaprire') + ': «' + q + '»');
}
function azApp(s, ctx) {
  const c = s.replace(VERBO, '').replace(/[.\s]+$/, ''), az = (txt, fai, o) => Object.assign({ txt: txt, fai: fai }, o); let m, x;
  /* le storie: titolo, e via */
  const qui = ctx.tipo === 'storia' ? PV.storie.find(y => y.id === ctx.id) : null, inS = id => PV.storie.find(y => y.id === id);
  const titola = (y, n) => az('Storia «' + (y.titolo || 'Senza titolo') + '»: ora si chiama «' + maiu(n) + '»', () => { const z = inS(y.id); if (z) { z.titolo = maiu(n); z.proposto = false; } });
  if (qui && (m = /^(?:(?:cambia|metti|modifica|scrivi)\s+)?(?:come\s+|il\s+)?titolo\s*(?:in|:|è|con|di)?\s+(.+)/i.exec(c))) return titola(qui, pul(m[1]));
  if (qui && (m = /^(?:chiamala|rinominala(?:\s+in)?|rinomina\s+(?:questa\s+|la\s+)?storia\s+in)\s+(.+)/i.exec(c))) return titola(qui, pul(m[1]));
  if ((m = /^(?:rinomina|cambia\s+(?:il\s+)?(?:titolo|nome)\s+(?:a|al|alla|di|del|della))\s+(?:la\s+)?storia\s+(.+?)\s+in\s+(.+)/i.exec(c))) { x = trovaSt(m[1]); return x ? titola(x, pul(m[2])) : ko('Non trovo la storia «' + m[1] + '»'); }
  if ((m = /^(?:elimina|cancella|togli|rimuovi)\s+(?:questa\s+|la\s+)?storia\b\s*(.*)/i.exec(c)) || (qui && (m = /^(?:elimina|cancella)(?:la)?()$/i.exec(c)))) { x = m[1] ? trovaSt(m[1]) : qui; return x ? az('Elimino la storia «' + (x.titolo || 'Senza titolo') + '»', () => { PV.storie = PV.storie.filter(y => y.id !== x.id); }) : ko('Quale storia elimino?'); }
  /* Red Lines */
  if (new RegExp('\\b(?:' + LROSSE + ')\\b', 'i').test(c)) {
    const cerca = q => migliore(rosse(), y => y, q, .5);
    if ((m = new RegExp('^(?:aggiungi|metti|inserisci|segna|crea)\\s+(?:(?:una|alle|nelle|fra le|tra le|come|la)\\s+)?(?:nuova\\s+)?(?:' + LROSSE + ')\\s*[:,]?\\s*(.+)', 'i').exec(c)) || (m = new RegExp('^(?:aggiungi|metti|inserisci|segna)\\s+(.+?)\\s+(?:alle|nelle|fra le|tra le|come)\\s+(?:' + LROSSE + ')$', 'i').exec(c)) || (m = new RegExp('^(?:nuova\\s+)?(?:' + LROSSE + ')\\s*:\\s*(.+)', 'i').exec(c)) || (!new RegExp('^' + VERBI, 'i').test(c) && (m = new RegExp('^(.+?)\\s+(?:alle|nelle|fra le|tra le)\\s+(?:' + LROSSE + ')$', 'i').exec(c)))) { const n = pul(m[1]); return az('Red Lines: ' + n, () => FAI.rossa(null, n)); }
    if ((m = new RegExp('^(?:cambia|modifica|sostituisci)\\s+(?:nelle\\s+|la\\s+)?(?:' + LROSSE + ')\\s*:?\\s*(.+?)\\s+(?:in|con)\\s+(.+)', 'i').exec(c)) || (m = new RegExp('^(?:cambia|modifica|sostituisci)\\s+(.+?)\\s+(?:in|con)\\s+(.+?)\\s+nelle\\s+(?:' + LROSSE + ')$', 'i').exec(c))) { x = cerca(m[1]); const n = pul(m[2]); return x ? az('Red Lines: «' + x + '» diventa «' + n + '»', () => FAI.rossa(x, n)) : ko('Nelle Red Lines non trovo «' + m[1] + '»'); }
    if ((m = new RegExp('^(?:togli|elimina|cancella|rimuovi)\\s+(?:dalle\\s+|la\\s+)?(?:' + LROSSE + ')\\s*:?\\s*(.+)', 'i').exec(c)) || (m = new RegExp('^(?:togli|elimina|cancella|rimuovi)\\s+(.+?)\\s+dalle\\s+(?:' + LROSSE + ')$', 'i').exec(c))) { x = cerca(m[1]); return x ? az('Red Lines: tolgo «' + x + '»', () => FAI.rossa(x)) : ko('Nelle Red Lines non trovo «' + m[1] + '»'); }
  }
  /* la pool */
  if ((m = /^(?:rimetti|riporta|rimanda|sposta|metti|manda|aggiungi|togli)\s+(.+?)\s+(?:e\s+)?(?:(?:ri)?mettil[oa]\s+)?(?:nella|in|alla)\s+pool$/i.exec(c))) { x = trovaTask(m[1].replace(/\s+(?:da|dalla|dal)\s+.+$/i, '')); if (x && x.giorno) return az('«' + x.nome + '» torna nella pool', () => FAI.pool(x.id)); if (/^(?:metti|aggiungi)/i.test(c)) return azTask(m[1], null); return ko(x ? '«' + x.nome + '» è già nella pool' : 'Non trovo la task «' + m[1] + '»'); }
  if ((m = /^(.+?)\s+(?:torna|ritorna|va)\s+(?:nella|in)\s+pool$/i.exec(c)) && (x = trovaTask(m[1]))) return x.giorno ? az('«' + x.nome + '» torna nella pool', () => FAI.pool(x.id)) : ko('«' + x.nome + '» è già nella pool');
  if ((m = /^(?:aggiungi|metti|inserisci|crea|segna)\s+(?:una\s+)?(?:nuova\s+)?(?:task\s+)?(?:alla|nella|in)\s+pool\s*[:,]?\s*(.+)/i.exec(c)) || (m = /^(?:nella\s+)?pool\s*:\s*(.+)/i.exec(c))) return elencoTask(m[1], null);
  /* le spunte */
  if ((m = /^(?:togli|leva)\s+la\s+spunta\s+(?:d?all?[aeo']?|d?ai|dal|dai|a|da|di|del|della)\s*(.+)/i.exec(c)) || (m = /^(?:segna|metti)\s+(.+?)\s+(?:come\s+)?(?:non\s+fatt[oaie]|da\s+(?:ri)?fare)$/i.exec(c)) || (m = /^riapri\s+(.+)/i.exec(c))) return azSpunta(m[1], false, ctx);
  if ((m = /^spunta\s+(.+)/i.exec(c)) || (m = /^segna(?:mi)?\s+(?:come\s+)?fatt[oaie]\s+(.+)/i.exec(c)) || (m = /^(?:segna(?:mi)?|metti)\s+(.+?)\s+(?:come\s+)?fatt[oaie]$/i.exec(c))) return azSpunta(m[1], true, ctx);
  /* MED: prende il posto del workout, solo quel giorno */
  { const v = MED.flatMap((l, i) => l.flatMap(y => y[1].map(n => [i, n]))), giu = '\\b(?:togli|elimina|niente|senza|rimuovi|cancella)\\s+(?:(?:il|i|primo|secondo|di|oggi|domani)\\s+)*', n = v.filter(y => [y[1]].concat(y[1].split('/')).some(z => norma(c).includes(norma(z)))).sort((a, b) => b[1].length - a[1].length)[0];
    const via = new RegExp(giu + 'med\\b', 'i').test(c) || (n && !/\b(?:workout|allenamento)\b/i.test(c) && new RegExp('^' + giu, 'i').test(c)); if (via || /\bmed\b/i.test(c) || (n && /\b(?:al posto del|invece del|niente|senza|no)\b.*\b(?:workout|allenamento)\b/i.test(c))) {
      const g = giornoIn(c), k = g ? g.k : ctx.k && ctx.k >= oggiK() ? ctx.k : oggiK(), sl = /\bsecond[oa]\b|\bmed 2\b/i.test(c) ? 1 : /\bprim[oa]\b|\bmed 1\b/i.test(c) ? 0 : null;
      if (via) return az('Torna il workout, ' + quandoP(k), () => { for (const i of sl == null ? [0, 1] : [sl]) mettiMed(k, i, ''); });
      if (n) return az('MED ' + (n[0] + 1) + ': ' + n[1] + ', ' + quandoP(k), () => mettiMed(k, n[0], n[1]));
      const soli = v.filter(y => y[0] === sl); if (soli.length === 1) return az('MED ' + (sl + 1) + ': ' + soli[0][1] + ', ' + quandoP(k), () => mettiMed(k, sl, soli[0][1]));
      const a = az('MED di ' + quandoP(k) + ': quale?', () => mettiMed(k, a.sel[0], a.sel[1]), { sel: null, scelte: v.filter(y => sl == null || y[0] === sl).map(y => [y[1], y]) }); return a;
    } }
  /* i clienti */
  if ((m = /^rinomina\s+(?:il\s+)?cliente\s+(.+?)\s+in\s+(.+)/i.exec(c))) { x = trovaCl(m[1]); const n = pul(m[2]); return x ? az('Cliente ' + x.nome + ' → ' + n, () => FAI.cliente(x.id, { nome: n })) : ko('Non trovo il cliente «' + m[1] + '»'); }
  if ((m = /^(attiva|disattiva|riattiva)\s+(?:il\s+)?cliente\s+(.+)/i.exec(c))) { x = trovaCl(m[2]); const si = !/^dis/i.test(m[1]); return x ? az(x.nome + (si ? ': attivo' : ': in stand-by'), () => FAI.cliente(x.id, { attivo: si })) : ko('Non trovo il cliente «' + m[2] + '»'); }
  if ((m = /^(?:segna\s+)?(?:il\s+)?(?:report|check)\s+(?:(?:di|della)\s+)?(?:visibilità|visibilita)\s+(?:di|del|della|per)\s+(?:cliente\s+)?(.+?)\s+(?:come\s+)?fatto$/i.exec(c)) && (x = trovaCl(m[1]))) return az(x.nome + ': check visibilità fatto', () => { apriPiano(x.id).vis = true; });
  if ((m = /^(?:segna\s+)?(?:c'è\s+)?(?:un\s+)?problema\s+(?:con|di|del|per)\s+(?:il\s+)?(?:cliente\s+)?(.+)/i.exec(c)) && (x = trovaCl(m[1].split(/[:,]/)[0]))) { const v = pul((/[:,]\s*(.+)/.exec(m[1]) || [])[1] || ''); return az(x.nome + ': problema' + (v ? ', ' + v : ''), () => mettiProb(x.id, v)); }
  /* dieta: pasti in piu', integratori e le altre righe */
  if ((m = /^(?:aggiungi|crea|inserisci|metti)\s+(?:un\s+|il\s+)?(?:nuovo\s+)?pasto\s+(.+)/i.exec(c))) { const o = oreIn(m[1]), [n, v] = (o ? m[1].replace(o.m, ' ') : m[1]).split(/\s*:\s*/); return az('Dieta, nuovo pasto: ' + pul(n) + (o ? ' alle ' + oraDa(o.da) : ''), () => FAI.pasto(pul(n), o ? (o.da >= 720 && +(/\d+/.exec(o.m) || [0])[0] < 12 && /colaz|matt/i.test(n) ? o.da - 720 : o.da) : null, v && pul(v)), { dieta: true }); }
  if ((m = /^(?:togli|elimina|cancella|rimuovi)\s+(?:il\s+)?pasto\s+(.+)/i.exec(c))) { x = migliore(tstore.dieta.altri || [], y => y.nome, m[1]); return x ? az('Dieta: tolgo ' + x.nome, () => FAI.pastoVia(x.id), { dieta: true }) : ko('Fra i pasti aggiunti non trovo «' + m[1] + '»'); }
  if ((m = /^(?:integrator[ei]|supplements?|info)\s*:\s*(.+?)(?:\s+(?:alle\s+)?(\d.*))?$/i.exec(c))) { const n = /^info/i.test(c) ? 'Info' : 'Supplements'; return az(nomeSch(n) + ': ' + pul(m[1]) + (m[2] ? ' · ' + m[2] : ''), () => FAI.scheda(n, pul(m[1]), (m[2] || '').trim()), { scheda: true }); }
  if ((m = /^(?:aggiungi|metti|inserisci)\s+(.+?)\s+(?:agli|negli|fra gli|tra gli|ai|nei|come)\s+(?:integrator[ei]|supplements?)\b\s*(.*)/i.exec(c))) { const v = pul(m[2].replace(/^\s*alle\s+/i, '')); return az('Integratori: ' + pul(m[1]) + (v ? ' · ' + v : ''), () => FAI.scheda('Supplements', pul(m[1]), v), { scheda: true }); }
  if ((m = /^(?:cambia|metti|sposta|modifica)\s+(?:il\s+|la\s+|l'|lo\s+|i\s+|gli\s+|le\s+)?(.+?)\s+(?:in|a|alle|con|da)\s+(.+)/i.exec(c)) && (x = rigaSch(m[1]))) return az(nomeSch(x[0]) + ', ' + x[1][0] + ': ' + m[2], () => FAI.scheda(x[0], x[1][0], m[2].trim()), { scheda: true });
  if ((m = /^(?:togli|elimina|cancella|rimuovi)\s+(?:il\s+|la\s+|l'|lo\s+|i\s+|gli\s+|le\s+)?(.+?)(?:\s+(?:dagli|dai)\s+(?:integratori|supplements?))?$/i.exec(c)) && (x = rigaSch(m[1])) && !trovaTask(m[1])) return az(nomeSch(x[0]) + ': tolgo ' + x[1][0], () => FAI.scheda(x[0], x[1][0], null), { scheda: true });
  /* una task: importanza e cliente */
  if ((m = /^(?:(?:metti|cambia|porta|segna|dai|alza|abbassa)\s+)?(?:l')?(?:importanza|priorit[aà])\s+([abc])\s+(?:a|alla|per|su|di)\s+(?:la\s+)?(?:task\s+)?(.+)/i.exec(c)) && (x = trovaTask(m[2]))) { const r = m[1].toUpperCase(); return az('«' + x.nome + '» → importanza ' + r, () => { const y = findTask(x.id); if (y) y.rank = r; }); }
  if ((m = /^(?:metti|cambia|porta|segna|alza|abbassa)\s+(?:l'importanza\s+(?:di|della\s+task)\s+|la\s+task\s+)?(.+?)\s+(?:a|ad|in|con|come)\s+(?:importanza\s+|priorit[aà]\s+|rank\s+)?([abc])$/i.exec(c)) && (x = trovaTask(m[1]))) { const r = m[2].toUpperCase(); return az('«' + x.nome + '» → importanza ' + r, () => { const y = findTask(x.id); if (y) y.rank = r; }); }
  if ((m = /^(?:assegna|collega|metti)\s+(.+?)\s+(?:al|a|per il|sul)\s+cliente\s+(.+)/i.exec(c)) && (x = trovaTask(m[1]))) { const q = trovaCl(m[2]); return q ? az('«' + x.nome + '» → ' + q.nome, () => { const y = findTask(x.id); if (y) y.cliente = q.id; }) : ko('Non trovo il cliente «' + m[2] + '»'); }
  /* aspetto */
  if ((m = /^(?:(?:metti|cambia|passa|imposta|attiva|voglio)\s+)?(?:(?:il|al|in|la)\s+)*(?:tema|modalità)\s+(?:in\s+|a\s+)?(chiar[oa]|scur[oa]|light|dark)$/i.exec(c))) { const si = /^(?:chiar|light)/i.test(m[1]); return az('Tema ' + (si ? 'chiaro' : 'scuro'), () => FAI.tema(si)); }
  if (/^(?:(?:metti|cambia|imposta|voglio)\s+)?(?:il\s+|un\s+)?colore\b/i.test(c) && (x = TINTE.slice().sort((a, b) => b[0].length - a[0].length).find(y => new RegExp('\\b' + y[0] + (y[0] === 'Arancio' ? '(?:ne)?' : '') + '\\b', 'i').test(c)))) return az('Colore dei dettagli: ' + x[0].toLowerCase(), () => FAI.tinta(x[1]));
  return null;
}
/* «programma per X: l'obiettivo e'..., devo fare...»: da qualunque pagina */
function azProgCl(t) {
  const m = /^(?:(?:ecco|fai|crea|segna|scrivi|aggiungi|nuovo)\s+)?(?:il\s+|un\s+|l')?(programma|piano|obiettivo)(?:\s+(?:delle|per\s+le|di)\s+(?:prossime\s+)?(?:due|2)\s+settimane)?\s+(?:per|di|del|della|con|dello)\s+(?:il\s+)?(?:cliente\s+)?(.+)/is.exec(t) || /^(?:per\s+)?(?:il\s+)?(cliente)\s+(.+)/is.exec(t) || (CLIENTI.some(c => new RegExp('^(?:per|con)\\s+' + c.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s,:]+(?:l.obiettivo|obiettivo|devo|dobbiamo|da fare|bisogna)(?![a-zà-ú])', 'i').test(t)) ? ['', 'programma', t.replace(/^(?:per|con)\s+/i, '')] : null); if (!m) return null;
  if (m[1].toLowerCase() === 'cliente' && !/:|\b(?:obiettivo|devo|dobbiamo|da fare)\b/i.test(m[2])) return null; const r = m[2], testa = r.split(/[:,.;\n]|\s(?:è|e'|l'obiettivo|obiettivo|devo|dobbiamo|bisogna|da fare)\s/i)[0], cl = trovaCl(testa); let resto = '';
  if (cl) { const i = r.toLowerCase().indexOf(cl.nome.toLowerCase()); resto = i >= 0 && i < 40 ? r.slice(i + cl.nome.length) : r.slice(testa.length); } else { if (!/\bcliente\b/i.test(t.slice(0, 90)) || m[1].toLowerCase() === 'cliente' || oreIn(testa) || giornoIn(testa)) return null; resto = r.slice(testa.length); }
  resto = resto.replace(/^[\s:,.;-]+/, ''); if (!resto) return cl ? [ko('Il programma di ' + cl.nome + ': cosa ci metto?')] : null; if (/^obiettivo$/i.test(m[1]) && !/\bobiettivo\b/i.test(resto)) resto = 'L\'obiettivo è ' + resto.replace(/^(?:è|e')\s+/i, '');
  if (cl) return azPianoCl(resto, { id: cl.id, nome: cl.nome });
  const a = { txt: 'Il programma di quale cliente?', sel: null, frase: t, scelte: CLIENTI.filter(inRev).map(x => [x.nome, x.id]), fai: () => { for (const y of azPianoCl(resto, { id: a.sel })) if (pronta(y)) y.fai(); } }; return [a];
}

/* ---- le frasi intere: resoconto, esito, storia, dieta, clienti ---- */
const dettaCibo = (id, v, wd) => { if (id === 'p-colazione') { const c = tuttiPasti().find(x => x.mio && /colaz|breakf/i.test(x.nome)); if (!c) return ko('Nella dieta non c\'è la colazione'); id = c.id; } const d = dietaG(wd), suo = d && id in d; return { txt: 'Dieta, ' + (suo ? new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(new Date(2026, 10, 1 + wd)) + ', ' : '') + (/^p-/.test(id) ? (tuttiPasti().find(x => x.id === id) || { nome: 'colazione' }).nome.toLowerCase() : id.replace('-', ' ')) + ': ' + (v || 'niente'), dieta: true, fai: () => mettiCibo(id, v, wd) }; };
function azDieta(t) {
  const P = [['pranzo', 'pranzo'], ['cena', 'cena'], ['p-colazione', 'colazione'], ['snack-mattina', '(?:merenda|snack|spuntino) (?:di |del(?:la)? )?mattin\\w*'], ['snack-pomeriggio', '(?:merenda|snack|spuntino)(?: del pomeriggio)?']], p = P.find(x => new RegExp(x[1], 'i').test(t));
  const gg = t.match(/\b(domenica|luned|marted|mercoled|gioved|venerd|sabato)/i), wd = gg ? ['domenica', 'luned', 'marted', 'mercoled', 'gioved', 'venerd', 'sabato'].indexOf(gg[1].toLowerCase()) : wdDi(oggiK()); let m;
  /* «cambia il riso in pasta», «togli la merenda» */
  if ((m = /^(?:nella\s+dieta[\s,:]+)?(?:cambia|sostituisci|modifica)\s+(.+?)\s+(?:con|in)\s+(.+)/i.exec(t))) {
    const taglia = q => q.replace(/\s+(?:a|per|di|del|della|nel|nella)\s+(?:il\s+|la\s+)?(?:pranzo|cena|colazione|merenda|snack|spuntino|dieta)\b.*$/i, '').trim(), x = taglia(m[1]).replace(/^(?:il|lo|la|i|gli|le|l')\s*/i, ''), y = taglia(m[2]).replace(/^(?:il|lo|la|i|gli|le)\s+/i, ''), re = new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const v = x.length > 2 ? tuttiPasti().filter(q => (!p || q.id === p[0]) && re.test(cibo(q.id, wd))) : []; if (v.length) return v.map(q => dettaCibo(q.id, cibo(q.id, wd).replace(re, y), wd));
  }
  if (p && new RegExp('^(?:nella\\s+dieta[\\s,:]+)?(?:togli|elimina|cancella|svuota|niente|salta)\\s+(?:il\\s+|la\\s+)?' + p[1] + '\\s*$', 'i').test(t)) return [dettaCibo(p[0], '', wd)];
  const v = p && !/^(?:togli|elimina|cancella|sposta|cambia)/i.test(t) && pul(t.replace(new RegExp('.*?\\b' + p[1] + '\\s*', 'i'), ''));
  return [p && v ? dettaCibo(p[0], v, wd) : ko('Di quale pasto? Dì «a pranzo…», «a cena…» o «a merenda…»')];
}
function fraseIntera(t) {
  const s = t.replace(/^(?:allora|ok|ecco|guarda|senti)[\s,]+/i, '').trim(); let m;
  /* «visibilità di Rossi: terzo su Maps…»: la situazione, tutta intera */
  if ((m = /^(?:segna\s+)?(?:la\s+|il\s+)?(?:(?:report|check)\s+)?(?:(?:di|della)\s+)?visibilit[àa]\s+(?:di|del|della|per|con)\s+(?:il\s+)?(?:cliente\s+)?([^:\n]{2,60}?)\s*:\s*(\S.*)$/is.exec(s))) { const x = trovaCl(m[1]), v = m[2].trim(); if (x) return [{ txt: x.nome + ', visibilità: ' + v, fai: () => mettiVis(x.id, v) }]; }
  const pc = azProgCl(s); if (pc) return pc;
  if ((m = /^(?:(?:fai|fammi|segna|scrivi|aggiungi|metti|ti faccio|faccio)\s+)?(?:il |un )?(?:resoconto|rapporto|report)\s+(?!(?:per\s+i|per|ai|a|dei|di)\s+(?:miei\s+|nostri\s+)?clienti(?![a-zà-ú]))(.+)/is.exec(s))) {
    let r = m[1], g = new RegExp('^.{0,60}').exec(r)[0], k = oggiK(); const y = giornoIn(g); if (y) { k = y.k > oggiK() ? kPiu(y.k, -7) : y.k; r = r.replace(y.m, ' '); }
    const P = puntiIn(r, k).filter(p => p.i < 45 && puntoDi(k, p.id) && conRap(puntoDi(k, p.id)))[0];
    if (!P) return [ko('Il resoconto di quale sessione? Dì per esempio «resoconto della Golden Hour»')];
    r = (r.slice(0, P.i) + ' ' + r.slice(P.f)).replace(/^\s*(?:dell[ao]|del|di|sull[ao])?[\s,:.]+/i, '').trim(); if (!isEditable(k)) return [ko('Quel giorno è troppo lontano per cambiarlo')];
    if (!r && /^(?:\S+\s+)?(?:il |un )?report\b/i.test(s)) return null;   /* «report nella sessione 2» e' quello ai clienti */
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
  if ((m = /^(?:(?:scrivi|segna|aggiungi|salva|racconto|ti racconto|crea)\s+)?(?:una |la |nuova )*storia\s*[:,.]?\s+(.+)/is.exec(s))) { const v = frasiSt(m[1]); return [{ txt: 'Nuova storia «' + titoloDa(v) + '»', fai: () => { PV.storie.unshift({ id: newId(), titolo: titoloDa(v), testo: v, da: 'scritta', q: oggiK(), proposto: true }); } }]; }
  if (/^(?:nella )?dieta\b/i.test(s) || (/^(?:a|per)\s+(?:colazione|pranzo|cena|merenda|spuntino)\b/i.test(s) && !oreIn(s) && !/\b(?:sono|vado|task)\b/i.test(s))) return azDieta(s);
  if ((m = /^(?:aggiungi|crea|nuovo|inserisci)\s+(?:il |un )?(?:nuovo )?cliente\s+(.+)/i.exec(s))) { const n = pul(m[1]); return [{ txt: 'Nuovo cliente: ' + n, fai: () => nuovoCliente(n) }]; }
  if ((m = /^(?:togli|elimina|rimuovi)\s+(?:il )?cliente\s+(.+)/i.exec(s))) { const x = trovaCl(m[1]); return [x ? { txt: 'Tolgo il cliente ' + x.nome + ' (le sue task restano)', fai: () => togliCliente(x.id) } : ko('Non trovo il cliente «' + m[1] + '»')]; }
  return null;
}
const frasi = t => t.trim().split(/(?<=[.!?])\s+/).map(maiu).join(' ').replace(/([^.!?…])$/, '$1.');

/* ------------------------------------------------------------- il campo ---
   Un posto solo dove scrivere, a mano o dettando con un'altra app, in ogni pagina e per ogni parte dell'app. Non suggerisce
   niente; applica subito e si annulla. L'app non ha microfoni: non ascolta e non registra (Simone, 25 dicembre 2026). */
const dlgV = (() => { const d = el('dialog', 'chiusura voce'); d.id = 'voce'; document.body.appendChild(d); return d; })();
const topo = matchMedia('(hover:hover) and (pointer:fine)');     /* col mouse Invio manda; sul telefono va a capo */
const cm = { fisso: null, ctx: null, coda: [], va: null, sospesi: [] };
/* il campo che cresce con quello che scrivi, e la freccia per mandare */
function quadro(segna, lab, fa) {
  const z = el('div', 'cmr'), q = el('textarea'), b = bt('cmi', '', fa, 'su', 'Manda'); q.rows = 1; q.placeholder = segna; q.setAttribute('aria-label', lab);
  const dis = () => z.classList.toggle('pieno', !!q.value.trim()); q.addEventListener('input', dis);
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && topo.matches) { e.preventDefault(); fa(); } });
  z.appendChild(q); z.appendChild(b); return { z: z, q: q, manda: fa, metti: t => { q.value = t; dis(); q.scrollTop = q.scrollHeight; } };
}
const cmB = el('div', 'cmp'), cmS = el('div', 'cms'), cmT = el('div', 'cmt'), cmC = el('div', 'cmc'), cmQ = quadro('', 'Scrivi a G Work', () => manda());
cmB.id = 'cmp'; cmT.setAttribute('role', 'status'); for (const x of [cmS, cmT, cmC, cmQ.z]) cmB.appendChild(x); document.body.appendChild(cmB);
cmB.addEventListener('click', e => { if (e.target === cmB || e.target === cmQ.z) cmQ.q.focus(); });   /* la barra e' sottile: anche il bordo intorno fa scrivere */

/* da dove scrivi: serve solo se la frase da sola non basta */
function postoCampo() {
  const P = pagina && pagina.n; if (stb) return { tipo: 'punto', k: stb.k, id: stb.id };
  if (P === 'storia') return { tipo: 'storia', id: pagina.a }; if (P === 'storie' || P === 'domani') return { tipo: P };
  if (P === 'review' && !revPasso) return { tipo: 'centrale', rev: true };      /* «Com'è andata»: basta il nome del giorno */
  if (P === 'review' && revPasso === 1 && revCli) { const c = CLIENTI.find(x => x.id === revCli); if (c) return { tipo: 'piano', id: c.id, nome: c.nome }; }
  if (P === 'fissa') return { tipo: 'centrale', base: true }; if (P === 'modifica') { const k = giornoEd(); return Object.assign({ tipo: 'centrale', ed: true }, k && k !== oggiK() ? { k: k } : {}); }
  if ($('wdrawer').classList.contains('open')) return { tipo: wTab === 'w' ? 'workout' : 'dieta' };
  if (!suPC.matches && $('drawer').classList.contains('open')) return { tipo: 'task' };
  return viewKey !== oggiK() && (!P || suPC.matches) ? { tipo: 'centrale', k: viewKey } : { tipo: 'centrale' };
}
/* una riga di stato sopra il campo: cosa sta facendo, o cosa non ha funzionato */
function dire(t, o) {
  o = o || {}; cmT.textContent = ''; cmT.className = 'cmt' + (o.va ? ' va' : '') + (o.male ? ' male' : ''); cm.detto = t ? o.tipo || 'altro' : ''; if (!t) return;
  cmT.appendChild(el('span', null, t)); if (o.fa) cmT.appendChild(bt('', o.nome, o.fa));
}
const salvaB = () => { const t = cmQ.q.value.trim(), coda = cm.coda.filter(v => v.scritto == null); writeStore(BOZZAK, t || coda.length ? { t: t, x: cm.ctx, coda: coda.map(v => ({ t: v.t, par: v.par, c: v.c })) } : {}); };
/* il campo e' vuoto e uguale dappertutto. Una scritta sopra c'e' solo col + o col resoconto di una sessione, che l'hai scelto tu */
function disCampo() {
  const q = cmQ.q, pieno = !!q.value.trim(), c = [cm.ctx, cm.fisso].find(x => x && (x.tipo === 'programma' || x.tipo === 'rapporto') && puntoDi(x.k, x.id)); cmC.textContent = '';
  if (c) { const n = (c.tipo === 'rapporto' ? 'Resoconto · ' : '') + nomeP(c.k, c.id) + (c.k === oggiK() ? '' : ' · ' + corto(c.k)), b = bt('', n, () => { cm.fisso = null; cm.ctx = q.value.trim() ? { tipo: 'centrale' } : null; salvaB(); disCampo(); if (topo.matches || q.value.trim()) q.focus(); }, null, 'Togli ' + n); b.appendChild(el('i', null, '×')); cmC.appendChild(b); }
  cmQ.z.classList.toggle('scelto', !!cm.fisso); disPool(!pieno && piuAperto() ? cm.fisso : null);
}
/* col + di una sessione si apre subito la pool intera, sopra il campo e senza tastiera: un tocco e la task e' dentro (Simone, 28 dicembre
   2026). Sta fuori dalla misura del campo, cosi' la pagina sotto non si muove; mentre scrivi si toglie */
const piuAperto = () => !!cm.fisso && cm.fisso.tipo === 'programma' && !!puntoDi(cm.fisso.k, cm.fisso.id);
/* la sessione in cui si sta mettendo: quella della finestra «Aggiungi alla sessione», o quella del + */
function doveMetto() {
  if (!dlgPesca.open) return piuAperto() ? cm.fisso : null; const k = canSchedule(pescaKey) ? pescaKey : oggiK(), t = routineFor(k).find(q => q.gws === pescaGws); return t ? { k: k, id: t.id } : null;
}
/* tenere premuto comincia la scelta, in ogni elenco della pool aperto per una sessione. Il dito trema: vale finche' il telefono non comincia a
   scorrere (pointercancel). Dopo, finche' non si alza, non scorre niente e non conta come tocco (Simone, 29 dicembre 2026) */
let premuta = false;      /* col dito giu' l'elenco non si ridisegna */
function sceglibile(box) {
  let timer = 0, x0 = 0, y0 = 0, id = '', preso = false; const molla = () => { clearTimeout(timer); timer = 0; };
  const prendi = () => { if (!timer) return; molla(); if (!findTask(id) || !doveMetto()) return; preso = true; if (navigator.vibrate) navigator.vibrate(12); if (!scelteC.includes(id)) scegliRiga(id); };
  box.addEventListener('pointerdown', e => { if (!e.isPrimary) return molla(); molla(); preso = false; const li = e.target.closest('.trow'); if (!li || e.button) return; premuta = true; id = chiDi(li); x0 = e.clientX; y0 = e.clientY; timer = setTimeout(prendi, 450); });
  box.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > (e.pointerType === 'mouse' ? 10 : 24)) molla(); });
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => { molla(); if (premuta) setTimeout(() => { premuta = false; disCampo(); }, 60); }, true);
  box.addEventListener('touchmove', e => { if (preso && e.cancelable) e.preventDefault(); }, { passive: false });
  box.addEventListener('touchend', e => { if (preso) e.stopPropagation(); });      /* tirata giu' dopo averla scelta, la finestra non si chiude */
  box.addEventListener('contextmenu', e => { if (e.target.closest('.trow')) { e.preventDefault(); prendi(); } });      /* se la pressione lunga la sente prima il telefono, vale la sua */
  box.addEventListener('click', e => {
    if (preso) { preso = false; if (e.detail) return e.stopPropagation(); }
    const li = e.target.closest('.trow'); if (li && scelteC.length) { e.stopPropagation(); scegliRiga(chiDi(li)); }
  }, true);
}
sceglibile($('pescaList')); $('pescaAnnulla').before(pescaS); pescaS.hidden = true; pescaS.type = 'button';
dlgPesca.addEventListener('close', () => { if (scelteC.length) lasciaScelte(); }); dlgPesca.addEventListener('cancel', e => { if (scelteC.length) { e.preventDefault(); lasciaScelte(); } });
{
  const h = el('div', 'cmsh'); h.appendChild(el('span', null, 'Dalla pool')); cmS.appendChild(h); cmS.appendChild(poolC); cmS.appendChild(poolB); cmS.appendChild(poolS); cmS.hidden = true;      /* Clients e My bus. in basso a destra, come nella pagina Task (Simone, 28 dicembre 2026) */
  cmS.addEventListener('mousedown', e => { if (e.target !== poolC) e.preventDefault(); });      /* toccare l'elenco non toglie e non mette la tastiera */
  cmS.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });      /* qui il dito di lato non cambia pagina */
  sceglibile(poolC);
  poolC.addEventListener('click', ev => {
    const li = ev.target.closest('.trow'), c = cm.fisso, t = piuAperto() && puntoDi(c.k, c.id); if (!li || !t) return; if (li.dataset.gia) return ancheQui(li.dataset.gia, c.k, t.gws);
    const y = findTask(li.dataset.task), g = nuovoGiro(c, ''); if (!y || y.evento) return; y.giorno = c.k; y.gws = [t.gws]; delete y.fatta; riapriSessione(y); salvaTutto(); mostraGiro(g);
  });
}
/* piu' task insieme: gli id nell'ordine in cui si toccano. Restano cambiando filtro; «Metti N task» le porta tutte nella sessione, con un
   Annulla solo (Simone, 28 dicembre 2026) */
const chiDi = li => li.dataset.task || li.dataset.gia;
function scegliRiga(id) { scelteC = scelteC.includes(id) ? scelteC.filter(x => x !== id) : scelteC.concat(id); segnaTutti(); disCampo(); }
function lasciaScelte() { scelteC = []; segnaTutti(); disCampo(); }
const segnaTutti = () => { segnaScelte(poolC); segnaScelte($('pescaList')); };
/* i cerchietti ci sono solo mentre si sceglie. Si mettono sulle righe che ci sono gia': il dito e' ancora sopra */
function segnaScelte(box) {
  const n = scelteC.length; for (const b of [poolS, pescaS]) { b.hidden = !n; b.textContent = 'Metti ' + n + ' task'; } cmS.classList.toggle('scelgo', !!n);
  for (const li of box.querySelectorAll('.trow')) { const s = li.querySelector('.scas'), si = scelteC.includes(chiDi(li)); if (!n) { if (s) s.remove(); } else if (s) s.className = 'scas' + (si ? ' si' : ''); else li.prepend(el('span', 'scas' + (si ? ' si' : ''), '✓')); }
}
function mettiScelte() {
  const c = doveMetto(), t = c && puntoDi(c.k, c.id), v = scelteC.filter(id => findTask(id)); if (!t || !v.length) return;
  const f = foto(), l = routineFor(c.k), i = l.indexOf(t), ord = inOrdine(childrenOf(c.k)[i], l, i).filter(e => e.task).map(e => e.task.id); scelteC = []; if (dlgPesca.open) dlgPesca.close();
  for (const id of v) {
    const x = findTask(id); if (x.giorno && x.giorno >= oggiK()) portaIn(id, selDi(id, { k: c.k, g: t.gws })); else { x.giorno = c.k; x.gws = [t.gws]; delete x.fatta; riapriSessione(x); }
    prCache = {}; const y = serieDi(id).find(q => q.giorno === c.k && gwsDi(q.gws).includes(t.gws)); if (y && !ord.includes(y.id)) ord.push(y.id);
  }
  ord.forEach((id, n) => { PV.ordine[id] = n; });      /* in coda a quelle che c'erano, come le ha toccate */
  salvaTutto(); annullabile(v.length === 1 ? 'Messa in ' + luogo(c.k, c.id) : v.length + ' task in ' + luogo(c.k, c.id), f);
}
function disPool(c) {
  if (!doveMetto()) scelteC = []; const t = c && puntoDi(c.k, c.id); cmS.hidden = !t; if (!t) return;
  scelteC = scelteC.filter(id => { const x = findTask(id); return x && !fattaMenu(x) && !serieDi(id).some(y => y.giorno === c.k && gwsDi(y.gws).includes(t.gws)); });
  /* si ridisegna solo se e' cambiato qualcosa: ne' lo scorrimento ne' il tocco si perdono */
  const b = el('div'); soloC = vistaPool(b, soloC, scegliC, bolleC, () => pescaIn(b), true); righeGia(b, giaMesse(c.k, t.gws, soloC), soloC); segnaScelte(b);
  if (!premuta && b.innerHTML !== poolC.innerHTML) { const y = poolC.scrollTop; poolC.replaceChildren(...b.childNodes); poolC.scrollTop = y; } misPool();
}
/* alto fin sotto la testata, con una riga di pagina in vista; con la tastiera aperta resta quello che c'e' */
function misPool() {
  if (cmS.hidden) return; const p = (!suPC.matches || document.body.classList.contains('edi')) && document.querySelector('#pag .pagt'), ct = !p && document.querySelector('.conto'), sotto = n => (n ? n.getBoundingClientRect().bottom : 0), h = cmB.getBoundingClientRect().top - Math.max(sotto(p || $('top')), sotto(ct)) - 44;
  cmS.style.maxHeight = Math.min(h, suPC.matches ? 620 : h) + 'px'; cmS.style.visibility = h < 110 ? 'hidden' : '';
}
function chiudiPiu() { cm.fisso = null; if (document.activeElement === cmQ.q) cmQ.q.blur(); disCampo(); }
function apriCampo(ctx) { cm.fisso = ctx; if (cmQ.q.value.trim()) cm.ctx = ctx; dire(''); soloC = ''; scelteC = []; disCampo(); poolC.scrollTop = 0; if (topo.matches || ctx.tipo !== 'programma') cmQ.q.focus(); }
function manda() {
  const q = cmQ.q, t = q.value.trim(); if (!t) return q.focus();
  /* dopo il + la sessione resta scelta: si scrive una task dopo l'altra, finche' non si tocca × o altrove */
  const c = cm.ctx || cm.fisso || postoCampo(), resta = cm.fisso && cm.fisso.tipo === 'programma' && c.tipo === 'programma' ? cm.fisso : null; cmQ.metti(''); cm.ctx = null; cm.fisso = resta; if (!cm.va) dire(''); if (resta) q.focus(); else if (!topo.matches) q.blur();
  const [a, par] = staccaPar(c, t); cm.coda.push({ t: a, par: par, c: c }); salvaB(); disCampo(); gira(); setTimeout(riportaFrasi, 80);
}
/* una cosa alla volta, nell'ordine in cui le hai mandate. Senza la chiave di Claude capiscono le regole dell'app */
/* «routine temporanea», «modifica temporanea», «temporaneamente»: dice come vale il cambio, non e' una cosa da fare. Fuori dalla Routine
   fissa ogni cambio e' gia' temporaneo, quindi si toglie dalla frase (Simone, 27 dicembre 2026) */
const TEMPO_P = /(?<![a-zà-ú])(?:(?:è|e'|fai|fammi|metti|fare|crea|aggiungi|come|una|la|un|il|questa|questo)\s+)*(?:(?:routine|modifica|cambio|checklist|variazione)\s+temporane[aoie]|in\s+modo\s+temporaneo|temporaneamente)(?![a-zà-ú])\s*[:,.;\-–]?\s*/gi;
function senzaTemp(c, t) { if (!t || !c || c.base || c.tipo === 'programma' || c.tipo === 'rapporto' || eStorie(c)) return t; const r = t.replace(TEMPO_P, ' ').replace(/\s+([,.;])/g, '$1').replace(/^[\s,.;:]+/, '').replace(/[ \t]{2,}/g, ' ').trim(); return r || t; }
/* senza la chiave di Anthropic il campo capisce solo le frasi semplici: lo dice, e porta dove si mette */
function senzaChiave(v) {
  if (window.PROVA || !window.VoceIA || VoceIA.pronta() || v.scritto != null || restaQui(v.c)) return;
  dire('Manca la chiave Anthropic: capisco solo frasi semplici', { male: true, nome: 'Mettila', fa: () => { dire(''); apriChiavi(); } });
}
function gira() {
  if (cm.va || !cm.coda.length) return; const v = cm.coda[0]; v.t = senzaTemp(v.c, v.t); const avanti = () => { cm.coda.shift(); salvaB(); };
  if (eParere(v.c, v.t) || eRacconto(v.c, v.t) || restaQui(v.c) || azRosse(v.c, v.t) || togliMio(v.c, v.t) || soloTogli(v.c, v.t) || chiaroScambio(v.c, v.t) || incastro(v.c, v.t) || !(window.VoceIA && VoceIA.capisce(v.c))) { avanti(); applica(v, () => regole(v.c, v.t)); senzaChiave(v); return gira(); }
  cm.va = v; const fine = f => { if (cm.va !== v) return; cm.va = null; if (cm.detto === 'va') dire(''); avanti(); f(); disCampo(); gira(); setTimeout(riportaFrasi, 80); };
  const va = t => { if (cm.va === v) dire(t, { va: true, tipo: 'va', nome: 'Ferma', fa: () => fine(() => ritorna(v, '')) }); }; va('Capisco…');
  VoceIA.chiedi(v.c, v.t, { passo: (n, tot) => va(tot > 1 ? 'Capisco… ' + n + ' di ' + tot : 'Capisco…') }).catch(e => { console.error(e); return { ko: 'la risposta non è valida' }; }).then(async r => {
    if (cm.va !== v) return; if (r.ko && v.scritto != null) return fine(() => applica(v, () => regole(v.c, v.t))); if (r.ko) return fine(() => ritorna(v, 'Non è andata: ' + r.ko + '. Il testo è qui.', true));
    /* se stai scrivendo da un'altra parte non ti ridisegno la pagina sotto le mani */
    if (occupato()) va('Pronto. Applico appena finisci di scrivere'); while (cm.va === v && occupato()) await new Promise(ok => setTimeout(ok, 300));
    fine(() => { applica(v, r.crea); if (r.resto && v.scritto == null) ritorna({ t: r.resto, c: v.c }, 'Un pezzo non è andato: ' + r.perche + '. È qui.', true); });
  });
}
const occupato = () => { const a = document.activeElement; return tirando || (!!a && a !== cmQ.q && !dlgV.contains(a) && /^(?:INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio'); };
/* il testo torna nel campo: non si perde mai */
function ritorna(v, perche, male) {
  if (!v.t) return; const era = cmQ.q.value.trim(); if (!era) cm.ctx = v.c; cmQ.metti([v.t, v.par, era].filter(Boolean).join('\n')); salvaB(); disCampo();
  dire(perche || 'Il testo è tornato qui', { male: male, nome: 'Svuota', fa: () => { cmQ.metti(''); cm.ctx = null; salvaB(); dire(''); disCampo(); } });
}
/* l'app tiene le task fino a due settimane avanti: lo dice, col giorno */
const fuori = (n, k) => ko('«' + n + '»: ' + (k > oggiK() ? lungo(k) + ' è troppo avanti, le task si mettono fino a ' + lungo(kPiu(oggiK(), AVANTI)) : lungo(k) + ' è passato'));
const RACCONTA = /^\W*(?:(?:e|poi|oggi|ieri|stamattina|stasera|allora|sì|si|no|tutto|quasi)\W+)*(?:ho|abbiamo|non\s+(?:ho|sono)|sono\s+(?:andat|riuscit|stat)[oa]|fatt[oaie]|finit[oaie]|saltat[oaie]|completat[oaie]|niente|bene|male|benissimo|malissimo)(?![a-zà-ú])/i;
/* un dubbio si porta dietro le parole: se la frase e' tutta li', torna intera nel campo */
const conFrase = (az, t) => { for (const a of az) { if (a.txt) a.txt = a.txt.replace(/§/g, ''); if (a.frase) a.frase = a.frase.replace(/§/g, ''); } for (const a of az) if (a.ko) a.frase = az.length === 1 ? t : a.frase || (/«([^»]+)»/.exec(a.txt) || [])[1] || ''; return az; };
/* «ho fatto gli outreach»: di quale punto parla. Prima quello che nomina, poi quello che contiene le cose nominate */
function puntoDetto(t, k, ctx) {
  k = k || oggiK(); const l = routineFor(k), di = q => previste(k, l.indexOf(q)).filter(r => parlaDi(r, t)).length, nom = puntiIn(t, k).map(p => puntoDi(k, p.id)).filter(q => q && conRap(q));
  if (nom.length) return nom.map((q, i) => [lavoro(q) ? di(q) : 0, -i, q.id]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0][2];
  const v = l.filter(lavoro).map(q => [di(q), q.id]).sort((a, b) => b[0] - a[0]); if (v.length && v[0][0]) return v[0][1];
  if ((ctx && ctx.tipo === 'workout') || /\b(?:workout|allenamento|allenat[oa]|palestra)\b/i.test(t)) { const w = iniziati(k).filter(allena).pop() || l.find(allena); if (w) return w.id; }
  return null;
}
/* i punti gia' cominciati di quel giorno di cui si puo' fare il resoconto */
function iniziati(k) { const d = new Date(), ora = k < oggiK() ? 1440 : d.getHours() * 60 + d.getMinutes(); return routineFor(k).filter(t => conRap(t) && (!t.linea || t.slot != null) && t.da <= ora); }
const eResoconto = t => RACCONTA.test(t) && !(new RegExp('^\\W*(?:(?:oggi|domani|' + GG.join('|') + ')[\\s,:]+)?(?:no|niente)\\b', 'i').test(t) && !/\b(?:ho|abbiamo|sono|fatt[oaie]|finit[oaie]|saltat[oaie])\b/i.test(t));
/* un resoconto detto senza essere dentro un punto: se non si capisce di quale, lo si tocca */
function azRacconto(t, ctx, centro) {
  const ieri = /^\W*(?:\S+\s+){0,2}ieri\b/i.test(t), k = ieri ? kPiu(oggiK(), -1) : ctx.k && ctx.k < oggiK() && isEditable(ctx.k) ? ctx.k : oggiK(), id = puntoDetto(t, k, ctx); if (id) return azRapporto(t, { k: k, id: id });
  const v = centro(); if (v.some(a => !a.ko)) return v; const c = iniziati(k).slice(-5).reverse(); if (!c.length) return v;
  const a = { txt: 'Di cosa è il resoconto?', sel: null, frase: t, scelte: c.map(q => [nomeTappa(q), q.id]), rapporto: x => ({ t: t, c: { tipo: 'rapporto', k: k, id: x }, crea: () => azRapporto(t, { k: k, id: x }) }), fai: () => { for (const r of azRapporto(t, { k: k, id: a.sel })) if (r.fai) r.fai(); } }; return [a];
}
/* scritta su piu' righe, una storia resta tale e quale: elenchi, a capo e righe vuote */
const frasiSt = t => (/\n/.test(t.trim()) ? t.trim() : frasi(t));
/* un racconto: dalle Storie nasce una storia, da una storia aperta va in fondo a quella. Le parole restano le sue */
function azStoria(ctx, t) {
  const v = frasiSt(t), s = ctx.tipo === 'storia' && PV.storie.find(x => x.id === ctx.id), id = s ? s.id : newId();
  const az = [s ? { txt: 'Aggiungo alla storia', fai: () => { const x = PV.storie.find(y => y.id === id); x.testo = [x.testo.trim(), v].filter(Boolean).join('\n\n'); if (!x.titolo) { x.titolo = titoloDa(x.testo); x.proposto = true; } } }
    : { txt: 'Storia', fai: () => { PV.storie.unshift({ id: id, titolo: titoloDa(v), testo: v, da: 'scritta', q: oggiK(), proposto: true }); } }];
  az.dopo = () => { if (!s) vai('storia', id); controllaStoria(id); }; return az;
}
const inTask = t => t.split(/\s*[;\n]+\s*/).filter(Boolean).flatMap(x => { const g = giornoIn(x); return puntiIn(x, g ? g.k : oggiK()).some(p => { const q = puntoDi(g ? g.k : oggiK(), p.id); return q && lavoro(q); }) ? elencoTask(x, null) : [azTask(g ? x.replace(g.m, ' ') : x, g ? g.k : null)]; }).filter(Boolean);
const tuttiKo = az => !az.some(a => !a.ko);
/* le task che nascono da queste azioni vanno nel Weekly report. Un cliente nominato nel testo diventa il loro, anche da dentro la
   scheda di un altro */
const conWeekly = (az, t) => { for (const a of az) if (a.fai && !a.ko) { const f = a.fai; a.txt += ' · Weekly report'; a.fai = () => { const n = new Set(tstore.tasks.map(x => x.id)); f(); for (const x of tstore.tasks) if (!n.has(x.id) && !x.evento) { const c = t && clNel(x.nome, t); if (c) x.cliente = c; mettiSp('report', x.id, true); } }; } return az; };
/* «controllare le recensioni di Rossi, mettila nel weekly report»; «togli Landing dal weekly report» */
const WREP = '(?:weekly(?:\\s+(?:report|review))?|(?:rapporto|report)\\s+settimanale)';
function azWeekly(ctx, t) {
  if (['rapporto', 'storia', 'storie'].includes(ctx.tipo) || /\n/.test(t.trim())) return null; const s = t.trim().replace(/[.\s]+$/, ''); let m, q, x;
  if ((m = new RegExp('^(?:togli|leva|rimuovi|cancella)\\s+(.+?)\\s+dal\\s+' + WREP + '$', 'i').exec(s))) { x = trovaTask(m[1]); return [x ? { txt: '«' + x.nome + '»: tolta dal Weekly report', fai: () => mettiSp('report', x.id, false) } : ko('Non trovo la task «' + m[1] + '»')]; }
  if ((m = new RegExp('^(?:(?:metti|aggiungi|segna|inserisci)\\s+)?(?:nel|per\\s+il)\\s+' + WREP + '(?:\\s*[:,]\\s*|\\s+)(.+)$', 'i').exec(s))) q = m[1];
  else if ((m = new RegExp('^(.*?)[\\s,;:]*(?:\\b(?:e\\s+)?(?:poi\\s+)?(?:aggiungi|metti|segna|inserisci)l[ao]\\s+)?\\b(?:nel|al|per\\s+il)\\s+' + WREP + '$', 'i').exec(s))) q = m[1]; else return null;
  const nuova = /^(?:crea|nuova|aggiungi)\b/i.test(q); q = q.replace(/^(?:metti|sposta|segna|aggiungi|inserisci|crea)\s+/i, '').replace(/^(?:(?:la|una)\s+)?(?:nuova\s+)?task\s*:?\s*/i, '').trim(); if (!q || /^(?:metti|aggiungi|segna|inserisci)l[ao]$/i.test(q)) return [ko('Quale task metto nel Weekly report?')];
  x = !nuova && trovaTask(q); if (x) return [{ txt: '«' + x.nome + '» → Weekly report', fai: () => mettiSp('report', x.id, true) }];
  return conWeekly(regole_(ctx, 'aggiungi ' + q), q);
}
/* le Red Lines a parole: «red lines fatte», «tutte tranne lo scrolling», «ho sgarrato con il junk food», «ieri nessuna red line rispettata».
   base = 'tutte', 'nessuna' o niente; poi quelle da spuntare e quelle no. Una frase che dice anche altro non e' roba sua: torna null */
function azSpuntaR(k, base, su, giu) {
  const l = rosseDi(k), nomi = v => v.map(r => '«' + r + '»').join(', '); if (k > oggiK()) return ko('Le Red Lines di un giorno che deve venire non si spuntano');
  return { txt: 'Red Lines: ' + [base, su.length && 'sì ' + nomi(su), giu.length && 'no ' + nomi(giu)].filter(Boolean).join(', ') + (k === oggiK() ? '' : ', ' + quandoP(k)), fai: () => { if (base) spuntaR(k, l, base === 'tutte'); if (su.length) spuntaR(k, su, true); if (giu.length) spuntaR(k, giu, false); } };
}
const ART_R = /^(?:il|lo|la|i|gli|le|l|un|una|uno|con|su|sul|sullo|sulla|sui|a|al|allo|alla|ai|di|del|dello|della|per|in|nel|nello|nella|no|not|or|and|e|ed|o|niente|senza|or)$/, NOR = "(?:tranne|eccetto|fuorch[eé]|salvo|meno|a\\s+parte)";
/* tutte le parole dette devono stare nella Red Line; bastano le prime quattro lettere («alcol», «porno») */
function rossaDetta(q, l) { const par = s => norma(s).split(' ').filter(x => x && !ART_R.test(x)), w = par(q); return w.length ? l.find(r => { const v = par(r); return w.every(x => v.some(y => x === y || (x.length > 3 && y.length > 3 && x.slice(0, 4) === y.slice(0, 4)))); }) : null; }
function azRosse(ctx, t) {
  if (!t || t.length > 200 || ctx.solo || ctx.base || ['rapporto', 'programma', 'storia', 'storie', 'piano'].includes(ctx.tipo) || eParere(ctx, t)) return null;
  const g = giornoIn(t), o = oggiK(), k = g ? (g.k > o && !/\bdomani\b|\bdopodomani\b/i.test(g.m) ? kPiu(g.k, -7) : g.k) : ctx.k && ctx.k <= o ? ctx.k : o, l = rosseDi(k);
  const s = (g ? t.replace(g.m, ' ') : t).replace(/[.!\s]+$/, '').replace(/^[\s,:]+/, '').replace(/\s+/g, ' ').trim(), L = new RegExp('(?<![a-zà-ú])(?:' + LROSSE + ')(?![a-zà-ú])', 'gi'), con = new RegExp(L.source, 'i').test(s); let m;
  /* le altre parole della frase: null se ce n'e' una che non c'entra */
  const resto = x => { const w = norma(x.replace(L, ' ')).split(' ').filter(Boolean), si = /^(?:fatt[aeo]|rispettat[aeo]|ok|posto|spunta|spuntat[aeo]|segna|completat[aeo]|tutt[aeo])$/, no = /^(?:non|nessuna|niente)$/, via = /^(?:togli|spunt[ae])$/, boh = /^(?:ho|abbiamo|sono|stat[aeo]|le|la|l|mie|a|da|di|come|bene|oggi|ok|alle|dalle|delle|una|tutte)$/; return w.every(y => si.test(y) || no.test(y) || via.test(y) || boh.test(y)) ? { si: w.some(y => si.test(y)), no: w.some(y => no.test(y)) || (w.includes('togli') && w.some(y => /^spunt[ae]$/.test(y))), tutte: w.includes('tutte'), togli: w.includes('togli') } : null; };
  const quali = x => { const v = [], manca = []; for (const y of x.split(/\s*,\s*(?:e\s+)?|\s+ed?\s+/).filter(z => z.trim())) { const r = rossaDetta(y, l); if (r) v.push(r); else manca.push(y); } return { v: v, manca: manca }; }, manca = x => ko('Nelle Red Lines non trovo «' + x + '»');
  if ((m = new RegExp('^(.*?)[\\s,]+' + NOR + '\\s+(.+)$', 'i').exec(s))) {
    const r = resto(m[1]), q = quali(m[2]); if (!r || r.togli || r.no || !(r.tutte || con) || !(con || !q.manca.length)) return null; return [q.manca.length ? manca(q.manca[0]) : azSpuntaR(k, 'tutte', [], q.v)];
  }
  if (con) { const r = resto(s); if (r) return r.no ? [azSpuntaR(k, 'nessuna', [], [])] : r.si ? [azSpuntaR(k, 'tutte', [], [])] : null; }
  const S = s.replace(L, ' ').replace(/^[\s,:]+|[\s,:]+$/g, '').replace(/\s+/g, ' ');
  if ((m = /^(?:ho\s+)?(?:sgarrato|ceduto|trasgredito|infranto|violato|sgarro|non\s+(?:ho\s+)?rispettat[oae])\s+(.+)$/i.exec(S))) { const q = quali(m[1]); return !q.manca.length && q.v.length ? [azSpuntaR(k, '', [], q.v)] : con ? [manca(q.manca[0] || m[1])] : null; }
  if ((m = /^(?:ho\s+rispettat[oae]|spunta)\s+(.+)$/i.exec(S)) || (m = /^(.+?)\s+(?:rispettat[oae])$/i.exec(S))) { const q = quali(m[1]); return !q.manca.length && q.v.length && !(/^spunta/i.test(S) && !con && trovaTask(m[1])) ? [azSpuntaR(k, '', q.v, [])] : null; }
  if ((m = /^togli\s+la\s+spunta\s+(?:a|al|allo|alla|da|dal|dallo|dalla|di)\s+(.+)$/i.exec(S))) { const q = quali(m[1]); return !q.manca.length && q.v.length ? [azSpuntaR(k, '', [], q.v)] : null; }
  return null;
}
/* La stessa frase vale da qualunque pagina: il posto conta solo se la frase da sola non basta a capire. */
function regole(ctx, t) {
  settDopo = false; try {
    const ro = azRosse(ctx, t); if (ro) return conFrase(ro, t); const wr = azWeekly(ctx, t); if (wr) return conFrase(wr, t);
    const R = restaQui(ctx); if (R) { const v = azQui(R, t); if (v.length) return conFrase(v, t); }
    if (!eRacconto(ctx, t)) { const z = !togliMio(ctx, t) && soloTogli(ctx, t); if (z) return conFrase(z, t); }
    const sc = leggiScambio(ctx, t); if (sc) return conFrase(azScambio(ctx, sc), t);
    const w_ = giornoCome(ctx, t); if (w_) return conFrase(w_, t);
    const u = togliMio(ctx, t); if (u) return conFrase(u, t); const i = incastro(ctx, t); if (i) return conFrase(i, t); const az = regole_(ctx, t);
    /* una cosa con inizio e fine che non trova posto: si incastra li', senza chiedere dove */
    if (az.length && !az.esi && !az.attesa && az.every(a => a.ko || /in quale punto\?$/.test(a.txt || ''))) { const j = incastro(ctx, t, true); if (j) return conFrase(j, t); }
    return az;
  } finally { settDopo = false; }
}
/* «domani dalle 15 alle 17 sono via»: un punto nuovo in mezzo alla giornata. Quello che c'e' intorno resta com'e' e non si chiede
   niente: se c'e' da cambiare altro lo dice lui (Simone, 27 dicembre 2026). Con `largo` va bene qualsiasi cosa, non solo «via» */
const ASSENTE = /^(?:(?:io|e|ma|che|poi)\s+)*(?:non\s+(?:ci\s+)?(?:sono|sar[òo])(?:\s+disponibile)?|(?:(?:sono|sar[òo]|sto|star[òo]|resto|devo\s+essere)\s+)?(?:via|fuori|assente|impegnat[oa]|occupat[oa]|in\s+viaggio))(?![a-zà-ú])/i;
/* ---- «inverti martedì e mercoledì dalle 6:45 alle 17:15»: quando la frase e' chiara la fa l'app, in un colpo solo e senza domande. Qui si legge
   e basta: { a, b, da, al, ecc: le eccezioni («la task X va dentro Y»), resto: le frasi non capite } oppure { ko }; null se parla d'altro ---- */
let subito = false;      /* si sta applicando: lo scambio si fa subito, cosi' le eccezioni si leggono sulla giornata gia' scambiata */
const SCAMBIA_V = /(?<![a-zà-ú])(?:(?:mi\s+)?(?:inver(?:ti(?!t)(?:re|rmi|rli|mi|li)?|ta)|scamb(?:ia(?!t)(?:re|rmi|rli|mi|li)?|i)|swapp?a(?:re|mi)?|switcha(?:re|mi)?|gira(?:re|rmi|mi)?)|(?:fai|fammi|fare)\s+(?:(?:il|lo|un|uno)\s+)?(?:s?cambio|switch))(?![a-zà-ú])/i;
const FASCIA_O = '(\\d{1,2})(?:[:.](\\d{2}))?( e mezz[ao]| e un quarto| e tre quarti)?(?![\\d:.]*\\d)', minF = (h, m, x) => +h * 60 + (m ? +m : x ? (/mezz/i.test(x) ? 30 : /tre/i.test(x) ? 45 : 15) : 0);
const SC_G = new RegExp('(?<![a-zà-ú])(?:oggi|domani|dopodomani|ieri|(?:' + GG.join('|') + ')(?:\\s+prossim[oa])?(?:\\s+\\d{1,2}(?![\\d]|[:.]\\d))?(?:\\s+(?:' + MESI_.join('|') + '))?|\\d{1,2}\\s+(?:' + MESI_.join('|') + '))(?![a-zà-ú])', 'gi');
const SC_RIEMPI = /^(?:ho|bisogno|serve|mi|ti|che|vorrei|voglio|puoi|potresti|devi|dovresti|per|favore|grazie|allora|ok|ecco|senti|guarda|ora|adesso|poi|e|ed|con|tra|fra|di|del|della|delle|dei|da|a|al|in|il|lo|la|le|l|i|gli|un|una|tutto|tutta|tutte|tutti|completamente|intero|intera|interi|intere|insieme|anche|solo|programma|programmi|programmazione|programmazioni|giornata|giornate|giorno|giorni|routine|checklist|sessione|sessioni|task|punti|orari|impegni|blocchi|roba|cose|quello|quella|quelle|quelli|c|è|ce|ho|due|viceversa|loro|fra|posto|fascia|parte|ordine|metti|mettimi|mettere|porta|portami|sposta|passa|copia)$/;
const SC_NOTA = /non\s+(?:si\s+)?tocc|non\s+(?:devi|dovevi|voglio\s+che)\s|(?:lascia|resta|rimane)(?:lo|la|le|li|no)?(?![a-zà-ú])|non\s+mi\s+hai|(?:come|quello\s+che)\s+(?:ti\s+)?(?:avevo|ho)\s+(?:chiesto|detto)|non\s+so\s+perch/i;
const vicini = (a, b) => { const n = x => norma(x).replace(/[^a-z0-9]/g, ''), bi = x => Array.from({ length: Math.max(0, x.length - 1) }, (_, i) => x.slice(i, i + 2)), p = bi(n(a)), q = bi(n(b)), t = p.length + q.length; let c = 0; for (const x of p) { const i = q.indexOf(x); if (i >= 0) { c++; q.splice(i, 1); } } return t ? 2 * c / t : 0; };
/* il giorno detto: col numero («martedì 5») e' quella data */
function giornoSc(w) {
  const m = new RegExp('^(' + GG.join('|') + ')(?:\\s+prossim[oa])?\\s+(\\d{1,2})$', 'i').exec(w); if (m) { const wd = GG.findIndex(g => new RegExp('^' + g + '$', 'i').test(m[1])); for (let n = -1; n < 60; n++) { const k = kPiu(oggiK(), n); if (wdDi(k) === wd && +k.slice(8) === +m[2]) return k; } return null; }
  const g = giornoIn(w); return g && g.k;
}
/* la task detta, anche trascritta male. Prima quelle ancora da fare di quei due giorni */
function taskScambio(q, gg) {
  q = q.replace(/["«»“”]/g, ' ').trim(); if (!parole(q).length) return null; const l = tstore.tasks.filter(x => !x.evento && !fattaMenu(x) && (!x.giorno || x.giorno >= oggiK())), pr = l.filter(x => gg.includes(x.giorno)).concat(l.filter(x => !gg.includes(x.giorno)));
  const e = pr.find(x => norma(x.nome) === norma(q)) || taskCome(pr, q); if (e) return e; const v = pr.map(x => [vicini(x.nome, q), x]).sort((a, b) => b[0] - a[0])[0]; return v && v[0] >= .6 ? v[1] : null;
}
/* la sessione detta, in uno dei due giorni: { k, g } */
function postoScambio(q, gg, suo) {
  q = q.replace(/["«»“”]/g, ' ').trim(); const d = giornoIn(q), n = d ? q.replace(d.m, ' ').trim() : q, ord = d ? [d.k] : [suo].filter(k => gg.includes(k)).concat(gg.filter(k => k !== suo)), v = ord.flatMap((k, i) => routineFor(k).filter(lavoro).map(t => ({ k: k, g: t.gws, i: i, n: Math.max(vicini(nomeTappa(t), n), parole(n).length && coperte(n, nomeTappa(t)) === parole(n).length ? .9 : 0) }))).sort((a, b) => b.n - a.n || a.i - b.i);
  const dv = dettoDove(dettato(n), null).sp; if (dv.ss.length && !(v[0] && v[0].n > .95)) for (const k of ord) { const r = risolvi(Object.assign(dv, { kk: [k] }), { k: '', id: '' }); if (r.dove.length) return r.dove[0]; }
  return v[0] && v[0].n >= .6 ? { k: v[0].k, g: v[0].g } : null;
}
function leggiScambio(ctx, t) {
  if (!t || ctx.base || ctx.solo || ['rapporto', 'programma', 'storia', 'storie', 'dieta', 'workout', 'piano'].includes(ctx.tipo) || t.length > 1500) return null; if (!SCAMBIA_V.test(t) && !/\bviceversa\b/i.test(t)) return null;
  const ff = t.split(/[;!?\n]+|\.(?!\d)/).map(x => x.trim()).filter(Boolean), out = { ecc: [], resto: [] }, gg = new Set();
  const giorni = s => (s.match(SC_G) || []).map(giornoSc);
  const ore = s => {
    let m; const R = (x, f) => (new RegExp(x, 'i').exec(s) || null) && f(new RegExp(x, 'i').exec(s)), P = '\\b(?:dall[ea]|da)\\s+(?:ore\\s+)?', F = '\\s*(?:fino\\s+)?(?:all[ea]|a)\\s+(?:ore\\s+)?';
    m = R(P + FASCIA_O + F + FASCIA_O, q => [minF(q[1], q[2], q[3]), minF(q[4], q[5], q[6]), q[0]]) || R('\\b(?:tra|fra)\\s+l[ea]\\s+' + FASCIA_O + '\\s+e\\s+l[ea]\\s+' + FASCIA_O, q => [minF(q[1], q[2], q[3]), minF(q[4], q[5], q[6]), q[0]]) || R('\\b(?:fino\\s+all[ea]|prima\\s+dell[ea])\\s+' + FASCIA_O, q => [null, minF(q[1], q[2], q[3]), q[0]]) || R('\\b(?:dall[ea]|dopo\\s+l[ea])\\s+' + FASCIA_O + '(?:\\s+in\\s+poi)?', q => [minF(q[1], q[2], q[3]), null, q[0]]);
    if (!m) return null; let [a, b] = m; if (a != null && a < 360) a += 720; if (b != null && (a != null ? b <= a : b < 420)) b += 720; return a >= 1440 || b > 1440 || (a != null && b != null && b <= a) ? null : { da: a, al: b, m: m[2] };
  };
  /* «e la task X deve entrare dentro Y», «metti X dentro Y», anche in fondo alla frase dello scambio */
  const FA = '(?:(?:deve|dovrebbe|devi)\\s+(?:essere\\s+mess[ao]|entrare|andare|stare|finire|metterla)|va(?:da)?(?:\\s+mess[ao])?|entra|mett(?:il|imel|el)a|portala|spostala)\\s+', IN = '(?:dentro(?:\\s+(?:a|al|alla|la|il|nell[ao]|nel))?|nell[ao]|nel|in|all[ao]|al)\\s+', TK = '(?:(?:la|una|quella)\\s+)?(task\\s+)?';
  const E1 = new RegExp('^' + TK + '(.+?)[\\s,]+' + FA + IN + '(.+)$', 'i'), E2 = new RegExp('^(?:metti|inserisci|porta|sposta)(?:mi)?\\s+' + TK + '(.+?)\\s+' + IN + '(.+)$', 'i');
  const eccezione = s => {
    const cap = [0]; const R = /(?:[,:]\s*|\s+)(?:(?:e|ma|per[òo]|poi|invece|mentre)\s+)+|,\s*/gi; let m, forse = null; while ((m = R.exec(s))) cap.push(m.index + m[0].length);
    for (const i of cap.reverse()) { const z = s.slice(i), q = E1.exec(z) || E2.exec(z); if (!q || SCAMBIA_V.test(q[2]) || /\bviceversa\b/i.test(z) || (q[2].match(/["«»“”]/g) || []).length % 2) continue; const e = { q: q[2], y: q[3], s: z, prima: s.slice(0, i).replace(/[\s,:]*(?:(?:e|ma|però|poi|invece|mentre)\s*)*$/i, '') }; if (taskScambio(q[2], [...gg])) return e; if (q[1]) forse = forse || e; }
    return forse;
  };
  /* le due giornate, dette in una frase che non parla d'altro */
  const scambio = s => {
    const inv = SCAMBIA_V.exec(s), vv = /\bviceversa\b/i.test(s); if (/(?<![a-zà-ú])(?:non\s+(?:mi\s+)?(?:inver|scamb|gir)|ogni|sempre|tutt[ie]\s+[il]e?\s)/i.test(s.replace(/tutte\s+le\s+(?:task|sessioni|cose)/gi, ' ')) || !(inv || (vv && /(?<![a-zà-ú])(?:mett|port|spost|pass|copi)\w*/i.test(s)))) return null;
    const g = giorni(s), o = ore(s), r = norma((o ? s.replace(o.m, ' ') : s).replace(SCAMBIA_V, ' ').replace(SC_G, ' ').replace(/c['’]è/g, ' ')).split(' ').filter(x => x && !SC_RIEMPI.test(x)); if (r.length || (!g.length && !/giorn|programm/i.test(s))) return null;
    const u = [...new Set(g)]; if (u.length === 1 && ctx.k && ctx.k !== u[0]) u.unshift(ctx.k); return { gg: u, o: o, solo: /(?<![a-zà-ú])task(?![a-zà-ú])/i.test(s) && !/(?:programm|giorn|session|routine|checklist|tutt|insieme|punti)/i.test(s) };
  };
  let sc = null; const note = []; for (const s0 of ff) for (const w of s0.match(SC_G) || []) { const k = giornoSc(w); if (k) gg.add(k); }
  for (const s0 of ff) {
    let s = s0; const e = eccezione(s); if (e) { out.ecc.push({ q: e.q, y: e.y, s: e.s }); s = e.prima; if (!s.trim()) continue; }
    const x = scambio(s); if (x) { if (!sc) sc = x; else if (x.gg.length === 2 && x.gg.some(k => !sc.gg.includes(k))) return null; continue; }
    if (SC_NOTA.test(s) && !SCAMBIA_V.test(s)) note.push(s); else out.resto.push(s);
  }
  if (!sc) return null; if (sc.gg.length !== 2) return Object.assign(out, { ko: 'Quali due giorni scambio?' }); if (sc.gg.some(k => !k || k < oggiK())) return Object.assign(out, { ko: 'Un giorno passato non si scambia' }); if (sc.solo) return Object.assign(out, { ko: 'Scambio le giornate intere, sessioni e task insieme? Scrivi «inverti ' + sc.gg.map(k => lungo(k).split(' ')[0]).join(' e ') + '»' });
  let da = sc.o ? sc.o.da : null, al = sc.o ? sc.o.al : null;
  /* «quello dopo le 17:15 non si tocca»: e' il confine, se non l'ha gia' detto */
  for (const s of note) { const m = new RegExp('\\b(dopo|prima\\s+d(?:i|ell[ea]))\\s+(?:l[ea]\\s+)?' + FASCIA_O, 'i').exec(s); if (!m || !/tocc|lasci|resta|rimane|non\s+devi/i.test(s)) continue; let h = minF(m[2], m[3], m[4]); if (/^dopo/i.test(m[1])) { if (al == null) al = h < 420 ? h + 720 : h; } else if (da == null) da = h; }
  return Object.assign(out, { a: sc.gg[0], b: sc.gg[1], da: da, al: al });
}
/* la frase e' capita tutta: non serve chiedere a Claude */
function chiaroScambio(ctx, t) {
  const s = leggiScambio(ctx, t); if (!s || s.ko || s.resto.length) return false; const gg = [s.a, s.b]; return s.ecc.every(e => taskScambio(e.q, gg) && postoScambio(e.y, gg, null));
}
/* l'azione. Mentre si applica si fa subito e resta solo da dirlo; dal rapporto di una sessione si fa quando lui preme Salva */
function azGiorni(s) {
  const da = s.da ?? 0, al = s.al ?? 1440; if (s.a < oggiK() || s.b < oggiK()) return ko('Un giorno passato non si scambia'); const lon = [s.a, s.b].find(k => !canSchedule(k)); if (lon) return ko(maiu(lungo(lon)) + ' è troppo avanti: le task si mettono fino a ' + lungo(kPiu(oggiK(), AVANTI))); if (al <= da) return ko('Scambio: gli orari non tornano');
  const [a, b] = [s.a, s.b].sort(), f = a === oggiK() ? fattoOggi(da, al).da : da; if (f >= al) return ko('Oggi in quella fascia è già tutto fatto: non c\'è niente da scambiare');
  const br = k => corto(k).split(' ').slice(0, 2).join(' '), x = { txt: 'Scambiati ' + br(a) + ' e ' + br(b) + fasciaT(da, al) + (f > da ? '. Quello già fatto oggi resta: scambio dalle ' + oraDa(f) : ''), inc: true, scam: null, fai: () => { x.scam = scambiaGiorni(a, b, da, al) || { a: a, b: b, punti: new Set(), task: new Set(), nomi: { [a]: new Map(), [b]: new Map() }, nuovo: { [a]: new Map(), [b]: new Map() }, ecc: [] }; } };
  return x;
}
function fattoSubito(x) { x.fai(); prCache = {}; x.fai = () => {}; return x; }
/* la task va in quella sessione e basta; se c'e' gia' non si tocca, nemmeno il suo orario */
function mettiScambio(id, w) {
  const l = serieDi(id); if (l.some(y => y.giorno === w.k && gwsDi(y.gws).includes(w.g))) return; const y = l.find(q => q.giorno === w.k) || findTask(id); togliSpunte(y); y.giorno = w.k; y.gws = [w.g]; delete y.fatta; delete PV.orari[y.id]; delete PV.ordine[y.id];
}
function azEcc(e, x) {
  const gg = [x.scam.a, x.scam.b], y = taskScambio(e.q, gg); if (!y) return Object.assign(ko('Non trovo la task «' + e.q.replace(/["«»“”]/g, '').trim() + '»'), { frase: e.s }); const w = postoScambio(e.y, gg, y.giorno); if (!w) return Object.assign(ko('«' + y.nome + '»: non trovo la sessione «' + e.y.replace(/["«»“”]/g, '').trim() + '»'), { frase: e.s });
  const txt = '«' + y.nome + '» in ' + luogo(w.k, routineFor(w.k).find(t => t.gws === w.g).id); x.scam.ecc.push(txt); x.scam.task.add(y.id); return { txt: txt, inc: true, fai: () => mettiScambio(y.id, w) };
}
function azScambio(ctx, s) {
  if (s.ko) return [ko(s.ko)]; const x = azGiorni(s); if (x.ko) return [x];
  if (!subito) { const f = x.fai; x.fai = () => { f(); prCache = {}; for (const e of s.ecc) { const y = azEcc(e, x); if (y.fai) y.fai(); prCache = {}; } }; return [x]; }
  fattoSubito(x); return [x].concat(s.ecc.map(e => azEcc(e, x)), s.resto.flatMap(r => regole(ctx, r)));
}
/* quello che ha risposto Claude, quando nella frase c'e' uno scambio: lo scambio lo fa l'app per intero, una volta sola, e prima del resto. Delle
   altre azioni restano quelle chieste davvero, lette sulla giornata gia' scambiata */
function conScambio(l, ctx, t, una) {
  const L = leggiScambio(ctx, t), mio = L && !L.ko ? L : null, sue = l.filter(x => x && x.tipo === 'giorni_scambia'); if (!mio && !sue.length) return null;
  const visti = new Set(), fatte = []; let resto = l.filter(x => x && x.tipo !== 'giorni_scambia'); const S = [];
  for (const x of mio ? [azGiorni(mio)] : sue.filter(y => { const q = [y.giorno, y.testo].sort().join(); return !visti.has(q) && visti.add(q); }).map(una)) { fatte.push(x); if (x.ko) continue; if (subito) { fattoSubito(x); S.push(x.scam); } } if (!S.length) return { fatte: fatte, resto: fatte.some(x => x.ko) ? resto.filter(x => x.tipo !== 'domanda') : resto };
  const gg = S.flatMap(s => [s.a, s.b]), mieE = mio ? mio.ecc.map(e => azEcc(e, fatte[0])) : [], fatteE = new Set(mio ? mio.ecc.map(e => taskScambio(e.q, gg)).filter(Boolean).flatMap(y => serieDi(y.id).map(z => z.id)) : []); fatte.push(...mieE);
  /* il punto che intendeva: Claude ha letto la giornata di prima, quindi l'id puo' stare nell'altro giorno o essere cambiato */
  const dove = (k, id) => { for (const s of S) { const kk = k ? [k, k === s.a ? s.b : s.a] : [s.a, s.b]; if (k && k !== s.a && k !== s.b) continue; const n = s.nomi[kk[0]].get(id) || s.nomi[kk[1]].get(id); if (!n) continue; for (const q of kk) { const t = routineFor(q).find(y => y.id === id && nomeTappa(y) === n) || routineFor(q).find(y => nomeTappa(y) === n); if (t) return { k: q, id: t.id }; } } return null; };
  resto = resto.filter(x => {
    if (x.tipo === 'giorno_come' && gg.includes(x.giorno) && gg.includes(x.testo)) return false; const w = x.punto && (!x.giorno || gg.includes(x.giorno)) && dove(x.giorno, x.punto); if (w) { x.giorno = w.k; x.punto = w.id; }
    if (x.tipo === 'task_sposta') { const y = findTask(x.id); if (y && fatteE.has(y.id)) return false; const p = x.giorno && x.punto && puntoDi(x.giorno, x.punto); if (y && p && serieDi(y.id).some(z => z.giorno === x.giorno && gwsDi(z.gws).includes(p.gws)) && !x.da) return false; if (y && gg.includes(x.giorno || y.giorno) && !(parole(y.nome).length && (coperte(y.nome, t) / parole(y.nome).length >= .5 || t.split(/[.;\n,]+|\s+e\s+/).some(q => vicini(y.nome, q) >= .55)))) return false; }
    /* una domanda su quello che e' gia' chiaro: lo scambio, o cosa era andato storto prima */
    if (x.tipo === 'domanda' && mio) { const q = norma(x.nome); if (!q) return false; if (!mio.resto.some(r => norma(r).includes(q) || q.includes(norma(r)))) return false; }
    return true;
  });
  return { fatte: fatte, resto: resto };
}
/* senza Claude: «mercoledì dalle 17:30 come lunedì» si fa; se manca il giorno da copiare o l'ora si chiede, e non diventa una task */
function giornoCome(ctx, t) {
  if (ctx.base || ctx.solo || ['rapporto', 'storia', 'storie', 'dieta', 'workout'].includes(ctx.tipo)) return null; const G = '(?:' + GG.join('|') + ')(?:\\s+\\d{1,2})?', m = new RegExp('(?:\\bcome\\s+(?:il\\s+|di\\s+)?|\\b(?:uguale|identic[oa])\\s+a(?:l)?\\s+|\\b(?:riprend\\w*|copia\\w*|rifa\\w*)\\s+(?:la\\s+)?(?:routine|giornata|checklist)\\s+di\\s+|\\b(?:la\\s+)?stess[ao]\\s+(?:cosa|modifica|routine|giornata|programma)\\s+(?:di|del|che\\s+(?:c\'è|ho\\s+fatto|hai\\s+fatto))\\s+)(' + G + ')(?![a-zà-ú])', 'i').exec(t);
  if (!m) return /(?<![a-zà-ú])(?:riprend\w*|copia|rifa\w*)\s+(?:la\s+)?(?:routine|giornata|checklist)(?![a-zà-ú])/i.test(t) ? [ko('Quale giorno copio, e da che ora?')] : null;
  const r = t.replace(m[0], ' '), q = giornoIn(r), da = giornoIn(m[1]), o = oreIn(r) || (x => x && { da: minu(x[1], x[2], x[3], true) })(new RegExp('\\bdall[ea]\\s+' + ORA, 'i').exec(r)), k = q ? q.k : ctx.k; if (!k || k < oggiK() || !da || da.k === k) return null;
  const pc = o ? null : primoCambio(da.k); if (!o && pc != null) return [{ txt: maiu(lungo(k)) + ' dalle ' + oraDa(pc) + ' come ' + lungo(da.k), inc: true, fai: () => comeGiorno(k, da.k, pc) }];
  if (!o) return [ko(maiu(lungo(k)) + ' come ' + lungo(da.k).split(' ')[0] + ': da che ora?')]; return [{ txt: maiu(lungo(k)) + ' dalle ' + oraDa(o.da) + ' come ' + lungo(da.k).split(' ')[0], inc: true, fai: () => comeGiorno(k, da.k, o.da) }];
}
/* «togli Pavia martedì»: una cosa aggiunta a mano o un appuntamento scritto qui, anche dicendo solo una parte del nome */
function togliMio(ctx, t) {
  const m = /^\s*(?:togli|cancella|elimina|rimuovi)(?:mi)?\s+(.+)$/is.exec(t); if (!m || /\n/.test(t.trim())) return null; const g = giornoIn(m[1]), via = /^(?:il|la|lo|di|del|della|e|da|a|al|per|un|una|punto|impegno|appuntamento|che|ho|aggiunto|aggiunta|\d+)$/;
  const w = norma(g ? m[1].replace(g.m, ' ') : m[1]).split(' ').filter(x => x && !via.test(x)); if (!w.length) return null; const o = oggiK(), v = [], si = n => { const q = norma(n).split(' '); return w.every(x => q.includes(x)); };
  for (const k in PV.date) if (k >= o && (!g || g.k === k)) for (const x of PV.date[k].agg || []) if (si(x.t)) v.push({ k: k, n: x.t, fai: () => togliPunto(k, x.id, 'g') });
  for (const e of PV.eventi) if (e.k >= o && (!g || g.k === e.k) && si(e.title)) v.push({ k: e.k, n: e.title, fai: () => { PV.eventi = PV.eventi.filter(y => y.id !== e.id); caricaEventi(); } });
  if (!v.length || new Set(v.map(x => norma(x.n))).size > 1) return null; return v.map(x => ({ txt: 'Tolgo ' + x.n + ', ' + quandoP(x.k), fai: x.fai }));
}
function incastro(ctx, t, largo) {
  if (['rapporto', 'storia', 'storie', 'dieta', 'workout'].includes(ctx.tipo) || ctx.solo || ctx.base || t.length > 400 || (largo && ['programma', 'piano', 'punto'].includes(ctx.tipo))) return null; const out = [];
  const D = '(?:oggi|domani|dopodomani|(?:' + GG.join('|') + ')(?:\\s+\\d{1,2}(?:\\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))?)?)(?![a-zà-ú])';
  for (const f of t.split(/\n+|[.;]\s+|[.;]$/).map(x => x.trim()).filter(Boolean)) {
    const o = oreIn(f); if (!o || !o.a || o.a <= o.da) return null; let r = f.replace(o.m, ' '), v = 'g', kk = [], m; if (oreIn(r) || DOPO_.test(r)) return null;
    const g = x => { const y = giornoIn(x); return y && (y.k || y); };
    if ((m = new RegExp('\\bd(?:a|al)\\s+(' + D + ')\\s+(?:a|al|fino\\s+a)\\s+(' + D + ')', 'i').exec(r))) { const a = g(m[1]); let z = g(m[2]); if (!a || !z) return null; if (z < a) z = kPiu(z, 7); for (let k = a; k <= z && kk.length < 15; k = kPiu(k, 1)) kk.push(k); r = r.replace(m[0], ' '); }
    else if ((m = /\b(?:tutti\s+i\s+giorni|ogni\s+giorno)\b/i.exec(r))) { v = 't'; r = r.replace(m[0], ' '); }
    else { if ((m = new RegExp('\\bogni\\s+(?=' + D + ')', 'i').exec(r))) { v = 'o'; r = r.replace(m[0], ' '); } r = r.replace(new RegExp('(?<![a-zà-ú])(?:(?:il|di|e|,)\\s*)*' + D, 'gi'), x => { const k = g(x); if (k) kk.push(k); return ' '; }); }
    if (v === 't' && baseNo) { v = 'g'; kk = [ctx.lista ? 1 : 0, 1, 2, 3, 4, 5, 6].map((n, i) => kPiu(oggiK(), ctx.lista ? i + 1 : i)); }
    if (v === 'o' && baseNo) { v = 'g'; kk = kk.flatMap(k => [0, 7, 14, 21].map(n => kPiu(k, n))); }
    if (PERSEMPRE.test(r) || /\bsettiman/i.test(r)) return null; if (!kk.length) kk = [ctx.k && ctx.k >= oggiK() ? ctx.k : oggiK()];
    r = r.replace(/\s+/g, ' ').replace(/^[\s,:]+|[\s,:]+$/g, ''); const via = ASSENTE.exec(r); if (!via && (!largo || !r || ORDINE.test(r) || /\b(?:ho|abbiamo|sono|siamo|è)\s+\S+(?:at|ut|it|tt|st)[oaie](?![a-zà-ú])/i.test(r) || /\?$/.test(r) || /\btask\b/i.test(r))) return null; if (kk.some(k => k < oggiK() || !puoEd(k))) return null;
    const nome = maiu(taglio_(via ? r.replace(via[0], x => (/^\W*(?:\S+\s+)*?non\b/i.test(x) ? 'via' : (/(via|fuori|assente|impegnat[oa]|occupat[oa]|in\s+viaggio)$/i.exec(x) || ['via'])[0])) : r.replace(/^(?:(?:e|poi|io)\s+)*(?:(?:ho|avr[òo]|c'è|ci\s+sar[àa]|devo|vado\s+(?:a|al|dal|dalla))\s+)?(?:(?:il|lo|la|l'|un|una|uno)\s*(?=[a-zà-ú]))?/i, ''))); if (!nome) return null;
    for (const k of v === 't' ? kk.slice(0, 1) : kk) out.push({ txt: nome + ' ' + oreP(o.da, o.a) + ', ' + (v === 't' ? 'tutti i giorni' : v === 'o' ? 'ogni ' + lungo(k).split(' ')[0] : quandoP(k)), fai: () => { if (routineFor(k).some(x => x.t === nome && x.da === o.da && x.a === o.a)) return; if (v === 'g') return incastra(k, nome, o.da, o.a); nuovoPunto(k, nome, o.da, o.a, v); settimanaCambiata(); prCache = {}; }, inc: true });
  }
  return out.length ? out : null;
}
const taglio_ = x => x.replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '').slice(0, 60), DOPO_ = /\b(?:togli|cancella|elimina|rimuovi|sposta|salta|al\s+posto|invece|anticipa|posticipa|accorcia|allunga)\b/i;
const RACC = /^\W*(?:\S+\s+){0,3}?(?:storia|racconto|resoconto|rapporto|esito|diario)(?![a-zà-ú])/i;   /* un racconto o un resoconto resta com'e' scritto */
/* «domani come workout fai Fascia 1», «cambia il secondo workout di oggi con Cali 2»: solo quel giorno, la settimana dei workout resta */
function workoutGiorno(ctx, t) {
  if (!/\b(?:workout|allenamento)\b/i.test(t) || !/\b(?:oggi|stasera|domani|dopodomani)\b/i.test(t) || !/\b(?:come|fai|faccio|fare|metti\w*|cambia\w*|sostituisci|al\s+posto|invece)\b/i.test(t) || /\b(?:crea|elimina|rinomina|aggiungi|sempre|ogni)\b/i.test(t)) return null;
  const g = giornoIn(t), k = g ? g.k : oggiK(), n = nomiSch(tstore.wk.schede), c = norma(t), resto = t.replace(g ? g.m : /$^/, ' ').replace(/\b(?:cambia|sostituisci|metti|fai|faccio|fare|come|con|il|di|del|primo|secondo|workout|allenamento|al\s+posto|invece|oggi)\b/gi, ' ').replace(/\s+/g, ' ').trim(), pz = norma(resto).split(' ').filter(Boolean), nome = n.filter(x => c.includes(norma(x))).sort((a, b) => b.length - a.length)[0] || (pz.length && n.filter(x => { const w = norma(x).split(' '); return pz.every(q => w.includes(q)); }).sort((a, b) => a.length - b.length)[0]) || migliore(n, x => x, resto); if (!nome) return null;
  const l = routineFor(k).filter(allena), s = /\bsecond[oa]\b/i.test(t) ? 1 : 0; if (!l.some(x => (x.slot ? 1 : 0) === s)) return null;
  return [{ txt: 'Workout ' + (s + 1) + ' di ' + quandoP(k) + ': ' + nome, fai: () => mettiMed(k, s, nome) }];
}
function regole_(ctx, t) {
  const tutta = t; { const w = !ctx.solo && !ctx.base && workoutGiorno(ctx, t); if (w) return w; }
  const p = ctx.k && ctx.id ? puntoDi(ctx.k, ctx.id) : null, T = ctx.tipo, fine = az => { if (az.esi) az = [azEsito(az.esi.ctx, az.esi.t)]; return conFrase(az.length ? az : [ko('Non ho capito')], tutta); };
  if (eParere(ctx, t)) return fine(azParere(t, ctx)); if (T === 'piano' && ctx.solo) return fine(azPianoCl(inFila(t), ctx));
  if (eRacconto(ctx, t)) return azStoria(ctx, t); if (T === 'rapporto') return azRapporto(t, ctx);
  const cen = T === 'storia' ? { tipo: T, id: ctx.id } : Object.assign({ tipo: 'centrale' }, ctx.k && T !== 'punto' ? { k: ctx.k } : {}, T === 'domani' ? { k: kPiu(oggiK(), 1) } : {}, ctx.base ? { base: true } : {}, ctx.ed ? { ed: true } : {});
  /* i giorni si separano; l'allenamento e il programma di un cliente leggono la frase com'e' */
  const aPezzi = () => (RACC.test(t) || eResoconto(t) ? t : pezziGiorno(inFila(aGiorni(comeParla(senzaTesta(t))))));
  const centro = () => capisci(T === 'piano' || T === 'workout' ? aPezzi() : t, T === 'punto' ? ctx : cen), pasto = /^(?:a|per)\s+(?:colazione|pranzo|cena|merenda|spuntino)\b/i.test(t) && ['programma', 'task', 'piano', 'domani'].includes(T);
  const mio = T === 'piano' ? () => azPianoCl(t, ctx) : T === 'programma' ? () => elencoTask(t, ctx.k, ctx.id) : T === 'domani' ? () => elencoTask(t, kPiu(oggiK(), 1)) : T === 'task' ? () => inTask(t) : T === 'dieta' ? () => azDieta(t)
    : T === 'workout' ? () => capisci(t, { tipo: 'workout', solo: true }) : T === 'punto' && p && lavoro(p) && !/^\s*(?:alle|dalle|fino|finisc|chiamala|non|oggi non|domani non)/i.test(t) ? () => elencoTask(t, ctx.k, ctx.id) : null;
  let piu = false; if (T !== 'piano' && T !== 'workout' && !eResoconto(t)) { t = aPezzi(); piu = t.includes('\n') && t.split('\n').filter(x => giornoIn(x)).length > 1; }
  const f = pasto ? null : fraseIntera(t); if (f && !(mio && tuttiKo(f) && !f.esi)) return fine(f);
  if (eResoconto(t) && T !== 'programma' && T !== 'piano') return fine(T === 'punto' && p && conRap(p) && ctx.k <= oggiK() ? azRapporto(t, ctx) : azRacconto(t, ctx, centro));
  /* prima il posto, se la frase non parla chiaramente d'altro */
  const altrove = !mio || piu || (T !== 'workout' && FORTE.test(t)) || (T === 'dieta' && FORTE.test(t) && !!oreIn(t)) || spezza(t).some(x => { const c = x.replace(VERBO, ''); return azApp(x, cen) || (T !== 'workout' && (azWorkout(c, cen) || azPiano(x, cen))); }) || (T !== 'workout' && T !== 'dieta' && T !== 'piano' && new RegExp('^' + PUNTOORA, 'i').test(t.trim())) || (T !== 'workout' && T !== 'piano' && t.search(ALTRO) >= 0 && spezza(t).some(x => new RegExp('^(?:' + PUNTOORA + '|' + NIENTE + ')', 'i').test(x))) || ((T === 'domani' || (T === 'task' && !!giornoIn(t))) && !!oreIn(t) && /\b(?:incontro|appuntamento|chiamata|call|riunione|visita)\b/i.test(t) && !/\btask\b/i.test(t));
  if (T === 'piano') t = inFila(t);
  const giri = !mio ? [centro] : altrove && !(T === 'dieta' && !oreIn(t) && !tuttiKo(azDieta(t))) ? [centro, mio] : [mio, centro], esiti = []; for (const g of giri) { const az = g(); if (!tuttiKo(az)) return fine(az); esiti.push(az); }
  return fine(esiti[T === 'workout' && !/\d+\s*x\s*\d+|\bserie\b|\brecupero\b|\bscheda\b|\beserciz|\bworkout\b/i.test(t) ? giri.indexOf(centro) : 0]);
}
/* com'e' andato un appuntamento, detto a parole: fatto o saltato, e quanto e' durato */
const azEsito = (c, t) => ({ txt: 'Esito di ' + c.nome + ': ' + (t || 'fatto'), fai: () => {
  const e = childrenOf(c.k).flat().find(y => y.evId === c.ev), no = SALTATO.test(t); ricontaEv(c.k, c.ev, () => { PV.evst[c.ev] = no ? { s: 'no' } : { s: 'ok', min: durataDetta(t) || (e ? durataEv(e) : 0) || 30 }; }); if (t) PV.esiti[c.ev] = [PV.esiti[c.ev], maiu(t)].filter(Boolean).join(' ');
} });

/* ---- si applica subito: poche cose si illuminano, tante si vedono nel riepilogo. Tutto si annulla ---- */
const nuovoGiro = (c, t) => ({ f: foto(), cl: JSON.stringify(CLIENTI), c: c, t: t, dubbi: [], az: [] });
function salvaTutto(wk) { scopri(); prCache = {}; settimanaCambiata(); if (wk) { tstore.wk = WK.valida(tstore.wk); wkRicarica(); } inPool(); if (modL) segnaPer(); salvaT(); salvaArch(); salvaPV(); tutto(); }
const pronta = a => !a.ko && !(a.scelte && a.sel == null);
/* una task col giorno ma senza la sessione si mette subito, senza chiedere (Simone, 27 dicembre 2026). Se nella frase una sessione e'
   detta, anche una volta sola o al plurale, vale per tutte; con piu' sessioni, quella detta prima della task. Se no la prima di quel
   giorno ancora vuota, o quella con meno task; oggi solo fra quelle non finite */
const SENZA_S = a => a.sel == null && a.scelte && a.kk && /, in quale punto\?$/.test(a.txt || '') && !/non c'è una sessione, in quale punto\?$/.test(a.txt);
/* scritta col + di una sessione: tutto il dettato resta li', con le sue parole, senza Claude e senza eccezioni (Simone, 27 dicembre
   2026: «se premo + in una sezione deve mettere tutto il dettato lì») */
function restaQui(ctx) { const p = ctx && ctx.tipo === 'programma' && puntoDi(ctx.k, ctx.id); return p && lavoro(p) ? { k: ctx.k, id: ctx.id } : null; }
function azQui(R, t) {
  return t.replace(/,\s*(?=(?:con |di )?(?:importanza|priorit[aà])\s+[abc](?![a-zà-ú]))/gi, ' ').split(/\n+|;\s*|,\s+|[.!]\s+(?=[A-ZÀ-Ú])|\s+e poi\s+/).map(x => x.trim().replace(/[.,;]+$/, '').trim()).filter(Boolean).map(x => {
    let rank = 'A', o = oreIn(x); x = x.replace(/[\s,]*(?:con |di )?(?:importanza|priorit[aà])\s+([abc])(?![a-zà-ú])/i, (_, q) => { rank = q.toUpperCase(); return ''; }).trim(); if (!x) return null;
    const l = routineFor(R.k), i = l.findIndex(y => y.id === R.id), dentro = o && o.da >= l[i].da && o.da < fineTappa(l, i), nome = maiu((dentro ? x.replace(o.m, ' ') : x).replace(/\s+/g, ' ').trim() || x).slice(0, 200);
    return { txt: 'Task: ' + nome + ' → ' + nomeP(R.k, R.id), fai: () => { const p = puntoDi(R.k, R.id), id = newId(); if (giaC(nome, R.k, p)) return; if (dentro) PV.orari[id] = o.a > o.da ? { da: o.da, a: o.a } : { da: o.da }; tstore.tasks.push({ id: id, nome: nome, desc: '', rank: rank, cliente: null, giorno: R.k, gws: [p.gws], creata: new Date().toISOString() }); riapriSessione({ giorno: R.k, gws: [p.gws] }); } };
  }).filter(Boolean);
}
/* un'ora che cade fuori da quella sessione resta scritta nel nome */
function oraNome(nome, k, id, da, a) { const l = routineFor(k), i = l.findIndex(x => x.id === id); return i >= 0 && da != null && (da < l[i].da || da >= fineTappa(l, i)) ? nome + (a > da ? ' ' + oreP(da, a) : ' alle ' + oraB(da)) : ''; }
function mettiSubito(a, t) {
  const k = a.kk, l = routineFor(k), q = norma(t), si = a.scelte.map(x => x[1]), dette = []; if (!si.length) return;
  for (const [n, id] of a.scelte) { let i = q.indexOf(norma(n)); if (i < 0) { const p = puntiIn(t, k).find(x => x.id === id); if (p) i = norma(t.slice(0, p.i)).length; } if (i >= 0) dette.push([i, id]); }
  const nome = norma((/^(?:.*?: )(.+?)(?: · importanza [ABC])? → /.exec(a.txt) || [])[1] || ''), gia_ = nome && tstore.tasks.find(x => !x.evento && x.giorno === k && norma(x.nome) === nome && a.scelte.some(y => y[1] === puntoTask(x)));
  if (dette.length) {
    dette.sort((x, y) => x[0] - y[0]); const i = nome ? q.indexOf(nome) : -1; a.sel = (dette.filter(x => i < 0 || x[0] <= i).pop() || dette[0])[1];
  } else if (gia_) a.sel = puntoTask(gia_);      /* quel giorno c'e' gia': non se ne fa un'altra */
  else {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes(), vere = si.filter(id => { const y = l.find(x => x.id === id); return y && !y.imp; }), v = (vere.length ? vere : si).map(id => { const i = l.findIndex(x => x.id === id); return { id: id, fine: i < 0 ? 0 : fineTappa(l, i), n: i < 0 ? 99 : tstore.tasks.filter(x => !x.evento && x.giorno === k && gwsDi(x.gws).includes(l[i].gws)).length }; }), vive = k === oggiK() ? v.filter(x => x.fine > m) : v;
    a.sel = (vive.length ? vive : v.slice(-1)).reduce((x, y) => (y.n < x.n ? y : x)).id;
  }
  a.txt = a.txt.replace(/, in quale punto\?$/, ', ' + nomeP(k, a.sel));
}
/* Claude a volte chiede invece di fare: quello che ha detto e' una task, con le sue parole, nel giorno detto prima */
/* parla della giornata, non di una cosa da fare: se non si capisce si chiede, non diventa una task (Simone, 27 dicembre 2026) */
const DI_ROUT = /(?<![a-zà-ú])(?:routine|session[ei]|g\s*-?\s*work|golden|checklist|punto|giornata|orari[oa]?|cena|pranzo|workout|allenament[oi]|wing\s*chun|come\s+(?:luned|marted|mercoled|gioved|venerd|sabato|domenica)|modific\w*|riprend\w*|(?:dalle|alle)\s+\d)(?![a-zà-ú])/i;
function altraTask(a, t, lista) {
  if (!a.ko || !a.frase || DI_ROUT.test(a.frase)) return a;
  /* scritta in La settimana: se non e' un cambio della checklist e' una task, con le sue parole */
  if (lista && /^Non ho capito/.test(a.txt) && !DOPO_.test(a.frase) && !/\?$/.test(a.frase.trim())) a = Object.assign({}, a, { risposte: ['x'], txt: 'altra' });
  /* le altre domande di Claude restano domande, tranne «e' la stessa?» e «in quale sessione?», che non servono */
  if (!a.risposte || !a.risposte.length || !/^altra$|(?<![a-zà-ú])(?:stess[oaie]|un altr[oa]|oltre|doppi[oae]|in\s+(?:quale|che)\s+(?:sessione|punto))(?![a-zà-ú])/i.test(a.txt) || (!lista && !/\S+\s+\S+/.test(a.frase.trim())) || /\?$|(?<![a-zà-ú])(?:togli|sposta|cancella)/i.test(a.frase)) return a;
  const i = t.toLowerCase().indexOf(a.frase.toLowerCase()), prima = i < 0 ? t : t.slice(0, i + a.frase.length); let k = lista && settAperto || null; for (const x of prima.split(/[\n.;,]|\s+e\s+/)) { const g = giornoIn(x); if (g) k = g.k; } if (k && !canSchedule(k)) k = null;
  const g = giornoIn(a.frase); return azTask(pul(g ? a.frase.replace(g.m, ' ') : a.frase), k, null, null);
}
function applica(v, crea, giro) {
  if (v.par) { const _c = crea; crea = () => { const az = _c(); az.push(...conFrase(azParere(v.par, v.c), v.par)); return az; }; }   /* il parere va insieme al resto: un avviso solo, un Annulla solo */
  if (v.scritto != null) mettiRap(v.c.k, v.c.id, v.era);
  const g = giro || nuovoGiro(v.c, [v.t, v.par].filter(Boolean).join('\n')), qui = foto(); let az; if (v.scritto != null) g.scrittoLi = v.scritto;
  const soloL = !!(v.c && v.c.lista); soloSett = soloL; baseNo = !(v.c && v.c.base);      /* solo dalla pagina dell'editor */ try { doppie = []; subito = true; try { az = crea(); } finally { soloSett = baseNo = subito = false; }
    /* un «no» non chiaro: prima la lista, e si spunta solo dopo «È giusto» */
    if (az.attesa && giro) az = [Object.assign(ko('Non è chiaro cosa non hai fatto'), { frase: v.t })];
    if (az.attesa) { if (v.scritto != null) { mettiRap(v.c.k, v.c.id, v.scritto); salvaPV(); } Object.assign(g, { attesa: v, rap: { crea: crea, az: az } }); mostraGiro(g); return true; }
    const vive = az.filter(a => !a.muta); if (!giro && vive.length === 1 && vive[0].scelte) vive[0].torna = v.t;      /* da sola: torna la frase com'era */
    if (v.scritto != null) az.push({ muta: true, fai: () => mettiRap(v.c.k, v.c.id, v.scritto) }); for (let i = 0; i < az.length; i++) { const a = az[i] = altraTask(az[i], v.t || '', soloL); if (SENZA_S(a)) mettiSubito(a, v.t || ''); if (pronta(a)) { a.fai(); prCache = {}; g.az.push(a); } } if (az.some(pronta)) salvaTutto(az.some(a => a.wk && pronta(a))); }
  catch (e) { console.error(e); rimetti(qui); if (!giro) ritorna(v, 'Qualcosa non ha funzionato: non ho cambiato niente. Il testo è qui.', true); return false; }
  g.doppie = (g.doppie || []).concat(doppie); g.dubbi.push(...az.filter(a => !pronta(a))); g.rap = !giro && az.rap ? { crea: crea, az: az } : null; if (az.dopo) az.dopo(); if (!giro) mostraGiro(g); return true;
}
/* le cose da chiarire che hanno aspettato mentre scrivevi: tornano da sole appena il campo e' vuoto. Quello che era gia' fatto non c'entra
   piu', se no «Annulla tutto» toglierebbe anche quello che hai fatto dopo */
function riportaFrasi() {
  if (!cm.sospesi.length || cm.va || cm.coda.length || cmQ.q.value.trim() || occupato() || document.querySelector('dialog[open]')) return;
  const g = cm.sospesi.shift(), n = g.attesa ? g : Object.assign(nuovoGiro(g.c, g.t), { dubbi: g.dubbi }); if (cm.detto === 'vedi') dire(''); apriGiro(n);
}
function mostraGiro(g) {
  if (g.attesa) { if (!cmQ.q.value.trim() && !document.querySelector('dialog[open]')) return apriGiro(g); cm.sospesi.push(g); return dire('Resoconto da confermare', { tipo: 'vedi', nome: 'Vedi', fa: () => { cm.sospesi = cm.sospesi.filter(x => x !== g); dire(''); apriGiro(g); } }); }
  const r = differenze(g), n = r.filter(x => x.tipo !== 'rap').length; if (g.scrittoLi != null && !n) return; if (!r.length && !g.dubbi.length) return avvisa(g.doppie && g.doppie.length ? g.doppie.join(' · ') : 'Era già così');
  if (!g.dubbi.length && (n <= 3 || g.c.lista || (r.length <= 12 && r.every(x => x.tipo === 'task' && x.segno === '+')) || (g.az.length && g.az.every(a => a.inc)) || (g.c.rev && r.every(x => x.tipo === 'parere')) || (g.rap && contoRap(g.rap.az).preso))) return avvisoGiro(g, r);
  /* se intanto stai scrivendo o hai una finestra aperta, aspetta te */
  if (cmQ.q.value.trim() || document.querySelector('dialog[open]')) { if (g.dubbi.length) cm.sospesi.push(g); return dire(contaCose(r.length, g), { tipo: 'vedi', nome: 'Vedi', fa: () => { cm.sospesi = cm.sospesi.filter(x => x !== g); dire(''); apriGiro(g); } }); }
  apriGiro(g);
}
const contaCose = (n, g) => (n === 1 ? '1 cambio' : n + ' cambi') + (g.dubbi.length ? ', ' + (g.dubbi.length === 1 ? '1 cosa da chiarire' : g.dubbi.length + ' cose da chiarire') : '');
function avvisoGiro(g, r) {
  mostraUndo([riassunto(g, r)].concat(g.doppie || []).join(' · '), () => annullaGiro(g)); const u = $('undo'), t = u.querySelector('.undot'); u.querySelector('.undob').textContent = 'Annulla'; t.classList.add('tocca'); t.onclick = () => { nascondiUndo(); apriGiro(g); };
  accendi(r);
}
{ const _mu = mostraUndo; mostraUndo = (t, f) => { _mu(t, f); clearTimeout(undoTimer); undoTimer = setTimeout(nascondiUndo, f ? ANNULLA : AVVISO); const x = $('undo').querySelector('.undot'); x.onclick = null; x.classList.remove('tocca'); }; }
function annullaGiro(g) { rimetti(g.f); if (g.scrittoLi != null) { mettiRap(g.c.k, g.c.id, g.scrittoLi); salvaPV(); return tutto(); } if (!cmQ.q.value.trim()) ritorna(g, 'Annullato. Il testo è qui.'); }
/* le righe cambiate si illuminano nella giornata aperta */
function accendi(r) {
  let primo = null; for (const x of r) for (const k of [x.k].concat(x.giorni || [])) {
    const l = document.querySelector('#list li[data-tappa="' + x.p + '"]'), n = x.tipo === 'base' ? l && l.querySelector('.pr') : x.k == null ? document.querySelector('#drawer .trow[data-task="' + x.id + '"]') : k === viewKey && l ? [...l.querySelectorAll('[data-cosa]')].find(y => y.dataset.cosa === (x.tipo === 'riga' || x.riga ? x.riga || x.nome : x.id)) || l.querySelector('.pr') : null;
    if (n) { n.classList.add('nuova-luce'); primo = primo || n; setTimeout(() => n.classList.remove('nuova-luce'), 2600); }
  }
  if (primo && primo.closest('#list') && !stb) { const b = primo.getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight - 150) primo.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

/* ---- cosa e' cambiato: si confronta com'era con com'e'. Cosi' il riepilogo dice quello che l'app ha fatto davvero,
   e ogni riga si toglie da sola ---- */
const uguali = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b), chiaviDi = (...o) => [...new Set(o.flatMap(x => Object.keys(x || {})))], copiaDi = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
function conStato(v, fn) {
  const o = [tstore, checks, PV, archivio, mancate]; tstore = v.t; checks = v.c; PV = v.p; archivio = v.a; mancate = v.m; prCache = {}; settimanaCambiata();
  try { return fn(); } finally { [tstore, checks, PV, archivio, mancate] = o; prCache = {}; settimanaCambiata(); }
}
const luogo = (k, id) => (k ? (id ? nomeP(k, id) + (k === oggiK() ? '' : ', ' + (k === kPiu(oggiK(), 1) ? 'domani' : corto(k))) : quandoP(k)) : 'pool');
const puntoTask = x => { const t = x.giorno && routineFor(x.giorno).find(y => gwsDi(x.gws).includes(y.gws)); return t ? t.id : null; };
const mettiO = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = copiaDi(v); };
function differenze(g) {
  const v = JSON.parse(g.f), out = []; v.p = normaPV(v.p); const di = o => { out.push(o); return o; }, aMano = chi => mano.has(chi) && mano.get(chi).n > (v.n || 0);   /* scritto a mano dopo: non e' di questo giro */
  const T0 = new Map(v.t.tasks.filter(x => !x.evento).map(x => [x.id, x])), T1 = new Map(tstore.tasks.filter(x => !x.evento).map(x => [x.id, x])), viste = new Set(), cl0 = JSON.parse(g.cl);
  const ver = chiaviDi(v.p.giovedi, PV.giovedi).filter(k => !!v.p.giovedi[k] !== !!PV.giovedi[k]), viaCl = cl0.filter(c => !CLIENTI.some(x => x.id === c.id));
  const era = conStato(v, () => new Map([...T0.values()].map(x => [x.id, { luogo: x.giorno ? luogo(x.giorno, puntoTask(x)) : 'pool', p: puntoTask(x), g: x.giorno ? gwsDi(x.gws).filter(q => routineFor(x.giorno).some(t => t.gws === q)) : [] }])));      /* g: senza le sessioni che un impegno copriva gia' */
  const spunteDi = x => (x.giorno ? gwsDi(x.gws).map(q => chiaveTask(x, q)).filter(q => (v.c[x.giorno] || {})[q]) : []);
  const torna = x => { const y = findTask(x.id); if (y) { togliV_(y); tstore.tasks = tstore.tasks.map(z => (z.id === x.id ? copiaDi(x) : z)); } else tstore.tasks.push(copiaDi(x)); mettiO(PV.orari, x.id, v.p.orari[x.id]); mettiO(PV.ordine, x.id, v.p.ordine[x.id]); if (PV.speciali.report) mettiO(PV.speciali.report, x.id, (v.p.speciali.report || {})[x.id]); for (const q of spunteDi(x)) setCheck(x.giorno, q, true); const pt = x.giorno && era.get(x.id).p, z = pt && (PV.tolte[x.giorno] || {})[pt], n0 = pt ? ((v.p.tolte[x.giorno] || {})[pt] || []).length : 0;
    if (z && z.length > n0 && z.lastIndexOf(x.nome) >= n0) { z.splice(z.lastIndexOf(x.nome), 1); if (!z.length) delete PV.tolte[x.giorno][pt]; if (!Object.keys(PV.tolte[x.giorno]).length) delete PV.tolte[x.giorno]; } };
  /* le cose da fare di un cliente nate insieme alla loro task sono una riga sola, quella della task */
  const nuoveCose = new Map(), pulPiano = id => { const l = PV.piani[id], u = l && l[l.length - 1]; if (u && l.length > (v.p.piani[id] || []).length && !u.ob && !u.cose.length && !u.vis && !u.visT && !u.prob) { l.pop(); if (!v.p.piani[id]) delete PV.piani[id]; } };
  for (const id in PV.piani) for (const p of PV.piani[id]) for (const y of p.cose) if (y.task && T1.has(y.task) && !T0.has(y.task) && !(v.p.piani[id] || []).some(q => q.cose.some(z => z.id === y.id))) nuoveCose.set(y.task, () => { for (const q of PV.piani[id] || []) q.cose = q.cose.filter(z => z.id !== y.id); pulPiano(id); });
  /* task */
  for (const x of T1.values()) {
    const y = T0.get(x.id), o = PV.orari[x.id], base = { tipo: 'task', id: x.id, k: x.giorno || null, p: puntoTask(x), nome: x.nome, rank: x.rank, ora: x.giorno && o ? oraT(o) : '', cli: clienteCorto(x.cliente), on: fattaMenu(x) || (!!x.giorno && gwsDi(x.gws).some(q => dayChecks(x.giorno)[chiaveTask(x, q)])) }, pg = nuoveCose.get(x.id);
    if (!y) { viste.add(x.id); di(Object.assign(base, { segno: '+', nota: [pg && 'programma', (PV.speciali.report || {})[x.id] && 'Weekly report'].filter(Boolean).join(' · '), via: () => { if (pg) pg(); const z = findTask(x.id); if (!z) return; togliV_(z); tstore.tasks = tstore.tasks.filter(q => q !== z); delete PV.orari[x.id]; delete PV.ordine[x.id]; } })); continue; }
    const wr0 = !!(v.p.speciali.report || {})[x.id], wr1 = !!(PV.speciali.report || {})[x.id];
    const mossa = (x.giorno || '') !== (y.giorno || '') || (!uguali(gwsDi(x.gws), gwsDi(y.gws)) && !uguali(gwsDi(x.gws), era.get(y.id).g) && !ver.includes(x.giorno)), cl = (x.cliente || '') !== (y.cliente || '') && !viaCl.some(c => c.id === y.cliente);
    const c = [x.nome !== y.nome && 'era «' + y.nome + '»', x.rank !== y.rank && 'era ' + y.rank, cl && (y.cliente ? 'era di ' + (cl0.find(q => q.id === y.cliente) || { nome: '' }).nome : ''), (x.desc || '') !== (y.desc || '') && 'descrizione cambiata', mossa && (y.giorno ? 'era in ' + era.get(y.id).luogo : 'dalla pool'), !uguali(o, v.p.orari[x.id]) && v.p.orari[x.id] && !mossa && 'era alle ' + oraT(v.p.orari[x.id]), !x.giorno && !y.giorno && !!x.fatta !== !!y.fatta && (x.fatta ? 'fatta' : 'da rifare'), wr0 !== wr1 && (wr1 ? 'nel Weekly report' : 'tolta dal Weekly report')].filter(q => typeof q === 'string');
    if (!c.length && uguali(o, v.p.orari[x.id]) && !cl) continue; viste.add(x.id); di(Object.assign(base, { segno: '~', mossa: mossa, meno: mossa && x.giorno === y.giorno && gwsDi(x.gws).every(q => gwsDi(y.gws).includes(q)), nota: c.filter(Boolean).join(' · '), via: () => torna(y) }));
  }
  for (const y of T0.values()) if (!T1.has(y.id)) {
    viste.add(y.id); const fatta = Object.keys(archivio).find(k => archivio[k].some(q => q.nome === y.nome) && !(v.a[k] || []).some(q => q.nome === y.nome));
    di({ tipo: 'task', segno: fatta ? 'ok' : '-', resta: !!v.p.serie[y.id] && [...T1.values()].some(q => v.p.serie[q.id] === v.p.serie[y.id]), id: y.id, k: fatta || y.giorno || null, p: fatta ? null : era.get(y.id).p, nome: y.nome, rank: y.rank, via: () => { if (fatta) { mettiO(archivio, fatta, v.a[fatta]); mettiO(mancate, fatta, v.m[fatta]); } torna(y); } });
  }
  /* i punti della giornata, con la versione di adesso: un cambio di versione e' una riga sola */
  for (const k of ver) { const si = !!PV.giovedi[k]; di({ tipo: 'ver', segno: '~', k: k, nome: si ? PV.ver[wdDi(k)].nome : 'Senza ' + PV.ver[wdDi(k)].nome, via: () => { giovediWC(k, !si); mettiO(PV.giovedi, k, v.p.giovedi[k]); for (const y of T0.values()) { const z = findTask(y.id); if (z && y.giorno === k && z.giorno === k) z.gws = copiaDi(y.gws); } } }); }
  const gg = chiaviDi(v.p.date, PV.date).filter(k => !uguali(v.p.date[k], PV.date[k])), leggi = k => routineFor(k).map((t, i, l) => ({ id: t.id, nome: nomeTappa(t), ora: orario(l, i), o: [t.da, t.a == null ? null : t.a, !!t.linea], righe: righeP(k, t.id), nota: t.nota || '' })), g0 = v.p.giovedi;
  v.p.giovedi = copiaDi(PV.giovedi); const P0 = conStato(v, () => new Map(gg.map(k => [k, leggi(k)]))); v.p.giovedi = g0;
  const pulisci = k => { const d = PV.date[k]; if (!d) return; for (const i of Object.keys(d.cam || {})) if (!Object.keys(d.cam[i]).length) delete d.cam[i]; for (const n of ['cam', 'via', 'agg']) if (d[n] && !Object.keys(d[n]).length && !(v.p.date[k] || {})[n]) delete d[n]; if (!Object.keys(d).length && !v.p.date[k]) delete PV.date[k]; };
  /* la Routine fissa: lo stesso cambio su piu' giorni e' una riga sola */
  const basi = () => new Map(settimana().sess.map(x => ['b' + x.id, x]).concat(PV.gioWC.map(x => ['v' + x.id, x]))), B0 = new Map(JSON.parse(conStato(v, () => JSON.stringify([...basi()])))), B1 = basi(), perB = new Map(), dBase = new Set(), oraX = x => (x.linea ? oraB(x.da) : oraB(x.da) + '–' + oraB(x.a)), GB = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  for (const q of new Set([...B0.keys(), ...B1.keys()])) {
    const a = B0.get(q), b = B1.get(q); if (uguali(a, b)) continue; const x = b || a, id = idS(x), segno = !a ? '+' : !b ? '-' : '~', r0 = a && b ? righeB(a) : [], r1 = a && b ? righeB(b) : [];
    const nota = [a && b && a.t !== b.t && 'era «' + a.t + '»', r1.filter(r => !r0.includes(r)).map(r => '+ ' + r).join(', '), r0.filter(r => !r1.includes(r)).map(r => '– ' + r).join(', ')].filter(Boolean).join(' · '), ora = segno === '-' ? '' : oraX(b), prima = segno === '-' ? oraX(a) : a && oraX(a) !== ora ? oraX(a) : '', ch = [id, segno, x.t, segno === '~' && !prima ? '' : ora, prima, nota].join('|');
    if (segno === '~' && !nota && !prima && ['cat', 'pasto', 'linea', 'da', 'a', 'day'].every(n => (a[n] || '') === (b[n] || ''))) continue;
    if (!perB.has(ch)) perB.set(ch, { id: id, segno: segno, x: x, nota: nota, ora: ora, prima: prima, l: [] }); perB.get(ch).l.push([q, a, x.day]); dBase.add(id);
  }
  for (const y of perB.values()) {
    const gn = [...new Set(y.l.map(q => q[2]))].sort((a, b) => (a + 6) % 7 - (b + 6) % 7), dove = gn.length === 7 ? 'tutti i giorni' : gn.length === 1 ? 'ogni ' + GG[gn[0]].replace('[iì]', 'ì') : gn.map(q => GB[q]).join(', ');
    di({ tipo: 'base', segno: y.segno, g: 'Routine fissa', p: y.id, nome: y.x.t, prima: y.prima, ora: y.ora, dove: dove, nota: [y.nota, dove].filter(Boolean).join(' · '), via: () => {
      const w = settimanaDaScrivere(); for (const [q, a] of y.l) { const l = q[0] === 'b' ? w.sess : PV.gioWC, i = l.findIndex(z => z.id === q.slice(1)); if (!a) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) l[i] = copiaDi(a); else { const o = [...B0.keys()].filter(z => z[0] === q[0]), n = o.slice(0, o.indexOf(q)).filter(z => l.some(e => e.id === z.slice(1))).length; l.splice(n, 0, copiaDi(a)); } }
      if (!w.sess.concat(PV.gioWC).some(z => idS(z) === y.id)) mettiO(PV.dal, y.id, v.p.dal[y.id]);
      for (const k in v.p.date) for (const n of ['cam', 'agg']) { const z = v.p.date[k][n], e = n === 'cam' ? z && z[y.id] : (z || []).find(q => q.id === y.id); if (!e) continue; const d = diData(k); if (n === 'cam') (d.cam = d.cam || {})[y.id] = copiaDi(e); else if (!(d.agg || []).some(q => q.id === y.id)) (d.agg = d.agg || []).push(copiaDi(e)); }
      settimanaCambiata(); prCache = {}; if (y.segno === '-') for (const t of T0.values()) { const z = findTask(t.id); if (z && !z.giorno && t.giorno && era.get(t.id).p === y.id) torna(t); }
    } });
  }
  for (const k of gg) {
    const a = P0.get(k), b = leggi(k), d0 = v.p.date[k] || {}, rimettiP = (id, campi) => { const d = diData(k), x0 = (d0.agg || []).find(x => x.id === id), x1 = (d.agg || []).find(x => x.id === id); if (x0 && !x1) (d.agg = d.agg || []).push(copiaDi(x0)); else if (x1) for (const n of campi) mettiO(x1, n, x0 && x0[n]); else { d.cam = d.cam || {}; const c = d.cam[id] = d.cam[id] || {}; for (const n of campi) mettiO(c, n, ((d0.cam || {})[id] || {})[n]); } };
    for (const x of a) if (!dBase.has(x.id) && !b.some(y => y.id === x.id)) di({ tipo: 'punto', segno: '-', k: k, p: x.id, nome: x.nome, prima: x.ora, da: x.o[0], via: () => { const d = diData(k); if ((d0.agg || []).some(y => y.id === x.id)) rimettiP(x.id, []); else d.via = (d.via || []).filter(y => y !== x.id); prCache = {}; for (const y of T0.values()) { const z = findTask(y.id); if (z && !z.giorno && y.giorno === k && era.get(y.id).p === x.id) torna(y); } pulisci(k); } });
    for (const y of b) {
      if (dBase.has(y.id)) continue; const x = a.find(q => q.id === y.id); if (!x) { di({ tipo: 'punto', segno: '+', k: k, p: y.id, nome: y.nome, ora: y.ora, via: () => { togliPunto(k, y.id, 'g'); pulisci(k); } }); continue; }
      if (x.nome !== y.nome || !uguali(x.o, y.o)) di({ tipo: 'punto', segno: '~', k: k, p: y.id, nome: y.nome, nota: x.nome !== y.nome ? 'era «' + x.nome + '»' : '', prima: uguali(x.o, y.o) ? '' : x.ora, ora: y.ora, via: () => { const z0 = (d0.agg || []).find(q => q.id === y.id); if (z0 && impegnoUnico(k, y.id)) { cambiaUno(k, y.id, { da: z0.da, a: z0.a, linea: !!z0.linea }); prCache = {}; for (const q of T0.values()) { const z = findTask(q.id); if (z && !z.giorno && q.giorno === k && puntoDi(k, era.get(q.id).p)) torna(q); } } rimettiP(y.id, ['t', 'da', 'a', 'linea']); pulisci(k); } });
      const via = x.righe.filter(r => !y.righe.includes(r)), nu = y.righe.filter(r => !x.righe.includes(r)), sc = via.length === nu.length, scrivi = fn => { cambiaUno(k, y.id, { nota: fn(righeP(k, y.id)).join('\n') }); prCache = {}; if (uguali(righeP(k, y.id), x.righe)) rimettiP(y.id, ['nota']); pulisci(k); };
      nu.forEach((r, i) => di({ tipo: 'riga', segno: sc ? '~' : '+', k: k, p: y.id, nome: r, nota: sc ? 'era «' + via[i] + '»' : '', via: () => scrivi(l => (sc ? l.map(q => (q === r ? via[i] : q)) : l.filter(q => q !== r))) }));
      if (!sc) for (const r of via) di({ tipo: 'riga', segno: '-', k: k, p: y.id, nome: r, via: () => scrivi(l => { const q = l.slice(); q.splice(Math.min(x.righe.indexOf(r), q.length), 0, r); return q; }) });
    }
  }
  /* appuntamenti */
  const E0 = new Map(v.p.eventi.map(e => [e.id, e])), E1 = new Map(PV.eventi.map(e => [e.id, e])), oe = e => oraT({ da: minV(e.start.slice(11)), a: minV(e.end.slice(11)) }), pe = (k, id) => { const i = childrenOf(k).findIndex(l => l.some(e => e.evId === id)); return i < 0 ? null : routineFor(k)[i].id; };
  const evento = (e, fn) => () => { fn(); caricaEventi(); };
  for (const e of E1.values()) {
    const x = E0.get(e.id); if (x && uguali(x, e)) continue;
    if (!x) di({ tipo: 'ev', segno: '+', id: e.id, k: e.k, p: pe(e.k, e.id), nome: e.title, ora: oe(e), via: evento(e, () => { PV.eventi = PV.eventi.filter(q => q.id !== e.id); }) });
    else di({ tipo: 'ev', segno: '~', id: e.id, k: e.k, p: pe(e.k, e.id), nome: e.title, prima: oe(x) === oe(e) ? '' : oe(x), ora: oe(e), nota: [x.title !== e.title && 'era «' + x.title + '»', x.k !== e.k && 'era ' + lungo(x.k)].filter(Boolean).join(' · '), via: evento(e, () => { PV.eventi = PV.eventi.map(q => (q.id === e.id ? copiaDi(x) : q)); }) });
  }
  for (const e of E0.values()) if (!E1.has(e.id)) di({ tipo: 'ev', segno: '-', id: e.id, k: e.k, p: null, nome: e.title, prima: oe(e), via: evento(e, () => { PV.eventi.push(copiaDi(e)); }) });
  /* spunte, resoconti, esiti */
  for (const k of chiaviDi(v.c, checks)) for (const q of chiaviDi(v.c[k], checks[k])) {
    const on = !!(checks[k] || {})[q]; if (!!(v.c[k] || {})[q] === on || viste.has(q.split('@')[0])) continue; const l = routineFor(k), ch = childrenOf(k); let p = null, nome = '', riga = '', id = '', suo = false;
    const t = l.find(x => x.id === q); if (t && soloRap(t)) continue;      /* la chiusura di una sessione viene dalla quota: non e' un cambio detto */
    if (t) { p = t.id; nome = nomeTappa(t); suo = true; } else l.forEach((x, i) => { const r = righeN(x).find(y => chiaveNota(x.id, y) === q), e = ch[i].find(y => y.id === q); if (r) { p = x.id; nome = riga = r; } else if (e && e.task) { p = x.id; nome = e.task.nome; id = e.task.id; } });
    if (nome) di({ tipo: 'spunta', segno: on ? 'ok' : 'no', suo: suo, k: k, p: p, id: id, riga: riga, nome: nome, via: () => (suo ? setCheck(k, q, !on) : riconta(k, (c, x) => x.id === p, () => setCheck(k, q, !on))) });
  }
  for (const k of chiaviDi(v.p.rapporti, PV.rapporti)) for (const p of chiaviDi(v.p.rapporti[k], PV.rapporti[k])) if (!uguali((v.p.rapporti[k] || {})[p], (PV.rapporti[k] || {})[p]))
    di({ tipo: 'rap', segno: '+', k: k, p: p, nome: 'Resoconto', nota: (PV.rapporti[k] || {})[p] || '', via: () => { mettiO(PV.rapporti[k] = PV.rapporti[k] || {}, p, (v.p.rapporti[k] || {})[p]); if (!v.p.rapporti[k] && !Object.keys(PV.rapporti[k]).length) delete PV.rapporti[k]; } });
  for (const ev of chiaviDi(v.p.evst, PV.evst, v.p.esiti, PV.esiti)) {
    if (uguali(v.p.evst[ev], PV.evst[ev]) && uguali(v.p.esiti[ev], PV.esiti[ev])) continue; const s = PV.evst[ev]; let k = null, e = null; for (let n = 1; n > -16 && !e; n--) { k = kPiu(oggiK(), n); e = childrenOf(k).flat().find(y => y.evId === ev); } if (!e) continue;
    di({ tipo: 'esito', segno: s && s.s === 'no' ? 'no' : 'ok', id: ev, k: k, p: pe(k, ev), nome: e.title, ora: !s ? '' : s.s === 'no' ? 'saltato' : 'fatto · ' + durataP(s.min), nota: PV.esiti[ev] || '', via: () => ricontaEv(k, ev, () => { mettiO(PV.evst, ev, v.p.evst[ev]); mettiO(PV.esiti, ev, v.p.esiti[ev]); }) });
  }
  for (const k of chiaviDi(v.p.med, PV.med)) for (const i of [0, 1]) { const a = ((v.p.med || {})[k] || {})[i], b = ((PV.med || {})[k] || {})[i]; if (a !== b) { const t = routineFor(k).find(q => q.slot != null && (q.slot ? 1 : 0) === i); di({ tipo: 'med', segno: '~', k: k, p: t ? t.id : null, nome: b ? (MED[i].some(y => y[1].includes(b)) ? 'MED: ' : 'Workout: ') + b : 'Torna il workout', nota: a ? 'era ' + a : '', via: () => mettiMed(k, i, a || '') }); } }
  /* Red Lines, impostazioni, integratori */
  const R0 = Array.isArray(v.p.rosse) ? v.p.rosse : ROSSE, R1 = rosse(), rV = R0.filter(r => !R1.includes(r)), rN = R1.filter(r => !R0.includes(r)), rS = rV.length === rN.length, scriviR = l => { scriviRosse(l); if (uguali(l, R0)) mettiO(PV, 'rosse', v.p.rosse); paintRosse(true); };
  rN.forEach((r, i) => di({ tipo: 'rossa', segno: rS ? '~' : '+', g: 'Red Lines', nome: r, nota: rS ? 'era «' + rV[i] + '»' : '', via: () => scriviR(rS ? rosse().map(q => (q === r ? rV[i] : q)) : rosse().filter(q => q !== r)) }));
  if (!rS) for (const r of rV) di({ tipo: 'rossa', segno: '-', g: 'Red Lines', nome: r, via: () => { const l = rosse().slice(); l.splice(Math.min(R0.indexOf(r), l.length), 0, r); scriviR(l); } });
  /* le spunte di un giorno sono un cambio solo; una scritta cambiata non e' una spunta */
  for (const k of chiaviDi(v.p.rosseG, PV.rosseG)) {
    const a = Object.keys((v.p.rosseG || {})[k] || {}).map(r => (rS && k === oggiK() && rV.includes(r) ? rN[rV.indexOf(r)] : r)).sort(), b = Object.keys(PV.rosseG[k] || {}).sort(); if (uguali(a, b)) continue;
    const l = rosseDi(k), no = l.filter(r => !okR(k, r)), n = l.length - no.length; di({ tipo: 'rosse', segno: n ? 'ok' : 'no', k: k, p: null, nome: 'Red Lines: ' + (!no.length ? 'tutte rispettate' : n ? n + ' su ' + l.length : 'nessuna spuntata'), nota: n && no.length ? 'Non spuntate: ' + no.join(', ') : '', via: () => { mettiO(PV.rosseG, k, (v.p.rosseG || {})[k]); } });
  }
  if (v.h && (v.h === 'light') !== chiaroOra()) di({ tipo: 'imp', segno: '~', g: 'Impostazioni', nome: 'Tema ' + (chiaroOra() ? 'chiaro' : 'scuro'), via: () => FAI.tema(v.h === 'light') });
  if ((v.p.mod.tinta || '') !== (PV.mod.tinta || '')) { const x = PV.mod.tinta || ORO; di({ tipo: 'imp', segno: '~', g: 'Impostazioni', nome: 'Colore: ' + (TINTE.find(q => q[1] === x) || ['nuovo'])[0].toLowerCase(), via: () => { mettiO(PV.mod, 'tinta', v.p.mod.tinta); paintMod(); } }); }
  for (const n of SCHEDE_D) { const a = ((v.t.schede || {})[n] || {}).es || [], b = ((tstore.schede || {})[n] || {}).es || [], rimS = () => { mettiO(tstore.schede, n, (v.t.schede || {})[n]); }; if (uguali(a, b)) continue;
    const l = b.filter(r => !a.some(q => uguali(q, r))).map(r => r[0] + (r[1] ? ' · ' + r[1] : '')), z = a.filter(r => !b.some(q => q[0] === r[0])).map(r => r[0]); di({ tipo: 'scheda', segno: l.length ? '~' : '-', g: 'Dieta', nome: nomeSch(n) + ': ' + (l.length ? l : z).join(', '), via: rimS }); }
  /* i pareri */
  for (const n of ['pareri', 'pareriS']) for (const k of chiaviDi(v.p[n], PV[n])) if (v.p[n][k] !== PV[n][k] && !aMano(n + k)) di(Object.assign({ tipo: 'parere', segno: '+', nome: 'Il mio parere', nota: PV[n][k] || '', detto: nomePar(n, k), via: () => mettiO(PV[n], k, v.p[n][k]) }, n === 'pareri' ? { k: k, p: null } : { g: 'Settimana ' + tratto(k, kPiu(k, 6)) }));
  /* storie, clienti, dieta, workout */
  for (const a of v.p.storie) { const i = PV.storie.findIndex(x => x.id === a.id), b = PV.storie[i]; if (!b) di({ tipo: 'storia', segno: '-', g: 'Storie', id: a.id, nome: a.titolo || 'Senza titolo', via: () => { PV.storie.splice(Math.min(v.p.storie.indexOf(a), PV.storie.length), 0, copiaDi(a)); } });
    else if (a.titolo !== b.titolo || a.testo !== b.testo) di({ tipo: 'storia', segno: '~', g: 'Storie', id: a.id, nome: b.titolo || 'Senza titolo', nota: a.titolo !== b.titolo ? 'era «' + (a.titolo || 'Senza titolo') + '»' : 'testo aggiunto', via: () => { PV.storie[PV.storie.findIndex(x => x.id === a.id)] = copiaDi(a); } }); }
  for (const s of PV.storie) if (!v.p.storie.some(x => x.id === s.id)) di({ tipo: 'storia', segno: '+', g: 'Storie', id: s.id, nome: s.titolo, via: () => { PV.storie = PV.storie.filter(x => x.id !== s.id); } });
  const clienti = () => { tstore.clienti = CLIENTI.map(y => Object.assign({}, y)); if (uguali(tstore.clienti, cl0)) mettiO(tstore, 'clienti', v.t.clienti); };
  for (const c of CLIENTI) if (!cl0.some(x => x.id === c.id)) di({ tipo: 'cl', segno: '+', g: 'Clienti', id: c.id, nome: c.nome, via: () => { togliCliente(c.id); clienti(); } });
  for (const c of CLIENTI) { const a = cl0.find(x => x.id === c.id); if (!a) continue; const dov = p => (p.spenti[c.id] ? 'non gestito da me' : (p.fermi || {})[c.id] ? 'in stand-by' : 'attivo'), no = dov(v.p), ora = dov(PV); if (a.nome === c.nome && no === ora) continue; di({ tipo: 'cl', segno: '~', g: 'Clienti', id: c.id, nome: c.nome, nota: [a.nome !== c.nome && 'era «' + a.nome + '»', no !== ora && ora].filter(Boolean).join(' · '), via: () => { const x = CLIENTI.find(y => y.id === c.id); if (x) x.nome = a.nome; mettiO(PV.spenti, c.id, v.p.spenti[c.id]); mettiO(PV.fermi, c.id, (v.p.fermi || {})[c.id]); clienti(); } }); }
  for (const c of viaCl) di({ tipo: 'cl', segno: '-', g: 'Clienti', id: c.id, nome: c.nome, via: () => { CLIENTI.splice(cl0.findIndex(x => x.id === c.id), 0, copiaDi(c)); for (const y of v.t.tasks) if (y.cliente === c.id) { const z = findTask(y.id); if (z) z.cliente = c.id; else if (y.evento) tstore.tasks.push(copiaDi(y)); } clienti(); } });
  for (const id of chiaviDi(v.p.piani, PV.piani)) { const a = (v.p.piani[id] || []).slice(-1)[0], l = PV.piani[id] || [], b = l[l.length - 1], n = l.length > (v.p.piani[id] || []).length, x = n ? { ob: '', cose: [] } : a, nome = 'Cliente: ' + (CLIENTI.find(c => c.id === id) || { nome: '' }).nome; if (!b) continue;
    const pul_ = () => pulPiano(id), ora = () => PV.piani[id][PV.piani[id].length - 1];
    if ((x.ob || '') !== (b.ob || '')) di({ tipo: 'piano', segno: '~', g: nome, nome: 'Obiettivo: ' + b.ob, nota: x.ob ? 'era «' + x.ob + '»' : '', via: () => { ora().ob = x.ob || ''; pul_(); } });
    if (!!x.prob !== !!b.prob || (b.prob && (x.probT || '') !== (b.probT || '') && !aMano('probT' + id))) di({ tipo: 'piano', segno: '~', g: nome, nome: 'Problema' + (b.prob ? (b.probT ? ': ' + b.probT : '') : ' risolto'), via: () => { const o = ora(); mettiO(o, 'prob', x.prob); mettiO(o, 'probT', x.probT); mettiO(o, 'probK', x.probK); mettiO(o, 'probQ', x.probQ); pul_(); } });
    { const dt = (x.visT || '') !== (b.visT || '') && !aMano('visT' + id); if (!!x.vis !== !!b.vis || dt) di({ tipo: 'piano', segno: '~', g: nome, nome: dt && b.visT ? 'Visibilità: ' + b.visT : 'Check visibilità: ' + (b.vis ? 'fatto' : 'da fare'), via: () => { const o = ora(); mettiO(o, 'vis', x.vis); if (dt) { mettiO(o, 'visT', x.visT); mettiO(o, 'visQ', x.visQ); } pul_(); } }); }
    for (const y of x.cose) if (!b.cose.some(q => q.id === y.id)) di({ tipo: 'piano', segno: '-', g: nome, nome: y.t, via: () => { const o = ora(); o.cose.splice(Math.min(x.cose.indexOf(y), o.cose.length), 0, copiaDi(y)); } });
    for (const y of b.cose) if (!x.cose.some(q => q.id === y.id) && !nuoveCose.has(y.task)) di({ tipo: 'piano', segno: '+', g: nome, nome: y.t, via: () => { const o = ora(); o.cose = o.cose.filter(q => q.id !== y.id); pul_(); } }); }
  const testi = n => [...new Set(g.az.filter(a => a[n]).map(a => a.txt))];
  if (!uguali(v.t.dieta, tstore.dieta) || !uguali(v.p.dietaG, PV.dietaG)) di({ tipo: 'dieta', segno: '~', g: 'Dieta', nome: testi('dieta').map(x => maiu(x.replace(/^Dieta,?\s*/i, ''))).join('\n') || 'Dieta', via: () => { mettiO(tstore, 'dieta', v.t.dieta); mettiO(PV, 'dietaG', v.p.dietaG); } });
  if (!uguali(v.t.wk, tstore.wk) && testi('wk').length) di({ tipo: 'wk', segno: '~', g: 'Workout', nome: testi('wk').map(x => maiu(x.replace(/^Workout:?\s*/i, ''))).join('\n'), wk: true, via: () => { tstore.wk = copiaDi(v.t.wk); } });
  /* due giornate scambiate sono una riga sola: togliere un pezzo per volta rimetterebbe le task nella sessione sbagliata */
  for (const a of g.az.filter(q => q.scam)) { const s = a.scam; for (let i = out.length - 1; i >= 0; i--) { const x = out[i]; if ((x.tipo === 'task' && s.task.has(x.id)) || (['punto', 'riga'].includes(x.tipo) && s.punti.has(x.k + '|' + x.p))) out.splice(i, 1); } out.unshift({ tipo: 'scam', segno: '~', g: 'Giornate', nome: a.txt, nota: s.ecc.join(' · '), via: () => statoDa(g.f) }); }
  /* lo stesso cambio su piu' giorni e' una riga sola */
  const fuse = []; for (const x of out) {
    const y = ['punto', 'riga'].includes(x.tipo) && !(g.vicini && x.k <= g.vicini) && fuse.find(q => !(g.vicini && q.k <= g.vicini) && q.tipo === x.tipo && q.k !== x.k && ['segno', 'nome', 'prima', 'ora', 'nota'].every(n => (q[n] || '') === (x[n] || '')) && nomeP0(q) === nomeP0(x));
    if (!y) { fuse.push(x); continue; } const a = y.via, b = x.via; y.via = () => { a(); b(); }; (y.giorni = y.giorni || []).push(x.k); y.giorni.sort(); if (x.k < y.k) { y.giorni.push(y.k); y.giorni = y.giorni.filter(q => q !== x.k).sort(); y.k = x.k; y.p = x.p; }
  }
  return fuse;
}
const nomeP0 = r => (r.tipo === 'punto' ? '' : r.k && r.p ? nomeP(r.k, r.p) : '');
/* «fino a domenica 3», «e altri 3 giovedì» */
function altriGiorni(r) {
  const l = [r.k].concat(r.giorni), u = l[l.length - 1], tutti = l.every((k, i) => !i || giorniTra(l[i - 1], k) === 1), sett = l.every(k => wdDi(k) === wdDi(l[0]));
  return tutti ? 'fino a ' + lungo(u) : sett ? 'per ' + l.length + ' ' + piuGiorni(r.k) : 'in ' + l.length + ' giorni';
}
/* in una riga: cosa e' cambiato */
function riassunto(g, r) {
  if (g.rap && g.rap.az.rap) { const y = contoRap(g.rap.az), a = y.tot - y.fatte; return nomeP(g.rap.az.rap.k, g.rap.az.rap.id) + ': ' + (y.tot ? y.fatte + (y.fatte === 1 ? ' fatta' : ' fatte') + (a ? ', ' + a + (a === 1 ? ' aperta' : ' aperte') : '') : 'resoconto salvato'); }
  const v = r.filter(x => x.tipo !== 'rap' && !x.suo), x = v[0] || r[0], ne = r.filter(y => y.tipo === 'task'); if (ne.length === r.length && r.length > 1 && ne.every(y => y.segno === '+' && y.k === x.k && y.p === x.p)) return r.length + ' task ' + (x.k ? 'in ' + luogo(x.k, x.p) : 'nella pool');
  { const i = g.az.filter(a => a.inc); if (i.length && i.some(a => a.scam) && i.length === g.az.length) return i.map(a => a.txt).join(' · '); if (i.length && i.length === g.az.length) { const z = r.filter(y => y.tipo === 'punto' && y.segno === '-').map(y => y.nome); return i.map(a => a.txt).join(' · ') + (z.length ? '. Tolti quel giorno: ' + (z.length > 3 ? z.slice(0, 2).join(', ') + ' e altri ' + (z.length - 2) : z.join(', ')) : ''); } }
  /* task in posti diversi: dove e' finita ognuna */
  if (r.length > 1 && ne.length === r.length && ne.every(y => y.segno === '+')) { const m = new Map(); for (const y of ne) { const l = y.k ? luogo(y.k, y.p) : 'pool'; m.set(l, (m.get(l) || []).concat(y.nome)); } return ne.length + ' task aggiunte. ' + [...m].slice(0, 4).map(([l, n]) => maiu(l) + ': ' + (ne.length > 4 ? n.length : n.join(', '))).join('. ') + (m.size > 4 ? '…' : ''); }
  if (v.length > 1) return v.length + ' cambi'; const q = x.k && x.k !== oggiK() ? ', ' + quandoP(x.k) : '';
  switch (x.tipo) {
    case 'task': return x.segno === '+' ? (x.k ? 'Aggiunta a ' + luogo(x.k, x.p) : 'Aggiunta alla pool') : x.segno === '-' ? (x.resta ? 'Tolta: ' : 'Eliminata: ') + x.nome : x.segno === 'ok' ? 'Fatta: ' + x.nome : x.meno ? 'Tolta dalla sessione' : x.mossa ? (x.k ? 'Messa in ' + luogo(x.k, x.p) : 'Rimessa nella pool') : 'Cambiata: ' + x.nome;
    case 'punto': return x.nome + (x.segno === '-' ? ' tolto' : ' ' + (x.ora || '')) + (x.giorni ? ', ' + altriGiorni(x) : q);
    case 'riga': return (x.segno === '-' ? 'Tolto: ' : '') + x.nome + ' · ' + nomeP(x.k, x.p) + (x.giorni ? ', ' + altriGiorni(x) : q);
    case 'ev': return x.nome + (x.segno === '-' ? ' tolto' : q + ' ' + x.ora);
    case 'esito': return x.nome + ': ' + x.ora; case 'spunta': return (x.segno === 'ok' ? 'Fatta: ' : 'Non fatta: ') + x.nome;
    case 'base': return x.nome + (x.segno === '-' ? ' tolto' : x.prima || x.segno === '+' ? ' ' + x.ora : '') + ', ' + x.dove; case 'med': return x.nome; case 'rosse': return x.nome + q; case 'rossa': return (x.segno === '-' ? 'Tolta: ' : 'Red Lines: ') + x.nome;
    case 'parere': return x.detto; case 'rap': return 'Resoconto salvato'; case 'storia': return x.segno === '-' ? 'Storia eliminata' : x.segno === '~' ? 'Storia: ' + x.nome : 'Storia salvata'; case 'cl': return x.segno === '~' ? x.nome + ': ' + x.nota : x.nome + (x.segno === '+' ? ' aggiunto ai clienti' : ' tolto dai clienti');
    case 'ver': return maiu(quandoP(x.k)) + ': ' + x.nome; case 'piano': return x.g.replace('Cliente: ', '') + ': ' + x.nome; default: return x.nome.split('\n')[0];
  }
}

/* ---- il riepilogo: gia' applicato, giorno per giorno. Una × toglie quella riga, un tocco apre la task ---- */
function listaPrima(g) {
  cm.aperto = g; const box = el('div', 'chiusura-box rie'), h = el('div', 'rie-t'), l = el('div', 'rie-l'), z = el('div', 'chiusura-btn'); box.tabIndex = -1; box.autofocus = true;
  h.appendChild(el('h2', 'chiusura-tit', 'È giusto?')); box.appendChild(h); l.appendChild(el('p', 'nt', '«' + g.attesa.t + '»')); foglioRapporto(g, l); box.appendChild(l);
  z.appendChild(bt('btn', 'Annulla', () => dlgV.close())); z.appendChild(bt('btn btn-ok', 'È giusto', () => {
    const v = g.attesa, crea = g.rap.crea, sc = g.rap.az.filter(a => a.tg).map(a => [a.on, a.via, a.salt, a.min]); cm.aperto = null; dlgV.close();
    applica(v, () => { const nu = crea(), t = nu.filter(a => a.tg); delete nu.attesa; if (t.length === sc.length) t.forEach((a, i) => { [a.on, a.via, a.salt, a.min] = sc[i]; }); return nu; });
  })); box.appendChild(z); dlgV.textContent = ''; dlgV.appendChild(box); if (!dlgV.open) dlgV.showModal();
}
function apriGiro(g) {
  if (g.attesa) return listaPrima(g);
  const r = differenze(g); if (!r.length && !g.dubbi.length) { cm.aperto = null; if (dlgV.open) dlgV.close(); return; }
  const y0 = dlgV.querySelector('.rie-l'), su = y0 && cm.aperto === g ? y0.scrollTop : 0; cm.aperto = g;
  const box = el('div', 'chiusura-box rie'), h = el('div', 'rie-t'), gg = [...new Set(r.filter(x => x.k).flatMap(x => [x.k].concat(x.giorni || [])))].sort(), solo = gg.length === 1 && r.every(x => x.k), l = el('div', 'rie-l'); box.tabIndex = -1; box.autofocus = true;
  h.appendChild(el('h2', 'chiusura-tit', !r.length ? 'Da chiarire' : solo ? maiu(quandoP(gg[0])) : gg.length > 1 ? maiu(corto(gg[0])) + ' – ' + corto(gg[gg.length - 1]) : r.every(x => x.tipo === 'task') ? 'Task' : 'Fatto')); if (r.length && !g.rap) h.appendChild(el('span', null, r.length === 1 ? '1 cambio' : r.length + ' cambi')); box.appendChild(h); box.appendChild(l);
  const rifai = wk => { salvaTutto(wk); apriGiro(g); };
  if (g.rap) foglioRapporto(g, l); else {
    for (const k of [...new Set(r.filter(x => x.k).map(x => x.k))].sort()) {
      if (!solo) l.appendChild(el('h3', null, lungo(k))); const v = r.filter(x => x.k === k), ord = routineFor(k), pp = [...new Set(v.map(x => x.p))].sort((a, b) => dovePunto(a) - dovePunto(b));
      function dovePunto(p) { const i = ord.findIndex(t => t.id === p), x = v.find(q => q.p === p && q.segno === '-' && q.tipo === 'punto'); return p == null ? -1 : i >= 0 ? ord[i].da : x ? x.da : 9999; }
      for (const p of pp) {
        const t = v.find(x => x.p === p && x.tipo === 'punto'), ok = v.find(x => x.p === p && x.suo), i = ord.findIndex(q => q.id === p);
        if (t) l.appendChild(rigaGiro(t, g, rifai, true)); else if (p != null) { const d = el('div', 'rie-p'); d.appendChild(el('b', null, (ok && ok.segno === 'ok' ? '✓ ' : '') + (i >= 0 ? nomeTappa(ord[i]) : ''))); if (i >= 0) d.appendChild(el('span', 'ptime', orario(ord, i))); l.appendChild(d); }
        for (const x of v) if (x.p === p && x !== t && !x.suo) l.appendChild(rigaGiro(x, g, rifai));
      }
    }
    const altri = r.filter(x => !x.k), nomi = [...new Set(altri.map(x => x.g || 'Pool'))]; for (const n of nomi) { if (gg.length || nomi.length > 1 || n !== 'Pool') l.appendChild(el('h3', null, n)); for (const x of altri) if ((x.g || 'Pool') === n) l.appendChild(rigaGiro(x, g, rifai)); }
  }
  for (const n of g.doppie || []) l.appendChild(el('p', 'cmt', n));
  for (const a of g.dubbi) l.appendChild(rigaDubbio(a, g));
  const st = el('p', 'cmt'), c = quadro('Correggi o aggiungi', 'Correggi o aggiungi', () => correggi(g, c, st)); c.metti(g.scritto || ''); c.q.addEventListener('input', () => { g.scritto = c.q.value; st.textContent = ''; }); g.campo = c; box.appendChild(st); box.appendChild(c.z);
  const z = el('div', 'chiusura-btn'); z.appendChild(bt('btn', 'Annulla tutto', () => { cm.aperto = null; dlgV.close(); annullaGiro(g); })); z.appendChild(bt('btn btn-ok', 'Va bene', () => dlgV.close())); box.appendChild(z);
  dlgV.textContent = ''; dlgV.appendChild(box); if (!dlgV.open) dlgV.showModal(); l.scrollTop = su;
}
/* chiuso, in qualunque modo: quello fatto resta, quello non capito torna nel campo */
dlgV.addEventListener('close', () => {
  const g = cm.aperto; cm.aperto = null; setTimeout(riportaFrasi, 80); if (!g) return;
  if (g.attesa) { if (g.attesa.scritto == null) ritorna(g.attesa, 'Non salvato: non hai confermato la lista'); return; }
  const r = differenze(g), t = g.dubbi.map(a => a.torna || a.frase || '').filter(Boolean), punto = t.length && g.dubbi.every(a => a.scelte && /in quale punto\?$/.test(a.txt)); if (r.length) avvisoGiro(g, r); if (g.scritto && g.scritto.trim()) t.push(g.scritto.trim());
  if (t.length) ritorna({ t: t.join('\n'), c: g.c }, punto ? (t.length > 1 ? 'Non salvate: manca il punto' : 'Non salvata: manca il punto') : g.dubbi.length ? 'Questo non l\'ho applicato' : ''); g.dubbi = []; g.scritto = '';
});
dlgV.addEventListener('click', e => { if (e.target === dlgV && cm.aperto) dlgV.close(); });
$('editor').addEventListener('close', () => setTimeout(() => { if (cm.aperto) apriGiro(cm.aperto); }));      /* dopo che l'editor ha messo anche le altre sessioni */
function rigaGiro(x, g, rifai, testa) {
  const task = x.tipo === 'task' && x.segno !== '-' && x.segno !== 'ok' && findTask(x.id), d = el('div', (testa ? 'rie-p' : 'rie-r') + (x.segno === '-' ? ' tolta' : '')), s = el('div', 'rie-s');
  const seg = (x.tipo === 'spunta' || x.tipo === 'esito' || x.segno === 'ok' ? (x.segno === 'no' ? '○ ' : '✓ ') : x.on ? '✓ ' : ''), n = task ? bt('rie-n', '', () => openEditor(x.id)) : x.tipo === 'storia' && x.segno !== '-' ? bt('rie-n', '', () => { dlgV.close(); vai('storia', x.id); }) : el('div', 'rie-n');
  n.appendChild(el(testa ? 'b' : 'span', null, seg + x.nome)); const no = [x.nota, x.cli, x.giorni && altriGiorni(x)].filter(Boolean).join(' · '); if (no) n.appendChild(el('small', null, no)); s.appendChild(n);
  if (x.segno === '-') s.appendChild(el('span', 'ptime', ['task', 'storia', 'rossa'].includes(x.tipo) ? 'tolta' : 'tolto')); else { if (x.prima) s.appendChild(el('s', null, x.prima)); if (x.ora) s.appendChild(el('span', 'ptime', x.ora)); } if (x.rank && x.segno !== '-') s.appendChild(rango(x.rank, x.tipo === 'task' ? x.id : ''));
  s.appendChild(bt('tk', '×', () => { x.via(); rifai(x.wk); }, null, (x.segno === '-' ? 'Rimetti ' : 'Togli ') + x.nome.split('\n')[0])); d.appendChild(s); return d;
}
/* quello che non e' chiaro: in rosso, con le risposte da toccare. Non e' applicato */
function rigaDubbio(a, g) {
  const d = el('div', 'rie-d'), v = el('div', 'chips'), via = () => { g.dubbi = g.dubbi.filter(y => y !== a); }, chiudi = () => { const r = differenze(g); if (!g.dubbi.length && r.length <= 3 && !(g.scritto || '').trim()) dlgV.close(); else apriGiro(g); };
  d.appendChild(el('p', null, (a.ko && a.frase && a.frase.length < 90 && !a.txt.includes(a.frase) ? '«' + a.frase + '» ' : '') + a.txt));
  if (a.scelte) for (const [n, x] of a.scelte) v.appendChild(bt('chip', n, () => {
    a.sel = x; via(); const z = a.rapporto && a.rapporto(x); if (z && z.crea().attesa) { if (!g.dubbi.length && !differenze(g).length) { cm.aperto = null; dlgV.close(); } else apriGiro(g); return applica(z, z.crea); }
    doppie = []; a.fai(); prCache = {}; g.az.push(a); salvaTutto(a.wk); chiudi(); if (doppie.length) avvisa(doppie.join(' · ')); }));
  else for (const n of a.risposte || []) v.appendChild(bt('chip', n, () => { g.campo.metti('«' + (a.frase || a.txt) + '»: ' + n); g.scritto = g.campo.q.value; g.risponde = a; g.campo.manda(); }));
  /* non capita: va nella pool con le sue parole, ma solo se lo tocco */
  const dette = (a.torna || a.frase || '').trim(); if (a.ko && dette && !(a.risposte || []).length && (/^Non ho capito|: (?:che giorno|a che ora)\?$/.test(a.txt))) v.appendChild(bt('chip', 'Salva com\'è', () => {
    via(); tstore.tasks.push({ id: newId(), nome: maiu(dette.replace(/\s*\n\s*/g, ' ')).slice(0, 200), desc: dette.length > 200 ? dette : '', rank: 'A', cliente: null, giorno: null, gws: null, creata: new Date().toISOString() }); salvaTutto(); chiudi(); }));
  if (a.ko && !(a.risposte || []).length) v.appendChild(bt('chip', 'Rispondi', () => { g.risponde = a; g.campo.metti(a.frase ? a.frase + ' ' : ''); g.scritto = g.campo.q.value; g.campo.q.focus(); }));
  v.appendChild(bt('chip', 'Lascia', () => { via(); chiudi(); })); d.appendChild(v); return d;
}
async function correggi(g, c, st) {
  const t = c.q.value.trim(); if (!t || g.va) return t || c.q.focus(); const v = { c: eStorie(g.c) ? { tipo: 'centrale' } : g.c, t: t }, ri = g.risponde; [v.t, v.par] = staccaPar(v.c, t); let crea = () => regole(v.c, v.t);
  if (window.VoceIA && VoceIA.capisce(v.c) && !eParere(v.c, v.t)) {
    g.va = true; c.z.classList.add('va'); st.className = 'cmt va'; st.textContent = 'Capisco…'; const r = await VoceIA.chiedi(v.c, v.t, { prima: { frase: g.t, fatto: differenze(g).map(x => (x.k ? quandoP(x.k) + (x.p ? ', ' + nomeP(x.k, x.p) : '') + ': ' : '') + (x.segno === '-' ? 'tolto ' : '') + x.nome + (x.ora ? ' ' + x.ora : '')), dubbi: g.dubbi.map(a => a.txt + (a.frase ? ' («' + a.frase + '»)' : '')) } }).catch(e => { console.error(e); return { ko: 'la risposta non è valida' }; });
    g.va = false; if (cm.aperto !== g) return; c.z.classList.remove('va'); if (r.ko || r.resto) { st.className = 'cmt male'; st.textContent = 'Non è andata: ' + (r.ko || r.perche) + '. Riprova.'; return; } crea = r.crea;
  }
  /* il dubbio a cui rispondi se ne va: se resta, torna con la risposta nuova */
  g.dubbi = g.dubbi.filter(a => a !== ri && !(a.ko && a.frase && simile(a.frase, t) >= .5)); g.risponde = null; g.rap = null; if (!applica(v, crea, g)) { st.className = 'cmt male'; st.textContent = 'Non ha funzionato: non ho cambiato niente.'; return; } g.t += '\n' + t; g.scritto = ''; apriGiro(g);
}

/* ---- il campo resta dov'e' la mano: segue la tastiera, il posto in cui sei e l'ora ---- */
{
  const q = cmQ.q, VV = window.visualViewport, mv = document.querySelector('meta[name=viewport]'); let alto = 0, largo = 0; if (mv && !/interactive-widget/.test(mv.content)) mv.content += ', interactive-widget=resizes-content';
  q.addEventListener('input', () => { cm.ctx = q.value.trim() ? cm.ctx || cm.fisso || postoCampo() : null; if (!cm.va && cm.detto && cm.detto !== 'vedi') dire(''); salvaB(); disCampo(); });
  q.addEventListener('focus', disCampo); q.addEventListener('blur', () => setTimeout(disCampo, 120)); q.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); chiudiPiu(); } });
  /* un tocco fuori chiude. Con l'elenco aperto, sulla pagina chiude soltanto: niente spunte per sbaglio; un altro + passa a quella sessione */
  let soloChiude = false; const fuoriDa = n => !!(n && n.closest) && !cmB.contains(n) && !n.closest('dialog,.undo');
  document.addEventListener('pointerdown', e => { soloChiude = false; if (!cm.fisso || q.value.trim() || !fuoriDa(e.target)) return; soloChiude = !cmS.hidden && !!e.target.closest('#list,.pagc') && !e.target.closest('.tk'); chiudiPiu(); }, true);
  document.addEventListener('click', e => { if (!soloChiude || !e.detail) return; soloChiude = false; e.stopPropagation(); e.preventDefault(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !cmS.hidden && !document.querySelector('dialog[open]')) { e.stopPropagation(); if (scelteC.length) lasciaScelte(); else chiudiPiu(); } }, true);
  /* la tastiera aperta: via le schede in basso, il campo le sta attaccato */
  const misura = () => { if (largo !== innerWidth) { largo = innerWidth; alto = 0; } alto = Math.max(alto, innerHeight); const h = VV ? VV.height : innerHeight, z = VV && VV.scale > 1.01; document.body.classList.toggle('tasti', !topo.matches && !z && alto - h > 120); cmB.style.setProperty('--su', (VV && !z ? Math.max(0, Math.round(innerHeight - VV.offsetTop - VV.height)) : 0) + 'px'); };
  window.addEventListener('resize', () => { misura(); misPool(); }); if (VV) for (const n of ['resize', 'scroll']) VV.addEventListener(n, misura); misura();
  /* --cmh: tutto il riquadro in basso; --cmin: solo la riga dove si scrive, li' sopra sta l'avviso. Con l'etichetta della sessione sopra il campo sta sopra anche a quella, se no Annulla ne copre la × */
  const misCmp = () => { document.body.style.setProperty('--cmh', cmB.offsetHeight + 'px'); document.body.style.setProperty('--cmin', cmB.offsetHeight - (cmC.childNodes.length ? cmC : cmQ.z).offsetTop + 'px'); misPool(); }, ro = new ResizeObserver(misCmp); ro.observe(cmB); ro.observe(cmQ.z);
  /* sul PC si incolla senza cliccare: se non c'e' un altro campo attivo, il testo arriva qui */
  document.addEventListener('paste', e => {
    const a = document.activeElement; if (a && (/^(?:INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return; const t = e.clipboardData && e.clipboardData.getData('text'); if (!t || !t.trim()) return;
    const w = cm.aperto ? cm.aperto.campo.q : document.querySelector('dialog[open]') ? null : (pagina && pagina.n === 'storia' && document.querySelector('.pagc textarea.commento')) || q; if (!w) return;
    e.preventDefault(); w.focus(); w.setSelectionRange(w.value.length, w.value.length); w.setRangeText((w.value && !/\s$/.test(w.value) ? ' ' : '') + t.trim(), w.value.length, w.value.length, 'end'); w.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const _pn = paintNav; paintNav = () => { _pn(); disCampo(); }; const _as = apriSotto, _cs = chiudiSotto; apriSotto = (k, id, m) => { _as(k, id, m); disCampo(); }; chiudiSotto = () => { _cs(); disCampo(); };
  setInterval(() => { if (!cmQ.q.value.trim()) disCampo(); }, 60000);
  /* quello che era rimasto a meta' l'ultima volta */
  const b = readStore(BOZZAK), coda = Array.isArray(b.coda) ? b.coda.flatMap(x => (x ? [x.t, x.par] : [])).filter(x => typeof x === 'string') : [], testo = coda.concat(typeof b.t === 'string' ? b.t : '').filter(Boolean).join('\n');
  if (testo) { const c = coda.length ? (b.coda[0] || {}).c : b.x; cm.ctx = c && c.tipo && !(c.k && c.k < kPiu(oggiK(), -1)) ? c : { tipo: 'centrale' }; cmQ.metti(testo); if (coda.length) dire('L\'app si è chiusa prima di finire. Il testo è qui.', { male: true }); }
}

/* ------------------------------------------------------------------ MED --- */
/* la scelta di un giorno, senza domande: la usa anche il widget (collega.js). v vuoto = torna il workout */
const mettiMed = (k, slot, v) => {
  const s = slot ? 1 : 0, m = PV.med = PV.med || {}, g = m[k] = m[k] || {}; if (v && !MED[s].some(x => x[1].includes(v)) && !(tstore.wk.schede || {})[v]) return false;      /* un MED, o un altro workout per quel giorno solo */
  if (v) g[s] = v; else delete g[s]; if (!Object.keys(g).length) delete m[k]; prCache = {};
  (PV.sts = PV.sts || {})[k + '|med:' + s] = Date.now(); salvaPV(); return true;   /* l'ora: fra app e widget vince la scelta piu' nuova */
};
window.medOggi = slot => medDi(oggiK(), slot);
/* si sceglie dentro la tabella del workout (workout-prova.js). Con una scelta sola non c'e' niente da chiedere: MED la mette, e ripremuto
   rimette il workout (Simone, 27 dicembre 2026) */
window.medScelte = slot => MED[slot ? 1 : 0];
window.scegliMed = (slot, v) => { const f = foto(); if (!mettiMed(oggiK(), slot, v)) return; tutto(); paintW(); annullabile(v ? 'Oggi: ' + v : 'Torna il workout di oggi', f); };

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
if (window.PROVA) { mettiProgramma(); correggiRoll(); mettiDieta(); separaClienti(); sessioniAgg(); }
caricaEventi(); aperti = {}; ultimoAdesso = adesso(); if (!PV.mod.visto) { mostra.w = true; PV.mod.visto = 1; salvaPV(); }
render(); paintDrawer(); vaiAdesso();

/* ---- il tasto indietro del telefono (Simone, 26 dicembre 2026) ----
   Chiude quello che sta piu' in alto: prima la finestra, poi la pagina, poi si e' alla checklist, e da li' si esce. Ogni cosa aperta e' un
   passo della cronologia, messo quando si apre: messo mentre si torna indietro, Chrome lo salterebbe e uscirebbe dall'app. Chiuse da un
   tasto, i passi in piu' si tolgono da soli. L'editor dei workout mette i suoi, che stanno sopra a questi e tornano per primi. */
{
  history.scrollRestoration = 'manual';      /* togliere un passo non deve spostare la pagina sotto il dito */
  let ordine = [], viaggio = 0, tra = 0; const prof = () => (history.state && history.state.gw) || 0, SOPRA = { storia: 'storie', widget: 'impostazioni' };
  const strati = () => {
    const v = []; if (fissa) v.push(() => modoFissa(false)); if (modL && !fissa) v.push(matita);
    if (pagina) { const n = pagina.n; v.push(chiudiTutto); if (n === 'storia') { v.push(tornaDaStoria); if (stMod && stMod.letta) v.push(leggiStoria); } else if (SOPRA[n]) v.push(() => vai(SOPRA[n])); } else if ($('wdrawer').classList.contains('open') || (!suPC.matches && $('drawer').classList.contains('open'))) v.push(chiudiTutto);
    if (wkPieno()) v.push(chiudiWkPieno); if (stb) v.push(chiudiSotto); if ($('pmenu')) v.push(() => $('pmenu').remove()); if (piuAperto()) { v.push(chiudiPiu); if (scelteC.length) v.push(lasciaScelte); }
    const d = [...document.querySelectorAll('dialog[open]')]; ordine = ordine.filter(x => d.includes(x)); ordine.push(...d.filter(x => !ordine.includes(x)));
    for (const x of ordine) v.push(() => { if (x.dispatchEvent(new Event('cancel', { cancelable: true })) && x.open) x.close(); }); if (dlgPesca.open && scelteC.length) v.push(lasciaScelte); return v;
  };
  const arriva = () => { clearTimeout(viaggio); viaggio = 0; controlla(); };
  function controlla() {
    if (viaggio) return; const n = strati().length, d = prof();
    if (n > d) for (let i = d + 1; i <= n; i++) history.pushState({ gw: i }, '');
    else if (n < d && !tra) tra = setTimeout(() => { tra = 0; const n1 = strati().length, d1 = prof(); if (viaggio || n1 >= d1) return controlla(); viaggio = setTimeout(arriva, 300); history.go(n1 - d1); }, 60);
  }
  window.addEventListener('popstate', () => {
    if (viaggio) return arriva(); const d = prof(); let l = strati(); for (let n = 0; l.length > d && n < 9; n++) { l[l.length - 1](); l = strati(); } controlla();
  });
  const oss = new MutationObserver(m => { for (const x of m) for (const n of x.addedNodes) if (n.tagName === 'DIALOG') guarda(n); controlla(); }), guarda = n => oss.observe(n, { attributes: true, attributeFilter: ['open'] });
  oss.observe(document.body, { childList: true }); document.querySelectorAll('dialog').forEach(guarda); for (const n of [$('drawer'), $('wdrawer')]) oss.observe(n, { attributes: true, attributeFilter: ['class'] });
  const _pn = paintNav, _pm = paintMat, _dc = disCampo; disCampo = () => { _dc(); controlla(); }; paintNav = () => { _pn(); controlla(); }; paintMat = () => { _pm(); controlla(); }; controlla();
}
