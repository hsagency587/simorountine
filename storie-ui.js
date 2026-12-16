/* G Work — le Storie nell'app (piano 6.4, Rilascio B): scritte, dettate o
   fotografate. La foto si riduce, Sonnet la legge, il testo va nella storia
   e la foto si butta. Piu' pagine in fila, una alla volta, in ordine (E7).
   Script normale caricato dopo app.js. */
'use strict';

const STORIE_KEY = 'gwork-storie-v1';
let storieDati = (() => { const v = readStore(STORIE_KEY); return { indice: Array.isArray(v.indice) ? v.indice : [], testi: v.testi && typeof v.testi === 'object' ? v.testi : {} }; })();
let storiaAperta = null, storieFiltro = 'tutte', storieTesto = '';
const salvaStorieLocale = () => writeStore(STORIE_KEY, storieDati);

const storie = new GWStorie.Storie({
  deposito: deposito,
  indice: () => storieDati.indice,
  metti_indice: l => { storieDati.indice = l; salvaStorieLocale(); paintStorie(); },
  testo: id => storieDati.testi[id] || null,
  metti_testo: (id, t) => { storieDati.testi[id] = { titolo: t.titolo, testo: t.testo, testo_ocr: t.testo_ocr, pagine: t.pagine, agg: t.agg }; salvaStorieLocale(); paintStorie(); },
  prima: () => assicuraBackup()
});
salvaAuto.opt.salvatori.push({ salva: () => token ? storie.salva() : Promise.resolve(), inCoda: () => storie.inCoda(),
                               giri: () => storie.giri(), errore: () => storie.errore() });

const voceStoria = id => storieDati.indice.find(v => v.id === id && !v.tolto) || null;

/* Una storia cambiata: l'elenco e il suo file in coda. */
function segnaStoria(id) {
  const t = storieDati.testi[id];
  const v = storieDati.indice.find(x => x.id === id);
  const ora = new Date().toISOString();
  if (t) t.agg = ora;
  if (v && t) { v.titolo = t.titolo; v.parole = GWStorie.parole(t.testo); v.agg = ora; }
  salvaStorieLocale();
  storie.segna(id);
  salvaAuto.cambio();
}

function creaStoria(o) {
  const ora = new Date().toISOString();
  const id = GWVoce.nuovoId(dayKey(today()), 's');
  const titolo = String(o.titolo || '').trim() || 'Storia del ' + fmtDate.format(new Date());
  storieDati.testi[id] = { titolo: titolo, testo: String(o.testo || ''), agg: ora };
  storieDati.indice.unshift({ id: id, titolo: titolo, creata: ora, agg: ora, stato: 'bozza',
                              origine: o.origine || 'scritta', parole: GWStorie.parole(o.testo) });
  segnaStoria(id);
  return id;
}
/* Annulla della voce: la storia creata si toglie */
function rimettiStoria(id, v) {
  const x = storieDati.indice.find(s => s.id === id);
  if (!v && x) { x.tolto = true; x.agg = new Date().toISOString(); salvaStorieLocale(); storie.segna(null); salvaAuto.cambio(); }
  paintStorie();
}

/* ------------------------------------------------- le pagine da foto --- */

/* La foto ridotta: lato lungo al massimo 1280 px, JPEG con qualita' 0,75. */
function riduciFoto(file) {
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.75).split(',')[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('foto')); };
    img.src = url;
  });
}

let pagine = [];            /* [{ id, storia, jpeg, stato: 'attesa'|'leggo'|'errore', errore }] in ordine */
let leggendo = false;

async function nuovaPagina(storiaId, file) {
  let jpeg;
  try { jpeg = await riduciFoto(file); } catch (e) { mostraUndo('Questa foto non si apre.', null, null, 5000); return; }
  const p = { id: GWVoce.nuovoId(dayKey(today()), 'f'), storia: storiaId, jpeg: jpeg, stato: 'attesa', quando: new Date().toISOString() };
  pagine.push(p);
  try { await GWVoce.foto.metti(p); } catch (e) { /* resta in memoria */ }
  paintStorie();
  leggiPagine();
}

/* Una alla volta, in ordine: se una pagina non si legge, le dopo aspettano. */
async function leggiPagine() {
  if (leggendo) return;
  leggendo = true;
  try {
    while (pagine.length) {
      const p = pagine[0];
      if (p.stato === 'errore') break;
      const chiaveA = leggiLS(ANTH_KEY);
      if (!chiaveA) { p.stato = 'errore'; p.errore = 'chiavi'; break; }
      p.stato = 'leggo';
      paintStorie();
      const r = await GWVoce.leggiFoto({ chiave: chiaveA, modello: modelloScelto(), jpeg: p.jpeg });
      if (!r.ok) { p.stato = 'errore'; p.errore = r.errore; break; }
      mettiPagina(p.storia, r.testo);
      pagine.shift();
      try { await GWVoce.foto.togli(p.id); } catch (e) { /* niente */ }
    }
  } finally {
    leggendo = false;
    paintStorie();
  }
}

function mettiPagina(id, letto) {
  const t = storieDati.testi[id];
  if (!t) return;
  /* se la storia e' aperta, prima si prende quello che c'e' scritto adesso */
  const area = document.querySelector('.storiaed[data-id="' + id + '"] .storiatesto');
  if (area) t.testo = area.value;
  const prima = { testo: t.testo, ocr: t.testo_ocr || '', pagine: t.pagine || 0 };
  const n = (t.pagine || (String(t.testo || '').trim() ? 1 : 0)) + 1;
  t.testo = GWStorie.aggiungiPagina(t.testo, letto, n);
  t.testo_ocr = GWStorie.aggiungiPagina(t.testo_ocr || '', letto, n);
  t.pagine = n;
  const v = storieDati.indice.find(x => x.id === id);
  if (v && v.origine !== 'foto' && n === 1) v.origine = 'foto';
  segnaStoria(id);
  if (area) area.value = t.testo;
  paintStorie();
  /* Annulla toglie solo il testo di quella pagina */
  mostraUndo('Letta pag. ' + n, () => {
    const x = storieDati.testi[id];
    if (!x) return;
    x.testo = prima.testo; x.testo_ocr = prima.ocr; x.pagine = prima.pagine;
    segnaStoria(id);
    const a2 = document.querySelector('.storiaed[data-id="' + id + '"] .storiatesto');
    if (a2) a2.value = x.testo;
    paintStorie();
  });
}

function scattaPagina(id) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.setAttribute('capture', 'environment');
  inp.addEventListener('change', () => { if (inp.files && inp.files[0]) nuovaPagina(id, inp.files[0]); });
  inp.click();
}

/* ------------------------------------------------------------ la vista --- */

function apriStorie() {
  apriVista('vistastorie', 'bStorie');
  paintStorie();
  storie.caricaIndice().then(() => paintStorie());
}

function paintStorie() {
  const box = $('storieVista');
  if (!box || !document.body.classList.contains('vistastorie')) return;
  /* mentre si scrive non si ridisegna l'editor sotto le dita */
  const ed = box.querySelector('.storiaed');
  const scrive = document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
  if (ed && scrive && ed.contains(document.activeElement) && ed.dataset.id === storiaAperta) { paintTestaStoria(); return; }
  box.textContent = '';
  if (storiaAperta && !voceStoria(storiaAperta)) storiaAperta = null;
  const stretto = !document.body.classList.contains('largo');
  if (stretto && storiaAperta) {
    const indietro = el('button', 'btn piccolo', '← Storie'); indietro.type = 'button';
    indietro.addEventListener('click', () => { storiaAperta = null; paintStorie(); });
    box.appendChild(indietro);
    const det = el('div', 'stdet');
    paintStoria(det, storiaAperta);
    box.appendChild(det);
    paintTestaStoria();
    return;
  }
  const testa = el('div', 'sttesta');
  testa.appendChild(el('h2', 'sttit', 'Storie'));
  const sc = el('button', 'btn piccolo', '+ Scrivi'); sc.type = 'button';
  sc.addEventListener('click', () => { storiaAperta = creaStoria({ origine: 'scritta' }); paintStorie(); });
  const ft = el('button', 'btn piccolo', 'Da foto'); ft.type = 'button';
  ft.addEventListener('click', () => { const id = creaStoria({ origine: 'foto' }); storiaAperta = id; paintStorie(); scattaPagina(id); });
  testa.appendChild(sc); testa.appendChild(ft);
  box.appendChild(testa);
  const cerca = el('input', 'campo cercaidee');
  cerca.type = 'search'; cerca.placeholder = 'Cerca nelle storie…'; cerca.value = storieTesto;
  cerca.setAttribute('aria-label', 'Cerca nelle storie');
  cerca.addEventListener('input', () => { storieTesto = cerca.value; paintListaStorie(box); });
  box.appendChild(cerca);
  const fil = el('div', 'chips filtri');
  for (const [k, lab] of [['tutte', 'Tutte'], ['bozze', 'Bozze'], ['foto', 'Da foto'], ['dettate', 'Dettate']]) {
    const b = el('button', 'chip' + (storieFiltro === k ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { storieFiltro = k; paintStorie(); });
    fil.appendChild(b);
  }
  box.appendChild(fil);
  const corpo = el('div', 'stcorpo');
  corpo.appendChild(el('ul', 'stlista storielista'));
  const det = el('div', 'stdet');
  if (storiaAperta) paintStoria(det, storiaAperta);
  else det.appendChild(el('p', 'nota', storieDati.indice.some(v => !v.tolto) ? 'Tocca una storia per aprirla.' : 'Nessuna storia. Scrivila, dettala o fotografa il foglio.'));
  corpo.appendChild(det);
  box.appendChild(corpo);
  paintListaStorie(box);
  if (storiaAperta) paintTestaStoria();
}

function paintListaStorie(box) {
  const ul = box.querySelector('.storielista');
  if (!ul) return;
  ul.textContent = '';
  const l = GWStorie.filtra(storieDati.indice, storieFiltro, storieTesto, id => storieDati.testi[id]);
  if (!l.length && storieDati.indice.some(v => !v.tolto)) ul.appendChild(el('li', 'nota', 'Nessuna storia con questo filtro.'));
  for (const v of l) {
    const li = el('li', 'idearow' + (v.id === storiaAperta ? ' on' : ''));
    const t = el('div', 'ideatesto');
    t.appendChild(el('b', 'ideatit', v.titolo));
    t.appendChild(el('small', 'ideameta', [new Date(v.creata).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }),
      v.stato === 'finita' ? 'finita' : 'bozza', v.origine === 'foto' ? 'da foto' : v.origine === 'dettata' ? 'dettata' : 'scritta',
      (v.parole || 0) + ' parole'].join(' · ')));
    li.appendChild(t);
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.addEventListener('click', () => {
      storiaAperta = v.id;
      paintStorie();
      if (!storieDati.testi[v.id] || !storieDati.testi[v.id].testo) storie.caricaTesto(v.id).then(() => paintStorie());
    });
    ul.appendChild(li);
  }
}

/* la riga in cima alla storia aperta: parole e pagine da leggere */
function paintTestaStoria() {
  const t = storieDati.testi[storiaAperta];
  const n = $('storiaParole');
  if (n && t) n.textContent = GWStorie.parole(t.testo) + ' parole';
  const p = $('storiaPagine');
  if (!p) return;
  const mie = pagine.filter(x => x.storia === storiaAperta);
  p.textContent = '';
  p.hidden = !mie.length;
  if (!mie.length) return;
  const tot = (t && t.pagine || 0) + mie.length;
  const prima = mie[0];
  const num = (t && t.pagine || 0) + 1;
  if (prima.stato === 'errore') {
    p.appendChild(el('span', '', 'Pag. ' + num + ' non letta (' + spiegaErrore(prima.errore) + ')' + (mie.length > 1 ? ' · ' + (mie.length - 1) + ' in fila' : '')));
    const r = el('button', 'btn piccolo', 'Riprova'); r.type = 'button';
    r.addEventListener('click', () => { prima.stato = 'attesa'; leggiPagine(); });
    const x = el('button', 'btn piccolo', 'Togli'); x.type = 'button';
    x.addEventListener('click', () => { pagine = pagine.filter(y => y !== prima); GWVoce.foto.togli(prima.id).catch(() => {}); paintStorie(); leggiPagine(); });
    p.appendChild(r); p.appendChild(x);
  } else p.appendChild(el('span', '', 'Leggo pag. ' + num + ' di ' + tot + '…'));
}

function paintStoria(box, id) {
  const v = voceStoria(id), t = storieDati.testi[id];
  if (!v) return;
  const ed = el('div', 'storiaed');
  ed.dataset.id = id;
  const tit = el('input', 'campo storiatit');
  tit.value = t ? t.titolo : v.titolo;
  tit.setAttribute('aria-label', 'Titolo');
  ed.appendChild(tit);
  const riga = el('div', 'storiariga');
  riga.appendChild(nodo('span', 'nota', 'storiaParole', ''));
  const st = el('button', 'chip' + (v.stato === 'finita' ? ' on' : ''), v.stato === 'finita' ? 'Finita ✓' : 'Bozza'); st.type = 'button';
  st.addEventListener('click', () => { v.stato = v.stato === 'finita' ? 'bozza' : 'finita'; segnaStoria(id); paintStorie(); });
  riga.appendChild(st);
  ed.appendChild(riga);
  if (t && t.testo_ocr) ed.appendChild(el('p', 'fascia', 'Letto dalla foto: controlla i nomi'));
  const pg = nodo('div', 'storiapagine', 'storiaPagine', '');
  ed.appendChild(pg);
  const area = el('textarea', 'campo storiatesto');
  area.value = t ? t.testo : '';
  area.placeholder = t ? 'Scrivi la storia…' : 'Carico il testo…';
  area.setAttribute('aria-label', 'Testo della storia');
  let timer = null;
  const salva = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const x = storieDati.testi[id] || (storieDati.testi[id] = { titolo: v.titolo, testo: '', agg: '' });
      x.titolo = tit.value.trim() || x.titolo;
      x.testo = area.value;
      segnaStoria(id);
      paintTestaStoria();
      paintListaStorie($('storieVista'));
    }, 800);
  };
  area.addEventListener('input', () => { const n = $('storiaParole'); if (n) n.textContent = GWStorie.parole(area.value) + ' parole'; salva(); });
  tit.addEventListener('input', salva);
  ed.appendChild(area);
  const bt = el('div', 'ideabtn');
  const ag = el('button', 'btn', '+ Aggiungi pagina da foto'); ag.type = 'button';
  ag.addEventListener('click', () => scattaPagina(id));
  const el2 = el('button', 'btn piccolo rosso', 'Elimina'); el2.type = 'button';
  el2.addEventListener('click', () => {
    if (el2.textContent !== 'Sicuro?') { el2.textContent = 'Sicuro?'; return; }
    v.tolto = true; v.agg = new Date().toISOString();
    salvaStorieLocale(); storie.segna(null); salvaAuto.cambio();
    storiaAperta = null;
    paintStorie();
    mostraUndo('Storia eliminata: ' + v.titolo, () => { delete v.tolto; v.agg = new Date().toISOString(); segnaStoria(id); paintStorie(); });
  });
  bt.appendChild(ag); bt.appendChild(el2);
  ed.appendChild(bt);
  box.appendChild(ed);
  paintTestaStoria();
}

/* ------------------------------------------------------------- avvio --- */

$('bStorie').disabled = false;
$('bStorie').classList.remove('presto');
const storiePiccolo = $('bStorie').querySelector('small');
if (storiePiccolo) storiePiccolo.remove();
$('bStorie').addEventListener('click', apriStorie);
mqLargo.addEventListener('change', () => paintStorie());
/* le pagine rimaste da leggere (app chiusa a meta'): in fila, in ordine */
GWVoce.foto.tutti().then(l => { pagine = (l || []).map(p => Object.assign(p, { stato: 'errore', errore: 'interrotta' })); paintStorie(); }).catch(() => {});
