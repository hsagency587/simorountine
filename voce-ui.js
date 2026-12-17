/* G Work — la voce nell'app (piano 6.1 e 6.2, Rilascio B).
   Il microfono al centro della barra, l'audio che non si perde, la
   trascrizione, il modello, l'esecuzione delle azioni con Annulla, il
   registro dei dettati (logs.voce[]), le chiavi in Impostazioni, Condividi.
   Script normale caricato dopo app.js, idee-ui.js e storie-ui.js: usa le loro
   funzioni e variabili (tstore, routineFor, mostraUndo, creaIdea...). */
'use strict';

/* ------------------------------------------------------------ chiavi --- */

const GROQ_KEY = 'gwork-groq-v1';
const ANTH_KEY = 'gwork-anthropic-v1';
const MODELLO_KEY = 'gwork-modello-v1';
const ANNULLA_VOCE_KEY = 'gwork-voce-annulla-v1';
const leggiLS = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const scriviLS = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* niente */ } };
const modelloScelto = () => leggiLS(MODELLO_KEY) || GWVoce.MODELLI.sonnet;

/* ------------------------------------------------ cosa sa l'app (fonte) --- */

const oraAdesso = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const sidDi = t => t.sid || t.id;

/* i blocchi di un giorno, con la fine vera */
function blocchiDi(k) {
  const r = routineFor(k);
  const out = [];
  r.forEach((t, i) => {
    if (t.linea) return;
    out.push({ id: sidDi(t), tid: t.id, nome: nomeVisto(t, k).replace(/ ●$/, ''), da: t.da, a: fineTappa(r, i),
               task: t.gws != null, gws: t.gws, slot: t.slot, i: i });
  });
  return out;
}
const bloccoDa = (k, sid) => blocchiDi(k).find(b => b.id === sid) || null;
const bloccoDaGws = (k, g) => blocchiDi(k).find(b => b.gws === g) || null;

function fonteVoce() {
  const oggi = dayKey(today());
  const w = settimana();
  const cat = id => { const c = w.cats.find(x => x.id === id); return c ? c.name : ''; };
  return {
    oggi: oggi, ora: oraAdesso(),
    blocchi: blocchiDi,
    taskDi: k => tstore.tasks.filter(x => x.giorno === k && !x.evento).map(x => {
      const b = bloccoDaGws(k, gwsDi(x.gws)[0]);
      return { id: x.id, nome: x.nome, q: x.q, qFatto: x.qFatto, blocco: b ? b.id : '?', fatta: taskFatta(x, dayChecks(k)) };
    }),
    raccolta: () => {
      const ieri = new Set(rimasteIeri().map(o => o.x.id));
      return tstore.tasks.filter(x => !x.evento && ((!x.giorno && !fattaMenu(x)) || restaIndietro(x)))
        .map(x => ({ id: x.id, nome: x.nome, rank: x.rank, q: x.q, agg: x.agg, creata: x.creata,
                     indietro: ieri.has(x.id) || restaIndietro(x) }));
    },
    clienti: CLIENTI.map(c => ({ id: c.id, nome: c.nome })),
    categorie: w.cats.map(c => ({ id: c.id, nome: c.name })),
    routine: w.sess.filter(s => !s.linea).map(s => ({ id: s.id, dow: s.day, nome: s.t, da: s.da, a: s.a, cat: cat(s.cat) })),
    idee: (typeof ideeVive === 'function' ? ideeVive() : []).slice(0, 15).map(i => ({
      id: i.id, titolo: i.titolo, minuti_fa: Math.round((Date.now() - Date.parse(i.agg || i.creata)) / 60000) })),
    pasti: k => PASTI.map(p => {
      const d = GWDate.pastoDel(cambiDate[k], p.id, tstore.dieta[p.id] || '');
      return { id: p.id, nome: NOMI_PASTO[p.pasto] || p.pasto, testo: d.testo, solo_oggi: d.soloOggi };
    }),
    esercizi: k => blocchiDi(k).filter(b => b.slot != null).map(b => {
      const nome = workoutDi(k, b.slot);
      return nome ? { scheda_id: nome, slot: b.slot, nome: nome, esercizi: eserciziScheda(nome, k, b.slot) } : null;
    }).filter(Boolean)
  };
}

/* Gli esercizi di una scheda: id = e<posizione>, con i cambi della data. */
function eserciziScheda(nome, k, slot) {
  const sc = tstore.wk && tstore.wk.schede ? tstore.wk.schede[nome] : null;
  const l = sc && Array.isArray(sc.es) ? sc.es.map((r, i) => ({ id: 'e' + i, nome: r && r[0] ? String(r[0]) : '', q: r && r[1] ? String(r[1]) : '' })) : [];
  const conCambi = k != null ? GWDate.eserciziDel(cambiDate[k], slot, l) : l;
  return conCambi.filter(e => e.nome);
}

function ctxControlli(oggi, ambito) {
  const schede = {};
  const tutte = tstore.wk && tstore.wk.schede ? tstore.wk.schede : {};
  for (const n of Object.keys(tutte)) schede[n] = new Set(eserciziScheda(n, null).map(e => e.id));
  return {
    oggi: oggi,
    blocchi: blocchiDi,
    task: new Set(tstore.tasks.map(x => x.id)),
    sess: new Set(settimana().sess.map(s => s.id)),
    categorie: new Set(settimana().cats.map(c => c.id)),
    clienti: new Set(CLIENTI.map(c => c.id)),
    idee: new Set((typeof ideeVive === 'function' ? ideeVive() : []).map(i => i.id)),
    pasti: new Set(PASTI.map(p => p.id)),
    schede: schede,
    ambito: ambito ? ambito.tipo : null,
    sessione: ambito && ambito.sessione ? ambito.sessione : null,
    /* il workout che il microfono (o il campo scritto) aveva davanti: giorno e scheda */
    workout: ambito && ambito.tipo === 'workout' && ambito.giorno ? { giorno: ambito.giorno, scheda_id: ambito.scheda_id || null } : null,
    storie: new Set(typeof storieDati !== 'undefined' ? storieDati.indice.filter(v => !v.tolto).map(v => v.id) : [])
  };
}

/* I nomi veri per la trascrizione: blocchi e clienti, presi ogni volta. */
function promptTrascrizione() {
  const nomi = [];
  for (const s of settimana().sess) if (!s.linea && nomi.indexOf(s.t) < 0) nomi.push(s.t);
  for (const c of CLIENTI) if (nomi.indexOf(c.nome) < 0) nomi.push(c.nome);
  return ('G Work, task, ' + nomi.join(', ')).slice(0, 600);
}

/* ----------------------------------------- le copie per Annulla (foto) --- */

function Foto() {
  return { task: {}, spunte: [], sess: {}, scheda: {}, dieta: {}, ov: {}, rap: {}, man: {}, idea: {}, storia: {}, storiaTesto: {} };
}
const copia = v => v == null ? null : JSON.parse(JSON.stringify(v));
function fotoTask(f, id) {
  if (id in f.task) return;
  const i = tstore.tasks.findIndex(x => x.id === id);
  f.task[id] = i < 0 ? null : { x: copia(tstore.tasks[i]), i: i };
}
function fotoSpunte(f, x) {
  if (!x || !x.giorno) return;
  for (const g of gwsDi(x.gws)) {
    const key = chiaveTask(x, g);
    if (!f.spunte.some(s => s.k === x.giorno && s.key === key)) f.spunte.push({ k: x.giorno, key: key, prima: !!dayChecks(x.giorno)[key] });
  }
}
function fotoOv(f, k, campo, sub) {
  const key = k + '|' + campo + '|' + sub;
  if (key in f.ov) return;
  const c = cambiDate[k];
  const v = c && c[campo] ? c[campo][sub] : undefined;
  f.ov[key] = v === undefined ? null : copia(v);
}
function fotoSess(f, id) {
  if (id in f.sess) return;
  const s = settimana().sess.find(x => x.id === id);
  f.sess[id] = s ? copia(s) : null;
}

/* Il pannello Workout / Dieta, se e' aperto, si ridisegna: un dettato (o il
   suo Annulla) che cambia un esercizio o un pasto si deve vedere subito li',
   non solo dopo «Vedi» o dopo aver chiuso e riaperto il pannello. */
function ridisegnaWorkout() {
  if ($('wdrawer').classList.contains('open') && typeof paintW === 'function') paintW();
}

/* Rimette le foto. Torna i giorni toccati. */
function rimettiFoto(f) {
  const giorniTask = new Set();
  for (const id of Object.keys(f.task)) {
    const v = f.task[id];
    const i = tstore.tasks.findIndex(x => x.id === id);
    if (i >= 0) { togliSpunte(tstore.tasks[i]); tstore.tasks.splice(i, 1); }
    if (v) tstore.tasks.splice(Math.min(v.i, tstore.tasks.length), 0, v.x);
  }
  for (const s of f.spunte) setCheck(s.k, s.key, s.prima);
  if (Object.keys(f.sess).length) {
    const w = settimanaDaScrivere();
    for (const id of Object.keys(f.sess)) {
      const i = w.sess.findIndex(x => x.id === id);
      if (i >= 0) w.sess.splice(i, 1);
      if (f.sess[id]) w.sess.push(f.sess[id]);
    }
    tstore.routine.week = validWeek(w) || w;
    settimanaCambiata();
    logRoutine('voce: annullato');
  }
  for (const n of Object.keys(f.scheda)) {
    if (tstore.wk.schede[n]) tstore.wk.schede[n].es = f.scheda[n];
  }
  for (const id of Object.keys(f.dieta)) tstore.dieta[id] = f.dieta[id];
  const perGiorno = {};
  for (const key of Object.keys(f.ov)) {
    const [k, campo, sub] = key.split('|');
    const g = perGiorno[k] || (perGiorno[k] = copia(cambiDate[k] || {}));
    g[campo] = g[campo] || {};
    if (f.ov[key] == null) delete g[campo][sub]; else g[campo][sub] = f.ov[key];
  }
  for (const k of Object.keys(perGiorno)) {
    const g = perGiorno[k];
    salvaCambiData(k, { sess: g.sess || {}, dieta: g.dieta || {}, workout: g.workout || {} });
  }
  for (const k of Object.keys(f.rap)) {
    if (f.rap[k]) rapporti[k] = f.rap[k]; else delete rapporti[k];
    writeStore(RAPPORTI_KEY, rapporti);
    segnaLog(k);
  }
  for (const k of Object.keys(f.man || {})) {
    if (f.man[k]) mancate[k] = f.man[k]; else delete mancate[k];
    writeStore(MANCATE_KEY, mancate);
    segnaLog(k);
  }
  for (const id of Object.keys(f.idea)) if (typeof rimettiIdea === 'function') rimettiIdea(id, f.idea[id]);
  for (const id of Object.keys(f.storia)) if (typeof rimettiStoria === 'function') rimettiStoria(id, f.storia[id]);
  for (const id of Object.keys(f.storiaTesto || {})) if (typeof rimettiTestoStoria === 'function') rimettiTestoStoria(id, f.storiaTesto[id]);
  if (Object.keys(f.scheda).length) wkCambio();
  touch();
  render(); paintDrawer(); ridisegnaWorkout();
  if (typeof paintIdee === 'function') paintIdee();
  if (typeof paintStorie === 'function') paintStorie();
  return giorniTask;
}

/* ---------------------------------------------------- eseguire le azioni --- */

const dataBreve = k => k === dayKey(today()) ? 'oggi' : k === dayKey(shift(today(), 1)) ? 'domani'
  : k === dayKey(shift(today(), -1)) ? 'ieri' : fmtDate.format(new Date(k + 'T00:00:00'));

/* Il blocco di un rapporto senza blocco detto: quello in corso, o quello
   appena finito (6.2). */
function bloccoRapporto(k) {
  const l = blocchiDi(k).filter(b => b.task);
  if (k !== dayKey(today())) return l.length ? [l[l.length - 1]] : [];
  const m = minutiAdesso();
  const ora = l.find(b => m >= b.da && m < b.a);
  if (ora) return [ora];
  const finiti = l.filter(b => b.a <= m);
  return finiti.length ? [finiti[finiti.length - 1]] : l.slice(0, 1);
}

/* Esegue un'azione gia' controllata. Torna { dice, vedi?, blocco? } o { errore }. */
function eseguiAzione(a, f, frase) {
  const oggi = dayKey(today());
  const nuovoSess = () => 'o-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  switch (a.tipo) {
    case 'aggiungi_task': {
      const b = a.giorno ? bloccoDa(a.giorno, a.tappa_id) : null;
      const x = nuovaTask(String(a.nome).trim(), b ? a.giorno : null, b ? b.gws : null);
      if (!x) return { errore: 'nome vuoto' };
      f.task[x.id] = null;
      if (Number.isInteger(a.q) && a.q >= 1 && a.q <= GWQuantita.MAX) x.q = a.q;
      if (a.rank && RANKS.indexOf(a.rank) >= 0) x.rank = a.rank;
      if (a.cliente_id) x.cliente = a.cliente_id;
      return { dice: 'task', dove: b ? b.nome + ' ' + dataBreve(a.giorno) : 'Raccolta', blocco: b ? { k: a.giorno, sid: b.id } : null };
    }
    case 'sposta_task': {
      const x = findTask(a.task_id);
      fotoTask(f, x.id); fotoSpunte(f, x);
      if (a.giorno) {
        const b = bloccoDa(a.giorno, a.tappa_id);
        mettiIn(x, { k: a.giorno, g: b.gws, nome: b.nome });
        return { dice: 'spostata', dove: b.nome + ' ' + dataBreve(a.giorno), blocco: { k: a.giorno, sid: b.id } };
      }
      togliSpunte(x); x.giorno = null; x.gws = null;
      return { dice: 'spostata', dove: 'Raccolta' };
    }
    case 'completa_task': {
      const x = findTask(a.task_id);
      fotoTask(f, x.id); fotoSpunte(f, x);
      if (x.giorno && gwsDi(x.gws).length) {
        if (!isEditable(x.giorno)) return { errore: 'giorno chiuso alle spunte' };
        setCheck(x.giorno, chiaveTask(x, gwsDi(x.gws)[0]), true);
      } else x.fatta = new Date().toISOString();
      return { dice: 'fatta: ' + x.nome };
    }
    case 'togli_task': {
      const x = findTask(a.task_id);
      if (x.evento) return { errore: 'un evento del calendario non si toglie' };
      fotoTask(f, x.id); fotoSpunte(f, x);
      togliSpunte(x);
      tstore.tasks = tstore.tasks.filter(y => y.id !== x.id);
      return { dice: 'tolta: ' + x.nome };
    }
    case 'togli_tappa_giorno': {
      const b = bloccoDa(a.giorno, a.tappa_id);
      fotoOv(f, a.giorno, 'sess', b.id);
      const sess = copia((cambiDate[a.giorno] || {}).sess || {});
      sess[b.id] = { via: true };
      salvaCambiData(a.giorno, { sess: sess });
      return { dice: 'tolto ' + b.nome + ' ' + dataBreve(a.giorno) };
    }
    case 'metti_tappa_giorno': {
      const s = a.sostituisce_id ? bloccoDa(a.giorno, a.sostituisce_id) : null;
      const da = a.da != null ? GWVoce.minuti(a.da) : s.da;
      const fine = a.a != null ? GWVoce.minuti(a.a) : s.a;
      const sess = copia((cambiDate[a.giorno] || {}).sess || {});
      if (s) { fotoOv(f, a.giorno, 'sess', s.id); sess[s.id] = { via: true }; }
      const id = nuovoSess();
      fotoOv(f, a.giorno, 'sess', id);
      sess[id] = { nuova: true, t: String(a.nome).trim().slice(0, 60), da: da, a: fine, cat: a.cat || '' };
      salvaCambiData(a.giorno, { sess: sess });
      return { dice: 'messo ' + String(a.nome).trim() + ' ' + dataBreve(a.giorno), blocco: { k: a.giorno, sid: id } };
    }
    case 'cambia_routine': {
      fotoSess(f, a.sess_id);
      const w = settimanaDaScrivere();
      const s = w.sess.find(x => x.id === a.sess_id);
      const c = a.campi;
      if (c.t) s.t = String(c.t).trim().slice(0, 80);
      if (c.da != null) s.da = GWVoce.minuti(c.da);
      if (c.a != null) s.a = GWVoce.minuti(c.a);
      if (!(s.a > s.da)) s.a = Math.min(1440, s.da + 15);
      if (c.cat) s.cat = c.cat;
      if (typeof c.nota === 'string') s.nota = c.nota;
      settimanaCambiata();
      logRoutine('voce: cambiata ' + s.t);
      return { dice: 'routine: ' + s.t };
    }
    case 'aggiungi_sessione_routine': {
      const w = settimanaDaScrivere();
      const id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      fotoSess(f, id);
      w.sess.push({ id: id, day: a.dow, da: GWVoce.minuti(a.da), a: GWVoce.minuti(a.a), t: String(a.t).trim().slice(0, 80),
                    cat: a.cat || '', nota: '', linea: false, group: '' });
      tstore.routine.week = validWeek(w) || w;
      settimanaCambiata();
      logRoutine('voce: aggiunta ' + a.t);
      return { dice: 'routine: + ' + a.t };
    }
    case 'togli_sessione_routine': {
      fotoSess(f, a.sess_id);
      const w = settimanaDaScrivere();
      const s = w.sess.find(x => x.id === a.sess_id);
      w.sess = w.sess.filter(x => x.id !== a.sess_id);
      settimanaCambiata();
      logRoutine('voce: tolta ' + (s ? s.t : a.sess_id));
      return { dice: 'routine: tolta ' + (s ? s.t : '') };
    }
    case 'cambia_esercizio': {
      const i = +String(a.esercizio_id).slice(1);
      if (a.giorno) {
        const b = blocchiDi(a.giorno).find(x => x.slot != null && workoutDi(a.giorno, x.slot) === a.scheda_id);
        if (!b) return { errore: 'quel giorno non c\'e\' la scheda ' + a.scheda_id };
        fotoOv(f, a.giorno, 'workout', String(b.slot));
        const wk = copia((cambiDate[a.giorno] || {}).workout || {});
        const cur = wk[b.slot] && Array.isArray(wk[b.slot].cambi) ? wk[b.slot].cambi.filter(c => c.esercizio !== a.esercizio_id) : [];
        const c = { esercizio: a.esercizio_id, con: String(a.con).trim() };
        if (a.serie) c.q = String(a.serie).trim();
        cur.push(c);
        wk[b.slot] = { cambi: cur };
        salvaCambiData(a.giorno, { workout: wk });
        return { dice: 'workout ' + dataBreve(a.giorno) + ': ' + c.con, vedi: 'w', blocco: { k: a.giorno, sid: b.id } };
      }
      const sc = tstore.wk.schede[a.scheda_id];
      if (!(a.scheda_id in f.scheda)) f.scheda[a.scheda_id] = copia(sc.es);
      const r = sc.es[i].slice();
      r[0] = String(a.con).trim();
      if (a.serie) r[1] = String(a.serie).trim();
      sc.es[i] = r;
      return { dice: 'scheda ' + a.scheda_id + ': ' + r[0], vedi: 'w', wk: true };
    }
    case 'cambia_dieta': {
      const p = PASTI.find(x => x.id === a.pasto_id);
      const nome = NOMI_PASTO[p.pasto] || p.pasto;
      if (a.giorno) {
        fotoOv(f, a.giorno, 'dieta', a.pasto_id);
        const d = copia((cambiDate[a.giorno] || {}).dieta || {});
        if (String(a.testo).trim()) d[a.pasto_id] = String(a.testo).trim(); else delete d[a.pasto_id];
        salvaCambiData(a.giorno, { dieta: d });
        const b = blocchiDi(a.giorno).find(x => routineFor(a.giorno)[x.i].pasto === p.pasto);
        return { dice: nome + ' ' + dataBreve(a.giorno) + ': ' + a.testo, vedi: 'd', blocco: b ? { k: a.giorno, sid: b.id } : null };
      }
      if (!(a.pasto_id in f.dieta)) f.dieta[a.pasto_id] = tstore.dieta[a.pasto_id] || '';
      tstore.dieta[a.pasto_id] = String(a.testo).trim();
      return { dice: 'dieta fissa, ' + nome + ': ' + a.testo, vedi: 'd' };
    }
    case 'rapporto': {
      const k = a.giorno || oggi;
      const bl = (a.tappe_id || []).length ? a.tappe_id.map(id => bloccoDa(k, id)).filter(Boolean) : bloccoRapporto(k);
      if (!bl.length) return { errore: 'nessun blocco per il rapporto' };
      if (!(k in f.rap)) f.rap[k] = copia(rapporti[k] || null);
      const esito = rapportoNelBlocco(k, bl, a, f);
      const ora = new Date().toISOString();
      const r = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), tappe: bl.map(b => b.tid),
                  nome: nomeBlocchi(k, bl.map(b => b.tid)), ora: ora,
                  previsto: esito.previsto, fatto: esito.fatto, testo: frase, agg: ora, voce: true };
      let punti = (Array.isArray(a.punti) ? a.punti : []).map(p => String(p || '').trim()).filter(Boolean).slice(0, GWRegistro.MAX_PUNTI);
      /* senza i punti del modello: le cose fatte, una per riga (non la frase dettata, grezza) */
      if (!punti.length) punti = esito.fatto.map(v => v.nome + (v.q > 1 ? ' ' + v.q : '')).slice(0, GWRegistro.MAX_PUNTI);
      if (punti.length) r.punti = punti;
      if (esito.tolte.length) r.tolte = esito.tolte;
      rapporti[k] = (rapporti[k] || []).concat([r]);
      writeStore(RAPPORTI_KEY, rapporti);
      segnaLog(k);
      return { dice: 'rapporto ' + bl.map(b => b.nome).join(', ') + (esito.tolte.length ? ' · tolte: ' + esito.tolte.join(', ') : ''),
               blocco: { k: k, sid: bl[0].id }, rapporto: { k: k, sid: bl[0].id } };
    }
    case 'idea_task': {
      /* come il bottone «Idea → Task», spento se l'idea e' gia' una task:
         a voce non ne nasce una seconda uguale */
      const gia = ideaDi(a.idea_id);
      if (gia && gia.task && findTask(gia.task)) return { errore: 'e\' gia\' una task' };
      if (!(a.idea_id in f.idea)) f.idea[a.idea_id] = copia(ideaDi(a.idea_id));
      const b = a.giorno ? bloccoDa(a.giorno, a.tappa_id) : null;
      const r = ideaDiventaTask(a.idea_id, b ? { k: a.giorno, g: b.gws } : null);
      if (!r) return { errore: 'idea che non c\'e\'' };
      f.task[r.x.id] = null;
      return { dice: 'task dall\'idea: ' + r.x.nome, blocco: b ? { k: a.giorno, sid: b.id } : null };
    }
    case 'chiudi_idea': {
      const i = ideaDi(a.idea_id);
      if (!i) return { errore: 'idea che non c\'e\'' };
      if (!(a.idea_id in f.idea)) f.idea[a.idea_id] = copia(i);
      idee[a.idea_id] = { id: a.idea_id, tolto: true, agg: new Date().toISOString() };
      segnaIdea(a.idea_id);
      return { dice: 'idea chiusa: ' + i.titolo };
    }
    case 'idea': {
      const i = creaIdea(a, frase);
      f.idea[i.id] = null;
      return { dice: 'idea: ' + i.titolo, idea: i.id };
    }
    case 'aggiorna_idea': {
      if (!(a.idea_id in f.idea)) f.idea[a.idea_id] = copia(ideaDi(a.idea_id));
      const i = aggiornaIdea(a.idea_id, a, frase);
      return { dice: 'idea aggiornata: ' + i.titolo, idea: i.id };
    }
    case 'storia': {
      const id = creaStoria({ titolo: a.titolo, testo: a.testo, origine: 'dettata' });
      f.storia[id] = null;
      return { dice: 'storia: ' + (a.titolo || 'senza titolo') };
    }
  }
  /* le azioni dei microfoni delle sezioni (voce-sezioni.js) */
  if (typeof eseguiAzioneSezione === 'function') { const e = eseguiAzioneSezione(a, f, frase); if (e) return e; }
  return { errore: 'azione non eseguita' };
}

/* Il rapporto dentro il blocco (Simone, mercoledi' 16 dicembre 2026):
   - le task nominate restano, spuntate, col numero fatto davvero;
   - una task nominata che sta nella Raccolta (o in un altro giorno) entra nel
     blocco, spuntata;
   - una cosa fatta che non e' una task diventa una task nuova, spuntata;
   - le task del blocco non nominate e non ancora fatte escono: tornano nella
     Raccolta e il giorno le ricorda come mancate (riga grigia; domani sono fra
     le «rimaste ieri»). Se un rapporto dopo le nomina, rientrano e non sono
     piu' mancate.
   Un giorno chiuso alle spunte non cambia: resta solo il registro.
   Un blocco senza task (una routine, un pasto) non ne prende: li' il rapporto
   non crea, non sposta e non toglie niente; restano le cose fatte e i punti.
   Torna { previsto, fatto, tolte }. */
function rapportoNelBlocco(k, bl, a, f) {
  const figli = childrenOf(k);
  const nel = [];
  for (const b of bl) for (const e of figli[b.i] || []) if (e.task && !e.task.evento) nel.push({ x: e.task, g: routineFor(k)[b.i].gws });
  const previsto = GWRegistro.previsto(nel.map(o => o.x));
  /* il numero fatto: intero; il modello a volte lo manda come testo («45») */
  const qDi = v => { const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? +v.trim() : v; return Number.isInteger(n) && n > 0 && n <= GWQuantita.MAX ? n : null; };
  const fatto = [], tolte = [];
  /* la casa delle task nuove o portate dentro: il primo blocco con le task */
  const casa = bl.find(b => routineFor(k)[b.i].gws != null) || null;
  if (!isEditable(k) || !casa) {
    for (const v of a.fatto) fatto.push({ nome: String(v.nome).trim(), q: qDi(v.q) || 1 });
    return { previsto: previsto, fatto: fatto, tolte: tolte };
  }
  const g0 = routineFor(k)[casa.i].gws;
  /* la sessione gia' segnata fatta resta fatta: le task portate dentro o
     nuove nascono fatte, e metterle nel blocco non la deve riaprire */
  const sesFatte = bl.map(b => b.tid).filter(id => dayChecks(k)[id]);
  const nominate = new Set();
  for (const v of a.fatto) {
    const q = qDi(v.q);
    let x = v.task_id ? findTask(v.task_id) : null;
    if (x && x.evento) x = null;
    if (x && nominate.has(x.id)) continue;
    if (x) {
      fotoTask(f, x.id); fotoSpunte(f, x);
      const dentro = nel.find(o => o.x.id === x.id);
      let g = dentro ? dentro.g : g0;
      if (!dentro) mettiIn(x, { k: k, g: g0, nome: casa.nome });
      /* era tornata nella Raccolta con un rapporto di prima e adesso e' fatta:
         il giorno non la ricorda piu' come mancata */
      if ((mancate[k] || []).some(m => m.id === x.id)) {
        if (!(k in f.man)) f.man[k] = copia(mancate[k] || null);
        mancate[k] = mancate[k].filter(m => m.id !== x.id);
        if (!mancate[k].length) delete mancate[k];
        writeStore(MANCATE_KEY, mancate);
      }
      /* nominata di nuovo senza numero, da gia' fatta: il numero del rapporto
         di prima resta («40/20» non torna «20») */
      if (q) x.qFatto = q; else if (!dayChecks(k)[chiaveTask(x, g)]) delete x.qFatto;
      setCheck(k, chiaveTask(x, g), true);
    } else {
      x = nuovaTask(String(v.nome).trim().slice(0, 120), k, g0);
      if (!x) continue;
      f.task[x.id] = null;
      if (q) { x.q = q; x.qFatto = q; }
      setCheck(k, chiaveTask(x, g0), true);
    }
    nominate.add(x.id);
    fatto.push({ nome: x.nome, q: q || 1 });
  }
  for (const id of sesFatte) setCheck(k, id, true);
  const spunte = dayChecks(k);
  const fuori = nel.filter(o => !nominate.has(o.x.id) && !spunte[chiaveTask(o.x, o.g)]);
  if (fuori.length) {
    if (!(k in f.man)) f.man[k] = copia(mancate[k] || null);
    for (const o of fuori) {
      fotoTask(f, o.x.id); fotoSpunte(f, o.x);
      togliSpunte(o.x);
      if (!mancate[k]) mancate[k] = [];
      mancate[k].push({ id: o.x.id, nome: o.x.nome, rank: o.x.rank, gws: [o.g] });
      o.x.giorno = null; o.x.gws = null; delete o.x.fatta;
      tolte.push(o.x.nome);
    }
    writeStore(MANCATE_KEY, mancate);
  }
  touch();
  return { previsto: previsto, fatto: fatto, tolte: tolte };
}

/* Il testo del banner: «Fatto: 2 task su domani · idea: Sito». */
function riassunto(esiti) {
  const pezzi = [];
  const task = esiti.filter(e => e.dice === 'task');
  if (task.length) {
    const dove = task.map(e => e.dove).filter((d, i, l) => l.indexOf(d) === i);
    pezzi.push((task.length === 1 ? '1 task' : task.length + ' task') + ' in ' + dove.join(', '));
  }
  const sp = esiti.filter(e => e.dice === 'spostata');
  if (sp.length) pezzi.push((sp.length === 1 ? '1 spostata' : sp.length + ' spostate') + ' in ' + sp.map(e => e.dove).filter((d, i, l) => l.indexOf(d) === i).join(', '));
  for (const e of esiti) if (e.dice && e.dice !== 'task' && e.dice !== 'spostata') pezzi.push(e.dice);
  return pezzi.join(' · ');
}

/* I blocchi toccati si illuminano per un secondo. */
function illumina(blocchi) {
  const k = viewKey;
  const sids = new Set(blocchi.filter(b => b && b.k === k).map(b => b.sid));
  if (!sids.size) return;
  for (const r of rows) {
    if (!sids.has(sidDi(r.t))) continue;
    r.el.classList.remove('luce');
    void r.el.offsetWidth;
    r.el.classList.add('luce');
    setTimeout(() => r.el.classList.remove('luce'), 1100);
  }
}

/* «Vedi»: la linguetta Workout o Dieta */
function vedi(tab) {
  if (nelPannello()) { mostraPannello('d', tab === 'w'); return; }
  openW(true);
  setTab(tab);
}

/* ------------------------------------------------- il registro dettati --- */

function fotoAnnulla() { try { return JSON.parse(localStorage.getItem(ANNULLA_VOCE_KEY) || '{}') || {}; } catch (e) { return {}; } }
function salvaFotoAnnulla(id, f) {
  const m = fotoAnnulla();
  m[id] = { f: f, quando: new Date().toISOString() };
  const ids = Object.keys(m).sort((a, b) => (m[a].quando < m[b].quando ? 1 : -1));
  for (const x of ids.slice(20)) delete m[x];
  try { localStorage.setItem(ANNULLA_VOCE_KEY, JSON.stringify(m)); } catch (e) { /* niente */ }
}


function annullaDettato(k, id) {
  const m = fotoAnnulla();
  const l = dettati[k] || [];
  const v = l.find(x => x.id === id);
  if (!v || v.annullato || !m[id]) return false;
  rimettiFoto(m[id].f);
  v.annullato = true;
  writeStore(VOCE_KEY, dettati);
  segnaLog(k);
  delete m[id];
  try { localStorage.setItem(ANNULLA_VOCE_KEY, JSON.stringify(m)); } catch (e) { /* niente */ }
  if (typeof paintStorico === 'function') paintStorico();
  return true;
}

/* ------------------------------------------------- un dettato, intero --- */

/* testo → azioni → controlli → esecuzione → banner → registro. Torna
   { stato: 'ok'|'domanda'|'niente'|'errore', errore? } */
async function eseguiFrase(frase, origine, opz) {
  const chiaveA = leggiLS(ANTH_KEY);
  if (!chiaveA) return { stato: 'errore', errore: 'chiavi' };
  const oggi = dayKey(today());
  /* il microfono di una sezione (Raccolta, Idee, Storie, Workout) fa solo le sue azioni;
     il rapporto della sessione aperta porta con se' la sessione */
  let ambito = typeof ambitoDa === 'function' ? ambitoDa(origine) : null;
  if (opz && opz.sessione) ambito = Object.assign({}, ambito || {}, { sessione: opz.sessione });
  const ctx = GWVoce.contesto(fonteVoce(), frase, ambito);
  const r = await GWVoce.capisci({ chiave: chiaveA, modello: modelloScelto(), contesto: ctx, frase: frase });
  if (!r.ok) return { stato: 'errore', errore: r.errore };
  const ctl = GWVoce.controlla(r.azioni, ctxControlli(oggi, ambito));
  const domande = ctl.buone.filter(a => a.tipo === 'domanda');
  const fare = ctl.buone.filter(a => a.tipo !== 'domanda');
  const f = Foto();
  const esiti = [];
  for (const a of fare) {
    let e;
    try { e = eseguiAzione(a, f, frase); } catch (err) { e = { errore: 'errore: ' + (err && err.message || err) }; }
    if (e.errore) ctl.scartate.push({ azione: a, motivo: e.errore }); else esiti.push(e);
  }
  const id = 'v' + Date.now().toString(36);
  const voce = { id: id, ora: new Date().toISOString(), testo: frase, origine: origine || 'mic', modello: modelloScelto(),
                 azioni: fare.filter(a => !ctl.scartate.some(s => s.azione === a)),
                 scartate: ctl.scartate.map(s => ({ tipo: s.azione && s.azione.tipo, motivo: s.motivo })),
                 domanda: domande.length ? domande.map(d => d.testo).join(' ') : undefined, annullato: false };
  dettati[oggi] = (dettati[oggi] || []).concat([voce]);
  writeStore(VOCE_KEY, dettati);
  segnaLog(oggi);
  if (esiti.length) {
    salvaFotoAnnulla(id, f);
    if (esiti.some(e => e.wk)) wkCambio(); else touch();
    render(); paintDrawer(); ridisegnaWorkout();
    if (typeof paintIdee === 'function') paintIdee();
    if (typeof paintStorie === 'function') paintStorie();
    illumina(esiti.map(e => e.blocco));
    const rap = esiti.find(e => e.rapporto);
    if (rap && typeof paintSessione === 'function' && sesId && rap.rapporto.k === viewKey) paintSessione();
  }
  const no = ctl.scartate.length ? ' · ' + ctl.scartate.length + ' non fatta: ' + ctl.scartate.map(s => s.motivo).join('; ') : '';
  if (domande.length && !esiti.length) {
    mostraUndo(domande.map(d => d.testo).join(' '), null, { lab: 'Rispondi', fai: () => avviaMic(origine, opz && opz.sessione) }, 15000);
    return { stato: 'domanda' };
  }
  if (!esiti.length) {
    mostraUndo('Non ho fatto niente' + (no || '') + ' · «' + frase.slice(0, 60) + '»', null, null, 10000);
    return { stato: 'niente' };
  }
  const vediTab = (esiti.find(e => e.vedi) || {}).vedi;
  /* un rapporto puo' togliere task dal blocco e un'idea chiusa si cancella:
     li' «Annulla» resta 15 secondi */
  const pesante = voce.azioni.some(a => a.tipo === 'rapporto' || a.tipo === 'chiudi_idea');
  mostraUndo('Fatto: ' + riassunto(esiti) + no + (domande.length ? ' · ' + domande[0].testo : ''),
             () => annullaDettato(oggi, id),
             vediTab ? { lab: 'Vedi', fai: () => vedi(vediTab) } : null, pesante ? 15000 : no ? 10000 : 7000);
  return { stato: 'ok' };
}

/* -------------------------------------------- l'audio in attesa e i giri --- */

let attesa = [];            /* gli audio in IndexedDB (senza i byte), per disegnare */
let lavorando = false;      /* la coda dell'audio sta lavorando un dettato */
let scritti = 0;            /* i rapporti scritti a mano che il modello sta leggendo */
/* «Lavoro…» sui microfoni: la coda dell'audio o un rapporto scritto. I due
   non si toccano: uno scritto che finisce non spegne la coda. */
const occupato = () => lavorando || scritti > 0;

async function rileggiAttesa() {
  try { attesa = (await GWVoce.audio.tutti()).map(x => ({ id: x.id, byte: x.byte, stato: x.stato, errore: x.errore, testo: x.testo, quando: x.quando, origine: x.origine })); }
  catch (e) { attesa = []; }
  paintAttesa();
  if (typeof paintPallino === 'function') paintPallino();
}

/* Un audio nuovo: subito in IndexedDB, poi si lavora. */
async function nuovoAudio(blob, origine, sessione, daRapporto) {
  const id = GWVoce.nuovoId(dayKey(today()), 'a');
  const c = GWVoce.controllaAudio(blob.size);
  const x = { id: id, audio: blob, tipo: blob.type || 'audio/webm', byte: blob.size, quando: new Date().toISOString(),
              origine: origine || 'mic', stato: c.ok ? 'attesa' : 'grande' };
  if (sessione) x.sessione = sessione;
  if (daRapporto) x.rapporto = true;      /* dettato dal microfono del rapporto */
  try { await GWVoce.audio.metti(x); } catch (e) { /* senza IndexedDB si prova lo stesso */ }
  await rileggiAttesa();
  if (!c.ok) { avvisoGrande(x); return; }
  await lavora(x);
}

function avvisoGrande(x) {
  mostraUndo('Audio troppo grande (' + Math.ceil(x.byte / 1048576) + ' MB, massimo 24). Non è stato trascritto. Per le camminate lunghe meglio il microfono di G Work, oppure più registrazioni brevi.',
             null, { lab: 'Salva il file', fai: () => salvaAudio(x.id) }, 15000);
}

async function salvaAudio(id) {
  const x = await GWVoce.audio.prendi(id).catch(() => null);
  if (!x || !x.audio) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(x.audio);
  a.download = 'dettato-' + x.quando.slice(0, 16).replace(/[T:]/g, '-') + '.' + GWVoce.estensione(x.tipo);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function togliAudio(id) {
  try { await GWVoce.audio.togli(id); } catch (e) { /* niente */ }
  await rileggiAttesa();
}

/* Un audio: trascrizione (una volta sola), poi il modello. */
async function lavora(x) {
  if (lavorando) return;
  lavorando = true;
  paintMic();
  try {
    let rec = x.audio ? x : await GWVoce.audio.prendi(x.id);
    if (!rec) return;
    const chiaveG = leggiLS(GROQ_KEY), chiaveA = leggiLS(ANTH_KEY);
    if (!chiaveG || !chiaveA) {
      rec.stato = 'attesa'; rec.errore = 'chiavi';
      await GWVoce.audio.metti(rec).catch(() => {});
      mostraUndo('Mancano le chiavi della voce: Menù ⋯ → Impostazioni → Voce. Il dettato resta in attesa.', null, null, 10000);
      return;
    }
    if (!rec.testo) {
      const t = await GWVoce.trascrivi({ chiave: chiaveG, audio: rec.audio, prompt: promptTrascrizione() });
      if (!t.ok) {
        rec.stato = 'attesa'; rec.errore = t.errore; rec.tentativi = (rec.tentativi || 0) + 1;
        await GWVoce.audio.metti(rec).catch(() => {});
        mostraUndo('Trascrizione non riuscita (' + spiegaErrore(t.errore) + '). Il dettato resta in attesa.', null, { lab: 'Riprova', fai: () => riprovaAttesa(true) }, 10000);
        return;
      }
      if (!t.testo) { await togliAudio(rec.id); mostraUndo('Non ho sentito niente.', null, null, 5000); return; }
      rec.testo = t.testo; rec.errore = '';
      await GWVoce.audio.metti(rec).catch(() => {});
    }
    const r = await eseguiFrase(rec.testo, rec.origine, rec.sessione ? { sessione: rec.sessione } : undefined);
    if (r.stato === 'domanda' || r.stato === 'niente') bozzaDalDettato(rec);
    if (r.stato === 'errore') {
      rec.stato = 'attesa'; rec.errore = r.errore; rec.tentativi = (rec.tentativi || 0) + 1;
      await GWVoce.audio.metti(rec).catch(() => {});
      mostraUndo('«' + rec.testo.slice(0, 50) + '…» non eseguito (' + spiegaErrore(r.errore) + '). Resta in attesa.', null, { lab: 'Riprova', fai: () => riprovaAttesa(true) }, 10000);
      return;
    }
    await GWVoce.audio.togli(rec.id).catch(() => {});
  } finally {
    lavorando = false;
    await rileggiAttesa();
    paintMic();
    /* un dettato arrivato mentre questo lavorava: parte subito, non al giro dei 60 secondi */
    const prossimo = attesa.find(y => y.stato === 'attesa' && !y.errore && y.id !== x.id);
    if (prossimo && !lavorando) lavora(prossimo).catch(() => {});
  }
}

/* Un rapporto dettato che il modello non ha salvato (una domanda, un'azione
   scartata): le parole tornano nel campo di quella sessione, con «Salva»
   accanto, come per il rapporto scritto. Se la sessione e' chiusa aspettano
   li'. Vale per il microfono del rapporto (sessione e workout) e per un
   dettato che e' il rapporto di un blocco; non per il comando generale. */
function bozzaDalDettato(rec) {
  const sua = rec.sessione && !rec.sessione.aperta ? rec.sessione : null;
  if (!(sua || rec.rapporto) || !rec.testo || typeof rimettiBozzaRap !== 'function') return;
  const o = String(rec.origine || '').split(':');
  const k = sua ? sua.giorno : o[0] === 'workout' ? o[1] : '';
  if (!k) return;
  const b = blocchiDi(k).find(x => sua ? x.id === sua.tappa_id : (o[2] !== '' && o[2] != null && x.slot === +o[2]));
  if (b) rimettiBozzaRap(k + '|' + b.tid, rec.testo);
}

const spiegaErrore = e => e === 'rete' ? 'niente rete' : e === 'chiave' ? 'chiave sbagliata' : e === 'chiavi' ? 'mancano le chiavi'
  : e === 'limite' ? 'troppe richieste, riprova fra poco' : e === 'grande' ? 'file troppo grande' : String(e || 'errore');

/* Riparte da solo quando l'app e' aperta (mai di nascosto): uno alla volta. */
async function riprovaAttesa(aMano) {
  if (lavorando || document.visibilityState === 'hidden') return;
  await rileggiAttesa();
  const l = attesa.filter(x => x.stato === 'attesa' && (aMano || x.errore !== 'chiave'));
  for (const x of l) {
    if (!aMano && x.errore === 'chiavi' && !(leggiLS(GROQ_KEY) && leggiLS(ANTH_KEY))) continue;
    await lavora(x);
    if (lavorando) break;
  }
}

/* «1 dettato in attesa · Riprova» sopra la barra */
function paintAttesa() {
  let box = $('attesaVoce');
  if (!box) {
    box = el('div', 'attesavoce');
    box.id = 'attesaVoce';
    document.body.appendChild(box);
  }
  box.textContent = '';
  const inAtt = attesa.filter(x => x.stato === 'attesa');
  const grandi = attesa.filter(x => x.stato === 'grande');
  box.hidden = !inAtt.length && !grandi.length;
  if (inAtt.length) {
    const r = el('div', 'attriga');
    r.appendChild(el('span', '', (inAtt.length === 1 ? '1 dettato in attesa' : inAtt.length + ' dettati in attesa')
      + (inAtt[0].errore ? ' (' + spiegaErrore(inAtt[0].errore) + ')' : '')));
    const b = el('button', 'btn piccolo', lavorando ? 'Lavoro…' : 'Riprova'); b.type = 'button';
    b.disabled = lavorando;
    b.addEventListener('click', () => riprovaAttesa(true));
    r.appendChild(b);
    box.appendChild(r);
  }
  for (const x of grandi) {
    const r = el('div', 'attriga');
    r.appendChild(el('span', '', 'Audio troppo grande (' + Math.ceil(x.byte / 1048576) + ' MB, massimo 24)'));
    const s = el('button', 'btn piccolo', 'Salva il file'); s.type = 'button';
    s.addEventListener('click', () => salvaAudio(x.id));
    const t = el('button', 'btn piccolo', 'Togli'); t.type = 'button';
    t.addEventListener('click', () => togliAudio(x.id));
    r.appendChild(s); r.appendChild(t);
    box.appendChild(r);
  }
}

/* nel pallino dello stato */
function statoVoce() {
  const n = attesa.filter(x => x.stato === 'attesa').length, g = attesa.filter(x => x.stato === 'grande').length;
  const v = [];
  if (n) v.push({ liv: 'giallo', t: n + (n === 1 ? ' dettato in attesa' : ' dettati in attesa') });
  if (g) v.push({ liv: 'giallo', t: g + (g === 1 ? ' audio troppo grande da togliere' : ' audio troppo grandi da togliere') });
  return v;
}

/* ------------------------------------------------------ il microfono --- */

/* l'icona del microfono, a linee: prende il colore del tasto */
const MIC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>';

let reg = null;             /* { rec, pezzi, inizio, timer, lock, stream, origine, sessione, bottone, posto, chiave } */
let avviando = false;       /* il microfono e' stato chiesto e non e' ancora arrivato: un secondo tocco non ne apre un altro */

/* Il microfono che sta registrando e' questo bottone? Uno solo diventa rosso:
   quello toccato. Un bottone ridisegnato nello stesso posto (Idee, Storie)
   prende il posto del vecchio. */
function mioMic(b) {
  if (!reg || !b) return false;
  if (reg.bottone === b) return true;
  if (reg.posto && b.dataset.posto === reg.posto && !(reg.bottone && reg.bottone.isConnected)) { reg.bottone = b; return true; }
  return false;
}
/* Si ferma da se' se quello che il microfono aveva davanti e' cambiato
   (un'altra idea, un'altra storia, un'altra sessione, la finestra chiusa).
   L'audio parte lo stesso, con l'origine presa all'inizio. */
function fermaSeCambiato(b) {
  if (!mioMic(b) || !b._chiave) return false;
  if (reg.chiave === b._chiave()) return false;
  fermaMic();
  return true;
}
const tempoReg = () => { const s = Math.floor((Date.now() - reg.inizio) / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); };

function paintMic() {
  paintMicSessione();
  const m = $('mic');
  if (!m) return;
  m.classList.toggle('registra', !!reg);
  m.classList.toggle('lavora', !reg && occupato());
  const t = m.querySelector('.mict');
  if (reg) {
    t.textContent = tempoReg();
    m.setAttribute('aria-label', 'Ferma la registrazione');
  } else {
    t.textContent = occupato() ? '…' : '';
    m.setAttribute('aria-label', 'Detta un comando');
  }
  if (typeof paintMicSezioni === 'function') paintMicSezioni();
}

/* origine: 'mic' (il microfono centrale), 'sessione' (il rapporto della sessione)
   o quella di un microfono di sezione; sessione: la sessione del rapporto
   { giorno, tappa_id, nome }, o quella che il microfono centrale aveva
   davanti ({ aperta: true, … }: il comando resta generale); bottone: il
   microfono toccato (solo quello diventa rosso) */
async function avviaMic(origine, sessione, bottone) {
  if (reg) { fermaMic(); return; }
  if (typeof origine !== 'string') origine = 'mic';
  if (!navigator.mediaDevices || !window.MediaRecorder) { mostraUndo('Questo browser non registra l\'audio.', null, null, 6000); return; }
  /* due tocchi svelti: finche' il microfono non arriva `reg` e' vuoto, e il
     secondo tocco aprirebbe una seconda registrazione che nessuno ferma */
  if (avviando) return;
  avviando = true;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { mostraUndo('Microfono non permesso: va concesso nelle impostazioni del browser.', null, null, 8000); return; }
  finally { avviando = false; }
  const tipi = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  const tipo = tipi.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined);
  reg = { rec: rec, pezzi: [], inizio: Date.now(), stream: stream, lock: null, origine: origine, sessione: sessione || null,
          bottone: bottone || null, posto: bottone ? bottone.dataset.posto || '' : '',
          chiave: bottone && bottone._chiave ? bottone._chiave() : '' };
  rec.ondataavailable = ev => { if (ev.data && ev.data.size) reg && reg.pezzi.push(ev.data); };
  rec.onstop = () => {
    const r = reg;
    reg = null;
    clearInterval(r.timer);
    r.stream.getTracks().forEach(t => t.stop());
    if (r.lock) r.lock.release().catch(() => {});
    paintMic();
    const blob = new Blob(r.pezzi, { type: rec.mimeType || tipo || 'audio/webm' });
    /* il rapporto di una sessione parte come 'sessione'; il comando generale
       con una sessione davanti (aperta) resta 'mic' */
    if (blob.size > 0) nuovoAudio(blob, r.sessione && !r.sessione.aperta ? 'sessione' : (r.origine || 'mic'), r.sessione, r.posto === 'rapporto');
  };
  rec.start(1000);
  reg.timer = setInterval(paintMic, 500);
  /* lo schermo resta acceso mentre registri */
  try { if (navigator.wakeLock) reg.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* niente */ }
  paintMic();
}
/* Il microfono dentro la linguetta Rapporto della sessione: quello che detti
   e' il rapporto di quella sessione (rapportoNelBlocco). */
function sessioneAperta() {
  if (typeof sesId === 'undefined' || !sesId) return null;
  /* sesId e' l'id della tappa del giorno; al modello va l'id del blocco */
  const b = blocchiDi(viewKey).find(x => x.tid === sesId);
  return b ? { giorno: viewKey, tappa_id: b.id, nome: b.nome } : null;
}
/* Il microfono del rapporto (#sesMic) e il segnaposto del campo accanto:
   «Cosa hai fatto?», «Registro… 0:07», «Lavoro…». Uguale per la sessione e
   per il blocco del workout. */
function paintMicSessione() {
  const b = $('sesMic'), ta = $('sesRapTesto');
  if (!b || !ta) return;
  if (fermaSeCambiato(b)) return;
  const mio = mioMic(b);
  b.classList.toggle('registra', mio);
  b.classList.toggle('lavora', !reg && occupato());
  b.disabled = !!reg && !mio;
  b.setAttribute('aria-label', mio ? 'Ferma la registrazione' : 'Detta il rapporto');
  ta.disabled = mio;
  ta.placeholder = mio ? 'Registro… ' + tempoReg() : occupato() ? 'Lavoro…' : RAP_SEGNAPOSTO;
}
/* Un tocco sul microfono del rapporto: nella sessione detta il rapporto della
   sessione; nel blocco del workout con la scheda, il rapporto del workout
   (senza scheda quel giorno fa come le altre sessioni: un rapporto a punti). */
function avviaMicSessione() {
  const b = $('sesMic');
  if (reg) { if (mioMic(b)) fermaMic(); return; }
  const t = typeof sesId !== 'undefined' && sesId ? routineFor(viewKey).find(x => x.id === sesId) : null;
  if (!t || !isEditable(viewKey)) return;
  if (haScheda(viewKey, t.slot)) { avviaMic('workout:' + viewKey + ':' + t.slot, null, b); return; }
  const s = sessioneAperta();
  if (!s) return;
  avviaMic('sessione', s, b);
}

/* Il rapporto scritto nella sessione, con le chiavi: va al modello come il
   dettato. Senza chiavi torna false e resta il rapporto semplice. Se non va
   a buon fine (niente rete, una domanda) il testo torna nel campo di quella
   sessione (chiave: giorno|sessione), non si perde. */
function rapportoScritto(testo, chiave) {
  if (!leggiLS(ANTH_KEY)) return false;
  const s = sessioneAperta();
  if (!s) return false;
  scritti++; paintMic();
  eseguiFrase(testo, 'scritto', { sessione: s }).then(r => {
    if (r.stato === 'errore') mostraUndo('Rapporto non salvato (' + spiegaErrore(r.errore) + '): il testo resta nel campo.', null, null, 8000);
    if (r.stato !== 'ok') rimettiBozzaRap(chiave, testo);
  }, () => rimettiBozzaRap(chiave, testo)).finally(() => { scritti--; paintMic(); });
  return true;
}

function fermaMic() {
  if (reg && reg.rec.state !== 'inactive') reg.rec.stop();
}

function creaMic() {
  const m = document.createElement('button');
  m.type = 'button';
  m.id = 'mic';
  m.className = 'mic';
  m.setAttribute('popover', 'manual');
  m.innerHTML = '<span class="micico" aria-hidden="true">' + MIC_SVG + '</span><span class="mict"></span>';
  m.addEventListener('click', () => {
    /* telefono chiuso, linguetta Rapporto aperta: il microfono centrale (quello
       sotto il pollice) detta quel rapporto, come il microfono piccolo accanto
       al campo. Sulla linguetta Task, e nel pannello a 884 con una sessione
       scelta, resta il comando generale ma porta con se' la sessione che
       Simone ha davanti (aperta): un rapporto che non nomina un blocco vale
       per quella, non per il blocco in corso. */
    if (!reg && sesAperta() && isEditable(viewKey)) {
      if (sesPag === 'r' && !nelPannello()) { avviaMicSessione(); return; }
      if (!nelPannello() || sesScelta) {
        const s = sessioneAperta();
        if (s) { avviaMic('mic', Object.assign({ aperta: true }, s)); return; }
      }
    }
    avviaMic('mic');
  });
  document.body.appendChild(m);
  if (typeof m.showPopover === 'function') { try { m.showPopover(); } catch (e) { /* niente */ } }
  paintMic();
}

/* ------------------------------------------------------ Impostazioni --- */

function apriVoceImp() {
  const g = $('groqInput'), a = $('anthInput'), id = $('modelloInput');
  if (!g) return;
  g.value = leggiLS(GROQ_KEY);
  a.value = leggiLS(ANTH_KEY);
  const mod = modelloScelto();
  id.value = mod;
  paintSceltaModello(mod);
  $('voceStato').textContent = (leggiLS(GROQ_KEY) ? 'Groq ok' : 'Groq manca') + ' · ' + (leggiLS(ANTH_KEY) ? 'Anthropic ok' : 'Anthropic manca') + ' · modello ' + mod;
}
function paintSceltaModello(mod) {
  for (const b of document.querySelectorAll('#modelloScelta [data-mod]')) {
    const on = GWVoce.MODELLI[b.dataset.mod] === mod;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
function agganciaImpostazioni() {
  if (!$('groqInput')) return;
  document.querySelectorAll('#modelloScelta [data-mod]').forEach(b => b.addEventListener('click', () => {
    $('modelloInput').value = GWVoce.MODELLI[b.dataset.mod];
    paintSceltaModello($('modelloInput').value);
  }));
  $('modelloInput').addEventListener('input', () => paintSceltaModello($('modelloInput').value.trim()));
  $('impostazioniForm').addEventListener('submit', () => {
    scriviLS(GROQ_KEY, $('groqInput').value.trim());
    scriviLS(ANTH_KEY, $('anthInput').value.trim());
    const mod = $('modelloInput').value.trim();
    scriviLS(MODELLO_KEY, mod && mod !== GWVoce.MODELLI.sonnet ? mod : '');
    riprovaAttesa(false);
  });
  const vecchia = openImpostazioni;
  openImpostazioni = function () { apriVoceImp(); vecchia(); };
}

/* --------------------------------------------------------- Condividi --- */

/* Un audio condiviso da Android arriva al service worker, che lo mette in
   IndexedDB e apre ./?shared=1: qui si lavora. */
async function dalCondividi() {
  const u = new URL(location.href);
  if (!u.searchParams.has('shared')) return;
  u.searchParams.delete('shared');
  history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
  await rileggiAttesa();
  const x = attesa.find(a => a.origine === 'condividi' && a.stato === 'grande');
  if (x) { avvisoGrande(x); return; }
  riprovaAttesa(true);
}

/* ------------------------------------------------------------- avvio --- */

creaMic();
if ($('sesMic')) {
  /* il microfono del rapporto: stessa icona; ricorda quale sessione aveva davanti */
  $('sesMic').querySelector('.micpicico').innerHTML = MIC_SVG;
  $('sesMic').dataset.posto = 'rapporto';
  $('sesMic')._chiave = () => viewKey + '|' + (sesAperta() ? sesId : '');
  paintMicSessione();
}
agganciaImpostazioni();
rileggiAttesa().then(() => { dalCondividi(); setTimeout(() => riprovaAttesa(false), 3000); });
window.addEventListener('online', () => riprovaAttesa(false));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') riprovaAttesa(false); });
setInterval(() => { if (attesa.some(x => x.stato === 'attesa')) riprovaAttesa(false); }, 60000);
