"""Microfoni delle sezioni, rapporto del workout, sveglia, blocchi piu'
leggibili: nel browser con GitHub, Groq e Anthropic finti.
Uso: python tests/browser/prove_d.py [cartella delle foto]"""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from finto import Sito, GitHub, tasks_v55
from playwright.sync_api import sync_playwright
import prove_b_base as B

FOTO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'foto')
os.makedirs(FOTO, exist_ok=True)
OGGI = B.OGGI
controlla = B.controlla


def contesto_ultimo(ia):
    return ia.anth_corpi[-1] if ia.anth_corpi else ''


with sync_playwright() as p:
    sito = Sito()
    gh = GitHub()
    gh.metti('tasks.json', tasks_v55())
    ia = B.IA()
    b, ctx, pg = B.avvia(p, gh, ia, sito)

    # una scheda per il workout di mercoledi'
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 3: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    wk = pg.evaluate('(() => { const o = dayKey(today()); return blocchiDi(o).filter(b => b.slot != null).map(b => [b.id, b.slot, workoutDi(o, b.slot), b.tid]); })()')
    controlla(bool(wk) and wk[0][2] == 'Gambe', 'oggi c\'e\' il blocco del workout con la scheda Gambe: ' + str(wk))
    sid, slot, scheda, tid = wk[0]

    # --- 1. i microfoni ci sono dove servono, uguali, l'ultimo a destra ---
    mis = lambda sel: pg.evaluate('''s => { const m = document.querySelector(s); if (!m) return null; const r = m.getBoundingClientRect();
      const i = m.querySelector('.micpicico').getBoundingClientRect(); const st = getComputedStyle(m);
      return { w: r.width, h: r.height, ico: i.width, bordo: st.borderTopWidth, testo: m.textContent.trim(),
               destra: Math.round(document.documentElement.clientWidth - r.right), ultimo: m === m.parentNode.lastElementChild,
               svg: !!m.querySelector('svg') }; }''', sel)
    controlla(pg.evaluate('!!document.querySelector(".rigamic #nuovaRapida") && !!document.querySelector(".rigamic .micpic")'),
              'Raccolta: il microfono e\' accanto a «Nuova task…»')
    pg.click('#bIdee')
    pg.wait_for_timeout(300)
    m = mis('#ideeVista .sttesta .micpic')
    controlla(m and m['w'] == 36 and m['h'] == 36 and m['ico'] == 18 and m['ultimo'] and m['testo'] == '' and m['svg'],
              'Idee: il microfono e\' l\'ultimo a destra della testata, 36 px, solo icona: ' + json.dumps(m))
    pg.screenshot(path=os.path.join(FOTO, 'd-idee-mic-412.png'))
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    m = mis('#storieVista .sttesta .micpic')
    controlla(m and m['w'] == 36 and m['ultimo'] and m['testo'] == '', 'Storie: il microfono e\' l\'ultimo a destra della testata, 36 px: ' + json.dumps(m))
    pg.screenshot(path=os.path.join(FOTO, 'd-storie-mic-412.png'))
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.evaluate('openW(true); setTab("w")')
    pg.wait_for_timeout(500)
    controlla(pg.evaluate('!document.getElementById("wMic").hidden'), 'pannello Workout: il microfono c\'e\' sulla linguetta Workout')
    m = mis('#wMic')
    controlla(m and m['w'] == 36 and m['h'] == 36, 'pannello Workout: il microfono e\' da 36 px come gli altri: ' + json.dumps(m))
    aria = pg.evaluate('''(() => { const r = document.getElementById('wMic').getBoundingClientRect(), t = document.querySelector('.wtabs').getBoundingClientRect();
      return [Math.round(r.top - t.top), Math.round(t.bottom - r.bottom), Math.round(t.height)]; })()''')
    controlla(aria[0] >= 4 and aria[1] >= 4, 'pannello Workout: il microfono ha aria sopra e sotto (%d e %d px, riga da %d)' % tuple(aria))
    pg.screenshot(path=os.path.join(FOTO, 'd-pannello-workout-412.png'))
    pg.evaluate('setTab("d")')
    controlla(pg.evaluate('document.getElementById("wMic").hidden'), '... e sparisce sulla linguetta Dieta')
    pg.evaluate('openW(false)')
    pg.wait_for_timeout(300)
    # la Raccolta: il microfono e' alto come il campo e non e' attaccato al bordo (errore 15)
    pg.evaluate('openMenu(true)')
    pg.wait_for_timeout(500)
    rc = pg.evaluate('''(() => { const m = document.querySelector('.rigamic .micpic').getBoundingClientRect();
      const c = document.getElementById('nuovaRapida').getBoundingClientRect();
      const d = document.getElementById('drawer').getBoundingClientRect();
      return { mic: [m.width, m.height], campo: c.height, destra: Math.round(d.right - m.right), sinistra: Math.round(c.left - d.left),
               centro: Math.abs((m.top + m.bottom) / 2 - (c.top + c.bottom) / 2), stacco: Math.round(m.left - c.right) }; })()''')
    controlla(rc['mic'] == [40, 40] and rc['campo'] == 40 and rc['centro'] < 1,
              'Raccolta: il microfono e\' 40 px, alto come il campo e in linea: ' + json.dumps(rc))
    controlla(abs(rc['destra'] - rc['sinistra']) <= 1 and rc['destra'] >= 12 and rc['stacco'] == 8,   # a sinistra c'e' 1 px di bordo del pannello
              'Raccolta: il microfono sta a 12 px dal bordo, come il campo a sinistra, e a 8 px dal campo: ' + json.dumps(rc))
    pg.screenshot(path=os.path.join(FOTO, 'd-raccolta-412.png'))

    # uno solo rosso: quello toccato, piu' quello centrale col tempo; gli altri spenti (errore 12)
    pg.click('.rigamic .micpic')
    pg.wait_for_timeout(1300)
    st = pg.evaluate('''(() => ({ rossi: [...document.querySelectorAll('.micpic.registra')].map(b => b.dataset.posto),
      spenti: [...document.querySelectorAll('.micpic')].filter(b => b.disabled).map(b => b.dataset.posto).sort(),
      centro: document.getElementById('mic').classList.contains('registra'), tempo: document.querySelector('#mic .mict').textContent }))()''')
    controlla(st['rossi'] == ['raccolta'] and st['centro'] and st['tempo'].startswith('0:0'),
              'mentre registra la Raccolta e\' rosso solo il suo microfono (quello centrale segna il tempo): ' + json.dumps(st))
    controlla('raccolta' not in st['spenti'] and 'rapporto' in st['spenti'] and 'workout' in st['spenti'], 'gli altri microfoni sono spenti: ' + json.dumps(st['spenti']))
    pg.screenshot(path=os.path.join(FOTO, 'd-raccolta-registra-412.png'))
    pg.click('.rigamic .micpic')
    pg.wait_for_timeout(1500)
    controlla(pg.evaluate('reg === null && !document.querySelector(".micpic.registra")'), 'un secondo tocco lo ferma')
    pg.evaluate('openMenu(false)')
    pg.wait_for_timeout(300)

    # --- 2. il microfono della Raccolta fa solo task ---
    ia.piano['fattura'] = [{'tipo': 'aggiungi_task', 'nome': 'Fattura gennaio'},
                           {'tipo': 'idea', 'titolo': 'Non qui', 'testo_ordinato': 'X'}]
    r = pg.evaluate('t => eseguiFrase(t, "raccolta")', 'metti la fattura di gennaio')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Fattura gennaio" && !t.giorno)'), 'Raccolta: la task arriva nella Raccolta')
    controlla(pg.evaluate('!ideeVive().some(i => i.titolo === "Non qui")'), 'Raccolta: l\'idea non passa (non e\' di questo microfono)')
    controlla('microfono della Raccolta' in contesto_ultimo(ia), 'il modello sa da che microfono arriva')

    # --- 3. il rapporto del workout: lo stesso modulo della sessione ---
    # un tocco vero al centro del blocco del workout (ancora senza rapporti): si apre il suo rapporto
    tocca_wk = lambda: pg.evaluate('''(() => { const b = document.querySelector('#list .blk.wk'); b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
      return { x: x, y: y, dentro: !!e && e.closest('.blk.wk') === b }; })()''')
    aperto_wk = lambda: pg.evaluate('''(() => { const g = id => document.getElementById(id), vis = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
      return { aperta: g('sessione').open, rapporto: vis(g('sesPagR')), task: vis(g('sesPagT')), scheda: vis(g('sesRapScheda')), mic: vis(g('sesMic')), campo: vis(g('sesRapTesto')) }; })()''')
    tw = tocca_wk()
    pg.mouse.click(tw['x'], tw['y'])
    pg.wait_for_timeout(400)
    aw = aperto_wk()
    controlla(tw['dentro'] and aw == {'aperta': True, 'rapporto': True, 'task': False, 'scheda': True, 'mic': True, 'campo': True},
              'a 412 un tocco vero sul blocco del workout apre il rapporto: scheda, campo e microfono: ' + json.dumps(aw))
    pg.evaluate('id => openSessione(id, "rapporto")', tid)
    pg.wait_for_timeout(400)
    mod = lambda: pg.evaluate('''(() => { const g = id => document.getElementById(id);
      const vis = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
      return { scheda: vis(g('sesRapScheda')) ? [...g('sesRapScheda').children].map(li => li.innerText.replace(/\\s+/g, ' ').trim()) : null,
               punti: [...document.querySelectorAll('#sesRapPunti li')].map(li => li.textContent), nuovi: document.querySelectorAll('#sesRapPunti li.nuovo').length,
               mic: vis(g('sesMic')) && g('sesMic').classList.contains('micpic'), micQ: document.querySelectorAll('#sessione .micpic').length,
               micMis: [g('sesMic').getBoundingClientRect().width, g('sesMic').getBoundingClientRect().height],
               salva: vis(g('sesRapSalva')), segna: g('sesRapTesto').placeholder, campo: g('sesRapTesto').getBoundingClientRect().height,
               vecchi: ['sesRapTab', 'sesRapNota', 'sesRapVecchi', 'sesRapWk'].filter(id => g(id)),
               alto: Math.round(g('sesPagR').getBoundingClientRect().height), tutto: g('sesPagR').innerText }; })()''')
    m = mod()
    controlla(m['scheda'] == ['Squat 4x8', 'Affondi 3x10'], 'il rapporto del workout mostra la scheda del giorno, compatta: ' + json.dumps(m['scheda']))
    controlla(m['mic'] and m['micQ'] == 1 and m['micMis'] == [40, 40], 'un solo microfono nel rapporto del workout, 40 px, a destra del campo: ' + json.dumps([m['micQ'], m['micMis']]))
    controlla(not m['vecchi'], 'niente tabella, nota e rapporti vecchi (non esistono piu\'): ' + json.dumps(m['vecchi']))
    controlla(m['segna'] == 'Cosa hai fatto?' and not m['salva'] and m['campo'] == 40, 'il campo: «Cosa hai fatto?», 40 px, «Salva» nascosto finche\' e\' vuoto')
    controlla(m['alto'] <= 80, 'il rapporto del workout vuoto e\' alto %d px (scheda su due colonne + campo)' % m['alto'])
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-vuoto-412.png'))
    ia.piano['squat'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': False, 'testo': 'Squat: solo 3 serie.'}]
    r = pg.evaluate('([t, o]) => eseguiFrase(t, o)', ['fatta tutta ma lo squat solo tre serie', 'workout:%s:%s' % (OGGI, slot)])
    pg.wait_for_timeout(300)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 1 and rap[0]['workout']['scheda'] == 'Gambe' and rap[0]['workout']['nota'] == 'Squat: solo 3 serie.'
              and rap[0]['workout']['esercizi'][0] == {'nome': 'Squat', 'q': '4x8', 'cambiato': False}, 'rapporto a voce salvato con la scheda: ' + json.dumps(rap)[:200])
    controlla('workout_aperto' in contesto_ultimo(ia) and 'microfono del Workout' in contesto_ultimo(ia), 'il modello sa quale workout e\' aperto')
    m = mod()
    controlla(m['punti'] == ['Squat: solo 3 serie'] and 'Affondi' in m['tutto'] and 'Scheda cambiata' not in m['tutto'],
              'il rapporto si vede a punti, con la scheda sotto: ' + repr(m['tutto'][:150]))
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-412.png'))
    B.annulla(pg)
    controlla(pg.evaluate('k => !(rapporti[k] || []).some(r => r.workout)', OGGI), 'Annulla toglie il rapporto del workout')
    # i punti del modello si salvano (al massimo 5)
    ia.piano['trazioni'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': False, 'testo': 'Squat 3 serie, niente affondi.',
                             'punti': ['Squat: 3 serie', 'Affondi saltati', 'a', 'b', 'c', 'd']}]
    pg.evaluate('([t, o]) => eseguiFrase(t, o)', ['tre serie e ho saltato gli affondi e le trazioni', 'workout:%s:%s' % (OGGI, slot)])
    pg.wait_for_timeout(300)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 1 and rap[0].get('punti') == ['Squat: 3 serie', 'Affondi saltati', 'a', 'b', 'c'],
              'i punti del rapporto del workout si salvano, al massimo 5: ' + json.dumps(rap[0].get('punti') if rap else None))
    B.annulla(pg)
    # scritto a mano: appena si scrive c'e' «Salva» al posto del microfono
    ia.piano['ho seguito'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': True}]
    pg.fill('#sesRapTesto', 'ho seguito la scheda')
    m = mod()
    controlla(m['salva'] and not m['mic'], 'con del testo: «Salva» al posto del microfono')
    # il rapporto scritto non spegne la coda dell'audio (errore 16)
    pg.evaluate('lavorando = true')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(500)
    controlla(pg.evaluate('lavorando === true && scritti === 0'), 'il rapporto scritto non spegne «Lavoro…» della coda dell\'audio')
    pg.evaluate('lavorando = false; paintMic()')
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 1 and rap[0]['workout']['seguita'] is True, 'scritto a mano: lo capisce come un dettato (scheda seguita)')
    controlla(pg.evaluate('([k, t]) => !(rapporti[k] || []).some(r => !r.workout && r.tappe[0] === t)', [OGGI, tid]), 'non si crea un rapporto delle task in piu\'')
    m = mod()
    controlla(m['punti'] == ['Scheda seguita'] and m['segna'] == 'Cosa hai fatto?' and m['mic'] and not m['salva'],
              'dopo il salvataggio: il punto «Scheda seguita», il campo vuoto col suo segnaposto, di nuovo il microfono: ' + json.dumps([m['punti'], m['segna']]))
    # senza rete lo scritto non si perde: torna nel campo
    ia.giu = True
    pg.fill('#sesRapTesto', 'ho fatto anche stretching')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(1200)
    giu = pg.evaluate('''k => ({ campo: document.getElementById('sesRapTesto').value, salva: !document.getElementById('sesRapSalva').hidden,
      n: (rapporti[k] || []).filter(r => r.workout).length, banner: (document.querySelector('#undo .undot') || {}).textContent || '' })''', OGGI)
    controlla(giu == {'campo': 'ho fatto anche stretching', 'salva': True, 'n': 1, 'banner': 'Rapporto non salvato (niente rete): il testo resta nel campo.'},
              'workout scritto senza rete: il testo torna nel campo, niente rapporto a meta\': ' + json.dumps(giu))
    ia.giu = False
    pg.fill('#sesRapTesto', '')
    # senza chiavi: resta una nota; Invio salva
    pg.evaluate('localStorage.removeItem(ANTH_KEY)')
    pg.fill('#sesRapTesto', 'gambe pesanti oggi')
    pg.press('#sesRapTesto', 'Enter')
    pg.wait_for_timeout(300)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 2 and rap[1]['workout']['nota'] == 'gambe pesanti oggi' and rap[1]['workout']['seguita'] is None, 'senza chiave: Invio salva, come nota')
    pg.evaluate('localStorage.setItem(ANTH_KEY, "anth-finta")')
    m = mod()
    controlla(m['punti'] == ['Scheda seguita', 'gambe pesanti oggi'] and m['nuovi'] == 1,
              'due rapporti della stessa sessione: i punti in fila, una linea sottile in mezzo: ' + json.dumps(m['punti']))
    controlla(m['alto'] <= 140, 'il rapporto del workout fatto e\' alto %d px' % m['alto'])
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-fatto-412.png'))
    # il microfono del rapporto registra; chiudere la sessione lo ferma da solo (errore 12)
    pg.click('#sesMic')
    pg.wait_for_timeout(1300)
    st = pg.evaluate('''(() => ({ rosso: document.getElementById('sesMic').classList.contains('registra'), segna: document.getElementById('sesRapTesto').placeholder,
      spento: document.getElementById('sesRapTesto').disabled, aria: document.getElementById('sesMic').getAttribute('aria-label'),
      origine: reg && reg.origine, rossi: document.querySelectorAll('.micpic.registra').length }))()''')
    controlla(st['rosso'] and st['rossi'] == 1 and st['segna'].startswith('Registro… 0:0') and st['spento'] and st['aria'] == 'Ferma la registrazione'
              and st['origine'] == 'workout:%s:%s' % (OGGI, slot), 'il microfono del rapporto del workout registra: ' + json.dumps(st))
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-registra-412.png'))
    pg.evaluate('chiudiSessione()')
    pg.wait_for_timeout(900)
    controlla(pg.evaluate('reg === null'), 'chiusa la sessione, il microfono del rapporto si ferma da solo')
    pg.wait_for_timeout(1500)
    # il segnaposto non resta quello del workout in un'altra sessione (errore 1)
    altra = pg.evaluate('(() => { const k = dayKey(today()); const b = blocchiDi(k).find(b => b.task); return b.tid; })()')
    pg.evaluate('id => openSessione(id, "rapporto")', altra)
    pg.wait_for_timeout(300)
    m = mod()
    controlla(m['segna'] == 'Cosa hai fatto?' and m['scheda'] is None and not m['punti'], 'in un\'altra sessione il segnaposto e\' lo stesso e la scheda non c\'e\'')
    pg.evaluate('chiudiSessione()')
    pg.wait_for_timeout(200)

    # --- 3b. il workout di ieri: il rapporto va su ieri; un esercizio dal nome lungo non si taglia ---
    IERI = '2026-12-15'
    LUNGO = 'Stacchi rumeni con manubri pesanti'
    pg.evaluate('''n => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 2: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10'], [n, '3x12']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); goTo(shift(today(), -1)); }''', LUNGO)
    pg.wait_for_timeout(300)
    wi = pg.evaluate('(() => { const b = blocchiDi(viewKey).find(b => b.slot != null); return b ? [viewKey, b.tid, b.slot, workoutDi(viewKey, b.slot)] : null; })()')
    controlla(bool(wi) and wi[0] == IERI and wi[3] == 'Gambe', 'ieri c\'e\' il blocco del workout con la scheda Gambe: ' + str(wi))
    pg.evaluate('id => openSessione(id, "rapporto")', wi[1])
    pg.wait_for_timeout(300)
    nomi = lambda dove: pg.evaluate('''s => [...document.querySelectorAll(s + ' .rapscheda .n')].map(n => { const st = getComputedStyle(n), li = n.parentNode, q = li.querySelector('.q');
      return { t: n.textContent, entra: n.scrollWidth <= n.clientWidth, puntini: st.textOverflow, righe: Math.round(n.getBoundingClientRect().height / parseFloat(st.lineHeight)),
               q: q ? q.textContent : '', qDentro: !!q && q.getBoundingClientRect().right <= li.getBoundingClientRect().right + 0.5 }; })''', dove)
    ns = nomi('#sessione')
    lungo = [n for n in ns if n['t'] == LUNGO]
    controlla(len(ns) == 3 and all(n['entra'] and n['puntini'] != 'ellipsis' and n['qDentro'] for n in ns) and len(lungo) == 1 and lungo[0]['righe'] == 2 and lungo[0]['q'] == '3x12',
              'nel rapporto un esercizio da %d lettere va a capo nella sua colonna, intero, con le serie a destra: ' % len(LUNGO) + json.dumps(lungo))
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-nome-lungo-412.png'))
    # il modello non sa che e' ieri e mette oggi: vale il giorno del blocco aperto
    ia.piano['ieri sera'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': True}]
    pg.fill('#sesRapTesto', 'fatta tutta ieri sera')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(800)
    dove = pg.evaluate('''([i, o]) => ({ ieri: (rapporti[i] || []).filter(r => r.workout).length, oggi: (rapporti[o] || []).filter(r => r.workout).length,
      punti: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent), campo: document.getElementById('sesRapTesto').value })''', [IERI, OGGI])
    controlla(dove == {'ieri': 1, 'oggi': 2, 'punti': ['Scheda seguita'], 'campo': ''},
              'il rapporto scritto nel workout di ieri va su ieri, e si vede subito: ' + json.dumps(dove))
    pg.evaluate('chiudiSessione()')
    pg.click('#bOggi')
    pg.wait_for_timeout(200)
    # nello Storico il nome lungo non si taglia; «Apri la giornata» porta al blocco col rapporto
    pg.click('#bStorico')
    pg.wait_for_timeout(300)
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % IERI)
    pg.wait_for_timeout(300)
    nst = nomi('#storicoVista .stg[data-k="%s"]' % IERI)
    controlla(len(nst) == 3 and all(n['entra'] and n['puntini'] != 'ellipsis' and n['qDentro'] for n in nst),
              'anche nello Storico il nome lungo sta intero nella sua colonna: ' + json.dumps([[n['t'], n['righe']] for n in nst]))
    pg.click('#storicoVista .stg[data-k="%s"] .stvai' % IERI)
    pg.wait_for_timeout(400)
    arrivo = pg.evaluate('''(() => { const b = document.querySelector('#list .blk .blog'); const t = document.querySelector('.top').getBoundingClientRect().bottom;
      const r = b ? b.closest('.blk').getBoundingClientRect() : null;
      return { giorno: viewKey, storico: document.body.classList.contains('vistastorico'), blocco: !!b, sopra: r ? Math.round(r.top - t) : null, vista: !!r && r.top >= t - 1 && r.top < innerHeight - 40 }; })()''')
    controlla(arrivo['giorno'] == IERI and not arrivo['storico'] and arrivo['blocco'] and arrivo['vista'] and 0 <= arrivo['sopra'] <= 40,
              '«Apri la giornata» su ieri porta al blocco che ha il rapporto, subito sotto la testata: ' + json.dumps(arrivo))
    pg.screenshot(path=os.path.join(FOTO, 'd-apri-giornata-ieri-412.png'))
    # rimesso tutto com'era: via il rapporto di ieri e l'esercizio in piu'
    pg.evaluate('''(() => { const k = dayKey(today()), l = dettati[k]; annullaDettato(k, l[l.length - 1].id);
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); })()''')
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('([i, o]) => [(rapporti[i] || []).length, (rapporti[o] || []).filter(r => r.workout).length, viewKey]', [IERI, OGGI]) == [0, 2, OGGI],
              'Annulla toglie il rapporto di ieri e lascia quelli di oggi')

    # --- 4. la sveglia ---
    sv = pg.locator('.sveglia-vera')
    controlla(sv.count() == 1, 'il blocco della sveglia ha il campo dell\'ora vera')
    if sv.count():
        etich = pg.evaluate('(() => { const r = document.querySelector(".sveglia-vera").closest(".row"); return r.innerText; })()')
        controlla('alzato' not in etich.lower(), 'nessuna scritta in piu\' accanto al campo: ' + repr(etich))
        sv.fill('06:40')
        sv.dispatch_event('change')
        pg.wait_for_timeout(200)
        controlla(pg.evaluate('k => sveglie[k]', OGGI) == '06:40', 'l\'ora vera si salva')
        controlla(pg.evaluate('k => GWRegistro.giorno(regStore(), k).sveglia', OGGI) == '06:40', 'e va nel registro del giorno')
        pg.evaluate('render()')
        controlla(pg.evaluate('document.querySelector(".sveglia-vera").value') == '06:40', 'dopo il ridisegno il campo la mostra ancora')
        svm = pg.evaluate('(() => { const i = document.querySelector(".sveglia-vera"), b = i.closest(".blk").getBoundingClientRect(), r = i.getBoundingClientRect(); return { tocco: [i.offsetWidth, i.offsetHeight], visto: [i.clientWidth, i.clientHeight], dentro: r.top >= b.top && r.bottom <= b.bottom }; })()')
        controlla(svm == {'tocco': [104, 32], 'visto': [100, 28], 'dentro': True},
                  'il campo della sveglia: riquadro da 100 x 28 px, zona da toccare 104 x 32, dentro il blocco: ' + json.dumps(svm))
        pg.screenshot(path=os.path.join(FOTO, 'd-giornata-412.png'))

    # --- 5. lo Storico: la lista e' lo Storico ---
    pg.evaluate('''(() => { const ieri = dayKey(shift(today(), -1));     /* ieri: solo la sveglia */
      sveglie[ieri] = '07:05'; writeStore(SVEGLIE_KEY, sveglie); segnaLog(ieri); })()''')
    pg.click('#bStorico')
    pg.wait_for_timeout(300)
    stor = lambda: pg.evaluate('''k => { const v = document.getElementById('storicoVista');
      const g = v.querySelector('.stg[data-k="' + k + '"]');
      const t = v.querySelector('.stcima').getBoundingClientRect();
      return { giorni: [...v.querySelectorAll('.stg')].map(x => x.dataset.k), aperti: [...v.querySelectorAll('.stg.on')].map(x => x.dataset.k),
               testa: Math.round(t.height), cercaInTesta: !!v.querySelector('.stcima .cercaidee'),
               sv: g && g.querySelector('.stsv') ? g.querySelector('.stsv').textContent : '', data: g ? g.querySelector('.stdata').firstChild.textContent : '',
               nomi: g ? [...g.querySelectorAll('.strappn')].map(x => x.textContent) : [], punti: g ? [...g.querySelectorAll('.rappunti li')].map(x => x.textContent) : [],
               scheda: g && g.querySelector('.rapscheda') ? g.querySelector('.rapscheda').innerText.replace(/\\s+/g, ' ') : '',
               vai: g ? !!g.querySelector('.stvai') : false, alto: g ? Math.round(g.getBoundingClientRect().height) : 0, testo: g ? g.innerText : '',
               vecchi: ['.stdet', '.stdettati', '.dettato', '.strapv', '.raptab-t', '.stsp-l', '.sttesta .scarica'].filter(s => v.querySelector(s)),
               scarica: !!v.querySelector('.stscarica'), sett: [...v.querySelectorAll('.stsettt')].map(x => x.textContent), y: window.scrollY }; }''', OGGI)
    s0 = stor()
    controlla(s0['giorni'] == [OGGI, '2026-12-15'], 'lo Storico elenca solo i giorni con un rapporto o la sveglia, dal piu\' recente: ' + json.dumps(s0['giorni']))
    controlla(s0['testa'] <= 40 and s0['cercaInTesta'], 'la testata e\' una riga sola (%d px): mese e ricerca' % s0['testa'])
    controlla(s0['sett'] == ['14–20 dic'], 'la settimana si chiama «14–20 dic»: ' + json.dumps(s0['sett']))
    controlla(s0['data'] == 'mer 16' and s0['sv'] == '6:40', 'il giorno: «mer 16» e sotto la sveglia «6:40», senza zero e senza parola: ' + json.dumps([s0['data'], s0['sv']]))
    controlla(s0['nomi'] == ['Gambe'] and s0['punti'] == ['Scheda seguita', 'gambe pesanti oggi'] and ' ●' not in s0['testo'],
              'chiuso si leggono gia\' i punti, sotto un nome solo («Gambe»): ' + json.dumps([s0['nomi'], s0['punti']]))
    controlla(not s0['aperti'] and not s0['vai'] and s0['scheda'] == '', 'all\'apertura nessun giorno e\' allargato')
    controlla(not s0['vecchi'] and s0['scarica'], 'niente pannello del giorno, voto, spunte, tabella, «Ultimi dettati»; «Scarica .md» in fondo: ' + json.dumps(s0['vecchi']))
    controlla(s0['alto'] <= 80, 'un giorno con 2 punti e\' alto %d px' % s0['alto'])
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-lista-412.png'))
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
    pg.wait_for_timeout(300)
    s1 = stor()
    controlla(s1['aperti'] == [OGGI] and s1['vai'], 'un tocco allarga il giorno sul posto (.stg.on) con «Apri la giornata»')
    controlla('Squat 4x8' in s1['scheda'] and 'Affondi 3x10' in s1['scheda'], 'allargato si vede anche la scheda del workout: ' + repr(s1['scheda']))
    controlla('Scheda seguita' in s1['testo'] and 'Squat' in s1['testo'] and 'gambe pesanti oggi' in s1['testo'] and '6:40' in s1['testo'],
              'lo Storico mostra sveglia, punti e scheda: ' + repr(s1['testo'][:200]))
    controlla(s1['y'] == s0['y'], 'la pagina non si sposta da sola')
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-412.png'), full_page=True)
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stdata')
    pg.wait_for_timeout(200)
    controlla(stor()['aperti'] == [OGGI, '2026-12-15'], 'piu\' giorni possono restare aperti insieme')
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
    pg.wait_for_timeout(200)
    controlla(stor()['aperti'] == ['2026-12-15'], 'un secondo tocco richiude il giorno')
    # la ricerca: sopra giorno e nome, sotto la riga trovata; un tocco porta al giorno, allargato
    pg.fill('#storicoVista .cercaidee', 'pesanti')
    pg.wait_for_timeout(400)
    ris = pg.evaluate('''(() => { const r = document.querySelector('#storicoVista .strisrow');
      return { n: document.querySelectorAll('#storicoVista .strisrow').length, nota: document.querySelector('#storicoVista .stris .nota').textContent,
               sopra: r ? r.querySelector('.ideameta').textContent : '', sotto: r ? r.querySelector('.ideariga').textContent : '',
               mark: r ? [...r.querySelectorAll('mark')].map(x => x.textContent) : [] }; })()''')
    controlla(ris['n'] == 1 and ris['nota'] == '1 rapporto trovato' and ris['sopra'] == 'mer 16 dic · Gambe' and ris['sotto'] == 'gambe pesanti oggi' and ris['mark'] == ['pesanti'],
              'la ricerca trova nei punti del workout: ' + json.dumps(ris))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-cerca-412.png'))
    pg.click('#storicoVista .strisrow')
    pg.wait_for_timeout(300)
    s2 = stor()
    controlla(OGGI in s2['aperti'] and pg.evaluate('document.querySelector("#storicoVista .cercaidee").value') == '',
              'un tocco sul risultato svuota la ricerca e apre quel giorno, allargato')
    # la ricerca trova anche per nome della scheda: «gambe» non sta nei punti di «Scheda seguita»
    pg.fill('#storicoVista .cercaidee', 'gambe')
    pg.wait_for_timeout(400)
    rg = pg.evaluate('''[...document.querySelectorAll('#storicoVista .strisrow')].map(r => ({ sopra: r.querySelector('.ideameta').textContent, sotto: r.querySelector('.ideariga').textContent,
      segno: [...r.querySelectorAll('mark')].map(m => [m.textContent, m.parentNode.className]) }))''')
    per_nome = [x for x in rg if x['sotto'] == 'Scheda seguita']
    controlla(len(rg) == 2 and len(per_nome) == 1 and per_nome[0]['sopra'] == 'mer 16 dic · Gambe' and per_nome[0]['segno'] == [['Gambe', 'ideameta']],
              'la ricerca «gambe» trova il workout dal nome della scheda, segnato sopra: ' + json.dumps(rg))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-cerca-nome-412.png'))
    pg.fill('#storicoVista .cercaidee', 'zzzz')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.querySelector("#storicoVista .stris .nota").textContent') == 'Nessun rapporto con «zzzz».', 'niente trovato: «Nessun rapporto con «zzzz».»')
    pg.fill('#storicoVista .cercaidee', '')
    pg.wait_for_timeout(200)
    # «Scarica .md»: sveglia, rapporti a punti, scheda; via percentuali e serie (errore 9)
    md = pg.evaluate('monthMarkdown("2026-12")')
    controlla('Sveglia 6:40' in md and '### Gambe' in md and '- Scheda seguita' in md and '- gambe pesanti oggi' in md and 'Scheda: Squat 4x8 · Affondi 3x10' in md,
              '«Scarica .md» ha sveglia, rapporti a punti e scheda: ' + repr(md[md.find('## Mer'):][:260]))
    controlla('%' not in md and 'serie ' not in md and 'completamento' not in md, '«Scarica .md» senza percentuali e senza «serie N»')
    controlla('## Martedì 15 dicembre 2026' in md and 'Sveglia 7:05' in md, 'nel file c\'e\' anche il giorno con la sola sveglia')
    controlla('Giorni con attivit' not in md and 'Giornata non chiusa' not in md and 'voto medio' not in md,
              '«Scarica .md» senza conti dei giorni, senza voto medio e senza «Giornata non chiusa»: ' + repr(md[:120]))
    # la settimana a cavallo di due mesi sta intera in tutte e due le pagine
    pg.evaluate('''(() => { sveglie['2026-11-30'] = '06:50'; sveglie['2026-12-01'] = '07:10'; writeStore(SVEGLIE_KEY, sveglie);
      segnaLog('2026-11-30'); segnaLog('2026-12-01'); paintStorico(); })()''')
    pg.wait_for_timeout(300)
    cav = pg.evaluate('''(() => { const v = document.getElementById('storicoVista');
      return { mese: v.querySelector('.stcima').innerText.replace(/\\s+/g, ' ').trim(), sett: [...v.querySelectorAll('.stsettd')].map(d => [d.querySelector('.stsettt').textContent, [...d.querySelectorAll('.stg')].map(g => g.dataset.k)]) }; })()''')
    controlla('Dicembre 2026' in cav['mese'] and cav['sett'] == [['14–20 dic', [OGGI, '2026-12-15']], ['30 nov–6 dic', ['2026-12-01', '2026-11-30']]],
              'la settimana «30 nov–6 dic» sta intera nella pagina di dicembre, col lunedi\' 30 novembre: ' + json.dumps(cav['sett']))
    scaricato = pg.evaluate('''(() => { let t = null; const vera = download; download = (n, x) => { t = [n, x]; };
      document.querySelector('#storicoVista .stscarica').click(); download = vera; return t; })()''')
    controlla(bool(scaricato) and scaricato[0] == 'G Work 2026-12.md' and '## Lunedì 30 novembre 2026' in scaricato[1] and '## Mercoledì 16 dicembre 2026' in scaricato[1],
              '«Scarica .md» della pagina ha gli stessi giorni della pagina, anche lunedi\' 30 novembre')
    # novembre: la stessa settimana a cavallo, intera anche qui
    pg.click('#storicoVista .stcima .nav >> nth=0')
    pg.wait_for_timeout(400)
    nov = pg.evaluate('''(() => { const v = document.getElementById('storicoVista');
      return { mese: v.querySelector('.stcima').innerText.replace(/\\s+/g, ' ').trim(), sett: [...v.querySelectorAll('.stsettd')].map(d => [d.querySelector('.stsettt').textContent, [...d.querySelectorAll('.stg')].map(g => g.dataset.k)]) }; })()''')
    controlla('Novembre 2026' in nov['mese'] and nov['sett'] == [['30 nov–6 dic', ['2026-12-01', '2026-11-30']]],
              'la settimana «30 nov–6 dic» sta intera anche nella pagina di novembre: ' + json.dumps(nov))
    # un mese vuoto
    pg.click('#storicoVista .stcima .nav >> nth=0')
    pg.wait_for_timeout(300)
    pg.wait_for_function('!!document.querySelector("#storicoVista .stsettimane .nota")', timeout=5000)
    vuoto = pg.evaluate('[(document.querySelector("#storicoVista .stsettimane .nota") || {}).textContent, document.querySelectorAll("#storicoVista .stg").length, document.querySelector("#storicoVista .stscarica").hidden]')
    controlla(vuoto[:2] == ['Nessun rapporto in questo mese.', 0], 'ottobre: «Nessun rapporto in questo mese.»: ' + json.dumps(vuoto))
    controlla(vuoto[2] is True, 'in una pagina senza giorni «Scarica .md» non c\'e\'')
    pg.click('#storicoVista .stcima .nav >> nth=1')
    pg.wait_for_timeout(300)
    pg.click('#storicoVista .stcima .nav >> nth=1')
    pg.wait_for_timeout(300)
    controlla(not stor()['aperti'], 'cambiato mese, i giorni tornano chiusi')
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
    pg.wait_for_timeout(200)
    pg.click('#storicoVista .stg[data-k="%s"] .stvai' % OGGI)
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('!document.body.classList.contains("vistastorico") && viewKey') == OGGI, '«Apri la giornata» porta a quel giorno')
    pg.click('#bOggi')
    pg.wait_for_timeout(200)

    # --- 6. le Storie: il microfono cambia la storia aperta ---
    sid_st = pg.evaluate('creaStoria({ titolo: "Il parco", testo: "Faceva freddo." })')
    altra_st = pg.evaluate('creaStoria({ titolo: "Il mare", testo: "Faceva caldo." })')
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    pg.evaluate('id => { storiaAperta = id; paintStorie(); }', sid_st)
    pg.wait_for_timeout(200)
    m = mis('#storieVista .micpic')
    controlla(m and m['ultimo'] and m['w'] == 36 and m['destra'] <= 16, 'storia aperta: «← Storie» a sinistra, il microfono in fondo a destra: ' + json.dumps(m))
    pg.screenshot(path=os.path.join(FOTO, 'd-storia-aperta-412.png'))
    ia.piano['pioggia'] = [{'tipo': 'aggiorna_storia', 'storia_id': sid_st, 'aggiunta_ordinata': 'Poi e\' arrivata la pioggia.'},
                           {'tipo': 'aggiungi_task', 'nome': 'Non qui'}]
    pg.evaluate('([t, o]) => eseguiFrase(t, o)', ['aggiungi che poi e arrivata la pioggia', 'storie:' + sid_st])
    pg.wait_for_timeout(300)
    t = pg.evaluate('id => storieDati.testi[id].testo', sid_st)
    controlla(t == 'Faceva freddo.\n\nPoi e\' arrivata la pioggia.', 'la storia aperta si allunga: ' + repr(t))
    controlla(pg.evaluate('document.querySelector(".storiatesto").value').endswith('pioggia.'), 'l\'editor aperto mostra il testo nuovo')
    controlla(pg.evaluate('!tstore.tasks.some(t => t.nome === "Non qui")'), 'il microfono delle Storie non fa task')
    controlla('Faceva freddo' in contesto_ultimo(ia), 'il modello riceve la storia aperta')
    B.annulla(pg)
    controlla(pg.evaluate('id => storieDati.testi[id].testo', sid_st) == 'Faceva freddo.', 'Annulla rimette la storia com\'era')
    # mentre registra sulla storia aperta, aprirne un'altra lo ferma; l'audio parte per la storia di prima (errore 12)
    ia.testi = ['una frase per la storia di prima']
    pg.click('#storieVista .micpic')
    pg.wait_for_timeout(1200)
    controlla(pg.evaluate('!!reg && reg.origine') == 'storie:' + sid_st and pg.evaluate('document.querySelectorAll(".micpic.registra").length') == 1,
              'il microfono delle Storie registra sulla storia aperta')
    pg.evaluate('id => { storiaAperta = id; paintStorie(); }', altra_st)
    pg.wait_for_timeout(900)
    controlla(pg.evaluate('reg === null && !document.querySelector(".micpic.registra")'), 'aperta un\'altra storia, il microfono si ferma da solo')
    pg.wait_for_timeout(2000)
    ult = pg.evaluate('(dettati[dayKey(today())] || []).slice(-1)[0]')
    controlla(bool(ult) and ult['testo'] == 'una frase per la storia di prima' and ult['origine'] == 'storie:' + sid_st,
              'l\'audio parte con l\'origine presa all\'inizio (la storia di prima): ' + json.dumps(ult and [ult['testo'], ult['origine']]))
    pg.click('#bOggi')

    # --- 7. niente pallini: la linea verticale; le misure; chiaro e scuro ---
    pg.wait_for_timeout(300)
    pg.evaluate('''(() => { const k = dayKey(today()); const b = blocchiDi(k).filter(b => b.task && b.a - b.da >= 60)[0];
      const x = nuovaTask('Outreach', k, b.gws); x.q = 20; const y = nuovaTask('Loom', k, b.gws); setCheck(k, chiaveTask(y, b.gws), true); touch(); render(); })()''')
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-scuro-412.png'))
    riga = pg.evaluate('''(() => { const r = document.querySelector('.blk .tr[data-task]:not(.fatta)'); const f = document.querySelector('.blk .tr.fatta');
      const s = getComputedStyle(r), p = r.querySelector('.tpal'), ps = getComputedStyle(p), pr = p.getBoundingClientRect();
      const b = r.closest('.blk'); const righe = [...b.querySelectorAll('.bx > li')];
      return { alto: r.offsetHeight, testo: s.fontSize, linea: [s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor],
               kd: getComputedStyle(b).borderLeftColor,
               pallino: [ps.backgroundColor, ps.borderTopWidth], tocco: [pr.width, pr.height],
               passo: righe.length > 1 ? righe[1].getBoundingClientRect().top - righe[0].getBoundingClientRect().top : null,
               titolo: b.querySelector('.row').offsetHeight, ora: ORA_PX, testa: TESTA_PX, rigaPx: RIGA_PX,
               fatta: f ? [getComputedStyle(f.querySelector('.tnome')).textDecorationLine, getComputedStyle(f).opacity] : null }; })()''')
    controlla(riga['alto'] == 22 and riga['testo'] == '15px', 'la riga della task e\' alta 22 px, testo 15 px: ' + json.dumps([riga['alto'], riga['testo']]))
    controlla(riga['linea'][0] == '3px' and riga['linea'][1] == 'solid' and riga['linea'][2] == riga['kd'],
              'la task ha la linea verticale da 3 px, del colore della sessione: ' + json.dumps(riga['linea']))
    controlla(riga['pallino'][0] == 'rgba(0, 0, 0, 0)' and riga['pallino'][1] == '0px', 'niente pallino: la spunta non si vede ' + json.dumps(riga['pallino']))
    controlla(riga['tocco'][0] >= 40 and riga['tocco'][1] >= 32, 'la zona da toccare per spuntare e\' %d x %d px' % (riga['tocco'][0], riga['tocco'][1]))
    controlla(riga['passo'] == 24 and riga['rigaPx'] == 24 and riga['titolo'] == 22 and riga['testa'] == 22 and riga['ora'] == 72,
              'le misure del codice e dello schermo sono le stesse (passo 24, titolo 22, ora 72): ' + json.dumps([riga['passo'], riga['titolo'], riga['ora']]))
    controlla(riga['fatta'] and 'line-through' in riga['fatta'][0] and riga['fatta'][1] == '1', 'la task fatta e\' barrata e tenue, non sbiadita due volte: ' + json.dumps(riga['fatta']))
    # la nota del blocco: solo righe intere da 16 px, dentro il blocco, a filo col titolo
    note = pg.evaluate('''[...document.querySelectorAll('#list .blk .bnota')].map(n => { const r = n.getBoundingClientRect(), b = n.closest('.blk').getBoundingClientRect(),
      t = n.closest('.blk').querySelector('.ttl').getBoundingClientRect();
      return { alto: r.height, riga: getComputedStyle(n).lineHeight, dentro: r.bottom <= b.bottom + 0.5, filo: Math.round(r.left + parseFloat(getComputedStyle(n).paddingLeft) - t.left), nota_px: NOTA_PX }; })''')
    controlla(len(note) >= 1 and all(n['alto'] > 0 and n['alto'] % 16 == 0 and n['riga'] == '16px' and n['nota_px'] == 16 and n['dentro'] and abs(n['filo']) <= 1 for n in note),
              'la nota del blocco: righe intere da 16 px, dentro il blocco, a filo col titolo: ' + json.dumps(note[:3]))
    # le zone della spunta di due task vicine si sovrappongono: vale la riga sotto il dito
    due = pg.evaluate('''(() => { const k = dayKey(today()); const bl = blocchiDi(k).filter(b => b.task && b.a - b.da >= 90).pop();
      const a = nuovaTask('Prima riga', k, bl.gws, true), z = nuovaTask('Seconda riga', k, bl.gws, true); touch(); render();
      const ra = document.querySelector('.tr[data-task="' + a.id + '"]'); ra.scrollIntoView({ block: 'center' });
      const q = ra.getBoundingClientRect(), s = document.querySelector('.tr[data-task="' + z.id + '"]').getBoundingClientRect();
      const sotto = document.elementFromPoint(q.left + 5, q.bottom - 1);
      return { a: a.id, z: z.id, x: q.left + 5, y: q.bottom - 1, vicine: s.top - q.top, sotto: sotto && sotto.parentNode.dataset.task }; })()''')
    pg.mouse.click(due['x'], due['y'])
    pg.wait_for_timeout(300)
    dopo = pg.evaluate('([a, z]) => [!!document.querySelector(\'.tr.fatta[data-task="\' + a + \'"]\'), !!document.querySelector(\'.tr.fatta[data-task="\' + z + \'"]\')]', [due['a'], due['z']])
    controlla(due['vicine'] == 24 and dopo == [True, False],
              'un tocco in fondo alla linea di una task spunta quella, non la task sotto: ' + json.dumps([due['vicine'], due['sotto'] == due['z'], dopo]))
    pg.evaluate('document.documentElement.dataset.theme = "light"')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-chiaro-412.png'))
    b.close()
    b, ctx, pg = B.avvia(p, gh, ia, sito, larghezza=884)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-884.png'))
    # a 884 un tocco vero sul blocco del workout mostra il suo rapporto nel pannello
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 3: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    pg.wait_for_timeout(300)
    tw = tocca_wk()
    pg.mouse.click(tw['x'], tw['y'])
    pg.wait_for_timeout(400)
    aw = aperto_wk()
    controlla(tw['dentro'] and aw == {'aperta': True, 'rapporto': True, 'task': False, 'scheda': True, 'mic': True, 'campo': True}
              and pg.evaluate('document.getElementById("sessione").classList.contains("dock")'),
              'a 884 un tocco vero sul blocco del workout apre il rapporto nel pannello: ' + json.dumps(aw))
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-884.png'))
    # «← Sessione» nel pannello Workout: una scritta intera, non tagliata
    pg.evaluate('vedi("w")')
    pg.wait_for_timeout(500)
    tor = pg.evaluate('''(() => { const c = document.getElementById('chiudiW'), r = c.getBoundingClientRect(), t = document.querySelector('.wtabs').getBoundingClientRect(),
      m = document.getElementById('wMic').getBoundingClientRect();
      return { testo: c.textContent, torna: c.classList.contains('torna'), intero: c.scrollWidth <= c.clientWidth, dentro: r.right <= t.right + 0.5 && r.left >= m.right,
               largo: Math.round(r.width), alto: Math.round(r.height), mic: [Math.round(m.top - t.top), Math.round(t.bottom - m.bottom)] }; })()''')
    controlla(tor['testo'] == '← Sessione' and tor['torna'] and tor['intero'] and tor['dentro'] and tor['largo'] >= 80 and tor['alto'] >= 40 and min(tor['mic']) >= 4,
              'a 884 «← Sessione» si legge intero, dopo il microfono: ' + json.dumps(tor))
    pg.screenshot(path=os.path.join(FOTO, 'd-workout-884.png'))
    pg.click('#chiudiW')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.getElementById("sessione").open && !document.getElementById("chiudiW").classList.contains("torna")'), '«← Sessione» riporta alla sessione')
    b.close()

    # --- 8. giro 2: lo Storico con tanti dati, il workout segnato fatto, i tocchi, gli errori ---
    gh2 = GitHub()
    gh2.metti('tasks.json', tasks_v55())
    b, ctx, pg = B.avvia(p, gh2, ia, sito)
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 2: ['Gambe', ''], 3: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi bulgari con manubri', '3x10 per gamba']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    pg.wait_for_timeout(300)
    # i tocchi piccoli: le frecce del giorno e la matita della nota restano uguali, la zona cresce
    zone = pg.evaluate('''(() => { const n = document.querySelector('.daybar .nav'), r = n.getBoundingClientRect(), z = getComputedStyle(n, '::before');
      return { nav: [Math.round(r.width), Math.round(r.height)], zona: [parseFloat(z.width), parseFloat(z.height)],
               sopra: document.elementFromPoint(r.left + 10, r.top - 4) === n, sotto: document.elementFromPoint(r.left + 10, r.bottom + 4) === n }; })()''')
    controlla(zone['nav'] == [34, 26] and zone['zona'] == [34, 36] and zone['sopra'] and zone['sotto'],
              'le frecce del giorno: 34 x 26 px a vista, 34 x 36 da toccare: ' + json.dumps(zone))
    bl8 = pg.evaluate('(() => { const k = dayKey(today()); const b = blocchiDi(k).filter(b => b.task && b.a - b.da >= 60)[0]; return { tid: b.tid, id: b.id, gws: b.gws }; })()')
    pg.evaluate('id => openSessione(id)', bl8['tid'])
    pg.wait_for_timeout(300)
    mat = pg.evaluate('''(() => { const n = document.getElementById('sesNotaEdit'), r = n.getBoundingClientRect(), z = getComputedStyle(n, '::before'), c = document.querySelector('#sesCampo input');
      return { testo: n.textContent, zona: [Math.round(parseFloat(z.width)), Math.round(parseFloat(z.height))], vista: Math.round(r.height),
               campo: getComputedStyle(c).backgroundColor, rap: getComputedStyle(document.getElementById('sesRapTesto')).backgroundColor }; })()''')
    controlla(mat['testo'] == '✎' and mat['zona'][0] >= 40 and mat['zona'][1] >= 36 and mat['vista'] <= 24,
              'la matita della nota: piccola a vista, zona da toccare %s px' % json.dumps(mat['zona']))
    controlla(mat['campo'] == mat['rap'], 'nella sessione «+ scrivi una task» e «Cosa hai fatto?» hanno lo stesso fondo: ' + json.dumps([mat['campo'], mat['rap']]))
    pg.evaluate('document.documentElement.dataset.theme = "light"')
    ok8 = pg.evaluate('(() => { const s = getComputedStyle(document.getElementById("sesFatto")); return [s.backgroundColor, s.borderTopColor, getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()]; })()')
    pg.evaluate('delete document.documentElement.dataset.theme')
    controlla('111, 174, 142' not in ok8[0] and '0.14' in ok8[0] and ok8[2] == '#3d7a5c',
              'tema chiaro: «Segna fatto» prende il verde del tema (--accent), non quello scuro scritto a mano: ' + json.dumps(ok8))
    pg.evaluate('chiudiSessione()')
    # una task tolta da un rapporto e rimessa a mano: a mezzanotte fra le mancate c'e' una volta sola; se fatta, non c'e'
    man = pg.evaluate('''g => { const ieri = dayKey(shift(today(), -1));
      const x = nuovaTask('Loom di ieri', ieri, g, true), y = nuovaTask('Fattura di ieri', ieri, g, true);
      mancate[ieri] = (mancate[ieri] || []).concat([{ id: x.id, nome: x.nome, rank: x.rank, gws: [g] }, { id: y.id, nome: y.nome, rank: y.rank, gws: [g] }]);
      checks[ieri] = Object.assign({}, checks[ieri], { [chiaveTask(y, g)]: 1 });
      tidyTasks();
      return { loom: (mancate[ieri] || []).filter(m => m.id === x.id).length, fattura: (mancate[ieri] || []).filter(m => m.id === y.id).length,
               raccolta: findTask(x.id).giorno === null, md: (monthMarkdown('2026-12').match(/Loom di ieri/g) || []).length }; }''', bl8['gws'])
    controlla(man == {'loom': 1, 'fattura': 0, 'raccolta': True, 'md': 1},
              'la task tolta dal rapporto e rimessa a mano: fra le mancate una volta sola; fatta a mano, non e\' piu\' fra le lasciate indietro: ' + json.dumps(man))
    # a voce «l'idea X diventa una task» su un'idea che e' gia' una task: non ne nasce una seconda
    idea8 = pg.evaluate('(() => { const i = creaIdea({ titolo: "Sito nuovo", testo_ordinato: "Il sito." }, "sito"); ideaDiventaTask(i.id, null); return i.id; })()')
    ia.piano['idea del sito diventa'] = [{'tipo': 'idea_task', 'idea_id': idea8}]
    B.frase(pg, 'l\'idea del sito diventa una task')
    pg.wait_for_timeout(300)
    quante = pg.evaluate('tstore.tasks.filter(t => t.nome === "Sito nuovo").length')
    controlla(quante == 1 and 'gia\' una task' in B.banner(pg), 'a voce un\'idea che e\' gia\' una task non ne fa una seconda: %d task, banner %r' % (quante, B.banner(pg)))
    del ia.piano['idea del sito diventa']
    pg.evaluate('(() => { if (typeof nascondiUndo === "function") nascondiUndo(); })()')
    # la sessione di ieri aperta e il modello che mette «oggi»: il rapporto va su ieri, non si scarta
    ieri8 = pg.evaluate('''(() => { const ieri = dayKey(shift(today(), -1)); goTo(shift(today(), -1));
      const b = blocchiDi(ieri).filter(b => b.task && b.a - b.da >= 60)[0]; openSessione(b.tid, 'rapporto'); return { k: ieri, id: b.id, tid: b.tid, nome: b.nome }; })()''')
    pg.wait_for_timeout(300)
    ia.piano['preventivo di ieri'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [ieri8['id']], 'fatto': [], 'punti': ['Preventivo mandato']}]
    r8 = pg.evaluate('t => eseguiFrase(t, "sessione", { sessione: sessioneAperta() })', 'ho mandato il preventivo di ieri')
    pg.wait_for_timeout(300)
    dove8 = pg.evaluate('([i, o, tid]) => ({ ieri: (rapporti[i] || []).filter(r => (r.tappe || []).indexOf(tid) >= 0 && (r.punti || []).indexOf("Preventivo mandato") >= 0).length, oggi: (rapporti[o] || []).filter(r => (r.punti || []).indexOf("Preventivo mandato") >= 0).length, punti: [...document.querySelectorAll("#sesRapPunti li")].map(x => x.textContent) })', [ieri8['k'], OGGI, ieri8['tid']])
    controlla(r8['stato'] == 'ok' and dove8 == {'ieri': 1, 'oggi': 0, 'punti': ['Preventivo mandato']},
              'sessione di ieri aperta, il modello mette «oggi»: il rapporto va su ieri e si vede subito: ' + json.dumps([r8['stato'], dove8]))
    del ia.piano['preventivo di ieri']
    pg.evaluate('(() => { chiudiSessione(); goTo(today()); if (typeof nascondiUndo === "function") nascondiUndo(); })()')
    # lo Storico con tanti dati: 5 rapporti al giorno per tre settimane; oggi il workout solo segnato fatto, ieri il workout con la scheda
    pg.evaluate('''(() => { const P = [['30 outreach', '3 follow up', '1 Loom per il cliente nuovo', 'Risposto a tutte le mail'],
        ['Offerta high ticket: prima bozza', 'Prezzi da rivedere', 'Chiamata di vendita: chiusa'],
        ['Scheda Google: 12 foto caricate', 'Report mensile mandato', 'Sito: pagina contatti', 'Annunci: budget alzato'],
        ['SOP onboarding finita', 'Procedura delle recensioni scritta', 'Da fare domani: video'],
        ['Follow up ai 5 prospect caldi', '2 chiamate fissate', 'Nessuna risposta dal dentista']];
      for (let g = 0; g <= 16; g++) { const d = shift(today(), -g), kk = dayKey(d); if (d.getDay() === 0) continue;
        const r = routineFor(kk); sveglie[kk] = '06:' + String(15 + g).padStart(2, '0');
        rapporti[kk] = r.filter(t => !t.linea && t.gws != null).slice(0, 5).map((t, i) => ({ id: 'f' + kk + i, tappe: [t.id], ora: kk + 'T' + String(9 + i).padStart(2, '0') + ':00:00.000Z',
          previsto: [], fatto: [], testo: '', punti: P[(i + g) % P.length], agg: kk + 'T20:00:00.000Z', voce: true }));
        if (g === 1) { const w = r.find(t => t.slot != null); rapporti[kk].push({ id: 'w' + kk, tappe: [w.id], ora: kk + 'T12:45:00.000Z', previsto: [], fatto: [], testo: '', agg: kk + 'T20:00:00.000Z',
          workout: { scheda: 'Gambe', esercizi: schedaDelGiorno(kk, w.slot).esercizi, seguita: true, nota: '' } }); }
        segnaLog(kk); }
      const k = dayKey(today()); setCheck(k, routineFor(k).find(t => t.slot != null).id, true);
      /* un giorno col solo workout segnato fatto: domenica 13 */
      const dom = '2026-12-13'; checks[dom] = Object.assign({}, checks[dom], { [routineFor(dom).find(t => t.slot != null) ? routineFor(dom).find(t => t.slot != null).id : 'x']: 1 });
      writeStore(SVEGLIE_KEY, sveglie); writeStore(RAPPORTI_KEY, rapporti); touch(); render(); })()''')
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    wf = pg.evaluate('''k => { const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]'); const bb = [...g.querySelectorAll('.strapp1')].map(b => [b.querySelector('.strappn').textContent, [...b.querySelectorAll('.rappunti li')].map(x => x.textContent)]);
      return { ultimo: bb[bb.length - 1], quanti: bb.filter(b => b[0] === 'Gambe').length, md: monthMarkdown('2026-12').indexOf('### Gambe\\n- Fatto') >= 0 }; }''', OGGI)
    controlla(wf == {'ultimo': ['Gambe', ['Fatto']], 'quanti': 1, 'md': True},
              'il workout segnato fatto senza rapporto si legge nello Storico («Gambe» · «Fatto») e in «Scarica .md»: ' + json.dumps(wf))
    wi = pg.evaluate('''k => { const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]'); return [...g.querySelectorAll('.strapp1')].filter(b => b.querySelector('.strappn').textContent === 'Gambe').map(b => [...b.querySelectorAll('.rappunti li')].map(x => x.textContent)); }''', '2026-12-15')
    controlla(wi == [['Scheda seguita']], 'col rapporto del workout resta il rapporto, senza un «Fatto» in piu\': ' + json.dumps(wi))
    # la tendina e la data restano fisse mentre si scorre
    pg.evaluate('window.scrollTo(0, 700)')
    pg.wait_for_timeout(200)
    fis = pg.evaluate('''(() => { const s = document.querySelector('#storicoVista .stsettd[open] > summary').getBoundingClientRect(), t = document.querySelector('.top').getBoundingClientRect();
      const viste = [...document.querySelectorAll('#storicoVista .stsettd[open] .stg')].filter(g => { const r = g.getBoundingClientRect(); return r.top < 200 && r.bottom > 200; });
      const d = viste.length ? viste[0].querySelector('.stdata').getBoundingClientRect() : null;
      return { y: scrollY, barra: Math.round(t.bottom), tendina: Math.round(s.top), data: d ? Math.round(d.top) : null, giorno: viste.length ? viste[0].querySelector('.stdata').firstChild.textContent : '' }; })()''')
    controlla(fis['y'] == 700 and fis['tendina'] == fis['barra'] and fis['data'] is not None and 52 <= fis['data'] <= 110,
              'scorrendo, la tendina della settimana resta sotto la barra e la data del giorno in vista resta li\' sotto: ' + json.dumps(fis))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-scorso-412.png'))
    # un tocco sulla tendina fissa chiude la settimana: quelle prima salgono in cima
    bb = pg.locator('#storicoVista .stsettd >> nth=0 >> summary').bounding_box()
    pg.mouse.click(bb['x'] + 60, bb['y'] + 20)
    pg.wait_for_timeout(400)
    ch = pg.evaluate('[...document.querySelectorAll("#storicoVista .stsettd")].map(d => [d.querySelector("summary").textContent, d.open, Math.round(d.getBoundingClientRect().top)])')
    controlla(len(ch) == 3 and not ch[0][1] and all(52 <= c[2] <= 260 for c in ch),
              'un tocco sulla tendina fissa chiude la settimana e le altre due sono subito a vista: ' + json.dumps(ch))
    pg.mouse.click(bb['x'] + 60, pg.locator('#storicoVista .stsettd >> nth=0 >> summary').bounding_box()['y'] + 20)
    pg.wait_for_timeout(300)
    pg.evaluate('window.scrollTo(0, 0)')
    # il giorno aperto: la quantita' lunga della scheda va a capo, al nome resta meta' riga; il bottone si stacca dal fondo
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stdata')
    pg.wait_for_timeout(300)
    sc8 = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg.on'); const li = [...g.querySelectorAll('.rapscheda li')].find(l => /bulgari/.test(l.textContent));
      const n = li.querySelector('.n').getBoundingClientRect(), q = li.querySelector('.q').getBoundingClientRect(), l = li.getBoundingClientRect(), v = g.querySelector('.stvai');
      return { nome: Math.round(n.width), riga: Math.round(l.width), q: Math.round(q.width), alto: Math.round(l.height), fondi: [getComputedStyle(v).backgroundColor, getComputedStyle(g).backgroundColor] }; })()''')
    controlla(sc8['nome'] >= sc8['riga'] / 2 - 9 and sc8['q'] <= sc8['riga'] / 2 + 1,
              'scheda con «3x10 per gamba»: al nome resta almeno meta\' riga (%d px su %d), l\'esercizio e\' alto %d px' % (sc8['nome'], sc8['riga'], sc8['alto']))
    controlla(sc8['fondi'][0] != sc8['fondi'][1], '«Apri la giornata» non ha lo stesso fondo del giorno aperto: ' + json.dumps(sc8['fondi']))
    # il giorno aperto e' piu' alto dello schermo: il bottone resta a vista sopra la barra in basso; in fondo al giorno torna al suo posto
    av = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg.on'), v = g.querySelector('.stvai'); const r = v.getBoundingClientRect(), gr = g.getBoundingClientRect();
      const barra = document.querySelector('.bbar, .barra, nav.bb') ; const su = document.elementFromPoint(r.left + 10, r.top + 10);
      return { giorno: Math.round(gr.height), fuori: gr.bottom > innerHeight, sotto: Math.round(innerHeight - r.bottom), tocca: su === v, y: scrollY }; })()''')
    controlla(av['fuori'] and 52 <= av['sotto'] <= 70 and av['tocca'] and av['y'] == 0,
              'giorno aperto alto %d px: «Apri la giornata» e\' a vista sopra la barra in basso, senza scorrere: %s' % (av['giorno'], json.dumps(av)))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-bottone-412.png'))
    pg.evaluate('document.querySelector("#storicoVista .stg.on .rapscheda").scrollIntoView({ block: "center" })')
    pg.wait_for_timeout(200)
    fondo8 = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg.on'), v = g.querySelector('.stvai'); g.scrollIntoView({ block: 'end' }); window.scrollBy(0, 120);
      const r = v.getBoundingClientRect(), gr = g.getBoundingClientRect(), u = g.querySelector('.strapp').lastElementChild === v; return { ultimo: u, sotto: Math.round(gr.bottom - r.bottom) }; })()''')
    controlla(fondo8 == {'ultimo': True, 'sotto': 6}, 'arrivati in fondo al giorno il bottone sta al suo posto, in fondo (6 px dal bordo del giorno): ' + json.dumps(fondo8))
    pg.evaluate('document.querySelector("#storicoVista .stg.on .rapscheda").scrollIntoView({ block: "center" })')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-aperto-412.png'))
    pg.evaluate('window.scrollTo(0, 0)')
    solo = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg[data-k="2026-12-13"]');
      return g ? [g.querySelector('.stdata').textContent, [...g.querySelectorAll('.strappn')].map(x => x.textContent), [...g.querySelectorAll('.rappunti li')].map(x => x.textContent)] : null; })()''')
    controlla(solo == ['dom 13', ['Workout 1'], ['Fatto']],
              'un giorno col solo workout segnato fatto e\' nello Storico (domenica 13; senza scheda nel piano resta il nome del blocco): ' + json.dumps(solo))
    # telefono aperto (884): i giorni della settimana in due pile; aprire un giorno sposta solo quelli sotto di lui, nessun vuoto sotto il giorno corto
    pile = lambda: pg.evaluate('''(() => { const d = document.querySelector('#storicoVista .stsettd'); const c = d.querySelector('.stcol');
      const r = g => { const b = g.getBoundingClientRect(); return [g.dataset.k.slice(8), Math.round(b.left), Math.round(b.top), Math.round(b.bottom)]; };
      return { pile: [...c.querySelectorAll('.stlista')].map(u => [...u.querySelectorAll('.stg')].map(r)), ordine: [...d.querySelectorAll('.stg')].map(g => g.dataset.k.slice(8)) }; })()''')
    pg.set_viewport_size({'width': 884, 'height': 1000})
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    # tre giorni lunghi uguali: uno a sinistra, due a destra (le pile si dividono dove vengono alte piu' o meno uguali)
    pu = pile()
    controlla([[g[0] for g in u] for u in pu['pile']] == [['16'], ['15', '14']] and pu['ordine'] == ['16', '15', '14'],
              'a 884, oggi lungo come gli altri giorni: mer 16 a sinistra, mar 15 e lun 14 a destra: ' + json.dumps(pu['pile']))
    pg.evaluate('''(() => { const k = dayKey(today()); rapporti[k] = rapporti[k].slice(0, 1); writeStore(RAPPORTI_KEY, rapporti); })()''')
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    p0 = pile()
    sx, dx = p0['pile'][0], p0['pile'][1]
    controlla(p0['ordine'] == ['16', '15', '14'] and [g[0] for g in sx] == ['16', '15'] and [g[0] for g in dx] == ['14'] and dx[0][1] > sx[0][1] + 300 and dx[0][2] == sx[0][2],
              'a 884, oggi corto (un rapporto): a sinistra mer 16 e mar 15, a destra lun 14, alla stessa altezza: ' + json.dumps(p0['pile']))
    controlla(sx[1][2] == sx[0][3], 'sotto il giorno corto (mer 16, %d px) non resta un vuoto: mar 15 comincia subito sotto' % (sx[0][3] - sx[0][2]))
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
    pg.wait_for_timeout(300)
    p1 = pile()
    controlla(p1['pile'][1][0][2] == dx[0][2] and p1['pile'][0][1][2] > sx[1][2] and p1['pile'][0][0][2] == sx[0][2],
              'aperto mer 16, si sposta solo mar 15 sotto di lui; lun 14 nell\'altra pila resta fermo: ' + json.dumps(p1['pile']))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-884.png'))
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.wait_for_timeout(300)
    p2 = pile()
    controlla(all(g[1] == p2['pile'][0][0][1] for u in p2['pile'] for g in u) and p2['pile'][1][0][2] == p2['pile'][0][1][3],
              'a 412 le due pile stanno una sotto l\'altra, in ordine: ' + json.dumps(p2['pile']))
    pg.click('#bOggi')
    pg.wait_for_timeout(200)
    # da lunedi' 28 dicembre lo Storico si apre su dicembre, con la settimana «28 dic–3 gen» (prima: «Gennaio 2027»)
    pg.clock.set_fixed_time('2026-12-28T10:00:00+01:00')
    pg.evaluate('''(() => { stMese = null; sveglie['2026-12-28'] = '06:30'; writeStore(SVEGLIE_KEY, sveglie); })()''')
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    fine = pg.evaluate('''(() => { const v = document.getElementById('storicoVista'); const d = v.querySelector('.stsettd');
      return { mese: v.querySelector('.sttit').textContent, sett: d ? d.querySelector('summary').textContent : '', aperta: d ? d.open : false, giorni: d ? [...d.querySelectorAll('.stg')].map(g => g.dataset.k) : [] }; })()''')
    controlla(fine == {'mese': 'Dicembre 2026', 'sett': '28 dic–3 gen', 'aperta': True, 'giorni': ['2026-12-28']},
              'lunedi\' 28 dicembre lo Storico si apre su «Dicembre 2026» con la settimana di adesso: ' + json.dumps(fine))
    pg.click('#storicoVista .stcima .nav >> nth=1')
    pg.wait_for_timeout(400)
    gen = pg.evaluate('''(() => { const v = document.getElementById('storicoVista'); return [v.querySelector('.sttit').textContent, [...v.querySelectorAll('.stsettt')].map(x => x.textContent)]; })()''')
    controlla(gen == ['Gennaio 2027', ['28 dic–3 gen']], 'la stessa settimana sta anche nella pagina di gennaio: ' + json.dumps(gen))
    b.close()

    controlla(not B.errori, 'nessun errore nella pagina: ' + str(B.errori[:5]))
    sito.chiudi()

print('falliti:', B.controlla.falliti)
sys.exit(1 if B.controlla.falliti else 0)
