/* G Work — le Idee nell'app (piano 6.3, Rilascio B): i dati in
   ideas/YYYY-MM.json, la vista dalla barra in basso, «→ Task», «Copia per
   Claude». Sul telefono aperto l'elenco sta a sinistra e l'idea a destra; sul
   telefono chiuso un tocco apre l'idea a tutto schermo.
   Script normale caricato dopo app.js. */
'use strict';

const IDEE_KEY = 'gwork-idee-v1';
let idee = readStore(IDEE_KEY);             /* id → idea (anche le tolte, 30 giorni) */
let ideaAperta = null, ideeTesto = '', ideeScelti = [], ideeSel = new Set(), ideaOriginale = false;

const ideeMensile = new GWFile.Mensile({
  prefisso: 'ideas/', radice: 'idee', deposito: deposito,
  locale: m => { const o = {}; for (const k of Object.keys(idee)) if (k.slice(0, 7) === m) o[k] = idee[k]; return o; },
  applica: (k, g) => { idee[k] = g; writeStore(IDEE_KEY, idee); ideeDaRidisegnare = true; },
  prima: () => assicuraBackup(),
  messaggio: m => 'idee ' + m
});
let ideeDaRidisegnare = false;
salvaAuto.opt.salvatori.push(mensileSalvatore(ideeMensile));

const ideeVive = () => GWIdee.vive(idee);
const ideaDi = id => (idee[id] && !idee[id].tolto ? idee[id] : null);

function segnaIdea(id) {
  writeStore(IDEE_KEY, idee);
  ideeMensile.segna(id);
  salvaAuto.cambio();
}
/* per la voce */
function creaIdea(a, frase) {
  const i = GWIdee.crea(a, frase);
  idee[i.id] = i;
  segnaIdea(i.id);
  return i;
}
function aggiornaIdea(id, a, frase) {
  const i = GWIdee.aggiungi(idee[id], a, frase);
  idee[id] = i;
  segnaIdea(id);
  return i;
}
/* Annulla: torna com'era (null = non c'era: resta tolta) */
function rimettiIdea(id, v) {
  idee[id] = v ? v : { id: id, tolto: true, agg: new Date().toISOString() };
  if (v) idee[id].agg = new Date().toISOString();
  segnaIdea(id);
}

/* Tutti i mesi delle idee: la cartella ideas/ del ramo, poi ogni file. */
let ideeCaricate = null;
function caricaIdee() {
  if (ideeCaricate) return ideeCaricate;
  ideeCaricate = (async () => {
    const l = await GWFile.elenco('ideas');
    const mesi = (l || []).map(f => (/ideas\/(\d{4}-\d{2})\.json$/.exec(f.path) || [])[1]).filter(Boolean);
    const qui = GWDate.mesiAvvio(dayKey(today()));
    for (const m of qui) if (mesi.indexOf(m) < 0) mesi.push(m);
    await Promise.all(mesi.map(m => ideeMensile.carica(m)));
    if (ideeDaRidisegnare) { ideeDaRidisegnare = false; paintIdee(); }
    if (!l) ideeCaricate = null;      /* senza rete si riprova alla prossima apertura */
  })();
  return ideeCaricate;
}

/* ------------------------------------------------------------ la vista --- */

function apriIdee() {
  apriVista('vistaidee', 'bIdee');
  paintIdee();
  caricaIdee();
}

function paintIdee() {
  const box = $('ideeVista');
  if (!box || !document.body.classList.contains('vistaidee')) return;
  box.textContent = '';
  const tutte = ideeVive();
  const lista = GWIdee.cerca(tutte, ideeTesto, ideeScelti);
  const stretto = !nelLargo();
  if (ideaAperta && !ideaDi(ideaAperta)) ideaAperta = null;

  /* sul telefono chiuso, l'idea aperta prende tutto lo schermo */
  if (stretto && ideaAperta) {
    const indietro = el('button', 'btn piccolo', '← Idee'); indietro.type = 'button';
    indietro.addEventListener('click', () => { ideaAperta = null; paintIdee(); });
    box.appendChild(indietro);
    const det = el('div', 'stdet ideadet');
    paintIdea(det, ideaDi(ideaAperta));
    box.appendChild(det);
    return;
  }

  const testa = el('div', 'sttesta');
  testa.appendChild(el('h2', 'sttit', 'Idee'));
  const scrivi = el('button', 'btn piccolo', '+ Scrivi'); scrivi.type = 'button';
  scrivi.addEventListener('click', scriviIdea);
  testa.appendChild(scrivi);
  const cp = el('button', 'btn piccolo', ideeSel.size ? 'Copia per Claude (' + ideeSel.size + ')' : 'Copia per Claude'); cp.type = 'button';
  cp.addEventListener('click', () => copiaPerClaude(ideeSel.size ? tutte.filter(i => ideeSel.has(i.id)) : lista, cp));
  testa.appendChild(cp);
  box.appendChild(testa);

  const cerca = el('input', 'campo cercaidee');
  cerca.type = 'search';
  cerca.placeholder = 'Cerca nelle idee…';
  cerca.value = ideeTesto;
  cerca.setAttribute('aria-label', 'Cerca nelle idee');
  cerca.addEventListener('input', () => { ideeTesto = cerca.value; paintListaIdee(box, tutte); });
  box.appendChild(cerca);

  const fil = el('div', 'chips filtri');
  const tutteB = el('button', 'chip' + (ideeScelti.length ? '' : ' on'), 'Tutte'); tutteB.type = 'button';
  tutteB.addEventListener('click', () => { ideeScelti = []; paintIdee(); });
  fil.appendChild(tutteB);
  for (const f of GWIdee.filtri(tutte)) {
    const on = ideeScelti.some(x => x.tipo === f.tipo && GWIdee.norma(x.nome) === GWIdee.norma(f.nome));
    const b = el('button', 'chip' + (on ? ' on' : '') + (f.tipo === 'tag' ? ' tag' : ''), (f.tipo === 'tag' ? '#' : '') + f.nome);
    b.type = 'button';
    b.addEventListener('click', () => {
      if (on) ideeScelti = ideeScelti.filter(x => !(x.tipo === f.tipo && GWIdee.norma(x.nome) === GWIdee.norma(f.nome)));
      else {
        /* un progetto solo, piu' tag */
        if (f.tipo === 'progetto') ideeScelti = ideeScelti.filter(x => x.tipo !== 'progetto');
        ideeScelti.push({ tipo: f.tipo, nome: f.nome });
      }
      paintIdee();
    });
    fil.appendChild(b);
  }
  box.appendChild(fil);

  const corpo = el('div', 'stcorpo');
  corpo.appendChild(el('ul', 'stlista ideelista'));
  const det = el('div', 'stdet ideadet');
  if (ideaAperta) paintIdea(det, ideaDi(ideaAperta));
  else det.appendChild(el('p', 'nota', tutte.length ? 'Tocca un\'idea per aprirla.' : 'Nessuna idea. Detta col microfono, o «+ Scrivi».'));
  corpo.appendChild(det);
  box.appendChild(corpo);
  paintListaIdee(box, tutte);
}

const nelLargo = () => document.body.classList.contains('largo');

function paintListaIdee(box, tutte) {
  const ul = box.querySelector('.ideelista');
  if (!ul) return;
  ul.textContent = '';
  const lista = GWIdee.cerca(tutte, ideeTesto, ideeScelti);
  if (!lista.length && tutte.length) ul.appendChild(el('li', 'nota', 'Nessuna idea con questi filtri.'));
  for (const i of lista) {
    const li = el('li', 'idearow' + (i.id === ideaAperta ? ' on' : ''));
    const sel = el('input', 'ideasel');
    sel.type = 'checkbox';
    sel.checked = ideeSel.has(i.id);
    sel.setAttribute('aria-label', 'Scegli per Copia per Claude');
    sel.addEventListener('click', ev => { ev.stopPropagation(); if (sel.checked) ideeSel.add(i.id); else ideeSel.delete(i.id); paintIdee(); });
    li.appendChild(sel);
    const t = el('div', 'ideatesto');
    t.appendChild(el('b', 'ideatit', i.titolo));
    const meta = [new Date(i.creata).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }), i.progetto].concat((i.tag || []).map(x => '#' + x)).filter(Boolean).join(' · ');
    t.appendChild(el('small', 'ideameta', meta));
    t.appendChild(el('span', 'ideariga', String(i.testo_ordinato || '').split('\n')[0].slice(0, 120)));
    li.appendChild(t);
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.addEventListener('click', () => { ideaAperta = i.id; ideaOriginale = false; paintIdee(); window.scrollTo(0, 0); });
    ul.appendChild(li);
  }
}

function paintIdea(box, i) {
  if (!i) return;
  box.appendChild(el('h3', 'stdtit', i.titolo));
  const meta = el('div', 'chips ideachips');
  const pr = el('button', 'chip', i.progetto ? i.progetto : '+ progetto'); pr.type = 'button';
  pr.addEventListener('click', () => modificaIdea(i.id));
  meta.appendChild(pr);
  for (const t of i.tag || []) {
    const b = el('button', 'chip tag', '#' + t); b.type = 'button';
    b.addEventListener('click', () => modificaIdea(i.id));
    meta.appendChild(b);
  }
  if ((i.tag || []).length < 5) {
    const b = el('button', 'chip tag', '+ tag'); b.type = 'button';
    b.addEventListener('click', () => modificaIdea(i.id));
    meta.appendChild(b);
  }
  box.appendChild(meta);
  box.appendChild(el('p', 'nota', 'Creata ' + fmtDate.format(new Date(i.creata)) + ' · ' + fmtTime.format(new Date(i.creata))));
  const testo = el('div', 'ideacorpo', ideaOriginale ? i.testo_originale : i.testo_ordinato);
  box.appendChild(testo);
  if ((i.punti || []).length) {
    box.appendChild(el('p', 'campo-lab', 'Punti'));
    const ul = el('ul', 'ideapunti');
    for (const p of i.punti) {
      const li = el('li', 'ideapunto');
      li.appendChild(el('span', '', p.testo));
      if (p.task) li.appendChild(el('span', 'fatto', '✓ task'));
      else {
        const b = el('button', 'btn piccolo', '→ Task'); b.type = 'button';
        b.addEventListener('click', () => puntoInTask(i.id, p.id, b));
        li.appendChild(b);
      }
      ul.appendChild(li);
    }
    box.appendChild(ul);
  }
  const bt = el('div', 'ideabtn');
  const og = el('button', 'btn piccolo' + (ideaOriginale ? ' on' : ''), ideaOriginale ? 'Testo ordinato' : 'Originale'); og.type = 'button';
  og.addEventListener('click', () => { ideaOriginale = !ideaOriginale; paintIdee(); });
  const md = el('button', 'btn piccolo', 'Modifica'); md.type = 'button';
  md.addEventListener('click', () => modificaIdea(i.id));
  const cp = el('button', 'btn piccolo', 'Copia per Claude'); cp.type = 'button';
  cp.addEventListener('click', () => copiaPerClaude([i], cp));
  const tg = el('button', 'btn piccolo rosso', 'Elimina'); tg.type = 'button';
  tg.addEventListener('click', () => {
    if (tg.textContent !== 'Sicuro?') { tg.textContent = 'Sicuro?'; return; }
    const prima = copia(i);
    idee[i.id] = { id: i.id, tolto: true, agg: new Date().toISOString() };
    segnaIdea(i.id);
    ideaAperta = null;
    paintIdee();
    mostraUndo('Idea eliminata: ' + i.titolo, () => { rimettiIdea(i.id, prima); paintIdee(); });
  });
  bt.appendChild(og); bt.appendChild(md); bt.appendChild(cp); bt.appendChild(tg);
  box.appendChild(bt);
}

function modificaIdea(id) {
  const i = ideaDi(id);
  if (!i) return;
  chiediCampi('Idea', [
    { k: 'titolo', lab: 'Titolo', val: i.titolo, max: 120 },
    { k: 'progetto', lab: 'Progetto', val: i.progetto, max: 60 },
    { k: 'tag', lab: 'Tag (separati da virgola, al massimo 5)', val: (i.tag || []).join(', '), max: 200 },
    { k: 'testo', lab: 'Testo', tipo: 'area', val: i.testo_ordinato, righe: 10 }
  ], r => {
    const x = copia(idee[id]);
    x.titolo = r.titolo.trim() || x.titolo;
    x.progetto = r.progetto.trim();
    x.tag = GWIdee.pulisciTag(r.tag.split(','));
    x.testo_ordinato = r.testo;
    x.agg = new Date().toISOString();
    idee[id] = x;
    segnaIdea(id);
    paintIdee();
  });
}

function scriviIdea() {
  chiediCampi('Nuova idea', [
    { k: 'titolo', lab: 'Titolo', max: 120 },
    { k: 'progetto', lab: 'Progetto', max: 60 },
    { k: 'tag', lab: 'Tag (separati da virgola)', max: 200 },
    { k: 'testo', lab: 'Testo', tipo: 'area', righe: 10 }
  ], r => {
    if (!r.titolo.trim() && !r.testo.trim()) return;
    const i = creaIdea({ titolo: r.titolo.trim() || r.testo.trim().split('\n')[0].slice(0, 60), testo_ordinato: r.testo,
                         progetto: r.progetto, tag: r.tag.split(',') }, r.testo);
    ideaAperta = i.id;
    paintIdee();
  });
}

/* «→ Task»: nella Raccolta, oppure oggi nel blocco di adesso */
function puntoInTask(id, pid, bottone) {
  const dove = bloccoAdesso();
  const voci = [{ k: 'r', lab: 'Raccolta' }];
  if (dove) voci.push({ k: 'o', lab: 'Oggi · ' + dove.nome });
  apriTendina(bottone, voci, v => {
    const i = ideaDi(id);
    const p = i && (i.punti || []).find(x => x.id === pid);
    if (!p) return;
    const x = nuovaTask(p.testo.slice(0, 120), v === 'o' ? dove.k : null, v === 'o' ? dove.g : null);
    if (!x) return;
    const y = copia(i);
    y.punti.find(z => z.id === pid).task = x.id;
    y.agg = new Date().toISOString();
    idee[id] = y;
    segnaIdea(id);
    render(); paintDrawer(); paintIdee();
    mostraUndo('Task: ' + x.nome + (v === 'o' ? ' in ' + dove.nome : ' nella Raccolta'), () => {
      tstore.tasks = tstore.tasks.filter(t => t.id !== x.id);
      const z = copia(idee[id]);
      const q = z.punti.find(w => w.id === pid);
      if (q) delete q.task;
      z.agg = new Date().toISOString();
      idee[id] = z;
      segnaIdea(id);
      touch(); render(); paintDrawer(); paintIdee();
    });
  });
}

async function copiaPerClaude(lista, bottone) {
  const t = GWIdee.perClaude(lista);
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* niente appunti */ }
  if (!ok) { download('idee.md', t, 'text/markdown'); }
  const prima = bottone.textContent;
  bottone.textContent = ok ? 'Copiato ✓' : 'Scaricato';
  setTimeout(() => { bottone.textContent = prima; }, 1500);
}

/* ------------------------------------------------------------- avvio --- */

$('bIdee').disabled = false;
$('bIdee').classList.remove('presto');
const ideePiccolo = $('bIdee').querySelector('small');
if (ideePiccolo) ideePiccolo.remove();
$('bIdee').addEventListener('click', apriIdee);
mqLargo.addEventListener('change', () => paintIdee());
deposito.apri().then(() => {
  Promise.all(GWDate.mesiAvvio(dayKey(today())).map(m => ideeMensile.carica(m))).then(() => {
    if (ideeDaRidisegnare) { ideeDaRidisegnare = false; paintIdee(); }
  });
});
