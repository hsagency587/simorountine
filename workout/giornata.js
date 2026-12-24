/* Porta a un workout preciso: se e' fra quelli di oggi va li', altrimenti apre WORKOUTS solo su quello. */
window.vaiWorkout = function (nome) {
  const cerca = () => [...document.querySelectorAll('#wlist .tab-i')].find(t => { const c = t.querySelector('.schcapo .tabc'); return c && c.textContent.trim().toLowerCase() === nome.trim().toLowerCase(); });
  if (window.wkApi.edAperto()) window.wkApi.edChiudi();
  anteprima = null; paintW();
  let t = cerca();
  if (!t) { mostra.sch = true; mostra.solo = nome; paintW(); t = cerca(); }
  const vecchio = document.getElementById('senza-scheda'); if (vecchio) vecchio.remove();
  if (!t) {
    mostra.solo = ''; paintW();
    const p = el('p', 'vuoto', nome + ': questa scheda non ha ancora esercizi. Si scrivono da «editor».'); p.id = 'senza-scheda';
    document.getElementById('wlist').prepend(p); window.scrollTo(0, 0); return false;
  }
  document.body.style.paddingBottom = '100vh';      /* cosi' anche l'ultimo workout arriva in cima */
  t.classList.add('qui-ora'); setTimeout(() => t.classList.remove('qui-ora'), 2500);
  const vai = () => window.scrollTo(0, Math.max(0, window.scrollY + t.getBoundingClientRect().top - 12)); vai(); setTimeout(vai, 250);
  return true;
};

/* il tasto MED nella testata dei workout di oggi, a destra: apre la scelta (sta in giornata.js). Il MED scelto prende il
   posto del workout, solo oggi: la scheda dice il suo nome */
{ const _paintOggi = paintOggi, su = (() => { try { return parent !== window && parent.apriMed ? parent : null; } catch (e) { return null; } })();
  paintOggi = function (box, pi, k, g, titolo) {
    if (!su || anteprima) return _paintOggi(box, pi, k, g, titolo);
    const nomi = workoutDelGiorno(pi, g), med = nomi.map((n, i) => (n ? su.medOggi(i) : '')), l = nomi.map((n, i) => med[i] || n), sc = Object.assign({}, pi.schede);
    for (const m of med) if (m) sc[m] = { rec: '', es: m.split(' + ').map(x => [x, '', []]) };
    _paintOggi(box, Object.assign({}, pi, { schede: sc, workout: Object.assign({}, pi.workout, { [g]: l }) }), k, g, titolo);
    let da = 0;
    for (const t of box.querySelectorAll('.tab-oggi')) {
      const c = t.querySelector('.schcapo'), nome = c.querySelector('.tabc').textContent, i = l.indexOf(nome, da); if (i < 0) continue; da = i + 1;   /* le liste di tutti i giorni no */
      const b = el('button', 'med' + (med[i] ? ' on' : ''), 'MED'); b.type = 'button'; b.setAttribute('aria-pressed', !!med[i]); b.setAttribute('aria-label', 'MED al posto di ' + nomi[i]);
      b.addEventListener('click', () => su.apriMed(i, nomi[i])); c.classList.add('conmed'); c.appendChild(b);
    }
  };
}
