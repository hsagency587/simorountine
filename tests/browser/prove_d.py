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
        controlla(pg.evaluate('document.querySelector(".sveglia-vera").offsetHeight') == 28, 'il campo della sveglia e\' alto 28 px')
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
    # un mese vuoto
    pg.click('#storicoVista .stcima .nav >> nth=0')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('(document.querySelector("#storicoVista .stsettimane .nota") || {}).textContent') == 'Nessun rapporto in questo mese.', 'mese vuoto: «Nessun rapporto in questo mese.»')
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
    b.close()

    controlla(not B.errori, 'nessun errore nella pagina: ' + str(B.errori[:5]))
    sito.chiudi()

print('falliti:', B.controlla.falliti)
sys.exit(1 if B.controlla.falliti else 0)
