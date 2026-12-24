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
