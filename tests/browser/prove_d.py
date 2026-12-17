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
    B.quieta(pg, 0)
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
    B.quieta(pg, 0)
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
               acc: (() => { const t = document.createElement('i'); t.style.color = 'var(--accent)'; document.body.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c; })(),
               lineaF: f ? getComputedStyle(f).borderLeftColor : null,
               pallino: [ps.backgroundColor, ps.borderTopWidth], tocco: [pr.width, pr.height],
               passo: righe.length > 1 ? righe[1].getBoundingClientRect().top - righe[0].getBoundingClientRect().top : null,
               titolo: b.querySelector('.row').offsetHeight, ora: ORA_PX, testa: TESTA_PX, rigaPx: RIGA_PX,
               fatta: f ? [getComputedStyle(f.querySelector('.tnome')).textDecorationLine, getComputedStyle(f).opacity] : null }; })()''')
    controlla(riga['alto'] == 22 and riga['testo'] == '15px', 'la riga della task e\' alta 22 px, testo 15 px: ' + json.dumps([riga['alto'], riga['testo']]))
    controlla(riga['linea'][0] == '3px' and riga['linea'][1] == 'solid' and riga['linea'][2] == riga['acc'] and riga['lineaF'] == riga['acc'] and riga['kd'] != riga['acc'],
              'la task ha la linea verticale da 3 px in --accent, come nella v55, anche da fatta (non del colore della sessione): ' + json.dumps([riga['linea'], riga['lineaF'], riga['kd']]))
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
    # nel pannello Workout a 884 non c'e' «← Sessione» (giro 3): si torna dalla linguetta «Sessione» del pannello
    pg.evaluate('vedi("w")')
    pg.wait_for_timeout(500)
    tor = pg.evaluate('''(() => { const c = document.getElementById('chiudiW'), t = document.querySelector('.wtabs').getBoundingClientRect(),
      m = document.getElementById('wMic').getBoundingClientRect(), s = document.querySelector('.ptab[data-pan="s"]').getBoundingClientRect();
      return { chiudi: getComputedStyle(c).display, testo: [...document.querySelectorAll('#wdrawer button')].filter(x => /Sessione/.test(x.textContent) && x.getBoundingClientRect().width > 0).length,
               aperto: document.getElementById('wdrawer').classList.contains('open'), mic: [Math.round(m.top - t.top), Math.round(t.bottom - m.bottom)],
               destra: Math.round(t.right - m.right), linguetta: Math.round(s.width) > 0 && s.bottom <= t.top + 1 }; })()''')
    controlla(tor['chiudi'] == 'none' and tor['testo'] == 0 and tor['aperto'] and min(tor['mic']) >= 4 and 0 <= tor['destra'] <= 12 and tor['linguetta'],
              'a 884 nel pannello Workout «← Sessione» non c\'e\' piu\': il microfono e\' l\'ultimo a destra, la linguetta «Sessione» sta sopra: ' + json.dumps(tor))
    pg.screenshot(path=os.path.join(FOTO, 'd-workout-884.png'))
    pg.click('.ptab[data-pan="s"]')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.getElementById("sessione").open && !document.getElementById("wdrawer").classList.contains("open")'), 'la linguetta «Sessione» del pannello riporta alla sessione')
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
      const piu = document.getElementById('sesPiu'), pr = piu.getBoundingClientRect();
      return { testo: n.textContent, zona: [Math.round(parseFloat(z.width)), Math.round(parseFloat(z.height))], vista: Math.round(r.height), larga: Math.round(r.width),
               accanto: Math.round(pr.height), angoli: [getComputedStyle(n).borderTopLeftRadius, getComputedStyle(piu).borderTopLeftRadius], centri: Math.round((r.top + r.bottom) / 2 - (pr.top + pr.bottom) / 2),
               campo: getComputedStyle(c).backgroundColor, rap: getComputedStyle(document.getElementById('sesRapTesto')).backgroundColor }; })()''')
    controlla(mat['testo'] == '✎' and mat['zona'][0] >= 40 and mat['zona'][1] >= 36 and mat['vista'] == mat['accanto'] == 32 and mat['larga'] == 32
              and mat['angoli'][0] == mat['angoli'][1] and mat['centri'] == 0,
              'la matita della nota ha la forma di «Dalla Raccolta» accanto (32 px, stesso angolo %s, stessa riga); zona da toccare %s px' % (mat['angoli'][0], json.dumps(mat['zona'])))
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
      const f = g.querySelector('.strappf'), n = f ? f.parentNode : null, sf = f ? getComputedStyle(f) : null, mu = document.createElement('i'); mu.style.color = 'var(--muted)'; g.appendChild(mu); const muted = getComputedStyle(mu).color; mu.remove();
      const md = monthMarkdown('2026-12');
      return { ultimo: bb[bb.length - 1], quanti: bb.filter(b => /^Gambe/.test(b[0])).length, md: md.indexOf('### Gambe · fatto\\n') >= 0 && md.indexOf('- Fatto') < 0,
               riga: n ? Math.round(n.getBoundingClientRect().height) : 0, tenue: !!sf && sf.color === muted && sf.fontWeight === '400' && getComputedStyle(n).fontWeight === '700' }; }''', OGGI)
    controlla(wf == {'ultimo': ['Gambe · fatto', []], 'quanti': 1, 'md': True, 'riga': 18, 'tenue': True},
              'il workout solo segnato fatto e\' su una riga sola nello Storico («Gambe · fatto», «fatto» tenue e non in grassetto) e in «Scarica .md»: ' + json.dumps(wf))
    wi = pg.evaluate('''k => { const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]'); return [...g.querySelectorAll('.strapp1')].filter(b => b.querySelector('.strappn').textContent === 'Gambe').map(b => [...b.querySelectorAll('.rappunti li')].map(x => x.textContent)); }''', '2026-12-15')
    controlla(wi == [['Scheda seguita']] and pg.evaluate('k => !document.querySelector(\'#storicoVista .stg[data-k="\' + k + \'"] .strappf\')', '2026-12-15'),
              'col rapporto del workout resta il rapporto, senza un «fatto» in piu\': ' + json.dumps(wi))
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
    av = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg.on'), v = g.querySelector('.stvai'), p = g.querySelector('.stpiede'); const r = v.getBoundingClientRect(), gr = g.getBoundingClientRect(),
        pr = p.getBoundingClientRect(), rr = g.querySelector('.strapp').getBoundingClientRect();
      const su = document.elementFromPoint(r.left + 10, r.top + 10);
      /* la striscia e' piena e larga quanto i rapporti: in ogni punto della sua riga sotto il dito c'e' lei, mai un punto del rapporto */
      const sotto = [0.05, 0.3, 0.6].map(f => { const e = document.elementFromPoint(pr.left + pr.width * f, pr.top + pr.height / 2); return !!e && (e === p || p.contains(e)); });
      const coperti = [...g.querySelectorAll('.rappunti li, .rapscheda li, .strappn')].filter(l => { const b = l.getBoundingClientRect(); return b.bottom > r.top && b.top < r.bottom && b.bottom <= pr.top + 0.5; }).length;
      return { giorno: Math.round(gr.height), fuori: gr.bottom > innerHeight, sotto: Math.round(innerHeight - pr.bottom), tocca: su === v, y: scrollY,
               piena: getComputedStyle(p).backgroundColor === getComputedStyle(g).backgroundColor && getComputedStyle(p).position === 'sticky', larga: Math.round(pr.width) >= Math.round(rr.width),
               striscia: sotto, coperti: coperti, alta: Math.round(pr.height) }; })()''')
    controlla(av['fuori'] and 50 <= av['sotto'] <= 62 and av['tocca'] and av['y'] == 0,
              'giorno aperto alto %d px: «Apri la giornata» e\' a vista sopra la barra in basso, senza scorrere: %s' % (av['giorno'], json.dumps(av)))
    controlla(av['piena'] and av['larga'] and all(av['striscia']) and av['coperti'] == 0 and 40 <= av['alta'] <= 48,
              '«Apri la giornata» sta in una striscia piena, larga quanto i rapporti (%d px alta): i punti le passano sotto, non sotto il solo bottone' % av['alta'])
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-bottone-412.png'))
    pg.evaluate('document.querySelector("#storicoVista .stg.on .rapscheda").scrollIntoView({ block: "center" })')
    pg.wait_for_timeout(200)
    fondo8 = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg.on'), v = g.querySelector('.stvai'), p = g.querySelector('.stpiede'); g.scrollIntoView({ block: 'end' }); window.scrollBy(0, 120);
      const r = v.getBoundingClientRect(), gr = g.getBoundingClientRect(), pr = p.getBoundingClientRect(), u = g.querySelector('.strapp').lastElementChild === p && p.lastElementChild === v;
      return { ultimo: u, sotto: Math.round(gr.bottom - r.bottom), striscia: Math.round(gr.bottom - pr.bottom) }; })()''')
    controlla(fondo8 == {'ultimo': True, 'sotto': 6, 'striscia': 0}, 'arrivati in fondo al giorno la striscia col bottone sta al suo posto, in fondo (il bottone a 6 px dal bordo del giorno): ' + json.dumps(fondo8))
    pg.evaluate('document.querySelector("#storicoVista .stg.on .rapscheda").scrollIntoView({ block: "center" })')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-pieno-aperto-412.png'))
    pg.evaluate('window.scrollTo(0, 0)')
    solo = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg[data-k="2026-12-13"]');
      return g ? [g.querySelector('.stdata').textContent, [...g.querySelectorAll('.strappn')].map(x => x.textContent), [...g.querySelectorAll('.rappunti li')].map(x => x.textContent)] : null; })()''')
    controlla(solo == ['dom 13', ['Workout 1 · fatto'], []],
              'un giorno col solo workout segnato fatto e\' nello Storico, su una riga (domenica 13; senza scheda nel piano resta il nome del blocco): ' + json.dumps(solo))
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

    # --- 9. giro 3: quante task si vedono, il blocco senza task, la riga della nota, il workout senza scheda, lo Storico, le Idee ---
    gh3 = GitHub()
    gh3.metti('tasks.json', tasks_v55())
    b, ctx, pg = B.avvia(p, gh3, ia, sito)
    acc9 = pg.evaluate('(() => { const t = document.createElement("i"); t.style.color = "var(--accent)"; document.body.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c; })()')
    # un blocco con piu' task di quante ne entrano: si vedono tutte le righe che entrano, niente «+N altre» (il numero e' gia' nel titolo)
    g9 = pg.evaluate('''(() => { const k = dayKey(today()); const bl = blocchiDi(k).filter(b => b.task);
      const nota = b => routineFor(k).find(t => t.id === b.tid).nota || '';
      const b60 = bl.find(b => b.a - b.da === 60 && nota(b).length > 100), b75 = bl.find(b => b.a - b.da === 75 && !nota(b)), bLungo = bl.find(b => b.a - b.da >= 120);
      const ids = ['Uno', 'Due', 'Tre', 'Quattro'].map(n => nuovaTask(n, k, b60.gws, true).id);
      ['Alfa', 'Beta', 'Gamma'].forEach(n => nuovaTask(n, k, b75.gws, true));
      touch(); render();
      const conta = tid => { const e = document.querySelector('#list .blk[data-tappa="' + tid + '"]'), q = e.getBoundingClientRect();
        return { task: e.querySelectorAll('.tr[data-task]').length, piu: e.querySelectorAll('.tpiu').length, n: (e.querySelector('.bn') || {}).textContent || '', alto: e.offsetHeight,
                 dentro: [...e.querySelectorAll('.tr[data-task]')].every(r => r.getBoundingClientRect().bottom <= q.bottom + 0.5) }; };
      return { k: k, b60: { tid: b60.tid, id: b60.id, gws: b60.gws, v: conta(b60.tid) }, b75: { tid: b75.tid, gws: b75.gws, v: conta(b75.tid) }, lungo: { tid: bLungo.tid, gws: bLungo.gws },
               ids: ids, tpiu: document.querySelectorAll('#list .tpiu').length }; })()''')
    v60, v75 = g9['b60']['v'], g9['b75']['v']
    controlla(v60 == {'task': 2, 'piu': 0, 'n': '0/4', 'alto': 70, 'dentro': True} and v60['task'] == (v60['alto'] - 22) // 24,
              'blocco da 1 ora con 4 task: si vedono le 2 che entrano, niente riga «+N altre», il titolo dice «0/4»: ' + json.dumps(v60))
    controlla(v75['task'] == min(3, (v75['alto'] - 22) // 24) and v75['task'] >= 2 and v75['piu'] == 0 and v75['n'] == '0/3' and v75['dentro'] and g9['tpiu'] == 0,
              'blocco da 75 minuti con 3 task: si vedono le %d che entrano (prima 1 + «+2 altre»): %s' % (v75['task'], json.dumps(v75)))
    pg.evaluate('id => document.querySelector(\'#list .blk[data-tappa="\' + id + \'"]\').scrollIntoView({ block: "center" })', g9['b60']['tid'])
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-giornata-tante-task-412.png'))
    pg.click('#list .blk[data-tappa="%s"] .ttl' % g9['b60']['tid'])
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.getElementById("sessione").open && document.querySelectorAll("#sesLista .tr[data-task]").length') == 4,
              'un tocco vero sul blocco apre la sessione con tutte e 4 le task')
    # una nota lunga gira intorno ai bottoni: accanto e' stretta, sotto torna larga quanto la finestra
    n5 = pg.evaluate('''(() => { const g = id => document.getElementById(id), r = e => e.getBoundingClientRect(); const riga = g('sesNotaRiga'), piu = g('sesPiu'), p = g('sesNotaTesto');
      const rg = document.createRange(); rg.selectNodeContents(p); const righe = [...rg.getClientRects()];
      const accanto = righe.filter(q => q.top < r(piu).bottom), sotto = righe.filter(q => q.top >= r(piu).bottom);
      return { caratteri: p.textContent.length, righe: righe.length, accanto: Math.round(Math.max(...accanto.map(q => q.right))), sotto: sotto.length ? Math.round(Math.max(...sotto.map(q => q.right))) : 0,
               bottone: Math.round(r(piu).left), matita: Math.round(r(g('sesNotaEdit')).left), larga: Math.round(r(riga).right), destra: Math.round(r(riga).right - r(piu).right) }; })()''')
    controlla(n5['caratteri'] > 100 and n5['accanto'] <= n5['matita'] and n5['sotto'] > n5['matita'] and n5['destra'] == 0,
              'nota lunga (%d caratteri): accanto ai bottoni il testo si ferma prima della matita (%d px), sotto passa oltre (riga piu\' lunga fino a %d px): %s' % (n5['caratteri'], n5['matita'], n5['sotto'], json.dumps(n5)))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-sessione-nota-lunga-412.png'))
    # «Dalla Raccolta» sta nella riga della nota, a destra; «Nessuna nota.» non c'e' piu' (blocco senza nota)
    pg.evaluate('id => openSessione(id)', g9['b75']['tid'])
    pg.wait_for_timeout(300)
    d5 = pg.evaluate('''(() => { const g = id => document.getElementById(id), r = e => e.getBoundingClientRect(); const riga = g('sesNotaRiga'), piu = g('sesPiu'), mat = g('sesNotaEdit');
      return { dentro: riga.contains(piu) && riga.contains(mat), piccolo: piu.classList.contains('piccolo'), testo: piu.textContent, destra: Math.round(r(riga).right - r(piu).right),
               stessaRiga: Math.abs((r(piu).top + r(piu).bottom) / 2 - (r(mat).top + r(mat).bottom) / 2) <= 8, dopoMatita: r(piu).left >= r(mat).right, sesaz: !!g('sesaz'),
               nota: g('sesNotaTesto').textContent, riga: Math.round(r(riga).height), tocco: Math.round(r(piu).height),
               nessuna: /Nessuna nota/.test(g('sessione').textContent) }; })()''')
    controlla(d5 == {'dentro': True, 'piccolo': True, 'testo': 'Dalla Raccolta', 'destra': 0, 'stessaRiga': True, 'dopoMatita': True, 'sesaz': False, 'nota': '', 'riga': 32, 'tocco': 32, 'nessuna': False},
              'sessione, linguetta Task: «Dalla Raccolta» e\' nella riga della nota, a destra, piccolo; senza nota resta solo la matita: ' + json.dumps(d5))
    alta = pg.evaluate('Math.round(document.getElementById("sessione").getBoundingClientRect().height)')
    controlla(alta <= 376, 'la sessione con 3 task e\' alta %d px (408 al giro 2: la riga del bottone non c\'e\' piu\')' % alta)
    # il nome lungo di una task col numero: fino a 3 righe nella sessione
    lungo = pg.evaluate('''o => { const x = nuovaTask('Preparare la proposta completa per il cliente nuovo con tutti i prezzi, le condizioni e i tempi di consegna scritti bene', o.k, o.b75.gws, true); x.q = 20; touch(); render(); paintSessione();
      const n = document.querySelector('#sesLista .tr[data-task="' + x.id + '"] .tnome'), s = getComputedStyle(n);
      return { id: x.id, righe: Math.round(n.clientHeight / parseFloat(s.lineHeight)), tetto: s.webkitLineClamp, tagliato: n.scrollHeight > n.clientHeight + 1 }; }''', g9)
    controlla(lungo['righe'] == 3 and lungo['tetto'] == '3', 'nella sessione il nome lungo di una task col numero si legge su 3 righe (prima 2): ' + json.dumps(lungo))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-sessione-task-412.png'))
    pg.evaluate('id => { eliminaTask(id); nascondiUndo(); chiudiSessione(); }', lungo['id'])
    # la task riaperta dal menu' ⋯ («Non fatta») e dalla Raccolta perde il numero fatto dettato
    pg.evaluate('''o => { const x = findTask(o.ids[0]); x.q = 20; x.qFatto = 40; setCheck(o.k, chiaveTask(x, o.b60.gws), true); touch(); render(); openSessione(o.b60.tid); }''', g9)
    pg.wait_for_timeout(300)
    pg.click('#sesLista .tr[data-task="%s"] .more' % g9['ids'][0])
    pg.wait_for_timeout(200)
    pg.click('#tendList .tendrow:has-text("Non fatta")')
    pg.wait_for_timeout(300)
    q1 = pg.evaluate('''o => { const x = findTask(o.ids[0]); const t = document.querySelector('#sesLista .tr[data-task="' + x.id + '"]');
      return { qFatto: x.qFatto === undefined, fatta: taskFatta(x, dayChecks(o.k)), numero: t.querySelector('.tq') ? t.querySelector('.tq').textContent : '', evid: !!t.querySelector('.tqfatto') }; }''', g9)
    controlla(q1['qFatto'] and not q1['fatta'] and '40' not in q1['numero'] and not q1['evid'],
              '«⋯ → Non fatta» toglie il numero fatto dettato (prima restava 40/20 su una task non fatta): ' + json.dumps(q1))
    # la stessa regola nella funzione della casella della Raccolta (chiamata diretta: nella lista una task fatta in un giorno non si vede, quindi coi tocchi li' non ci si arriva)
    q2 = pg.evaluate('''o => { const x = findTask(o.ids[0]); x.qFatto = 40; setCheck(o.k, chiaveTask(x, o.b60.gws), true); touch(); chiudiSessione(); render();
      spuntaDalMenu(x.id, false); return { qFatto: x.qFatto === undefined, fatta: taskFatta(x, dayChecks(o.k)) }; }''', g9)
    controlla(q2 == {'qFatto': True, 'fatta': False}, 'riaperta dalla funzione della casella della Raccolta (spuntaDalMenu): via il numero fatto dettato: ' + json.dumps(q2))
    # a destra il numero della task e «nella Raccolta» finiscono dove finisce l'orario del titolo; la mancata ha la linea tratteggiata in --accent
    d9 = pg.evaluate('''o => { const k = o.k;
      const x = nuovaTask('Outreach', k, o.lungo.gws, true); x.q = 20; x.qFatto = 40; setCheck(k, chiaveTask(x, o.lungo.gws), true);
      mancate[k] = [{ id: 'zz9', nome: 'Persa oggi', rank: 'B', gws: [o.lungo.gws] }]; writeStore(MANCATE_KEY, mancate); touch(); render();
      const fine = sel => { const e = document.querySelector(sel); if (!e) return null; const b = e.closest('.blk'); const u = e.lastElementChild || e;
        return [u.textContent, Math.round(b.querySelector('.bt').getBoundingClientRect().right * 10) / 10, Math.round(u.getBoundingClientRect().right * 10) / 10]; };
      const m = document.querySelector('#list .tr.mancata'), s = m ? getComputedStyle(m) : null;
      const r = { numero: fine('#list .tr[data-task="' + x.id + '"]'), raccolta: fine('#list .tr.mancata'), mancata: s ? [s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor] : null };
      delete mancate[k]; writeStore(MANCATE_KEY, mancate); render(); return r; }''', g9)
    controlla(bool(d9['numero']) and d9['numero'][0] == '40/20' and abs(d9['numero'][1] - d9['numero'][2]) <= 0.5
              and bool(d9['raccolta']) and d9['raccolta'][0] == 'nella Raccolta' and abs(d9['raccolta'][1] - d9['raccolta'][2]) <= 0.5,
              'a destra il numero «40/20» e «nella Raccolta» finiscono in riga con l\'orario del titolo (prima 4 px prima): ' + json.dumps([d9['numero'], d9['raccolta']], ensure_ascii=False))
    controlla(d9['mancata'] == ['3px', 'dashed', acc9], 'la task mancata ha la linea tratteggiata in --accent: ' + json.dumps(d9['mancata']))
    # un blocco senza task (Pranzo) si apre sulla linguetta Rapporto, con un tocco vero
    t6 = pg.evaluate('''(() => { const k = dayKey(today()); const b = blocchiDi(k).find(b => !b.task && b.slot == null && b.a - b.da >= 60);
      const e = document.querySelector('#list .blk[data-tappa="' + b.tid + '"]'); e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, s = document.elementFromPoint(x, y);
      return { nome: b.nome, tid: b.tid, x: x, y: y, dentro: !!s && s.closest('.blk') === e }; })()''')
    pg.mouse.click(t6['x'], t6['y'])
    pg.wait_for_timeout(300)
    a6 = pg.evaluate('''(() => { const g = id => document.getElementById(id), vis = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
      return { aperta: g('sessione').open, titolo: g('sesTit').textContent, rapporto: vis(g('sesPagR')), task: vis(g('sesPagT')), campo: vis(g('sesRapTesto')), mic: vis(g('sesMic')) }; })()''')
    controlla(t6['dentro'] and a6 == {'aperta': True, 'titolo': t6['nome'], 'rapporto': True, 'task': False, 'campo': True, 'mic': True},
              'un tocco vero su un blocco senza task («%s») lo apre sulla linguetta Rapporto: campo e microfono subito: %s' % (t6['nome'], json.dumps(a6)))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-blocco-senza-task-412.png'))
    pg.evaluate('chiudiSessione()')
    # il blocco del workout senza scheda quel giorno: il rapporto e' a punti, come in una sessione senza task
    w9 = pg.evaluate('''(() => { const k = dayKey(today()); const b = blocchiDi(k).find(b => b.slot != null);
      const e = document.querySelector('#list .blk[data-tappa="' + b.tid + '"]'); e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect(); return { k: k, sid: b.id, tid: b.tid, nome: b.nome, slot: b.slot, scheda: workoutDi(k, b.slot), x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()''')
    controlla(w9['scheda'] == '', 'oggi il blocco «%s» non ha una scheda' % w9['nome'])
    pg.mouse.click(w9['x'], w9['y'])
    pg.wait_for_timeout(300)
    s9 = pg.evaluate('''(() => { const g = id => document.getElementById(id), vis = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
      return { rapporto: vis(g('sesPagR')), scheda: vis(g('sesRapScheda')), campo: vis(g('sesRapTesto')), mic: vis(g('sesMic')), quando: g('sesQuando').textContent,
               scritta: /Scheda senza esercizi/.test(g('sessione').textContent) }; })()''')
    controlla(s9 == {'rapporto': True, 'scheda': False, 'campo': True, 'mic': True, 'quando': '12:30–13:00 · mer 16 dic', 'scritta': False},
              'workout senza scheda: si apre sul rapporto, senza scheda e senza «Scheda senza esercizi.»: ' + json.dumps(s9))
    ia.piano['30 minuti di corsa'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [w9['sid']], 'fatto': [], 'punti': ['30 minuti di corsa']}]
    pg.fill('#sesRapTesto', '30 minuti di corsa')
    pg.press('#sesRapTesto', 'Enter')
    pg.wait_for_timeout(1500)
    r9 = pg.evaluate('''o => { const l = (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0);
      return { quanti: l.length, punti: l.length ? l[0].punti : null, workout: l.length ? !!l[0].workout : null, vista: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent),
               campo: document.getElementById('sesRapTesto').value, banner: (document.querySelector('#undo .undot') || {}).textContent || '' }; }''', w9)
    controlla(r9['quanti'] == 1 and r9['punti'] == ['30 minuti di corsa'] and r9['workout'] is False and r9['vista'] == ['30 minuti di corsa'] and r9['campo'] == ''
              and 'RAPPORTO DETTATO DENTRO LA SESSIONE ' + w9['sid'] in contesto_ultimo(ia) and 'non fatta' not in r9['banner'],
              'workout senza scheda, scritto «30 minuti di corsa» + Invio con le chiavi: 1 rapporto a punti salvato (prima «scheda che non c\'e\'», 0 rapporti): ' + json.dumps(r9))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-workout-senza-scheda-412.png'))
    del ia.piano['30 minuti di corsa']
    pg.evaluate('nascondiUndo()')
    # il microfono del rapporto in quel blocco detta il rapporto della sessione, non quello del workout
    pg.click('#sesMic')
    pg.wait_for_timeout(1300)
    m9 = pg.evaluate('({ origine: reg && reg.origine, sessione: reg && reg.sessione ? reg.sessione.tappa_id : null })')
    ia.testi = ['']
    pg.click('#sesMic')
    pg.wait_for_timeout(1000)
    controlla(m9 == {'origine': 'sessione', 'sessione': w9['sid']}, 'workout senza scheda: il microfono del rapporto detta il rapporto di quel blocco: ' + json.dumps(m9))
    # senza le chiavi della voce: il rapporto scritto si salva lo stesso, a punti, sul blocco
    pg.evaluate('localStorage.removeItem(ANTH_KEY)')
    pg.fill('#sesRapTesto', 'Stretching. Dieci minuti di corda')
    pg.press('#sesRapTesto', 'Enter')
    pg.wait_for_timeout(500)
    pg.evaluate('localStorage.setItem(ANTH_KEY, "anth-finta")')
    r9b = pg.evaluate('''o => { const l = (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0); const u = l[l.length - 1];
      return { quanti: l.length, workout: !!u.workout, punti: GWRegistro.puntiDi(u) }; }''', w9)
    controlla(r9b == {'quanti': 2, 'workout': False, 'punti': ['Stretching', 'Dieci minuti di corda']}, 'workout senza scheda, senza le chiavi: il rapporto scritto si salva a punti: ' + json.dumps(r9b))
    pg.evaluate('(() => { nascondiUndo(); chiudiSessione(); })()')
    # lo Storico lo mostra col nome del blocco e il punto
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    sw9 = pg.evaluate('''o => { const g = document.querySelector('#storicoVista .stg[data-k="' + o.k + '"]');
      return g ? [...g.querySelectorAll('.strapp1')].map(b => [b.querySelector('.strappn').textContent, [...b.querySelectorAll('.rappunti li')].map(x => x.textContent)]) : null; }''', w9)
    controlla(sw9 == [[w9['nome'], ['30 minuti di corsa', 'Stretching', 'Dieci minuti di corda']]], 'nello Storico: «%s» coi suoi punti: %s' % (w9['nome'], json.dumps(sw9)))
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    # il microfono del pannello Workout: senza scheda oggi detta il rapporto a punti di quel blocco; con la scheda resta quello del workout
    pg.evaluate('openW(true); setTab("w")')
    pg.wait_for_timeout(500)
    pg.click('#wMic')
    pg.wait_for_timeout(1300)
    p9 = pg.evaluate('({ sessione: reg && reg.sessione ? reg.sessione.tappa_id : null, rosso: document.getElementById("wMic").classList.contains("registra") })')
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE ' + w9['sid']] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [w9['sid']], 'fatto': [], 'punti': ['Corsa in salita']}]
    ia.testi = ['ho fatto la corsa in salita']
    pg.click('#wMic')
    pg.wait_for_timeout(2000)
    B.quieta(pg, 0)
    p9['rapporti'] = pg.evaluate('o => (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0 && !r.workout && (r.punti || []).indexOf("Corsa in salita") >= 0).length', w9)
    p9['messaggio'] = 'RAPPORTO DETTATO DENTRO LA SESSIONE ' + w9['sid'] in contesto_ultimo(ia)
    controlla(p9 == {'sessione': w9['sid'], 'rosso': True, 'rapporti': 1, 'messaggio': True},
              'pannello Workout in un giorno senza scheda: il microfono detta il rapporto a punti del blocco del workout: ' + json.dumps(p9))
    del ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE ' + w9['sid']]
    pg.evaluate('''(() => { nascondiUndo(); tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 3: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    pg.click('#wMic')
    pg.wait_for_timeout(1300)
    p9c = pg.evaluate('({ origine: reg && reg.origine, sessione: reg ? reg.sessione : "?" })')
    ia.testi = ['']
    pg.click('#wMic')
    pg.wait_for_timeout(1000)
    controlla(p9c == {'origine': 'workout:%s:%s' % (OGGI, w9['slot']), 'sessione': None}, 'con la scheda del giorno il microfono del pannello Workout resta quello del workout: ' + json.dumps(p9c))
    pg.evaluate('openW(false)')
    pg.wait_for_timeout(200)
    # col workout e la scheda: sotto il titolo «Gambe» c'e' solo l'ora (via «Workout 1 ·»); nella linguetta Task «Apri il workout» sta nella riga della nota
    pg.evaluate('id => openSessione(id, "task")', w9['tid'])
    pg.wait_for_timeout(300)
    k9 = pg.evaluate('''(() => { const g = id => document.getElementById(id), r = e => e.getBoundingClientRect(); const riga = g('sesNotaRiga'), sc = g('sesScheda');
      return { titolo: g('sesTit').textContent, quando: g('sesQuando').textContent, apri: sc.textContent, dentro: riga.contains(sc) && !sc.hidden, piccolo: sc.classList.contains('piccolo'),
               destra: Math.round(r(riga).right - r(sc).right), piu: g('sesPiu').hidden }; })()''')
    controlla(k9 == {'titolo': 'Gambe', 'quando': '12:30–13:00 · mer 16 dic', 'apri': 'Apri il workout', 'dentro': True, 'piccolo': True, 'destra': 0, 'piu': True},
              'blocco del workout: sotto «Gambe» solo l\'ora e il giorno; «Apri il workout» nella riga della nota, a destra: ' + json.dumps(k9))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-workout-task-412.png'))
    pg.evaluate('chiudiSessione()')
    # lo Storico: un giorno lungo coi punti lunghi (almeno 43 caratteri); la striscia di «Apri la giornata» non lascia punti coperti a meta'
    pg.evaluate('''(() => { nascondiUndo(); for (const g of [0, 1]) { const kk = dayKey(shift(today(), -g)); const r = routineFor(kk).filter(t => !t.linea).slice(0, 10);
        rapporti[kk] = r.map((t, i) => ({ id: 'L' + kk + i, tappe: [t.id], ora: kk + 'T' + String(9 + i).padStart(2, '0') + ':00:00.000Z', previsto: [], fatto: [], testo: '',
          punti: [1, 2, 3, 4, 5].map(n => 'Scheda Google del cliente ' + (i + 1) + ': ' + (10 + n) + ' foto caricate'), agg: kk + 'T20:00:00.000Z', voce: true })); segnaLog(kk); }
      writeStore(RAPPORTI_KEY, rapporti); touch(); render(); })()''')
    meta9 = '''(() => { const g = document.querySelector('#storicoVista .stg.on'), v = g.querySelector('.stvai').getBoundingClientRect(), p = g.querySelector('.stpiede');
      let sotto = 0, meta = 0, lungo = 0;
      for (const li of g.querySelectorAll('.rappunti li')) { lungo = Math.max(lungo, li.textContent.length); const rg = document.createRange(); rg.selectNodeContents(li);
        for (const q of rg.getClientRects()) if (q.right > v.left && q.left < v.right && q.bottom > v.top && q.top < v.bottom) {
          sotto++; const e = document.elementFromPoint(q.left + 2, Math.min(innerHeight - 1, (q.top + q.bottom) / 2)); if (!(e && (e === p || p.contains(e)))) meta++; } }
      return [sotto, meta, lungo]; })()'''
    for larghezza in (412, 884):
        pg.set_viewport_size({'width': larghezza, 'height': 915})
        pg.click('#bOggi')
        pg.wait_for_timeout(300)
        pg.click('#bStorico')
        pg.wait_for_timeout(500)
        pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
        pg.wait_for_timeout(300)
        giri = []
        for y in (0, 120, 240, 360):
            pg.evaluate('y => window.scrollTo(0, y)', y)
            pg.wait_for_timeout(150)
            giri.append(pg.evaluate(meta9))
            if y == 120:
                pg.screenshot(path=os.path.join(FOTO, 'd-g3-storico-punti-lunghi-%d.png' % larghezza))
        controlla(all(g[0] > 0 for g in giri) and sum(g[1] for g in giri) == 0 and giri[0][2] >= 43,
                  'a %d, giorno lungo coi punti da %d caratteri, 4 posizioni: sotto «Apri la giornata» passano %d righe di testo, coperte a meta\' 0 (la striscia le copre intere): %s'
                  % (larghezza, giri[0][2], sum(g[0] for g in giri), json.dumps(giri)))
        pg.evaluate('window.scrollTo(0, 0)')
        pg.wait_for_timeout(150)
        pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
        pg.wait_for_timeout(200)
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    # allargare un giorno con la cima sopra lo schermo non sposta la pagina
    ieri9 = pg.evaluate('dayKey(shift(today(), -1))')
    leggi9 = 'k => { const g = document.querySelector(\'#storicoVista .stg[data-k="\' + k + \'"]\'); return [scrollY, Math.round(g.getBoundingClientRect().top), g.classList.contains("on")]; }'
    fermo = pg.evaluate('''k => { const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]'); window.scrollTo(0, scrollY + g.getBoundingClientRect().top + 150);
      const e = document.elementFromPoint(250, 300);
      return { cima: Math.round(g.getBoundingClientRect().top), y: scrollY, dentro: !!e && e.closest('.stg') === g, ancora: getComputedStyle(e).overflowAnchor + '/' + getComputedStyle(document.getElementById('storicoVista')).overflowAnchor }; }''', OGGI)
    salti = []
    for _ in range(4):
        pg.mouse.click(250, 300)
        pg.wait_for_timeout(250)
        salti.append(pg.evaluate(leggi9, OGGI))
    controlla(fermo['cima'] == -150 and fermo['dentro'] and fermo['ancora'].endswith('/none') and all(s[0] == fermo['y'] and s[1] == -150 for s in salti) and [s[2] for s in salti] == [True, False, True, False],
              'Storico: giorno con la cima a -150 px, 4 tocchi (apre e chiude): la pagina resta ferma (scrollY %d): %s' % (fermo['y'], json.dumps(salti)))
    # l'ultimo giorno, con la pagina in fondo e «Scarica .md» a vista sotto di lui: allargarlo non sposta la pagina
    fondo9 = pg.evaluate('''k => { window.scrollTo(0, document.documentElement.scrollHeight); const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]'), r = g.getBoundingClientRect();
      const sc = document.querySelector('#storicoVista .stscarica').getBoundingClientRect(); const y = Math.max(r.top + 30, 160), e = document.elementFromPoint(250, y);
      return { y: scrollY, cima: Math.round(r.top), tocco: y, dentro: !!e && e.closest('.stg') === g, scarica: sc.top < innerHeight }; }''', ieri9)
    pg.mouse.click(250, fondo9['tocco'])
    pg.wait_for_timeout(250)
    ap9 = pg.evaluate(leggi9, ieri9)
    pg.mouse.click(250, fondo9['tocco'])
    pg.wait_for_timeout(250)
    ch9 = pg.evaluate(leggi9, ieri9)
    controlla(fondo9['dentro'] and fondo9['scarica'] and ap9 == [fondo9['y'], fondo9['cima'], True] and ch9 == [fondo9['y'], fondo9['cima'], False],
              'Storico in fondo alla pagina, «Scarica .md» a vista: aperto e richiuso l\'ultimo giorno, la pagina resta ferma: ' + json.dumps([fondo9, ap9, ch9]))
    pg.evaluate('window.scrollTo(0, 0)')
    # Idee: «Annulla» di un'idea chiusa resta 15 secondi; «Idea → Task» si riaccende se la task non c'e' piu'
    pg.click('#bIdee')
    pg.wait_for_timeout(300)
    i9 = pg.evaluate('(() => { const a = creaIdea({ titolo: "Corso di vendita", testo_ordinato: "Un corso breve." }, "corso"); const b = creaIdea({ titolo: "Podcast", testo_ordinato: "Un episodio al mese." }, "podcast"); paintIdee(); return { a: a.id, b: b.id }; })()')
    pg.click('.idearow:has-text("Corso di vendita")')
    pg.wait_for_timeout(300)
    pg.click('.ideabtn .btn:has-text("Chiudi")')
    pg.wait_for_timeout(200)
    pg.clock.run_for(8000)
    pg.wait_for_timeout(200)
    u8 = pg.evaluate('(() => { const b = document.getElementById("undo"); return { vista: !!b && !b.hidden, annulla: !!b && !b.querySelector(".undob").hidden, testo: b ? b.querySelector(".undot").textContent : "" }; })()')
    controlla(u8 == {'vista': True, 'annulla': True, 'testo': 'Idea chiusa: Corso di vendita'}, 'idea chiusa col bottone: dopo 8 secondi «Annulla» c\'e\' ancora (prima spariva a 7): ' + json.dumps(u8))
    pg.click('#undo .undob')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('id => !!ideaDi(id) && !ideaDi(id).tolto', i9['a']), '«Annulla» dopo 8 secondi rimette l\'idea')
    pg.evaluate('id => chiudiIdea(id)', i9['a'])
    pg.clock.run_for(15500)
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.getElementById("undo").hidden'), 'dopo 15 secondi il banner se ne va')
    t9 = pg.evaluate('''id => { const r = ideaDiventaTask(id, null);
      const leggi = () => { ideaAperta = id; paintIdee(); const tk = [...document.querySelectorAll('#ideeVista .ideabtn .btn')].find(x => /task|Task/.test(x.textContent)); const b = [tk ? tk.textContent : '', tk ? tk.disabled : null];
        ideaAperta = null; paintIdee(); const riga = [...document.querySelectorAll('#ideeVista .idearow')].find(x => /Podcast/.test(x.textContent));
        return b.concat([riga ? /✓ task/.test(riga.querySelector('.ideameta').textContent) : null]); };
      const prima = leggi(); eliminaTask(r.x.id); nascondiUndo(); return { prima: prima, dopo: leggi() }; }''', i9['b'])
    controlla(t9 == {'prima': ['✓ è una task', True, True], 'dopo': ['Idea → Task', False, False]},
              'idea diventata task: il bottone e\' spento; eliminata la task, «Idea → Task» si riaccende e «✓ task» sparisce dalla lista: ' + json.dumps(t9, ensure_ascii=False))
    # Storie: nella lista solo data e parole (via «bozza · scritta»); «+ Aggiungi pagina da foto» ha lo spazio ai lati
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    st9 = pg.evaluate('''(() => { storiaAperta = creaStoria({ origine: 'scritta' }); paintStorie();
      const ag = [...document.querySelectorAll('#storieVista .ideabtn .btn')].find(x => /Aggiungi pagina/.test(x.textContent)), s = getComputedStyle(ag), rg = document.createRange(); rg.selectNodeContents(ag);
      const t = rg.getBoundingClientRect(), q = ag.getBoundingClientRect(), riga = ag.parentNode.getBoundingClientRect(), lati = [s.paddingLeft, s.paddingRight];
      const elim = [...document.querySelectorAll('#storieVista .ideabtn .btn')].find(x => x.textContent === 'Elimina'), alti = [Math.round(q.height), Math.round(elim.getBoundingClientRect().height), s.fontSize, getComputedStyle(elim).fontSize];
      storiaAperta = null; paintStorie();
      const meta = [...document.querySelectorAll('#storieVista .idearow .ideameta')].map(x => x.textContent);
      return { ai_lati: lati, spazio: [Math.round(t.left - q.left), Math.round(q.right - t.right)], dentro: q.right <= riga.right + 0.5, meta: meta, alti: alti }; })()''')
    controlla(st9['alti'] == [34, 34, '12.5px', '12.5px'], 'Storie: «+ Aggiungi pagina da foto» e\' come «Elimina» accanto (34 px, scritta da 12,5; prima 40 px e scritta da 14): ' + json.dumps(st9['alti']))
    controlla(st9['ai_lati'] == ['12px', '12px'] and min(st9['spazio']) >= 11 and st9['dentro'], '«+ Aggiungi pagina da foto»: 12 px di spazio ai lati della scritta (prima 0), dentro la riga: ' + json.dumps([st9['ai_lati'], st9['spazio']]))
    controlla(len(st9['meta']) >= 1 and st9['meta'][0] == '16 dic · 0 parole' and not any('bozza' in m or 'scritta' in m or 'finita' in m for m in st9['meta']),
              'Storie, lista: sotto il titolo solo data e parole, niente «bozza · scritta»: ' + json.dumps(st9['meta'], ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'd-g3-storie-412.png'))
    pg.click('#bOggi')
    b.close()

    # --- 10. giro 4: il pannello Workout/Dieta si ridisegna, il rapporto (tanti punti, tolte, scheda, bottoni), lo Storico (nome salvato, riga trovata, ritorno, 884) ---
    gh4 = GitHub()
    gh4.metti('tasks.json', tasks_v55())
    ia.piano = {}
    ia.testi = []
    b, ctx, pg = B.avvia(p, gh4, ia, sito)
    dico = lambda testo, origine, ses=None: (pg.evaluate('([t, o, s]) => eseguiFrase(t, o, s ? { sessione: s } : undefined)', [testo, origine, ses]), pg.wait_for_timeout(500))[0]
    # la scheda «Gambe» c'e' (martedi'), ma oggi il blocco del workout non ha una scheda
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 2: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10'], ['Leg extension', '3x12'], ['Plank', '3x60s']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    pg.wait_for_timeout(300)
    w4 = pg.evaluate('''(() => { const k = dayKey(today()); const b = blocchiDi(k).find(b => b.slot != null);
      return { k: k, sid: b.id, tid: b.tid, nome: b.nome, slot: b.slot, scheda: workoutDi(k, b.slot), tappa: nomeTappa(routineFor(k).find(t => t.id === b.tid)) }; })()''')
    # il modello risponde «rapporto_workout» a un rapporto dettato dentro quel blocco: resta il rapporto a punti di quel blocco, non finisce sotto «Gambe»
    ia.piano['solo tre serie'] = [{'tipo': 'rapporto_workout', 'scheda_id': 'Gambe', 'seguita': False, 'testo': 'Squat: solo 3 serie', 'punti': ['Squat: solo 3 serie']}]
    dico('oggi solo tre serie di squat', 'sessione', {'giorno': w4['k'], 'tappa_id': w4['sid'], 'nome': w4['nome']})
    rw = pg.evaluate('''o => { const l = rapporti[o.k] || []; return { quanti: l.length, tappe: l.map(r => r.tappe), workout: l.map(r => !!r.workout), punti: l.map(r => GWRegistro.puntiDi(r)),
      nomi: rapportiDelGiorno(o.k).map(g => g.nome), salvato: l.map(r => r.nome) }; }''', w4)
    controlla(w4['scheda'] == '' and rw == {'quanti': 1, 'tappe': [[w4['tid']]], 'workout': [False], 'punti': [['Squat: solo 3 serie']], 'nomi': [w4['tappa']], 'salvato': [w4['tappa']]},
              'rapporto dettato dentro «%s» (oggi senza scheda) con la risposta «rapporto_workout»: resta il rapporto a punti di quel blocco, non va sotto «Gambe»: %s' % (w4['nome'], json.dumps(rw, ensure_ascii=False)))
    B.annulla(pg)
    controlla(pg.evaluate('k => (rapporti[k] || []).length', w4['k']) == 0, '«Annulla» lo toglie')
    del ia.piano['solo tre serie']

    # il pannello Workout aperto si ridisegna dopo un dettato e dopo «Annulla» (prima restava fermo finche' non lo chiudevi)
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 3: ['Gambe', ''] }); tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    pg.wait_for_timeout(300)
    pg.evaluate('openW(true); setTab("w")')
    pg.wait_for_timeout(700)
    pan = lambda: ' | '.join(pg.frame_locator('#wframe').locator('.tab-oggi').all_inner_texts()).upper()
    wp = {'prima': pan()}
    ia.piano['al posto degli affondi'] = [{'tipo': 'cambia_esercizio', 'scheda_id': 'Gambe', 'esercizio_id': 'e1', 'con': 'Leg press', 'serie': '4x10', 'giorno': OGGI}]
    ia.testi = ['oggi al posto degli affondi metti leg press quattro per dieci']
    pg.click('#wMic')
    pg.wait_for_timeout(1300)
    pg.click('#wMic')
    B.quieta(pg)
    pg.wait_for_timeout(400)
    wp['dopo'] = pan()
    wp['banner'] = B.banner(pg)
    controlla('AFFONDI' in wp['prima'] and 'LEG PRESS' not in wp['prima'] and 'LEG PRESS' in wp['dopo'] and 'AFFONDI' not in wp['dopo'],
              'pannello Workout aperto: dopo il dettato «al posto degli affondi metti leg press» la scheda di oggi mostra subito LEG PRESS (banner: %s)' % wp['banner'])
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-workout-dopo-dettato-412.png'))
    B.annulla(pg)
    pg.wait_for_timeout(600)
    wp['annullato'] = pan()
    controlla('LEG PRESS' not in wp['annullato'] and 'AFFONDI' in wp['annullato'], 'dopo «Annulla» il pannello torna subito agli AFFONDI')
    del ia.piano['al posto degli affondi']
    # lo stesso per la Dieta, col microfono centrale
    pg.click('#tabD')
    pg.wait_for_timeout(400)
    dieta = lambda: pg.evaluate('document.querySelector("#wlist").innerText')
    dp = {'prima': dieta()}
    ia.piano['stasera mangio salmone'] = [{'tipo': 'cambia_dieta', 'pasto_id': pg.evaluate('PASTI[PASTI.length - 1].id'), 'testo': 'Salmone e riso', 'giorno': OGGI}]
    dico('stasera mangio salmone', 'mic')
    dp['dopo'] = dieta()
    B.annulla(pg)
    pg.wait_for_timeout(400)
    dp['annullato'] = dieta()
    controlla('Salmone e riso' not in dp['prima'] and 'Salmone e riso' in dp['dopo'] and 'Salmone e riso' not in dp['annullato'],
              'pannello Dieta aperto: «stasera mangio salmone» si vede subito, e dopo «Annulla» non c\'e\' piu\'')
    del ia.piano['stasera mangio salmone']
    pg.evaluate('setTab("w"); openW(false)')
    pg.wait_for_timeout(300)

    # un secondo rapporto che nomina Outreach senza il numero non cancella il «40» del primo
    q4 = pg.evaluate('''(() => { const k = dayKey(today()); const bl = blocchiDi(k).filter(b => b.task && b.a - b.da >= 60); const b = bl[0], c = bl[1];
      const x = nuovaTask('Outreach', k, b.gws, true); x.q = 20; touch(); render();
      const tp = id => nomeTappa(routineFor(k).find(t => t.id === id));
      return { k: k, sid: b.id, tid: b.tid, nome: b.nome, tappa: tp(b.tid), gws: b.gws, out: x.id, altro: { sid: c.id, tid: c.tid, nome: c.nome, tappa: tp(c.tid) } }; })()''')
    ses4 = {'giorno': q4['k'], 'tappa_id': q4['sid'], 'nome': q4['nome']}
    ia.piano['quaranta outreach'] = [{'tipo': 'rapporto', 'fatto': [{'nome': 'Outreach', 'q': 40, 'task_id': q4['out']}], 'punti': ['40 outreach (previsti 20)']}]
    ia.piano['ancora outreach'] = [{'tipo': 'rapporto', 'fatto': [{'nome': 'Outreach', 'task_id': q4['out']}], 'punti': ['Altri outreach nel pomeriggio']}]
    dico('ho fatto quaranta outreach', 'sessione', ses4)
    qf = [pg.evaluate('id => findTask(id).qFatto', q4['out'])]
    dico('ho fatto ancora outreach', 'sessione', ses4)
    qf.append(pg.evaluate('id => findTask(id).qFatto', q4['out']))
    qf.append(pg.evaluate('o => (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0).map(r => r.nome)', q4))
    controlla(qf == [40, 40, [q4['tappa'], q4['tappa']]],
              'un secondo rapporto che nomina Outreach senza numero non cancella il «40 fatti» del primo; i due rapporti dettati portano il nome della sessione: ' + json.dumps(qf, ensure_ascii=False))
    pg.evaluate('nascondiUndo()')

    # «Tornate nella Raccolta»: non ripete la task che un punto dice gia' con la sua prima parola; al massimo due righe; senza task tolte non occupa posto
    pg.evaluate('''o => { ['Loom video', 'Chiamata Rossi', 'Preparare il preventivo per lo studio dentistico', 'Rifare la pagina dei contatti del sito nuovo',
      'Mandare il report mensile con i numeri di novembre', 'Sistemare le foto della scheda Google del cliente'].forEach(n => nuovaTask(n, o.k, o.gws, true)); touch(); render(); }''', q4)
    ia.piano['giro di oggi'] = [{'tipo': 'rapporto', 'fatto': [{'nome': 'Chiamata con Marco'}], 'punti': ['Loom non fatto', 'Chiamata con Marco']}]
    dico('il giro di oggi: loom non fatto, ho chiamato Marco', 'sessione', ses4)
    pg.evaluate('nascondiUndo()')
    pg.evaluate('id => openSessione(id, "rapporto")', q4['tid'])
    pg.wait_for_timeout(400)
    tl = pg.evaluate('''(() => { const e = document.getElementById('sesRapTolte'), s = getComputedStyle(e);
      return { testo: e.textContent, alta: Math.round(e.getBoundingClientRect().height), riga: parseFloat(s.lineHeight), nascosta: e.hidden }; })()''')
    controlla(not tl['nascosta'] and 'Chiamata Rossi' in tl['testo'] and 'Loom video' not in tl['testo'] and 'Preparare il preventivo' in tl['testo'],
              '«Tornate nella Raccolta» non ripete «Loom video» (il punto dice gia\' «Loom non fatto»), ma tiene «Chiamata Rossi» («Chiamata con Marco» e\' un\'altra cosa): ' + tl['testo'])
    controlla(tl['alta'] <= 2 * tl['riga'] + 1, '«Tornate nella Raccolta» con 5 task dai nomi lunghi: al massimo due righe (%d px, riga da %d)' % (tl['alta'], tl['riga']))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-rapporto-tolte-412.png'))
    # i due bottoni del piede uguali; il campo delle task con l'angolo del campo del rapporto
    bt = pg.evaluate('''(() => { const g = id => document.getElementById(id), r = e => e.getBoundingClientRect(), s = e => getComputedStyle(e);
      g('sesTabT').click(); const c = document.querySelector('#sesCampo input'); const campo = s(c).borderTopLeftRadius; g('sesTabR').click();
      return { larghi: [Math.round(r(g('sesFatto')).width), Math.round(r(g('sesChiudi')).width)], alti: [Math.round(r(g('sesFatto')).height), Math.round(r(g('sesChiudi')).height)],
               scritte: [s(g('sesFatto')).fontSize, s(g('sesChiudi')).fontSize], campo: campo, rapporto: s(g('sesRapTesto')).borderTopLeftRadius }; })()''')
    controlla(abs(bt['larghi'][0] - bt['larghi'][1]) <= 1 and bt['alti'] == [40, 40] and bt['scritte'] == ['14px', '14px'],
              '«Segna fatto» e «Chiudi» sono uguali (prima 185 e 161 px, 14 e 13 px): ' + json.dumps(bt))
    controlla(bt['campo'] == '8px' == bt['rapporto'], 'il campo «+ task» ha l\'angolo del campo del rapporto (8 px, prima 4): ' + json.dumps([bt['campo'], bt['rapporto']]))
    pg.evaluate('chiudiSessione()')
    pg.evaluate('id => openSessione(id, "rapporto")', q4['altro']['tid'])
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('(() => { const e = document.getElementById("sesRapTolte"); return e.hidden && getComputedStyle(e).display === "none"; })()'),
              'in una sessione senza task tornate nella Raccolta quella riga non c\'e\' (nascosta davvero)')
    pg.evaluate('chiudiSessione()')

    # tanti punti (piu' alti della finestra): si apre dall'ultimo, e il campo col microfono resta a vista anche risalendo
    pg.evaluate('''o => { const p = ['Scheda Google del cliente: 12 foto caricate e descrizione rifatta da capo', 'Report mensile mandato al cliente con i numeri di novembre e il confronto',
        'Sito: sistemata la pagina contatti e il modulo che non mandava le mail', 'Annunci: budget alzato del venti per cento sulle due campagne migliori', 'Chiamata fatta'];
      rapporti[o.k] = (rapporti[o.k] || []).concat([0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'M' + i, tappe: [o.altro.tid], nome: o.altro.tappa, ora: o.k + 'T06:0' + i + ':00.000Z',
        previsto: [], fatto: [], testo: '', punti: p.slice(0, 4).concat([i === 6 ? 'Ultimo punto del giorno' : p[4]]), agg: o.k + 'T10:00:00.000Z', voce: true })));
      writeStore(RAPPORTI_KEY, rapporti); segnaLog(o.k); touch(); render(); }''', q4)
    pg.evaluate('id => openSessione(id, "rapporto")', q4['altro']['tid'])
    pg.wait_for_timeout(400)
    MIS = '''(() => { const g = id => document.getElementById(id), r = e => e.getBoundingClientRect(); const d = g('sessione'), c = r(g('sesRapTesto')), f = r(g('sesFatto')), dr = r(d), m = r(g('sesMic'));
      const l = g('sesRapPunti'), u = r(l.lastElementChild), p = r(l.firstElementChild); const sotto = document.elementFromPoint(c.left + 20, c.top + c.height / 2);
      return { scorre: d.scrollHeight > d.clientHeight + 1, in_fondo: d.scrollTop + d.clientHeight >= d.scrollHeight - 1, su: d.scrollTop <= 0,
               campo_a_vista: c.top >= dr.top && c.bottom <= f.top + 1 && sotto === g('sesRapTesto'), mic_a_vista: m.top >= dr.top && m.bottom <= f.top + 1,
               ultimo_a_vista: u.top >= dr.top && u.bottom <= c.top + 1, primo_a_vista: p.top >= dr.top && p.bottom <= c.top + 1, punti: l.children.length, ultimo: l.lastElementChild.textContent }; })()'''
    giu = pg.evaluate(MIS)
    controlla(giu['scorre'] and giu['in_fondo'] and giu['campo_a_vista'] and giu['mic_a_vista'] and giu['ultimo_a_vista'] and giu['ultimo'] == 'Ultimo punto del giorno',
              'rapporto con %d punti: si apre dal fondo, con l\'ultimo punto, il campo e il microfono a vista: %s' % (giu['punti'], json.dumps(giu, ensure_ascii=False)))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-rapporto-tanti-punti-412.png'))
    pg.evaluate('document.getElementById("sessione").scrollTop = 0')
    pg.wait_for_timeout(200)
    su = pg.evaluate(MIS)
    controlla(su['su'] and su['primo_a_vista'] and su['campo_a_vista'] and su['mic_a_vista'],
              'risalendo ai primi punti il campo «Cosa hai fatto?» e il microfono restano a vista sopra «Segna fatto» (prima sparivano sotto): ' + json.dumps(su, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-rapporto-tanti-punti-su-412.png'))
    pg.evaluate('chiudiSessione()')

    # la scheda nel rapporto: due colonne coi nomi corti; una colonna sola quando nome e quantita' sono lunghi insieme
    SCH = '''id => { openSessione(id, 'rapporto'); const u = document.getElementById('sesRapScheda'); const l = [...u.querySelectorAll('li')];
      const r = { una: u.classList.contains('una'), colonne: getComputedStyle(u).columnCount, righe: l.length, alti: l.map(x => Math.round(x.getBoundingClientRect().height)),
        sinistre: [...new Set(l.map(x => Math.round(x.getBoundingClientRect().left)))].length, alta: Math.round(u.getBoundingClientRect().height) }; return r; }'''
    corta = pg.evaluate(SCH, w4['tid'])
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-scheda-due-colonne-412.png'))
    pg.evaluate('''(() => { chiudiSessione(); tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Bulgarian split squat con manubri', '3x10 per gamba'],
      ['Leg extension', '3x12'], ['Plank', '3x60s']], rec: '' } }); tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    lunga = pg.evaluate(SCH, w4['tid'])
    pg.wait_for_timeout(300)
    controlla(not corta['una'] and corta['sinistre'] == 2 and lunga['una'] and lunga['colonne'] == '1' and lunga['sinistre'] == 1 and max(lunga['alti']) <= min(corta['alti']) + 1,
              'la scheda nel rapporto: due colonne coi nomi corti; con «Bulgarian split squat con manubri · 3x10 per gamba» una colonna, un esercizio per riga: ' + json.dumps([corta, lunga]))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-scheda-una-colonna-412.png'))
    pg.evaluate('chiudiSessione()')

    # il rapporto del workout dettato (col microfono del rapporto) che il modello non capisce: le parole tornano nel campo di quel blocco
    pg.evaluate('id => openSessione(id, "rapporto")', w4['tid'])
    pg.wait_for_timeout(300)
    nw = pg.evaluate('k => (rapporti[k] || []).length', OGGI)
    ia.testi = ['oggi ho fatto una cosa diversa dal solito']
    pg.click('#sesMic')
    pg.wait_for_timeout(1300)
    dw = {'origine': pg.evaluate('reg && reg.origine')}
    pg.click('#sesMic')
    B.quieta(pg, 1000)
    pg.wait_for_timeout(300)
    dw.update(pg.evaluate('''k => ({ campo: document.getElementById('sesRapTesto').value, salva: !document.getElementById('sesRapSalva').hidden, n: (rapporti[k] || []).length,
      banner: (document.querySelector('#undo .undot') || {}).textContent || '' })''', OGGI))
    controlla(dw == {'origine': 'workout:%s:%s' % (OGGI, w4['slot']), 'campo': 'oggi ho fatto una cosa diversa dal solito', 'salva': True, 'n': nw, 'banner': 'Non ho capito.'},
              'rapporto del workout dettato e non capito (una domanda): le parole tornano nel campo, con «Salva»: ' + json.dumps(dw, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-workout-dettato-domanda-412.png'))
    pg.fill('#sesRapTesto', '')
    pg.evaluate('(() => { nascondiUndo(); chiudiSessione(); })()')

    # il nome della sessione si salva nel rapporto: scritto senza le chiavi, e dal rapporto del workout
    pg.evaluate('localStorage.removeItem(ANTH_KEY)')
    pg.evaluate('id => openSessione(id, "rapporto")', q4['tid'])
    pg.wait_for_timeout(300)
    pg.fill('#sesRapTesto', 'Preventivo mandato')
    pg.press('#sesRapTesto', 'Enter')
    pg.wait_for_timeout(500)
    pg.evaluate('localStorage.setItem(ANTH_KEY, "anth-finta"); chiudiSessione(); nascondiUndo();')
    ia.piano['ho fatto la scheda'] = [{'tipo': 'rapporto_workout', 'scheda_id': 'Gambe', 'seguita': True, 'giorno': OGGI}]
    dico('ho fatto la scheda', 'workout:%s:%s' % (OGGI, w4['slot']))
    pg.evaluate('nascondiUndo()')
    ns = pg.evaluate('''o => { const l = rapporti[o.k] || []; const u = l.filter(r => (r.tappe || []).indexOf(o.tid) >= 0).pop(), w = l.find(r => r.workout);
      return { scritto: u ? [u.testo || (u.punti || [])[0], u.nome] : null, workout: w ? [w.workout.scheda, w.nome] : null }; }''', q4)
    controlla(ns == {'scritto': ['Preventivo mandato', q4['tappa']], 'workout': ['Gambe', w4['tappa']]},
              'il rapporto scritto e quello del workout salvano il nome della sessione: ' + json.dumps(ns, ensure_ascii=False))
    # due rapporti vecchi (senza nome) di due sessioni che non ci sono piu': restano «Rapporto», ma non si mescolano
    pg.evaluate('''o => { rapporti[o.k] = rapporti[o.k].concat([['vecchia~1', 'Punto della prima sessione vecchia'], ['vecchia~2', 'Punto della seconda sessione vecchia']].map((v, i) => (
        { id: 'V' + i, tappe: [v[0]], ora: o.k + 'T05:0' + i + ':00.000Z', previsto: [], fatto: [], testo: '', punti: [v[1]], agg: o.k + 'T05:00:00.000Z' })));
      writeStore(RAPPORTI_KEY, rapporti); segnaLog(o.k); }''', q4)
    gruppi = lambda: pg.evaluate('k => rapportiDelGiorno(k).map(g => [g.nome, g.punti.length, g.punti[0] || ""])', q4['k'])
    g_prima = gruppi()
    # la routine cambia: via dal mercoledi' le due sessioni coi rapporti
    tolte = pg.evaluate('''o => { const w = settimanaDaScrivere(); const via = w.sess.filter(x => x.day === 3 && [o.tappa, o.altro.tappa].indexOf(nomeTappa(x)) >= 0);
      w.sess = w.sess.filter(x => via.indexOf(x) < 0); settimanaCambiata(); touch(); render();
      const r = routineFor(o.k); return { via: via.length, ancora: [o.tid, o.altro.tid].filter(id => r.some(t => t.id === id)).length }; }''', q4)
    g_dopo = gruppi()
    nomi_dopo = [g[0] for g in g_dopo]
    controlla(tolte == {'via': 2, 'ancora': 0} and g_dopo == g_prima and q4['tappa'] in nomi_dopo and q4['altro']['tappa'] in nomi_dopo and nomi_dopo.count('Rapporto') == 2,
              'tolte dalla routine le sessioni «%s» e «%s», nello Storico i loro rapporti tengono il nome e i punti; i due rapporti vecchi senza nome restano «Rapporto» ma separati: %s'
              % (q4['tappa'], q4['altro']['tappa'], json.dumps(g_dopo, ensure_ascii=False)))
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    pg.click('#storicoVista .stg[data-k="%s"] .stdata' % OGGI)
    pg.wait_for_timeout(300)
    vn = pg.evaluate('k => [...document.querySelectorAll(\'#storicoVista .stg[data-k="\' + k + \'"] .strappn\')].map(x => x.textContent)', OGGI)
    controlla(q4['tappa'] in vn and q4['altro']['tappa'] in vn, 'e si leggono cosi\' nella pagina dello Storico: ' + json.dumps(vn, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-storico-sessioni-tolte-412.png'), full_page=True)
    pg.click('#bOggi')
    pg.wait_for_timeout(300)

    # la ricerca nello Storico: toccato un risultato, il punto trovato e' a vista e resta segnato
    pg.evaluate('''(() => { const semina = (kk, n, parola) => { const r = routineFor(kk).filter(t => !t.linea && t.gws != null);
        rapporti[kk] = r.slice(0, n).map((t, i) => ({ id: 'L' + kk + i, tappe: [t.id], nome: nomeTappa(t), ora: kk + 'T' + String(9 + i).padStart(2, '0') + ':00:00.000Z', previsto: [], fatto: [], testo: '',
          punti: ['Scheda Google del cliente: 12 foto caricate e descrizione rifatta', 'Report mensile mandato al cliente con i numeri di novembre', 'Sito: sistemata la pagina contatti e il modulo',
                  'Annunci: budget alzato del venti per cento', i === n - 1 ? parola : 'Chiamata fatta'], agg: kk + 'T20:00:00.000Z', voce: true }));
        segnaLog(kk); };
      semina('2026-12-10', 7, 'Bonifico del commercialista arrivato'); semina('2026-12-15', 3, 'Contratto firmato');
      writeStore(RAPPORTI_KEY, rapporti); touch(); render(); })()''')
    pg.click('#bStorico')
    pg.wait_for_timeout(600)
    pg.click('#storicoVista .cercaidee')
    pg.keyboard.type('bonifico', delay=30)
    pg.wait_for_function('() => document.querySelectorAll("#storicoVista .strisrow").length === 1', timeout=8000)
    pg.click('#storicoVista .strisrow')
    pg.wait_for_timeout(700)
    TROV = '''(() => { const l = [...document.querySelectorAll('#storicoVista .rappunti li.trovato')]; if (!l.length) return { quanti: 0 };
      const e = l[0], r = e.getBoundingClientRect(), s = getComputedStyle(e), a = getComputedStyle(e.previousElementSibling); const testa = document.querySelector('.top').getBoundingClientRect().bottom;
      const barra = document.getElementById('barra').getBoundingClientRect().top; const sotto = document.elementFromPoint(r.left + 30, r.top + r.height / 2);
      return { quanti: l.length, testo: e.textContent, giorno: e.closest('.stg').dataset.k, peso: s.fontWeight, peso_altri: a.fontWeight, colore_diverso: s.color !== a.color,
               a_vista: r.top >= testa && r.bottom <= barra && (sotto === e || e.contains(sotto)), uguali: [...document.querySelectorAll('#storicoVista .rappunti li')].filter(x => x.textContent === 'Chiamata fatta' && x.classList.contains('trovato')).length }; })()'''
    tr = pg.evaluate(TROV)
    controlla(tr.get('quanti') == 1 and tr['testo'] == 'Bonifico del commercialista arrivato' and tr['giorno'] == '2026-12-10' and tr['peso'] == '600' and tr['peso_altri'] == '400'
              and tr['colore_diverso'] and tr['a_vista'] and tr['uguali'] == 0,
              'toccato il risultato di «bonifico»: nel giorno lungo (35 punti) il punto trovato e\' a vista e segnato, solo lui: ' + json.dumps(tr, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-storico-riga-trovata-412.png'))
    # una ricerca nuova toglie il segno
    pg.click('#storicoVista .cercaidee')
    pg.keyboard.type('x', delay=30)
    pg.wait_for_timeout(500)
    senza = pg.evaluate('document.querySelectorAll("#storicoVista .rappunti li.trovato").length')
    pg.fill('#storicoVista .cercaidee', '')
    pg.wait_for_timeout(500)
    controlla(senza == 0 and pg.evaluate('document.querySelectorAll("#storicoVista .rappunti li.trovato").length') == 0, 'con una ricerca nuova il punto non e\' piu\' segnato')

    # «Apri la giornata» e ritorno: lo Storico e' dov'era (stesso giorno aperto, stesso punto della pagina)
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stdata')
    pg.wait_for_timeout(300)
    pg.evaluate('document.querySelector(\'#storicoVista .stg[data-k="2026-12-15"]\').scrollIntoView({ block: "start" })')
    pg.wait_for_timeout(200)
    y0 = pg.evaluate('Math.round(scrollY)')
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stvai')
    pg.wait_for_timeout(500)
    gio = pg.evaluate('({ giorno: viewKey, storico: document.body.classList.contains("vistastorico") })')
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    rit = pg.evaluate('({ aperti: [...document.querySelectorAll("#storicoVista .stg.on")].map(g => g.dataset.k), y: Math.round(scrollY) })')
    controlla(y0 > 40 and gio == {'giorno': '2026-12-15', 'storico': False} and rit == {'aperti': ['2026-12-15'], 'y': y0},
              'da «Apri la giornata» (martedi\' 15) tornando allo Storico: lo stesso giorno aperto, la pagina allo stesso punto (%d px): %s' % (y0, json.dumps(rit)))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-storico-ritorno-412.png'))
    # passando da Oggi si riparte puliti, come prima
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    pul = pg.evaluate('({ aperti: document.querySelectorAll("#storicoVista .stg.on").length, y: Math.round(scrollY) })')
    controlla(pul == {'aperti': 0, 'y': 0}, 'passando da Oggi lo Storico riparte pulito, dalla cima: ' + json.dumps(pul))

    # telefono aperto (884): «Apri la giornata» mostra a destra il primo rapporto di quel giorno, non la sessione di adesso
    pg.set_viewport_size({'width': 884, 'height': 1000})
    pg.click('#bOggi')
    pg.wait_for_timeout(400)
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stdata')
    pg.wait_for_timeout(300)
    pg.click('#storicoVista .stg[data-k="2026-12-15"] .stvai')
    pg.wait_for_timeout(600)
    p8 = pg.evaluate('''(() => { const g = id => document.getElementById(id); const primo = rapporti['2026-12-15'][0];
      return { pannello: document.body.classList.contains('conpannello') && g('sessione').open, sua: sesId === primo.tappe[0], rapporto: !g('sesPagR').hidden, quando: g('sesQuando').textContent,
               punti: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent).slice(0, 1), titolo: g('sesTit').textContent, nome: primo.nome }; })()''')
    controlla(p8['pannello'] and p8['sua'] and p8['rapporto'] and 'mar 15 dic' in p8['quando'] and p8['punti'] == ['Scheda Google del cliente: 12 foto caricate e descrizione rifatta'],
              'a 884 «Apri la giornata» di martedi\' 15: il pannello a destra mostra il primo rapporto di quel giorno («%s»), non la sessione di adesso: %s' % (p8['nome'], json.dumps(p8, ensure_ascii=False)))
    pg.screenshot(path=os.path.join(FOTO, 'd-g4-apri-giornata-884.png'))
    # a 884 le colonne di destra di Idee e Storie restano vuote: via «Tocca un'idea per aprirla.» e «Tocca una storia per aprirla.»
    pg.evaluate('''(() => { const id = 'iG4'; idee[id] = { id: id, titolo: 'Idea di prova', testo_originale: 'x', testo_ordinato: 'x', punti: [], progetto: null, tag: [], creata: new Date().toISOString(), agg: new Date().toISOString() };
      if (typeof segnaIdea === 'function') segnaIdea(id);
      creaStoria({ titolo: 'Storia di prova', testo: 'Una riga sola.' }); })()''')
    sc = {}
    for chi, bott in (('idee', '#bIdee'), ('storie', '#bStorie')):
        pg.click(bott)
        pg.wait_for_timeout(500)
        sc[chi] = pg.evaluate('''v => { const e = document.getElementById(v); return { scritta: /per aprirla/.test(e.textContent), righe: e.querySelectorAll('.idearow').length }; }''', chi + 'Vista')
        pg.screenshot(path=os.path.join(FOTO, 'd-g4-%s-884.png' % chi))
    controlla(not sc['idee']['scritta'] and not sc['storie']['scritta'] and sc['idee']['righe'] >= 1 and sc['storie']['righe'] >= 1,
              'a 884 niente «Tocca un\'idea per aprirla.» ne\' «Tocca una storia per aprirla.»: ' + json.dumps(sc))
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.click('#bOggi')
    pg.wait_for_timeout(300)

    # «→ Task» di un'idea in un blocco gia' segnato fatto: la task riapre la sessione; «Annulla» toglie la task e rimette la spunta
    it = pg.evaluate('''(() => { const dove = bloccoAdesso(); const t = routineFor(dove.k).find(r => r.gws === dove.g); setCheck(dove.k, t.id, true); render();
      return { k: dove.k, tid: t.id, nome: dove.nome, prima: !!dayChecks(dove.k)[t.id] }; })()''')
    pg.click('#bIdee')
    pg.wait_for_timeout(400)
    pg.evaluate('(() => { ideaAperta = "iG4"; paintIdee(); })()')
    pg.wait_for_timeout(300)
    pg.evaluate('''(() => { const b = [...document.querySelectorAll('#ideeVista .ideabtn .btn')].find(x => /Task/.test(x.textContent)); b.click(); })()''')
    pg.wait_for_timeout(300)
    pg.evaluate('''(() => { const v = [...document.querySelectorAll('#tendList .tendrow')].find(x => /^Oggi/.test(x.textContent.trim())); v.click(); })()''')
    pg.wait_for_timeout(400)
    it['dopo'] = pg.evaluate('o => ({ spunta: !!dayChecks(o.k)[o.tid], task: tstore.tasks.filter(t => t.nome === "Idea di prova" && t.giorno === o.k).length })', it)
    B.annulla(pg)
    pg.wait_for_timeout(300)
    it['annullato'] = pg.evaluate('o => ({ spunta: !!dayChecks(o.k)[o.tid], task: tstore.tasks.filter(t => t.nome === "Idea di prova").length })', it)
    controlla(it['prima'] and it['dopo'] == {'spunta': False, 'task': 1} and it['annullato'] == {'spunta': True, 'task': 0},
              '«→ Task» di un\'idea nel blocco «%s» gia\' fatto: la task lo riapre; «Annulla» toglie la task e rimette la spunta (prima restava da fare): %s' % (it['nome'], json.dumps(it, ensure_ascii=False)))
    pg.click('#bOggi')
    b.close()

    controlla(not B.errori, 'nessun errore nella pagina: ' + str(B.errori[:5]))
    sito.chiudi()

print('falliti:', B.controlla.falliti)
sys.exit(1 if B.controlla.falliti else 0)
