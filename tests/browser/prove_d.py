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

    # --- 1. i microfoni ci sono dove servono ---
    controlla(pg.evaluate('!!document.querySelector(".rigamic #nuovaRapida") && !!document.querySelector(".rigamic .micpic")'),
              'Raccolta: il microfono e\' accanto a «Nuova task…»')
    pg.click('#bIdee')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('!!document.querySelector("#ideeVista .sttesta .micpic")'), 'Idee: il microfono e\' nella testata')
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('!!document.querySelector("#storieVista .sttesta .micpic")'), 'Storie: il microfono e\' nella testata')
    pg.screenshot(path=os.path.join(FOTO, 'd-storie-mic-412.png'))
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.evaluate('openW(true); setTab("w")')
    pg.wait_for_timeout(500)
    controlla(pg.evaluate('!document.getElementById("wMic").hidden'), 'pannello Workout: il microfono c\'e\' sulla linguetta Workout')
    pg.screenshot(path=os.path.join(FOTO, 'd-pannello-workout-412.png'))
    pg.evaluate('setTab("d")')
    controlla(pg.evaluate('document.getElementById("wMic").hidden'), '... e sparisce sulla linguetta Dieta')
    pg.evaluate('openW(false)')
    pg.wait_for_timeout(300)

    # --- 2. il microfono della Raccolta fa solo task ---
    ia.piano['fattura'] = [{'tipo': 'aggiungi_task', 'nome': 'Fattura gennaio'},
                           {'tipo': 'idea', 'titolo': 'Non qui', 'testo_ordinato': 'X'}]
    r = pg.evaluate('t => eseguiFrase(t, "raccolta")', 'metti la fattura di gennaio')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Fattura gennaio" && !t.giorno)'), 'Raccolta: la task arriva nella Raccolta')
    controlla(pg.evaluate('!ideeVive().some(i => i.titolo === "Non qui")'), 'Raccolta: l\'idea non passa (non e\' di questo microfono)')
    controlla('microfono della Raccolta' in contesto_ultimo(ia), 'il modello sa da che microfono arriva')

    # --- 3. il rapporto del workout nel blocco ---
    pg.evaluate('id => openSessione(id, "rapporto")', tid)
    pg.wait_for_timeout(400)
    tab = pg.evaluate('(document.getElementById("sesRapWk") || {}).innerText || ""')
    controlla('Squat' in tab and '4x8' in tab and 'Affondi' in tab, 'il rapporto del workout stampa la scheda del giorno: ' + repr(tab[:120]))
    controlla(pg.evaluate('!!document.querySelector("#sesRapWk .micpic")'), 'c\'e\' il microfono del rapporto del workout')
    controlla(pg.evaluate('getComputedStyle(document.getElementById("sesRapTab")).display') == 'none', 'la tabella delle task non c\'e\' nel blocco del workout')
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-vuoto-412.png'))
    ia.piano['squat'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': False, 'testo': 'Squat: solo 3 serie.'}]
    r = pg.evaluate('([t, o]) => eseguiFrase(t, o)', ['fatta tutta ma lo squat solo tre serie', 'workout:%s:%s' % (OGGI, slot)])
    pg.wait_for_timeout(300)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 1 and rap[0]['workout']['scheda'] == 'Gambe' and rap[0]['workout']['nota'] == 'Squat: solo 3 serie.'
              and rap[0]['workout']['esercizi'][0] == {'nome': 'Squat', 'q': '4x8', 'cambiato': False}, 'rapporto a voce salvato con la scheda: ' + json.dumps(rap)[:200])
    controlla('workout_aperto' in contesto_ultimo(ia) and 'microfono del Workout' in contesto_ultimo(ia), 'il modello sa quale workout e\' aperto')
    tab = pg.evaluate('document.getElementById("sesRapWk").innerText')
    controlla('Scheda cambiata' in tab and 'solo 3 serie' in tab and 'Affondi' in tab, 'il rapporto si vede nel blocco: ' + repr(tab[:150]))
    pg.screenshot(path=os.path.join(FOTO, 'd-rapporto-workout-412.png'))
    B.annulla(pg)
    controlla(pg.evaluate('k => !(rapporti[k] || []).some(r => r.workout)', OGGI), 'Annulla toglie il rapporto del workout')
    ia.piano['ho seguito'] = [{'tipo': 'rapporto_workout', 'giorno': OGGI, 'scheda_id': 'Gambe', 'seguita': True}]
    pg.fill('#sesRapTesto', 'ho seguito la scheda')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(500)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 1 and rap[0]['workout']['seguita'] is True, 'scritto a mano: lo capisce come un dettato (scheda seguita)')
    controlla(pg.evaluate('([k, t]) => !(rapporti[k] || []).some(r => !r.workout && r.tappe[0] === t)', [OGGI, tid]), 'non si crea un rapporto delle task in piu\'')
    # senza chiavi: resta una nota
    pg.evaluate('localStorage.removeItem(ANTH_KEY)')
    pg.fill('#sesRapTesto', 'gambe pesanti oggi')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(300)
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.workout)', OGGI)
    controlla(len(rap) == 2 and rap[1]['workout']['nota'] == 'gambe pesanti oggi' and rap[1]['workout']['seguita'] is None, 'senza chiave: si salva come nota')
    pg.evaluate('localStorage.setItem(ANTH_KEY, "anth-finta")')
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
        pg.screenshot(path=os.path.join(FOTO, 'd-giornata-412.png'))

    # --- 5. lo Storico ---
    pg.click('#bStorico')
    pg.wait_for_timeout(300)
    pg.click('#storicoVista .stg[data-k="%s"]' % OGGI)
    pg.wait_for_timeout(300)
    det = pg.evaluate('document.querySelector("#storicoVista .stdet").innerText')
    controlla('Sveglia: 06:40' in det, 'lo Storico mostra l\'ora vera della sveglia')
    controlla('Scheda seguita' in det and 'Squat' in det and 'gambe pesanti oggi' in det, 'lo Storico mostra i rapporti del workout con la scheda: ' + repr(det[:300]))
    pg.screenshot(path=os.path.join(FOTO, 'd-storico-412.png'), full_page=True)
    pg.click('#bOggi')
    pg.wait_for_timeout(200)

    # --- 6. le Storie: il microfono cambia la storia aperta ---
    sid_st = pg.evaluate('creaStoria({ titolo: "Il parco", testo: "Faceva freddo." })')
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    pg.evaluate('id => { storiaAperta = id; paintStorie(); }', sid_st)
    pg.wait_for_timeout(200)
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
    pg.click('#bOggi')

    # --- 7. i colori e le misure, chiaro e scuro, telefono e largo ---
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-scuro-412.png'))
    pg.evaluate('document.documentElement.dataset.theme = "light"')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-chiaro-412.png'))
    alt = pg.evaluate('(() => { const r = document.querySelector(".blk .tr"); return r ? [r.offsetHeight, getComputedStyle(r).fontSize] : null; })()')
    controlla(alt is not None and alt[0] == 26 and alt[1] == '15px', 'le task sono piu\' grandi (riga 26 px, testo 15 px): ' + str(alt))
    b.close()
    b, ctx, pg = B.avvia(p, gh, ia, sito, larghezza=900)
    pg.screenshot(path=os.path.join(FOTO, 'd-giornata-900.png'))
    b.close()

    controlla(not B.errori, 'nessun errore nella pagina: ' + str(B.errori[:5]))
    sito.chiudi()

print('falliti:', B.controlla.falliti)
sys.exit(1 if B.controlla.falliti else 0)
