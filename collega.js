'use strict';
/* Il collegamento della giornata nuova ai dati veri. Gira per ultimo, dopo giornata.js.
   Task, workout, dieta, clienti e settimana restano in tasks.json, come prima. Resoconti, storie, spunte e
   scelte stanno in gw.json; widget.json e' la giornata gia' pronta per il widget; widget-spunte.json lo scrive
   il widget. Tutto sul ramo task e sempre cifrato: senza la chiave non parte niente. */
(() => {
  const BASE = TASK_API.replace(/tasks\.json$/, ''), STATO_KEY = 'gwork-gw-stato-v1';
  const MIE = new Set([PVK, CHECKS_KEY, ARCHIVIO_KEY, MANCATE_KEY]);
  const stato = Object.assign({ sha: null, dirty: false }, readStore(STATO_KEY));
  const salvaStato = () => { try { localStorage.setItem(STATO_KEY, JSON.stringify(stato)); } catch (e) { /* solo in memoria */ } };
  let applico = false, pronto = false, inCorso = false, ancora = false, orologio = 0, widPrima = '', forza = false, fallito = false, errore = '', salvatoAlle = '';

  /* ---- leggere e scrivere un file del ramo task ---- */
  async function leggi(nome) {
    const r = await fetch(BASE + nome + '?ref=' + TASK_BRANCH, { headers: ghHeaders(), cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error('http'), { stato: r.status });
    const j = await r.json();
    return { sha: j.sha, apri: async () => JSON.parse(await decifra(b64dec(j.content))) };
  }
  async function scrivi(nome, dati, sha) {
    if (!chiave) throw new Error('senza chiave non si scrive');
    const corpo = { message: nome.replace('.json', ''), content: b64enc(await cifra(JSON.stringify(dati))), branch: TASK_BRANCH };
    if (sha) corpo.sha = sha;
    const r = await fetch(BASE + nome, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders()), body: JSON.stringify(corpo) });
    if (!r.ok) throw Object.assign(new Error('http'), { stato: r.status });
    return (await r.json()).content.sha;
  }
  /* il telefono vince: se online c'e' una versione piu' nuova si riprova una volta con la sua sha */
  async function scriviSicuro(nome, dati, sha) {
    try { return await scrivi(nome, dati, sha); }
    catch (e) {
      for (let giro = 1; ; giro++) {
        if ((e.stato !== 409 && e.stato !== 422) || giro > 3) throw e;
        await new Promise(ok => setTimeout(ok, 700 * giro)); const x = await leggi(nome);
        try { return await scrivi(nome, dati, x && x.sha); } catch (e2) { e = e2; }
      }
    }
  }

  /* ---- la riga in alto: si vede solo se c'e' un guasto ---- */
  const riga = bt('gwko', '', () => vai('impostazioni')); riga.hidden = true;
  document.querySelector('.daybar').after(riga);
  function segna(t) { errore = t || ''; riga.textContent = errore; riga.hidden = !errore; const s = $('chvStato'); if (s) s.textContent = window.gwStato(); }
  window.gwStato = () => errore || (salvatoAlle ? 'Salvato alle ' + salvatoAlle : '');
  const guasto = e => segna(e && e.stato === 401 ? 'Chiave GitHub rifiutata' : e && e.stato === 403 ? 'Chiave GitHub senza permesso' : e && e.stato ? 'GitHub: errore ' + e.stato : /key missing/.test(e && e.message) ? 'Manca la chiave Crittografia' : e instanceof DOMException && e.name === 'OperationError' ? 'Chiave Crittografia sbagliata' : navigator.onLine === false || (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) ? '' : 'Non salvato: ' + String(e && e.message).slice(0, 60));
  const manca = () => (!token ? 'Manca la chiave GitHub' : !chiave ? 'Manca la chiave Crittografia' : '');

  /* ---- ogni cambio si segna e si salva da solo ---- */
  const _scrivi = writeStore;
  writeStore = (k, v) => {
    const nuovo = !applico && MIE.has(k) && localStorage.getItem(k) !== JSON.stringify(v);
    _scrivi(k, v);
    if (nuovo) { stato.dirty = true; salvaStato(); programma(); }
  };
  const _tocca = touch; touch = () => { _tocca(); programma(); };
  /* quando e' stata messa o tolta ogni spunta: serve a decidere fra app e widget */
  const _spunta = setCheck;
  setCheck = (k, id, on) => { _spunta(k, id, on); if (!applico && isEditable(k)) { (PV.sts = PV.sts || {})[k + '|' + id] = Date.now(); writeStore(PVK, PV); } };
  function programma() { clearTimeout(orologio); orologio = setTimeout(salva, 2500); }

  const gw = () => ({ v: 1, pv: PV, checks: checks, archivio: archivio, mancate: mancate });
  function applica(d) {
    if (!d || !d.pv) return;
    applico = true;
    try {
      PV = normaPV(d.pv); checks = d.checks || {}; archivio = d.archivio || {}; mancate = d.mancate || {};
      salvaPV(); salvaArch(); writeStore(CHECKS_KEY, checks); settimanaCambiata(); caricaEventi(); paintMod();
    } finally { applico = false; }
  }

  /* ---- la giornata pronta per il widget: oggi e i sette giorni dopo ---- */
  function perWidget() {
    const giorni = {};
    for (let n = 0; n < 8; n++) {
      const k = kPiu(oggiK(), n), l = routineFor(k), ch = childrenOf(k), c = dayChecks(k);
      giorni[k] = l.map((t, i) => ({
        i: t.id, d: t.da, a: t.linea ? 0 : fineTappa(l, i), n: visto(k, t), f: c[t.id] ? 1 : 0,
        s: (t.nota || '').split('\n').filter(Boolean).concat(ch[i].map(e => (e.task ? e.task.nome : e.mancata ? '' : txtB(e.txt.split('–')[0]) + ' ' + e.title)).filter(Boolean))
      }));
    }
    return giorni;
  }

  async function salva() {
    if (!pronto) return;
    if (inCorso) { ancora = true; return; }
    if (manca()) { segna(manca()); return; }
    inCorso = true;
    try {
      if (tstore.dirty) { await pushTasks(); if (salvaErr && salvaErr !== 'no network') throw Object.assign(new Error('task'), { stato: +(/\d+/.exec(salvaErr) || [])[0] || (/reject/.test(salvaErr) ? 401 : /permission/.test(salvaErr) ? 403 : 409) }); }
      if (stato.dirty) {
        const d = gw(), prima = JSON.stringify(d); stato.sha = await scriviSicuro('gw.json', d, stato.sha);
        stato.dirty = JSON.stringify(gw()) !== prima; salvaStato();
      }
      const w = perWidget(), t = JSON.stringify(w);
      if (t !== widPrima || forza) { const x = await leggi('widget.json'); await scriviSicuro('widget.json', { v: 1, q: Date.now(), giorni: w }, x && x.sha); widPrima = t; forza = false; }
      fallito = false; salvatoAlle = fmtTime.format(new Date()); segna('');
    } catch (e) { fallito = true; guasto(e); }
    finally { inCorso = false; if (ancora || (stato.dirty && !errore)) { ancora = false; programma(); } }
  }

  /* ---- le spunte fatte sul widget ---- */
  async function spunteWidget() {
    if (!pronto || manca()) return;
    let d; try { const x = await leggi('widget-spunte.json'); if (!x || x.sha === stato.wsha) return; d = await x.apri(); stato.wsha = x.sha; salvaStato(); } catch (e) { return; }
    let cambiato = false; const sts = PV.sts = PV.sts || {};
    for (const k in d.giorni || {}) for (const id in d.giorni[k]) {
      const [on, q] = d.giorni[k][id], t = isEditable(k) && puntoDi(k, id);
      if (!t || q <= (sts[k + '|' + id] || 0)) { forza = true; continue; }
      if (!!dayChecks(k)[id] !== !!on) { spuntaPunto(k, t, !!on); cambiato = true; }
      sts[k + '|' + id] = q;
    }
    const limite = kPiu(oggiK(), -8); for (const x in sts) if (x.slice(0, 10) < limite) delete sts[x];
    salvaPV(); if (cambiato) tutto(); if (forza) programma();
  }

  /* ---- la prima volta: la settimana nuova prende il posto di quella di prima ---- */
  function primaVolta() {
    const R = window.GW_ROUTINE; if (PV.mod.vera || !R) return;
    try { localStorage.setItem('gwork-prima-della-checklist', JSON.stringify({ q: new Date().toISOString(), routine: tstore.routine, tasks: tstore.tasks, checks: checks })); } catch (e) { /* resta la copia nella storia del ramo task */ }
    const copia = x => JSON.parse(JSON.stringify(x)); tstore.routine.week = copia(R.week); PV.gioWC = copia(R.gioWC);
    /* i giorni prima di oggi avevano un'altra routine: non si contano con quella nuova */
    for (const x of R.week.sess.concat(R.gioWC)) PV.dal[x.tid] = oggiK();
    /* le task gia' messe in un giorno: le ore di outreach diventano Golden Hour, il resto la sessione 2 */
    for (const x of tstore.tasks) if (!x.evento && x.giorno && x.giorno >= oggiK() && x.gws != null) x.gws = [gwsDi(x.gws).some(g => g === 0 || g === 1 || g === 5) ? 0 : 1];
    Object.assign(PV.mod, { vera: 1, noMer: 1, nomiGW: 1 }); settimanaCambiata(); prCache = {}; touch(); salvaPV(); tutto(); vaiAdesso();
  }

  let partito = null;
  async function avvio() {
    if (partito) return partito;
    if (manca()) { segna(manca()); return; }
    return (partito = (async () => {
      try {
        lettoOnline = false; await pullTasks();
        if (!lettoOnline) { if (chiaveKo) throw new DOMException('', 'OperationError'); if (syncErr) throw Object.assign(new Error('x'), { stato: 401 }); return; }
        const x = await leggi('gw.json');
        /* si apre sempre: cosi' una chiave sbagliata si scopre prima di scrivere */
        const d = await (x || await leggi('tasks.json')).apri();
        if (x) { if (x.sha !== stato.sha && (!stato.dirty || !stato.sha)) { applica(d); stato.dirty = false; tutto(); } stato.sha = x.sha; salvaStato(); PV.mod.vera = 1; }
        else primaVolta();
        pronto = true; segna(''); await spunteWidget(); programma();
      } catch (e) { guasto(e); }
      finally { partito = null; }
    })());
  }

  /* ---- le chiavi delle Impostazioni ---- */
  const LS = { groq: 'gwork-groq-v1', anthropic: 'gwork-anthropic-v1', github: TOKEN_KEY, dati: CHIAVE_KEY };
  window.chiaviVere = {
    leggi: id => { try { return localStorage.getItem(LS[id]) || ''; } catch (e) { return ''; } },
    scrivi: (id, v) => {
      try { if (v) localStorage.setItem(LS[id], v); else localStorage.removeItem(LS[id]); } catch (e) { /* solo in memoria */ }
      if (id === 'github') token = v; else if (id === 'dati') chiave = v; else return;
      chiaveKo = false; salvaErr = ''; pronto = false; loadCalendar(); avvio();
    }
  };

  /* un'altra copia dell'app ha scritto nel telefono: si riparte da quella */
  const rileggi = () => { const s = readStore(STATO_KEY); if ('sha' in s) Object.assign(stato, s); PV = normaPV(readStore(PVK)); checks = readStore(CHECKS_KEY); archivio = readStore(ARCHIVIO_KEY); mancate = readStore(MANCATE_KEY); prCache = {}; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(orologio); salva(); } else if (!inCorso) { rileggi(); tutto(); avvio(); } });
  window.addEventListener('online', avvio);
  setInterval(() => { if (document.hidden) return; if (!pronto) avvio(); else { spunteWidget(); if (stato.dirty || tstore.dirty || fallito) programma(); } }, 60000);
  window.unisciEventi = caricaEventi; caricaEventi(); avvio();
})();
