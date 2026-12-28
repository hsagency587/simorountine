/* se la Morning activity passa prima, e quando si e' toccata la pagina l'ultima volta */
let mattinaPrima = false, toccato = 0;
const mattinaOra = () => { try { return !!(parent !== window && parent.mattinaOra && parent.mattinaOra()); } catch (e) { return false; } };
const accendi = t => { t.classList.add('qui-ora'); setTimeout(() => t.classList.remove('qui-ora'), 2500); };
/* la pagina si sta aprendo: si riparte dall'alto, con l'ordine di adesso */
window.apertura = () => { if (pieno) chiudiPieno(); mattinaPrima = mattinaOra(); document.body.style.paddingBottom = ''; window.scrollTo(0, 0); paintW(); };
/* un workout a schermo intero, solo lui (Simone, 28 dicembre 2026). k: il giorno da cui viene il piano; i: il suo posto fra quelli di oggi, che
   cosi' tengono il MED anche quando cambia il nome; -1 = non e' di oggi. y e n: dove si era nella pagina, per tornarci */
let pieno = null;
function apriPieno(nome, k, da) {
  const nomi = [...document.querySelectorAll('#wlist .tab-oggi .schcapo .tabc:first-child')].map(x => x.textContent), oggi = chiaveData(today());
  pieno = { nome: nome, k: k, oggi: oggi, i: nomi.indexOf(nome), y: window.scrollY, n: [...document.querySelectorAll('#wlist .wkapre')].indexOf(da) };
  P.pieno(true); disegnaW(); window.scrollTo(0, 0); document.querySelector('.wkp-x').focus({ preventScroll: true });
}
function chiudiPieno() {
  if (!pieno) return; const { y, n } = pieno; pieno = null; P.pieno(false); disegnaW();
  /* la cornice torna bassa: prima si rimisura, poi si torna all'altezza di prima */
  void frameElement.offsetHeight; window.scrollTo(0, y); requestAnimationFrame(() => { if (!pieno) window.scrollTo(0, y); });
  const da = document.querySelectorAll('#wlist .wkapre')[n]; if (da) da.focus({ preventScroll: true });
}
window.wkApi.chiudiPieno = chiudiPieno;
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && pieno && !document.querySelector('dialog[open]')) { ev.preventDefault(); chiudiPieno(); } });
/* un nome che si tocca e apre il suo workout */
const apribile = (x, nome, k) => {
  x.classList.add('wkapre'); if (x.tagName !== 'BUTTON') { x.setAttribute('role', 'button'); x.tabIndex = 0; }
  x.addEventListener('click', () => apriPieno(nome, k, x)); if (x.tagName !== 'BUTTON') x.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); apriPieno(nome, k, x); } });
};
/* Porta a un workout preciso: se e' fra quelli di oggi va li', altrimenti lo apre a schermo intero, con sotto l'elenco fermo sul suo nome. */
window.vaiWorkout = function (nome, seServe) {
  const uguale = x => x && x.textContent.trim().toLowerCase() === nome.trim().toLowerCase(), cerca = (righe, n) => [...document.querySelectorAll(righe)].find(t => uguale(t.querySelector(n)));
  if (window.wkApi.edAperto()) window.wkApi.edChiudi();
  chiudiPieno(); anteprima = null; paintW();
  let t = cerca('#wlist .tab-i', '.schcapo .tabc'), riga = null;
  /* aperto dal tasto in basso o col dito: se si vede gia' tutto restano in cima i workout di oggi, si accende solo il bordo */
  if (seServe && t && t.classList.contains('tab-oggi') && window.scrollY + t.getBoundingClientRect().bottom <= window.innerHeight) {
    document.body.style.paddingBottom = ''; window.scrollTo(0, 0); accendi(t); return true;
  }
  if (!t) { mostra.sch = true; paintW(); t = riga = cerca('#wlist .schriga', '.schnome'); }
  const vecchio = document.getElementById('senza-scheda'); if (vecchio) vecchio.remove();
  if (!t) {
    const p = el('p', 'vuoto', nome + SENZA); p.id = 'senza-scheda';
    document.getElementById('wlist').prepend(p); window.scrollTo(0, 0); return false;
  }
  document.body.style.paddingBottom = '100vh';      /* cosi' anche l'ultimo workout arriva in cima */
  const vai = () => { if (t.isConnected) window.scrollTo(0, Math.max(0, window.scrollY + t.getBoundingClientRect().top - 12)); }; vai();
  if (riga) riga.click(); else { accendi(t); setTimeout(vai, 250); }
  return true;
};
const SENZA = ': questa scheda non ha ancora esercizi. Si scrivono da «editor».';

/* il tasto MED nella testata dei workout di oggi, a destra. Con una scelta sola la mette subito; con piu' d'una le chiede li' dentro la
   tabella, e intanto gli esercizi spariscono. Ripremuto torna il workout di prima. Il MED scelto prende il posto del workout, solo oggi: la scheda dice il suo nome */
{ const _paintOggi = paintOggi, su = (() => { try { return parent !== window && parent.scegliMed ? parent : null; } catch (e) { return null; } })(); let chiede = -1;      /* il workout che sta chiedendo quale MED */
  paintOggi = function (box, pi, k, g, titolo) {
    if (!su || anteprima) return _paintOggi(box, pi, k, g, titolo);
    const nomi = workoutDelGiorno(pi, g), med = nomi.map((n, i) => (n ? su.medOggi(i) : '')), l = nomi.map((n, i) => med[i] || n), sc = Object.assign({}, pi.schede);
    for (const m of med) if (m && !sc[m]) sc[m] = { rec: '', es: m.split(' + ').map(x => [x, '', []]) };
    _paintOggi(box, Object.assign({}, pi, { schede: sc, workout: Object.assign({}, pi.workout, { [g]: l }) }), k, g, titolo);
    let da = 0;
    for (const t of box.querySelectorAll('.tab-oggi')) {
      const c = t.querySelector('.schcapo'), nome = c.querySelector('.tabc').textContent, i = l.indexOf(nome, da); if (i < 0) continue; da = i + 1;   /* le liste di tutti i giorni no */
      const b = el('button', 'med' + (med[i] ? ' on' : ''), 'MED'); b.type = 'button'; b.setAttribute('aria-pressed', !!med[i]); b.setAttribute('aria-label', 'MED al posto di ' + nomi[i]);
      const sc_ = su.medScelte(i), una = sc_.flatMap(x => x[1]).length === 1, metti = v => { chiede = -1; su.scegliMed(i, v); };
      b.addEventListener('click', () => { if (med[i]) return metti(''); if (una) return metti(sc_[0][1][0]); chiede = chiede === i ? -1 : i; paintW(); }); c.classList.add('conmed'); c.appendChild(b);
      if (una || med[i] || chiede !== i) continue; b.setAttribute('aria-expanded', 'true'); b.classList.add('on'); t.classList.add('mscelta');
      const z = el('div', 'medq'); z.appendChild(el('p', null, 'Scegli cosa fare oggi')); for (const [q, v] of sc_.flatMap(([q, l_]) => l_.map(v => [q, v]))) {
        const r = el('button', 'medv'); r.type = 'button'; r.appendChild(el('small', null, q)); r.appendChild(el('span', null, v)); r.addEventListener('click', () => metti(v)); z.appendChild(r);
      } c.after(z);
    }
  };
}

/* la tendina WORKOUTS: i nomi in fila, divisi per tipo e col giorno accanto; un tocco apre il workout a schermo intero */
{ const TIPI = [['Calisthenics', /cali/i], ['Fascia', /fascia/i], ['Corsa e core', /corsa|core|sprint|run/i], ['Wing chun', /wing/i], ['Roll, walk e stretch', /roll|walk|stretch/i], ['Altri', /./]];
  paintSchede = function (box, pi) {
    const nomi = allenamentiDi(pi).filter(n => pi.schede[n] && (pi.schede[n].es.length || pi.schede[n].rec)), k = chiaveData(giornoPag());
    const apri = el('button', 'wkbar' + (mostra.sch ? ' open' : '')); apri.type = 'button'; apri.dataset.schroot = '1'; apri.setAttribute('aria-expanded', !!mostra.sch);
    apri.appendChild(el('span', 'wkbar-nome', 'WORKOUT')); apri.appendChild(el('span', 'wkbar-frec', '▾')); box.appendChild(apri); if (!mostra.sch) return;
    if (!nomi.length) { box.appendChild(el('p', 'vuoto', 'Il piano è ancora vuoto.')); return; }
    const lista = el('div', 'schlista'), giorni = n => SETTIMANA.filter(g => workoutDelGiorno(pi, g).includes(n)).map(g => GIORNI2_IT[g]).join(' · '), tipo = n => TIPI.findIndex(t => t[1].test(n)); box.appendChild(lista);
    TIPI.forEach(([titolo], i) => {
      const l = nomi.filter(n => tipo(n) === i).sort((a, b) => a.localeCompare(b, 'it', { numeric: true })); if (!l.length) return;
      const z = el('div', 'schgr'); lista.appendChild(z); z.appendChild(el('p', 'schtipo', titolo));
      for (const n of l) {
        const b = el('button', 'schriga'); b.type = 'button'; b.appendChild(el('span', 'schnome', n)); b.appendChild(el('span', 'schgio', giorni(n))); apribile(b, n, k); z.appendChild(b);
      }
    });
  };
}

/* il timer parte dalla riga: dove il tempo e' chiaro (pianoTimer) la quantita' ha un orologio e si tocca tutta. In un gruppo a tempo
   (Tabata, EMOM) l'orologio sta una volta sola, sul nome del gruppo. La freccia della descrizione sta accanto al nome */
{ const OROLOGIO = '<svg class="orol" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="14" r="7.5"/><path d="M12 10.5V14l2.2 1.6M9.5 2.8h5"/></svg>';
  const _righe = righeScheda;
  /* tutto dentro il tocco: il telefono fa partire il suono solo cosi' */
  const avvia = piano => {
    $('descTit').textContent = ''; $('descQta').hidden = $('descQtaRiga').hidden = true; testoDesc($('descTesto'), '', true); mostraElemento(null);
    dlgDesc.showModal(); tmrAvvia(piano); tSoloTimer = true;
  };
  const tocco = (n, nome, piano) => {
    n.classList.add('contempo'); n.setAttribute('role', 'button'); n.tabIndex = 0; n.setAttribute('aria-label', 'Avvia il timer: ' + nome); n.insertAdjacentHTML('beforeend', OROLOGIO);
    n.addEventListener('click', ev => { ev.stopPropagation(); avvia(piano); }); n.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); avvia(piano); } });
  };
  righeScheda = function (tab, sc, src, nome) {
    _righe(tab, sc, src, nome);
    const righe = [...tab.querySelectorAll('.tabr:not(.capo):not(.recgiu)')], fatti = new Set();
    sc.es.filter(r => r[0]).forEach((r, i) => {
      const riga = righe[i], f = riga.querySelector('.desfrec'), via = r[2] || []; if (f) riga.querySelector('.eti').appendChild(f);
      const piano = pianoTimer(sc, r); if (!piano) return;
      const tg = tipoDi(sc, r), gr = tg ? tg.via.length : via.findIndex(x => /tabata/i.test(x)) + 1; if (!gr) return tocco(riga.querySelector('.val'), r[0] + ', ' + r[1], piano);
      let b = riga.closest('.grpbox'); const su = () => { b = b.parentElement.closest('.grpbox'); }; for (let n = via.length; n > gr; n--) su();
      while (b && !b.querySelector(':scope > .grpeti')) su(); if (!b || fatti.has(b)) return; fatti.add(b); const e = b.querySelector(':scope > .grpeti'); tocco(e, e.textContent, piano);
    });
    return tab;
  };
}

/* l'ordine della pagina: i workout di oggi, la Morning activity, SETTIMANA e WORKOUT chiuse. Durante la Routine mattutina di quel giorno la
   Morning activity passa prima (Simone, 27 e 28 dicembre 2026) */
const giornoPag = () => { const a = anteprima && tstore.prep.find(x => x.id === anteprima); return a ? daChiave(a.dal) : today(); };
{ const _disegna = disegnaW;
  disegnaW = function () {
    _disegna(); const pag = $('wlist'), col = pag.querySelector('.col-sx'), sett = col.querySelector('.tab-w'), kOggi = chiaveData(giornoPag()), dopo = []; for (let n = sett.nextElementSibling; n; n = n.nextElementSibling) dopo.push(n);
    const p = dopo.findIndex(n => n.matches('p.grp')), matt = p < 0 ? dopo : dopo.slice(0, p), oggi = p < 0 ? [] : dopo.slice(p);
    if (!mattinaPrima || anteprima) col.append(...matt); sett.remove();
    for (const t of oggi) { const n = t.querySelector('.schcapo .tabc'); if (n) apribile(n, n.textContent, kOggi); }
    if (pieno) return soloUno(pag);
    /* la settimana nella sua tendina, uguale a WORKOUT; ogni nome apre il suo */
    const b = el('button', 'wkbar' + (mostra.sett ? ' open' : '')); b.type = 'button'; b.setAttribute('aria-expanded', !!mostra.sett); b.appendChild(el('span', 'wkbar-nome', 'SETTIMANA')); b.appendChild(el('span', 'wkbar-frec', '▾'));
    b.addEventListener('click', () => { mostra.sett = !mostra.sett; paintW(); }); const dx = pag.querySelector('.col-dx');
    if (mostra.sett) {
      sett.querySelector('.capo').remove(); dx.prepend(sett); const lun = lunedi(giornoPag()), a = anteprima && tstore.prep.find(x => x.id === anteprima);
      const giorni = SETTIMANA.map((g, i) => [g, chiaveData(piuGiorni(lun, i))]).filter(x => !a || (x[1] >= a.dal && x[1] <= a.al));
      [...sett.children].forEach((r, i) => { const [g, k] = giorni[i]; workoutDelGiorno(pianoDi(k), g).forEach((n, j) => { const c = r.children[j + 1]; if (n && c && !c.matches('.evento,.fuori')) apribile(c, n, k); }); });
    }
    dx.prepend(b);
  };
  /* la pagina con un workout solo: la testata col nome (il MED, se e' di oggi) e la ×, che resta in cima scorrendo, poi i suoi esercizi */
  function soloUno(pag) {
    const pi = pianoDi(pieno.k), lista = eLista(pieno.nome), sc = pi.schede[pieno.nome] || { rec: '', es: [] }, nome = lista ? nomeLista(pi, pieno.nome) || 'Every day' : pieno.nome;
    let t = pieno.i >= 0 && pieno.oggi === chiaveData(today()) ? pag.querySelectorAll('.tab-oggi')[pieno.i] : null;
    if (!t) { t = tabScheda(nome, sc); if (sc.es.length || sc.rec) righeScheda(t, lista ? { es: sc.es, rec: '', tipi: sc.tipi } : sc, pi.src, pieno.nome); else t.appendChild(el('p', 'vuoto', nome + SENZA)); }
    const su = el('div', 'wkp-top'), c = t.querySelector('.schcapo'), n = c.querySelector('.tabc'), x = el('button', 'wkp-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Chiudi'); x.addEventListener('click', chiudiPieno);
    const h = el('div', n.className.replace('wkapre', ''), n.textContent); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); n.replaceWith(h);
    su.append(c, x); t.classList.remove('tab-oggi'); t.classList.add('wkp'); const z = el('section', 'col'); z.append(su, t); pag.replaceChildren(z);
  }
  /* finita la Routine mattutina l'ordine cambia da solo, ma non sotto il dito: dopo cinque minuti senza toccare e senza timer aperto */
  const tocca = () => { toccato = Date.now(); }; for (const e of ['pointerdown', 'scroll', 'keydown']) window.addEventListener(e, tocca, { passive: true });
  setInterval(() => { const m = mattinaOra(); if (m !== mattinaPrima && !pieno && $('ed').hidden && !document.querySelector('dialog[open]') && Date.now() - toccato > 300000) { mattinaPrima = m; paintW(); } }, 20000);
}

mattinaPrima = mattinaOra(); paintW();
