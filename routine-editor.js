'use strict';

/* L'editor della routine. E' la pagina routine-week.html, cioe' l'editor del
   calendario «Routine simone» (la settimana intera, il pannello della
   sessione, le ore per categoria e per giorno), dentro una cornice a tutto
   schermo. La settimana gliela passa app.js, con window.RoutineWeek: questo
   file apre e chiude la finestra, e basta.

   Senza questo file il bottone Routine resta nascosto. */
(function () {
  const dlg = document.getElementById('routineEd');
  const btn = document.getElementById('routineBtn');
  if (!dlg || !btn) return;
  dlg.classList.add('rtfoglio');

  /* fuoco: { day, sid } per aprirsi su un giorno e su una sessione; senza,
     sul giorno che si sta guardando */
  function apri(fuoco) {
    rtFuoco = fuoco || { day: view.getDay(), sid: null };
    dlg.textContent = '';
    const f = document.createElement('iframe');
    f.className = 'rtframe';
    f.title = 'Routine editor';
    f.src = 'routine-week.html';
    dlg.appendChild(f);
    if (!dlg.open) dlg.showModal();
  }
  window.apriRoutine = apri;

  btn.addEventListener('click', () => apri(null));
  /* chiusa, la cornice si butta: alla prossima apertura rilegge la settimana */
  dlg.addEventListener('close', () => { dlg.textContent = ''; rtFuoco = null; rtAscolta = null; render(); });

  btn.hidden = false;
})();
