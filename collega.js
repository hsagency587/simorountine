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

  /* ---- le copie della Routine fissa: ogni salvataggio online resta nella storia del deposito. Fra quelle degli ultimi giorni, la piu'
     recente con meno punti uno sull'altro ---- */
  window.copieRoutine = async (conta, passo) => {
    const REP = BASE.split('/contents/')[0], api = async u => { const r = await fetch(REP + u, { headers: ghHeaders(), cache: 'no-store' }); if (!r.ok) throw Object.assign(new Error('http'), { stato: r.status }); return r.json(); };
    const dal = encodeURIComponent(new Date(Date.now() - 4 * 864e5).toISOString()), storia = async f => (await api('/commits?sha=' + TASK_BRANCH + '&path=' + f + '&per_page=80&since=' + dal)).map(x => ({ sha: x.sha, q: x.commit.committer.date }));
    const apri = async (f, sha) => { const j = await api('/contents/' + f + '?ref=' + sha), c = j.content ? j.content : (await api('/git/blobs/' + j.sha)).content; return JSON.parse(await decifra(b64dec(c))); };
    const l = await storia('tasks.json'), out = new Array(l.length); let i = 0, fatti = 0;
    await Promise.all([1, 2, 3, 4, 5].map(async () => { while (i < l.length) { const n = i++; try { const d = await apri('tasks.json', l[n].sha), w = d.routine && validWeek(d.routine.week); if (w && w.sess.length > 20) out[n] = { week: w, sopra: conta(w), q: l[n].q }; } catch (e) { /* una copia illeggibile si salta */ } passo(++fatti, l.length); } }));
    let m = null; for (const x of out) if (x && (!m || x.sopra < m.sopra)) m = x; if (!m) return undefined;
    try { const g = (await storia('gw.json')).find(x => x.q <= m.q); if (g) { const d = await apri('gw.json', g.sha); if (d.pv && Array.isArray(d.pv.gioWC)) m.gioWC = d.pv.gioWC; } } catch (e) { /* resta la seconda versione di adesso */ }
    const d = new Date(m.q); m.quando = lungo(dayKey(d)) + ' alle ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return m;
  };

  /* ---- telefono e PC insieme ----
     Se online c'e' una versione che qui non si e' ancora vista, si uniscono le due: vale chi ha cambiato quella cosa
     rispetto all'ultima versione in comune; se l'hanno cambiata tutti e due, vale questo apparecchio. I testi scritti a mano nella
     Weekly Review (TESTI) invece restano tutti e due, uno sotto l'altro: quello che ho scritto non si perde. */
  const BASE_KEY = 'gwork-base-v1', base = readStore(BASE_KEY), copia = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const ug = (a, b) => JSON.stringify(a) === JSON.stringify(b), ogg = x => !!x && typeof x === 'object' && !Array.isArray(x), conId = l => Array.isArray(l) && l.every(x => x && typeof x.id === 'string');
  const TESTI = new Set(['pareri', 'pareriS', 'visT', 'probT', 'proc']);
  function insieme(b, io, loro) {
    if (io.includes(loro)) return io; if (loro.includes(io)) return loro; b = b || '';
    return io + '\n' + (b && io.startsWith(b) && loro.startsWith(b) ? loro.slice(b.length) : loro).trim();
  }
  function unisci(b, io, loro, testo) {
    if (ug(io, loro) || ug(loro, b)) return io; if (ug(io, b)) return loro;
    if (testo && !ogg(io) && !ogg(loro)) return io && loro ? insieme(b, io, loro) : io || loro;
    if (ogg(io) && ogg(loro)) { const o = {}; for (const k of new Set(Object.keys(io).concat(Object.keys(loro)))) { const v = k === 'scambio' ? window.scambio ? window.scambio.recente(io[k], loro[k]) : io[k] : unisci(ogg(b) ? b[k] : undefined, io[k], loro[k], testo || TESTI.has(k)); if (v !== undefined) o[k] = v; } return o; }
    if (conId(io) && conId(loro) && io.length + loro.length) {
      const m = l => new Map((conId(l) ? l : []).map(x => [x.id, x])), B = m(b), I = m(io), L = m(loro), out = [];
      for (const id of new Set([...I.keys(), ...L.keys()])) { const v = unisci(B.get(id), I.get(id), L.get(id)); if (v !== undefined) out.push(v); }
      return out;
    }
    return io;
  }
  /* il piano di un cliente si riconosce dal report in cui finisce: cosi' le task scritte sul PC e la visibilita' scritta sul telefono
     finiscono nello stesso piano, e non ne vince uno solo. I piani fatti prima della r127 non hanno ancora l'id */
  const conPiani = d => { for (const l of Object.values((d && d.pv && d.pv.piani) || {})) { const visti = new Set(l.map(p => p.id).filter(Boolean)); for (const p of l) if (!p.id) { let id = 'p' + finePiano(p.dal); while (visti.has(id)) id += 'b'; visti.add(id); p.id = id; } } return d; };
  const segnaBase = (n, d) => { base[n] = copia(d); if (n === 't') base.wk = copia(tstore.wkPub); try { localStorage.setItem(BASE_KEY, JSON.stringify(base)); } catch (e) { /* solo in memoria */ } };
  const T = ['tasks', 'dieta', 'limiti', 'schede', 'routine', 'clienti'], soloT = d => { const o = {}; for (const k of T) if (d[k] != null) o[k] = d[k]; return copia(o); };
  /* quello che arriva dall'altro apparecchio resta, anche se poi qui si annulla una cosa fatta prima che arrivasse */
  const statoT = () => ({ t: soloT(tstore), wk: copia(tstore.wk), wp: copia(tstore.wkPub) });
  function arrivato(era) {
    const ora = statoT(), n = ++manoN; if (ug(era, ora)) return;
    mano.set('arrivato' + n, { n: n, fai: () => { Object.assign(tstore, unisci(era.t, soloT(tstore), ora.t)); if (ug(tstore.wk, era.wk)) tstore.wk = copia(ora.wk); if (ug(tstore.wkPub, era.wp)) tstore.wkPub = copia(ora.wp); } });
    const v = [...mano.keys()].filter(x => /^arrivato\d/.test(x)); if (v.length > 8) mano.delete(v[0]);
  }
  /* le spunte online lette oggi: prima, una task di ieri non si puo' dire saltata (l'avrai spuntata sull'altro apparecchio) */
  let letteIl = ''; window.spunteDaLeggere = () => !manca() && letteIl !== oggiK();
  const lette = () => { if (letteIl === oggiK()) return; letteIl = oggiK(); tutto(); };
  let mando = null;                /* quello che parte: diventa la versione in comune se arriva */
  async function unisciTask(attesa) {
    let x = await leggi('tasks.json'); for (let i = 1; attesa && x && x.sha !== attesa && tstore.known.includes(x.sha) && i < 5; i++) { await new Promise(ok => setTimeout(ok, 600 * i)); x = await leggi('tasks.json'); }
    if (!x || x.sha === tstore.sha || tstore.known.includes(x.sha)) return;
    const d = await x.apri(), u = unisci(base.t || {}, soloT(tstore), soloT({ tasks: (d.tasks || []).map(validTask).filter(Boolean), dieta: validDieta(d.dieta), limiti: validLimiti(d.limiti), schede: schedeDieta(d), routine: validRoutine(d.routine), clienti: validClienti(d.clienti) }));
    const era = statoT(), wl = WK.valida(wkDi(d)); if (!ug(wl, tstore.wkPub) && (!base.wk || ug(tstore.wkPub, base.wk))) { if (!wkDaPubblicare()) tstore.wk = copia(wl); tstore.wkPub = wl; }
    Object.assign(tstore, u); if (u.clienti) applicaClienti(u.clienti); rememberSha(x.sha); arrivato(era); settimanaCambiata(); prCache = {}; saveLocal(); tutto(); mando = soloT(tstore);
  }
  window.unisciOnline = unisciTask;   /* la chiama pushTasks, se nel frattempo ha scritto l'altro apparecchio */

  /* ---- la riga in alto: si vede solo se c'e' un guasto ---- */
  const riga = bt('gwko', '', () => apriChiavi()); riga.hidden = true;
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
  window.salvaOra = async () => { clearTimeout(orologio); while (inCorso) await new Promise(ok => setTimeout(ok, 150)); await salva(); };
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

  /* ---- la giornata pronta per il widget: oggi e i sette giorni dopo; insieme vanno il colore dei dettagli (t) e le schede dei workout ---- */
  function perWidget() {
    const giorni = {}, schede = {};
    for (let n = 0; n < 8; n++) {
      const k = kPiu(oggiK(), n), l = routineFor(k), ch = childrenOf(k), c = dayChecks(k);
      giorni[k] = l.map((t, i) => {
        const viste = inVista(k, t), dn = righeN(t).filter(x => !viste.includes(x)), sotto = viste.map(x => [x, '']).concat(ch[i].map(e => (e.task ? [e.task.nome, e.task.desc || ''] : [e.mancata ? '' : txtB(e.txt.split('–')[0]) + ' ' + e.title, ''])).filter(x => x[0]));
        const p = { i: t.id, d: t.da, a: t.linea ? 0 : fineTappa(l, i), n: visto(k, t), f: c[t.id] ? 1 : 0, s: sotto.map(x => x[0]) };
        if (sotto.some(x => x[1])) p.x = sotto.map(x => x[1]);          /* le descrizioni delle task */
        if (dn.length) p.dn = dn;          /* la descrizione della sessione: a parte, si legge solo aprendola */
        if (allena(t)) { p.w = workoutQui(k, t) || nomeTappa(t); const sc = medDi(k, t.slot) ? { r: '', e: p.w.split(' + ').map(x => [x, '', '']) } : schedaPer(p.w); if (sc) schede[p.w] = sc;
          /* oggi il MED si sceglie anche dal widget: quale workout e', cosa c'e' adesso, e come si chiama senza */
          if (!n && t.slot != null) {
            const m = PV.med; PV.med = {}; p.m = { s: t.slot ? 1 : 0, v: '', n: visto(k, t), w: workoutQui(k, t) || nomeTappa(t) }; PV.med = m; p.m.v = medDi(k, t.slot);
            const so = schedaPer(p.m.w); if (so) schede[p.m.w] = so;
          }
        }
        return p;
      });
    }
    return { giorni: giorni, schede: schede, med: MED };
  }
  /* la scheda di un workout: { r: recupero, e: [[esercizio, quanto, gruppo]] }. Le liste di tutti i giorni nel piano
     stanno sotto una sigla e non sotto il loro nome */
  function schedaPer(nome) {
    const w = tstore.wk || {}, sc = w.schede || {}, u = x => String(x || '').trim().toLowerCase(), n = u(nome);
    const ev = [w].concat(w.prep || []).flatMap(p => [[p.mattina || WK.MATTINA_BASE, WK.MORNING]].concat((p.altre || []).map(a => [a.nome || 'Every day', WK.EV(a.id)]))).find(x => u(x[0]) === n && sc[x[1]]);
    const x = sc[Object.keys(sc).find(q => u(q) === n) || (ev && ev[1])];
    return x && (x.es || []).some(r => r[0] || r[1]) ? { r: x.rec || '', e: x.es.filter(r => r[0] || r[1]).map(r => [r[0] || '', r[1] || '', (r[2] || []).join(' · ')]) } : null;
  }

  /* GitHub per qualche secondo puo' ridare un file di prima: una versione gia' passata di qui non si riprende mai */
  const passata = sha => sha !== stato.sha && (stato.visti || []).includes(sha);
  const segnaSha = sha => { stato.sha = sha; stato.visti = (stato.visti || []).filter(x => x !== sha).concat(sha).slice(-40); };
  async function salva() {
    if (!pronto) return;
    if (inCorso) { ancora = true; return; }
    if (manca()) { segna(manca()); return; }
    inCorso = true;
    try {
      if (tstore.dirty) { await unisciTask(); mando = soloT(tstore); await pushTasks(); if (salvaErr && salvaErr !== 'no network') throw Object.assign(new Error('task'), { stato: +(/\d+/.exec(salvaErr) || [])[0] || (/reject/.test(salvaErr) ? 401 : /permission/.test(salvaErr) ? 403 : 409) }); if (!salvaErr) segnaBase('t', mando); }
      if (stato.dirty) {
        let d, prima;
        for (let giro = 0; ; giro++) {
          const x = await leggi('gw.json'); if (x && x.sha !== stato.sha && !passata(x.sha)) {
            /* prima si apre quello online, poi si guarda cosa c'e' qui: le lettere scritte in quell'attimo non si perdono */
            const l = await x.apri(); applica(unisci(conPiani(copia(base.g) || {}), conPiani(copia(gw())), conPiani(l))); segnaSha(x.sha); tutto(); }
          lette(); d = copia(gw()); prima = JSON.stringify(d);
          try { segnaSha(await scrivi('gw.json', d, stato.sha)); break; }
          catch (e) { if ((e.stato !== 409 && e.stato !== 422) || giro > 2) throw e; await new Promise(ok => setTimeout(ok, 500 * (giro + 1))); }
        }
        stato.dirty = JSON.stringify(gw()) !== prima; salvaStato(); segnaBase('g', d);
      }
      const w = Object.assign({ t: PV.mod.tinta || '' }, perWidget()), t = JSON.stringify(w);
      if (t !== widPrima || forza) { const x = await leggi('widget.json'); await scriviSicuro('widget.json', Object.assign({ v: 1, q: Date.now() }, w), x && x.sha); widPrima = t; forza = false; }
      fallito = false; salvatoAlle = fmtTime.format(new Date()); segna('');
    } catch (e) { fallito = true; guasto(e); }
    finally { inCorso = false; if (ancora || (stato.dirty && !errore)) { ancora = false; programma(); } segui(); }
  }

  /* ---- le spunte fatte sul widget ---- */
  async function spunteWidget() {
    if (!pronto || manca()) return;
    let d; try { const x = await leggi('widget-spunte.json'); if (!x || x.sha === stato.wsha) return; d = await x.apri(); stato.wsha = x.sha; salvaStato(); } catch (e) { return; }
    let cambiato = false; const sts = PV.sts = PV.sts || {};
    for (const k in d.giorni || {}) for (const id in d.giorni[k]) {
      const md = /^med:([01])$/.exec(id);
      if (md) {          /* un MED scelto sul widget; '' = torna il workout */
        const [v, quando] = d.giorni[k][id];
        if (!isEditable(k) || quando <= (sts[k + '|' + id] || 0) || !mettiMed(k, +md[1], v)) { forza = true; continue; }
        sts[k + '|' + id] = quando; cambiato = true; continue;
      }
      const [on, q] = d.giorni[k][id], t = isEditable(k) && puntoDi(k, id);
      if (!t || q <= (sts[k + '|' + id] || 0)) { forza = true; continue; }
      if (!!dayChecks(k)[id] !== !!on) { spuntaPunto(k, t, !!on); cambiato = true; }
      sts[k + '|' + id] = q;
    }
    const limite = kPiu(oggiK(), -8); for (const x in sts) if (x.slice(0, 10) < limite) delete sts[x];
    salvaPV(); if (cambiato) { tutto(); paintW(); } if (forza) programma();
  }

  /* ---- la prima volta: la settimana nuova prende il posto di quella di prima ---- */
  function primaVolta() {
    const R = window.GW_ROUTINE; if (PV.mod.vera || !R || window.GW_OSPITE) return;      /* la settimana di partenza e' di chi ha fatto l'app: a chi la prende in prestito non si mette */
    try { localStorage.setItem('gwork-prima-della-checklist', JSON.stringify({ q: new Date().toISOString(), routine: tstore.routine, tasks: tstore.tasks, checks: checks })); } catch (e) { /* resta la copia nella storia del ramo task */ }
    const copia = x => JSON.parse(JSON.stringify(x)); tstore.routine.week = copia(R.week); PV.gioWC = copia(R.gioWC);
    /* i giorni prima di oggi avevano un'altra routine: non si contano con quella nuova */
    for (const x of R.week.sess.concat(R.gioWC)) PV.dal[x.tid] = oggiK();
    /* le task gia' messe in un giorno: le ore di outreach diventano Golden Hour, il resto la sessione 2 */
    for (const x of tstore.tasks) if (!x.evento && x.giorno && x.giorno >= oggiK() && x.gws != null) x.gws = [gwsDi(x.gws).some(g => g === 0 || g === 1 || g === 5) ? 0 : 1];
    Object.assign(PV.mod, { vera: 1, noMer: 1, nomiGW: 1 }); settimanaCambiata(); prCache = {}; touch(); salvaPV(); tutto(); vaiAdesso();
  }

  /* quale app si usa lo dicono i dati (scambio.js): se l'ha cambiata l'altro apparecchio si riparte con quella, ma non mentre si scrive, si salva o ci si allena */
  let aspetto = 0;
  function segui() {
    clearTimeout(aspetto); if (!window.scambio || !window.scambio.daCambiare(PV.mod.scambio)) return;
    if (inCorso || tirando || stato.dirty || tstore.dirty || window.scambio.occupato()) { aspetto = setTimeout(segui, 1500); return; }
    window.scambio.riparti(PV.mod.scambio);
  }
  /* quello che c'e' qui e' online, o almeno scritto nel telefono: senza, una ricarica lo perderebbe (memoria piena) */
  window.gwAlSicuro = () => (!stato.dirty && !tstore.dirty) || [[TASKS_KEY, tstore], [PVK, PV], [CHECKS_KEY, checks], [ARCHIVIO_KEY, archivio], [MANCATE_KEY, mancate]].every(([k, v]) => { const x = localStorage.getItem(k); return x === JSON.stringify(v) || (!x && !Object.keys(v).length); });

  let partito = null;
  async function avvio() {
    if (partito) return partito;
    if (manca()) { segna(manca()); return; }
    return (partito = (async () => {
      try {
        lettoOnline = false; const era = statoT(); await pullTasks(); if (lettoOnline && !tstore.dirty) arrivato(era);
        if (lettoOnline && !tstore.dirty) segnaBase('t', soloT(tstore));
        if (!lettoOnline) { if (chiaveKo) throw new DOMException('', 'OperationError'); if (syncErr) throw Object.assign(new Error('x'), { stato: 401 }); return; }
        const x = await leggi('gw.json');
        /* si apre sempre: cosi' una chiave sbagliata si scopre prima di scrivere */
        const d = await (x || await leggi('tasks.json')).apri();
        if (x && passata(x.sha)) PV.mod.vera = 1;
        else if (x) {
          /* con cose non ancora salvate non si segna come vista: la unisce il salvataggio */
          if (x.sha !== stato.sha && (!stato.dirty || !stato.sha)) { applica(d); stato.dirty = false; tutto(); }
          if (!stato.dirty) { segnaSha(x.sha); segnaBase('g', d); } salvaStato(); PV.mod.vera = 1;
        }
        else primaVolta();
        if (!window.GW_OSPITE) {      /* workout, dieta e clienti di Simone, messi una volta sola: nei dati di Gabriele non ci vanno */
          if (allineaSeconda(window.GW_ROUTINE)) { salvaPV(); tutto(); }
          if (mettiProgramma()) tutto();
          if (correggiRoll()) tutto();
          if (mettiDieta()) tutto();
          if (separaClienti()) tutto();
        }
        if (sessioniAgg()) { salvaPV(); tutto(); }
        if (!stato.dirty || (x && x.sha === stato.sha)) lette();      /* con cose da salvare le legge il salvataggio, che unisce le due */
        pronto = true; segna(''); await spunteWidget(); programma(); segui();
      } catch (e) { guasto(e); }
      finally { partito = null; }
    })());
  }

  /* ---- le chiavi delle Impostazioni ---- */
  try { localStorage.removeItem('gwork-groq-v1'); } catch (e) { /* niente */ }      /* la chiave di Groq non serve piu': via dal telefono (Simone, 27 dicembre 2026) */
  const LS = { anthropic: 'gwork-anthropic-v1', github: TOKEN_KEY, dati: CHIAVE_KEY };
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
  /* il PC lasciato aperto rilegge quello che ha cambiato il telefono (e al contrario): se no, al primo tocco, ci
     riscriveva sopra la routine vecchia. Non mentre si scrive o si ha qualcosa da salvare */
  const riguarda = () => { const a = document.activeElement; if (!pronto || inCorso || tirando || stato.dirty || tstore.dirty || document.hidden || document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return; avvio(); };
  window.addEventListener('focus', riguarda);
  setInterval(() => { if (document.hidden) return; if (!pronto) avvio(); else { if (stato.dirty || tstore.dirty || fallito) { spunteWidget(); programma(); } else riguarda(); } }, 60000);
  window.unisciEventi = caricaEventi; caricaEventi(); avvio();
})();
