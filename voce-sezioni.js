/* G Work — i microfoni delle sezioni, il rapporto del workout, l'ora vera
   della sveglia.
   - Un microfono piccolo nella Raccolta, nelle Idee, nelle Storie e nel
     pannello Workout. Ognuno manda il dettato con la sua «origine»: il
     modello fa solo le azioni di quella sezione (GWVoce.AMBITI). Il microfono
     centrale resta per tutto.
   - Il rapporto del workout: nel blocco del workout, linguetta Rapporto, con
     lo stesso modulo della sessione (paintRapporto in app.js). Si vede la
     scheda del giorno (con i cambi di quel giorno); si dice se e' stata
     seguita o cosa e' cambiato. Va nel registro del giorno come gli altri
     rapporti, quindi nello Storico. Un blocco del workout senza scheda quel
     giorno (haScheda in app.js) fa il rapporto a punti, come una sessione
     senza task.
   - La sveglia: accanto all'ora fissa, un campo con l'ora vera (logs.sveglia).
   Script normale caricato dopo voce-ui.js: usa le sue funzioni (avviaMic,
   eseguiFrase, eserciziScheda, blocchiDi, copia...) e quelle di app.js. */
'use strict';

/* ------------------------------------------------- l'ambito di un dettato --- */

/* origine → ambito per GWVoce.contesto e per i controlli.
   'raccolta' · 'idee' · 'idee:<id>' · 'storie' · 'storie:<id>' ·
   'workout' · 'workout:<giorno>:<slot>' */
function ambitoDa(origine) {
  const o = String(origine || '');
  const [tipo, a, b] = o.split(':');
  if (tipo === 'raccolta') return { tipo: 'raccolta' };
  if (tipo === 'idee') {
    const tutte = typeof ideeVive === 'function' ? ideeVive() : [];
    const i = a ? tutte.find(x => x.id === a) : null;
    return { tipo: 'idee', idea: i ? { id: i.id, titolo: i.titolo, testo: i.testo_ordinato } : null };
  }
  if (tipo === 'storie') {
    const v = a && typeof voceStoria === 'function' ? voceStoria(a) : null;
    const t = v ? storieDati.testi[a] : null;
    return { tipo: 'storie', storia: v ? { id: v.id, titolo: (t && t.titolo) || v.titolo, testo: t ? t.testo : '' } : null };
  }
  if (tipo === 'workout') {
    const k = a || dayKey(today());
    const slot = b != null && b !== '' ? +b : null;
    return { tipo: 'workout', giorno: k, scheda_id: slot != null ? workoutDi(k, slot) || null : null };
  }
  return null;
}

/* --------------------------------------------------- i microfoni piccoli --- */

/* Un microfono piccolo: origine() dice da dove detta, al momento del tocco.
   posto: il nome del suo posto (uno per sezione), per ritrovarlo se la
   sezione si ridisegna mentre registra. sessione(), se c'e', dice quando il
   dettato e' il rapporto di un blocco (come dal microfono del rapporto). */
function micPiccolo(origine, etichetta, posto, sessione) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'micpic';
  b.title = etichetta;
  b.dataset.posto = posto;
  b.innerHTML = '<span class="micpicico" aria-hidden="true">' + MIC_SVG + '</span>';
  b.addEventListener('click', ev => {
    ev.stopPropagation();
    if (reg) { if (mioMic(b)) fermaMic(); return; }
    avviaMic(origine(), sessione ? sessione() : null, b);
  });
  b._origine = origine;
  b._chiave = origine;       /* se cambia mentre registra (un'altra idea, un'altra storia), si ferma */
  b._etichetta = etichetta;
  paintUnMic(b);
  return b;
}

function paintUnMic(b) {
  if (fermaSeCambiato(b)) return;
  const mio = mioMic(b);
  b.classList.toggle('registra', mio);
  b.classList.toggle('lavora', !reg && occupato());
  b.disabled = !!(reg && !mio);
  b.setAttribute('aria-label', mio ? 'Ferma la registrazione' : b._etichetta || '');
}

/* chiamata da paintMic() di voce-ui.js; il microfono del rapporto ha il suo disegno */
function paintMicSezioni() {
  for (const b of document.querySelectorAll('.micpic')) if (b.id !== 'sesMic') paintUnMic(b);
}

/* --- la Raccolta: accanto a «Nuova task…» --- */
(function micRaccolta() {
  const campo = $('nuovaRapida');
  if (!campo || campo.parentNode.classList.contains('rigamic')) return;
  const riga = document.createElement('div');
  riga.className = 'rigamic';
  campo.parentNode.insertBefore(riga, campo);
  riga.appendChild(campo);
  riga.appendChild(micPiccolo(() => 'raccolta', 'Detta le task', 'raccolta'));
})();

/* --- Idee e Storie: in testa alla sezione (o accanto a «← Idee») --- */
function mettiMicSezione(box, origine, etichetta, posto) {
  if (!box || box.querySelector('.micpic')) return;
  const testa = box.querySelector('.sttesta');
  const m = micPiccolo(origine, etichetta, posto);
  /* sempre l'ultimo a destra della sua riga */
  if (testa) { testa.appendChild(m); return; }
  const primo = box.firstElementChild;
  if (!primo) return;
  const riga = el('div', 'sttesta');
  box.insertBefore(riga, primo);
  riga.appendChild(primo);
  riga.appendChild(m);
}
if (typeof paintIdee === 'function') {
  const prima = paintIdee;
  paintIdee = function () {
    prima.apply(this, arguments);
    mettiMicSezione($('ideeVista'), () => 'idee' + (ideaAperta ? ':' + ideaAperta : ''), 'Detta un\'idea, o cambia quella aperta', 'idee');
  };
}
if (typeof paintStorie === 'function') {
  const prima = paintStorie;
  paintStorie = function () {
    prima.apply(this, arguments);
    mettiMicSezione($('storieVista'), () => 'storie' + (storiaAperta ? ':' + storiaAperta : ''), 'Detta una storia, o cambia quella aperta', 'storie');
  };
}

/* --- il pannello Workout: accanto alle linguette, solo su Workout --- */
(function micWorkout() {
  const tab = $('tabD');
  if (!tab) return;
  /* il blocco del workout di oggi: il primo con la scheda; se nessuno ce l'ha, il primo */
  const oggiWk = () => { const k = dayKey(today()), bb = blocchiDi(k).filter(x => x.slot != null);
    return { k: k, b: bb.find(x => haScheda(k, x.slot)) || bb[0] || null }; };
  const m = micPiccolo(() => { const o = oggiWk(); return 'workout:' + o.k + ':' + (o.b ? o.b.slot : ''); },
    'Detta il rapporto del workout o un cambio degli esercizi', 'workout',
    /* oggi quel blocco non ha una scheda: il dettato e' il suo rapporto a
       punti, come dal microfono del rapporto di una sessione senza task */
    () => { const o = oggiWk(); return o.b && !haScheda(o.k, o.b.slot) ? { giorno: o.k, tappa_id: o.b.id, nome: o.b.nome } : null; });
  m.id = 'wMic';
  tab.after(m);
  const vecchia = setTab;
  setTab = function (t) { vecchia.apply(this, arguments); m.hidden = wTab !== 'w'; };
  m.hidden = wTab !== 'w';
})();

/* ------------------------------------------------ il rapporto del workout --- */

/* La scheda del giorno di un blocco del workout: [{ nome, q, cambiato }] */
function schedaDelGiorno(k, slot) {
  const nome = workoutDi(k, slot);
  return { nome: nome || '', esercizi: nome ? eserciziScheda(nome, k, slot).map(e => ({ nome: e.nome, q: e.q || '', cambiato: !!e.cambiato })) : [] };
}

/* Un rapporto del workout nuovo (dalla voce o scritto senza chiavi). */
function nuovoRapportoWorkout(k, b, campi, frase) {
  const sc = schedaDelGiorno(k, b.slot);
  const ora = new Date().toISOString();
  const r = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), tappe: [b.tid],
              nome: nomeBlocchi(k, [b.tid]), ora: ora,
              previsto: [], fatto: [], testo: frase, agg: ora,
              workout: { scheda: sc.nome, esercizi: sc.esercizi, seguita: campi.seguita, nota: campi.nota || '' } };
  if (campi.voce) r.voce = true;
  const punti = (Array.isArray(campi.punti) ? campi.punti : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, GWRegistro.MAX_PUNTI);
  if (punti.length) r.punti = punti;
  rapporti[k] = (rapporti[k] || []).concat([r]);
  writeStore(RAPPORTI_KEY, rapporti);
  segnaLog(k);
  return r;
}

/* Scritto a mano nel rapporto del workout (salvaRapporto in app.js): con le
   chiavi lo capisce il modello come un dettato; senza, resta come nota. Se
   non va a buon fine il testo torna nel campo (chiave: giorno|sessione). */
function salvaRapportoWorkout(testo, k, slot, chiave) {
  if (leggiLS(ANTH_KEY)) {
    scritti++; paintMic();
    eseguiFrase(testo, 'workout:' + k + ':' + slot).then(r => {
      if (r.stato === 'errore') mostraUndo('Rapporto non salvato (' + spiegaErrore(r.errore) + '): il testo resta nel campo.', null, null, 8000);
      if (r.stato !== 'ok') rimettiBozzaRap(chiave, testo);
      render();
    }, () => rimettiBozzaRap(chiave, testo)).finally(() => { scritti--; paintMic(); });
    return;
  }
  const b = blocchiDi(k).find(x => x.slot === slot);
  if (!b) return;
  const r = nuovoRapportoWorkout(k, b, { seguita: null, nota: testo }, testo);
  render();
  mostraUndo('Rapporto salvato', () => {
    rapporti[k] = (rapporti[k] || []).filter(v => v.id !== r.id);
    if (!rapporti[k].length) delete rapporti[k];
    writeStore(RAPPORTI_KEY, rapporti);
    segnaLog(k);
    render();
  });
}

/* ---------------------------------------- le azioni dei nuovi microfoni --- */

/* Chiamata da eseguiAzione() di voce-ui.js per i tipi che non conosce. */
function eseguiAzioneSezione(a, f, frase) {
  const oggi = dayKey(today());
  if (a.tipo === 'rapporto_workout') {
    const k = a.giorno || oggi;
    const b = blocchiDi(k).find(x => x.slot != null && workoutDi(k, x.slot) === a.scheda_id);
    if (!b) return { errore: 'quel giorno non c\'e\' la scheda ' + a.scheda_id };
    if (!isEditable(k)) return { errore: 'giorno chiuso' };
    if (!(k in f.rap)) f.rap[k] = copia(rapporti[k] || null);
    nuovoRapportoWorkout(k, b, { seguita: a.seguita === true, nota: String(a.testo || '').trim(), punti: a.punti, voce: true }, frase);
    return { dice: 'rapporto ' + a.scheda_id + (a.seguita === true ? ': scheda seguita' : ''), blocco: { k: k, sid: b.id } };
  }
  if (a.tipo === 'aggiorna_storia') {
    const t = storieDati.testi[a.storia_id];
    const v = voceStoria(a.storia_id);
    if (!t || !v) return { errore: 'storia senza testo' };
    /* se la storia e' aperta, prima si prende quello che c'e' scritto adesso */
    const area = document.querySelector('.storiaed[data-id="' + a.storia_id + '"] .storiatesto');
    if (area) t.testo = area.value;
    if (!(a.storia_id in f.storiaTesto)) f.storiaTesto[a.storia_id] = { titolo: t.titolo, testo: t.testo };
    if (String(a.testo || '').trim()) t.testo = String(a.testo).trim();
    else t.testo = (String(t.testo || '').replace(/\s+$/, '') + '\n\n' + String(a.aggiunta_ordinata).trim()).replace(/^\s+/, '');
    segnaStoria(a.storia_id);
    if (area) area.value = t.testo;
    return { dice: 'storia: ' + (t.titolo || v.titolo) };
  }
  return null;
}

/* Annulla di aggiorna_storia: il testo di prima */
function rimettiTestoStoria(id, prima) {
  const t = storieDati.testi[id];
  if (!t || !prima) return;
  t.testo = prima.testo;
  t.titolo = prima.titolo;
  segnaStoria(id);
  const area = document.querySelector('.storiaed[data-id="' + id + '"] .storiatesto');
  if (area) area.value = t.testo;
}

/* ------------------------------------------------ l'ora vera della sveglia --- */

const eSveglia = t => /sveglia/i.test(nomeTappa(t));

function campoSveglia(k) {
  const i = document.createElement('input');
  i.type = 'time';
  i.className = 'sveglia-vera';
  i.value = sveglie[k] || '';
  i.disabled = !isEditable(k);
  i.setAttribute('aria-label', 'Ora vera della sveglia');
  i.addEventListener('click', ev => ev.stopPropagation());
  i.addEventListener('change', () => {
    if (!isEditable(k)) return;
    const v = /^\d{2}:\d{2}$/.test(i.value) ? i.value : '';
    if (v) sveglie[k] = v; else delete sveglie[k];
    writeStore(SVEGLIE_KEY, sveglie);
    segnaLog(k);
  });
  return i;
}

/* dopo ogni disegno della giornata: il campo nel blocco della sveglia */
{
  const prima = render;
  render = function () {
    prima.apply(this, arguments);
    if (vista !== 'day') return;
    for (const r of rows) {
      if (r.t.linea || !eSveglia(r.t) || r.el.querySelector('.sveglia-vera')) continue;
      const row = r.el.querySelector('.row');
      if (!row) continue;
      const ora = row.querySelector('.bt');
      const c = campoSveglia(viewKey);
      if (ora) ora.after(c); else row.appendChild(c);
    }
  };
  render();
}
