/* se la Morning activity passa prima, e quando si e' toccata la pagina l'ultima volta */
let mattinaPrima = false, toccato = 0;
const mattinaOra = () => { try { return !!(parent !== window && parent.mattinaOra && parent.mattinaOra()); } catch (e) { return false; } };
const accendi = t => { t.classList.add('qui-ora'); setTimeout(() => t.classList.remove('qui-ora'), 2500); };
/* la pagina si sta aprendo: si riparte dall'alto, con l'ordine di adesso */
window.apertura = () => { mattinaPrima = mattinaOra(); document.body.style.paddingBottom = ''; window.scrollTo(0, 0); paintW(); };
/* Porta a un workout preciso: se e' fra quelli di oggi va li', altrimenti apre WORKOUTS solo su quello. */
window.vaiWorkout = function (nome, seServe) {
  const cerca = () => [...document.querySelectorAll('#wlist .tab-i')].find(t => { const c = t.querySelector('.schcapo .tabc'); return c && c.textContent.trim().toLowerCase() === nome.trim().toLowerCase(); });
  if (window.wkApi.edAperto()) window.wkApi.edChiudi();
  anteprima = null; paintW();
  let t = cerca();
  /* aperto dal tasto in basso o col dito: se si vede gia' tutto restano in cima i workout di oggi, si accende solo il bordo */
  if (seServe && t && t.classList.contains('tab-oggi') && window.scrollY + t.getBoundingClientRect().bottom <= window.innerHeight) {
    document.body.style.paddingBottom = ''; window.scrollTo(0, 0); accendi(t); return true;
  }
  if (!t) { mostra.sch = true; mostra.solo = nome; paintW(); t = cerca(); }
  const vecchio = document.getElementById('senza-scheda'); if (vecchio) vecchio.remove();
  if (!t) {
    mostra.solo = ''; paintW();
    const p = el('p', 'vuoto', nome + ': questa scheda non ha ancora esercizi. Si scrivono da «editor».'); p.id = 'senza-scheda';
    document.getElementById('wlist').prepend(p); window.scrollTo(0, 0); return false;
  }
  document.body.style.paddingBottom = '100vh';      /* cosi' anche l'ultimo workout arriva in cima */
  accendi(t);
  const vai = () => window.scrollTo(0, Math.max(0, window.scrollY + t.getBoundingClientRect().top - 12)); vai(); setTimeout(vai, 250);
  return true;
};

const medSc = {};      /* i MED scritti a parole: non stanno nel piano, ma i loro esercizi si aprono lo stesso */
/* il tasto MED nella testata dei workout di oggi, a destra. Con una scelta sola la mette subito; con piu' d'una le chiede li' dentro la
   tabella, e intanto gli esercizi spariscono. Ripremuto torna il workout di prima. Il MED scelto prende il posto del workout, solo oggi: la scheda dice il suo nome */
{ const _paintOggi = paintOggi, su = (() => { try { return parent !== window && parent.scegliMed ? parent : null; } catch (e) { return null; } })(); let chiede = -1;      /* il workout che sta chiedendo quale MED */
  paintOggi = function (box, pi, k, g, titolo) {
    if (!su || anteprima) return _paintOggi(box, pi, k, g, titolo);
    const nomi = workoutDelGiorno(pi, g), med = nomi.map((n, i) => (n ? su.medOggi(i) : '')), l = nomi.map((n, i) => med[i] || n), sc = Object.assign({}, pi.schede);
    for (const m of med) if (m && !sc[m]) sc[m] = medSc[m] = { rec: '', es: m.split(' + ').map(x => [x, '', []]) };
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

/* la tendina WORKOUTS: i nomi in fila, divisi per tipo e col giorno accanto; un tocco apre la scheda li' sotto, una alla volta */
{ const TIPI = [['Calisthenics', /cali/i], ['Fascia', /fascia/i], ['Corsa e core', /corsa|core|sprint|run/i], ['Wing chun', /wing/i], ['Roll, walk e stretch', /roll|walk|stretch/i], ['Altri', /./]];
  paintSchede = function (box, pi) {
    const nomi = allenamentiDi(pi).filter(n => pi.schede[n] && (pi.schede[n].es.length || pi.schede[n].rec)), solo = n => { mostra.solo = n; salvaMostra(); paintW(); };
    const apri = el('button', 'wkbar' + (mostra.sch ? ' open' : '')); apri.type = 'button'; apri.dataset.schroot = '1'; apri.setAttribute('aria-expanded', !!mostra.sch);
    apri.appendChild(el('span', 'wkbar-nome', 'WORKOUT')); apri.appendChild(el('span', 'wkbar-frec', '▾')); box.appendChild(apri); if (!mostra.sch) return;
    if (!nomi.length) { box.appendChild(el('p', 'vuoto', 'Il piano è ancora vuoto.')); return; }
    const lista = el('div', 'schlista'), giorni = n => SETTIMANA.filter(g => workoutDelGiorno(pi, g).includes(n)).map(g => GIORNI2_IT[g]).join(' · '), tipo = n => TIPI.findIndex(t => t[1].test(n)); box.appendChild(lista);
    TIPI.forEach(([titolo], i) => {
      const l = nomi.filter(n => tipo(n) === i).sort((a, b) => a.localeCompare(b, 'it', { numeric: true })); if (!l.length) return;
      const z = el('div', 'schgr'); lista.appendChild(z); z.appendChild(el('p', 'schtipo', titolo));
      for (const n of l) {
        if (n !== mostra.solo) { const b = el('button', 'schriga'); b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.appendChild(el('span', 'schnome', n)); b.appendChild(el('span', 'schgio', giorni(n))); b.addEventListener('click', () => solo(n)); z.appendChild(b); continue; }
        const t = tabScheda(n, pi.schede[n]), c = t.querySelector('.schcapo'), nm = c.querySelector('.tabc'), chiudi = ev => { if (!ev.target.closest('button')) solo(''); };
        t.classList.add('schape'); nm.setAttribute('role', 'button'); nm.tabIndex = 0; nm.setAttribute('aria-expanded', 'true'); nm.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); solo(''); } }); c.addEventListener('click', chiudi);
        z.appendChild(righeScheda(t, pi.schede[n], pi.src, n));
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
      righe[i].dataset.desces = JSON.stringify([src, nome, sc.es.indexOf(r)]);      /* ogni esercizio si apre, anche senza descrizione */
      const riga = righe[i], f = riga.querySelector('.desfrec'), via = r[2] || []; if (f) riga.querySelector('.eti').appendChild(f);
      /* una riga sola (Simone, 28 dicembre 2026): nome e quantita' in un pezzo loro, che si accorcia coi tre punti. --car: quanti caratteri della
         quantita' restano sempre, anche con un nome lunghissimo */
      for (const c of riga.querySelectorAll('.tabc')) { const t = el('span', 'testo'); t.append(...[...c.childNodes].filter(n => n.nodeType === 3)); c.prepend(t); }
      if (r[1]) riga.style.setProperty('--car', Math.min(r[1].length, 5));
      const piano = pianoTimer(sc, r); if (!piano) return;
      const tg = tipoDi(sc, r), gr = tg ? tg.via.length : via.findIndex(x => /tabata/i.test(x)) + 1; if (!gr) return tocco(riga.querySelector('.val'), r[0] + ', ' + r[1], piano);
      let b = riga.closest('.grpbox'); const su = () => { b = b.parentElement.closest('.grpbox'); }; for (let n = via.length; n > gr; n--) su();
      while (b && !b.querySelector(':scope > .grpeti')) su(); if (!b || fatti.has(b)) return; fatti.add(b); const e = b.querySelector(':scope > .grpeti'); tocco(e, e.textContent, piano);
    });
    return tab;
  };
}

/* un esercizio toccato si apre a schermo intero (Simone, 28 dicembre 2026): la finestra e' quella della descrizione, e mentre e' aperta la
   cornice copre tutta l'app. In cima il nome e la ×, che resta li' scorrendo; sotto quantita' e gruppo, il timer, il video, il testo */
{ const su = el('div', 'desctop'), x = $('descChiudi'), vecchi = x.parentElement; $('descTit').before(su); su.append($('descTit'), x); vecchi.remove();
  x.className = 'descx'; x.textContent = '×'; x.setAttribute('aria-label', 'Chiudi');
  const _apri = apriDesc;
  apriDesc = function (src, nome, i) {
    const vere = schedeDi, sc = vere(src)[nome] || medSc[nome]; if (!sc) return;
    schedeDi = s => (vere(s)[nome] ? vere(s) : medSc); try { _apri(src, nome, i); } finally { schedeDi = vere; }
    const q = sc.es[i][1], n = $('descQta'); if (q && n.textContent.startsWith(q)) { const resto = n.textContent.slice(q.length).replace(/^\s*·\s*/, ''); n.replaceChildren(el('b', null, q)); if (resto) n.append(el('span', null, resto)); }
    dlgDesc.classList.toggle('spoglio', !vLista.length && !$('descTesto').textContent.trim()); dlgDesc.scrollTop = 0;
  };
  let aperto = false, y = 0, fermo = false;
  const segui = () => {
    if (dlgDesc.open === aperto) return; aperto = dlgDesc.open; if (aperto) y = window.scrollY; P.pieno(aperto); if (aperto) return;
    /* la cornice torna bassa: prima si rimisura, poi si torna all'altezza di prima */
    void frameElement.offsetHeight; window.scrollTo(0, y); requestAnimationFrame(() => { if (!aperto) window.scrollTo(0, y); });
  };
  new MutationObserver(segui).observe(dlgDesc, { attributes: true, attributeFilter: ['open'] });
  /* il tasto indietro fa come Esc: col timer che corre lo mette in pausa. Una volta per tocco. subito = si chiude la pagina, via tutto */
  window.wkApi.chiudiPieno = subito => {
    if (subito) chiudiDesc(); else if (!fermo) { fermo = true; setTimeout(() => { fermo = false; }); if (dlgDesc.dispatchEvent(new Event('cancel', { cancelable: true })) && dlgDesc.open) dlgDesc.close(); } segui();
  };
}

/* l'ordine della pagina: i workout di oggi, la Morning activity, SETTIMANA e WORKOUT chiuse. Durante la Routine mattutina di quel giorno la
   Morning activity passa prima (Simone, 27 e 28 dicembre 2026) */
{ const _disegna = disegnaW;
  disegnaW = function () {
    _disegna(); const col = $('wlist').querySelector('.col-sx'), sett = col.querySelector('.tab-w'), dopo = []; for (let n = sett.nextElementSibling; n; n = n.nextElementSibling) dopo.push(n);
    const p = dopo.findIndex(n => n.matches('p.grp')), matt = p < 0 ? dopo : dopo.slice(0, p);
    if (!mattinaPrima || anteprima) col.append(...matt);
    /* la settimana nella sua tendina, uguale a WORKOUT */
    const b = el('button', 'wkbar' + (mostra.sett ? ' open' : '')), dx = $('wlist').querySelector('.col-dx'); b.type = 'button'; b.setAttribute('aria-expanded', !!mostra.sett); b.appendChild(el('span', 'wkbar-nome', 'SETTIMANA')); b.appendChild(el('span', 'wkbar-frec', '▾'));
    b.addEventListener('click', () => { mostra.sett = !mostra.sett; paintW(); }); sett.querySelector('.capo').remove(); if (mostra.sett) dx.prepend(sett); else sett.remove(); dx.prepend(b);
  };
  /* finita la Routine mattutina l'ordine cambia da solo, ma non sotto il dito: dopo cinque minuti senza toccare e senza timer aperto */
  const tocca = () => { toccato = Date.now(); }; for (const e of ['pointerdown', 'scroll', 'keydown']) window.addEventListener(e, tocca, { passive: true });
  setInterval(() => { const m = mattinaOra(); if (m !== mattinaPrima && $('ed').hidden && !document.querySelector('dialog[open]') && Date.now() - toccato > 300000) { mattinaPrima = m; paintW(); } }, 20000);
}

mattinaPrima = mattinaOra(); paintW();
