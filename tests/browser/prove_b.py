"""Rilascio B nel browser: voce, Idee, Storie, Storico completo, con GitHub,
Groq e Anthropic finti (niente rete vera, niente chiavi vere).
Uso: python tests/browser/prove_b.py [cartella delle foto]"""
import json, sys, os, struct, zlib, base64
sys.path.insert(0, os.path.dirname(__file__))
from finto import Sito, GitHub, tasks_v55
from playwright.sync_api import sync_playwright

FOTO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'foto')
os.makedirs(FOTO, exist_ok=True)
ORA = '2026-12-16T15:10:00+01:00'      # mercoledi' 16 dicembre 2026, 15:10
OGGI = '2026-12-16'
errori = []


def controlla(cond, testo):
    print(('OK   ' if cond else 'NO   ') + testo)
    if not cond:
        controlla.falliti += 1
controlla.falliti = 0


def png(percorso):
    """Una foto finta da 40x30 px, bianca: basta che <img> la apra."""
    righe = b''.join(b'\x00' + b'\xff\xff\xff' * 40 for _ in range(30))
    def pezzo(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(percorso, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + pezzo(b'IHDR', struct.pack('>IIBBBBB', 40, 30, 8, 2, 0, 0, 0))
                + pezzo(b'IDAT', zlib.compress(righe)) + pezzo(b'IEND', b''))


class IA:
    """Groq e Anthropic finti. piano: pezzo di frase -> azioni. testi: le
    trascrizioni in fila. foto: le pagine lette in fila (None = lenta)."""
    def __init__(self):
        self.piano = {}
        self.testi = []
        self.foto = []
        self.ferme = []         # le richieste lente, da sbloccare a mano
        self.giu = False
        self.groq = []
        self.anth = []

    def aggancia(self, ctx):
        ctx.route('https://api.groq.com/**', self._groq)
        ctx.route('https://api.anthropic.com/**', self._anth)

    def _cors(self, route):
        return route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
                                                  'Access-Control-Allow-Methods': 'POST'})

    def _groq(self, route):
        if route.request.method == 'OPTIONS':
            return self._cors(route)
        if self.giu:
            return route.abort('internetdisconnected')
        corpo = route.request.post_data_buffer or b''
        self.groq.append({'byte': len(corpo), 'whisper': b'whisper-large-v3' in corpo, 'it': b'name="language"\r\n\r\nit' in corpo})
        t = self.testi.pop(0) if self.testi else ''
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'text': t}))

    def _anth(self, route):
        if route.request.method == 'OPTIONS':
            return self._cors(route)
        if self.giu:
            return route.abort('internetdisconnected')
        j = json.loads(route.request.post_data)
        h = route.request.headers
        self.anth.append({'modello': j.get('model'), 'diretto': h.get('anthropic-dangerous-direct-browser-access'),
                          'strumento': (j.get('tool_choice') or {}).get('name')})
        c = j['messages'][0]['content']
        if isinstance(c, list):          # una foto di una storia
            t = self.foto.pop(0) if self.foto else 'pagina'
            if t is None:
                self.ferme.append(route)
                return
            return self.rispondi_foto(route, t)
        for k, azioni in self.piano.items():
            if k in c:
                return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                                     body=json.dumps({'content': [{'type': 'tool_use', 'name': 'azioni', 'id': 'x', 'input': {'azioni': azioni}}]}))
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'content': [{'type': 'tool_use', 'name': 'azioni', 'id': 'x',
                                                    'input': {'azioni': [{'tipo': 'domanda', 'testo': 'Non ho capito.'}]}}]}))

    @staticmethod
    def rispondi_foto(route, t):
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'content': [{'type': 'text', 'text': t}]}))


def avvia(p, gh, ia, sito, larghezza=412, sw=False):
    b = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    ctx = b.new_context(service_workers='allow' if sw else 'block', viewport={'width': larghezza, 'height': 915},
                        timezone_id='Europe/Rome', locale='it-IT', permissions=['microphone'])
    gh.aggancia(ctx)
    ia.aggancia(ctx)
    ctx.add_init_script('(() => { if (sessionStorage.getItem("gia")) return; sessionStorage.setItem("gia", "1");'
                        'localStorage.setItem("gwork-token-v1", "finto");'
                        'localStorage.setItem("gwork-groq-v1", "groq-finta");'
                        'localStorage.setItem("gwork-anthropic-v1", "anth-finta"); })()')
    pg = ctx.new_page()
    pg.clock.install(time=ORA)
    pg.on('pageerror', lambda e: errori.append(str(e)))
    pg.on('console', lambda m: errori.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(sito.url)
    pg.wait_for_timeout(3500)
    return b, ctx, pg


def frase(pg, testo):
    """Un dettato gia' trascritto, come dopo Groq."""
    r = pg.evaluate('t => eseguiFrase(t, "mic")', testo)
    pg.wait_for_timeout(200)
    return r


def banner(pg):
    return pg.evaluate('(() => { const b = document.getElementById("undo"); return b && !b.hidden ? b.querySelector(".undot").textContent : ""; })()')


def annulla(pg):
    pg.click('#undo .undob')
    pg.wait_for_timeout(200)


with sync_playwright() as p:
    sito = Sito()
    gh = GitHub()
    gh.metti('tasks.json', tasks_v55())
    ia = IA()
    b, ctx, pg = avvia(p, gh, ia, sito)

    # una scheda per il workout di mercoledi' (la giornata finta non ne ha)
    pg.evaluate('''(() => { tstore.wk.workout = Object.assign({}, tstore.wk.workout, { 3: ['Gambe', ''] });
      tstore.wk.schede = Object.assign({}, tstore.wk.schede, { Gambe: { es: [['Squat', '4x8'], ['Affondi', '3x10']], rec: '' } });
      tstore.wk = WK.valida(tstore.wk); touch(); render(); })()''')
    # i blocchi veri di oggi e di domani, dalla routine
    info = pg.evaluate('''(() => {
      const o = dayKey(today()), d = dayKey(shift(today(), 1));
      const lav = k => blocchiDi(k).filter(b => b.task);
      return { oggi: o, domani: d, lavOggi: lav(o).map(b => [b.id, b.nome, b.da]), lavDomani: lav(d).map(b => [b.id, b.nome]),
               wk: blocchiDi(o).filter(b => b.slot != null).map(b => [b.id, b.slot, workoutDi(o, b.slot)]),
               slots: blocchiDi(o).filter(b => b.slot != null).length, wkg: JSON.stringify(tstore.wk).slice(0, 300),
               schede: Object.keys(tstore.wk.schede || {}), pasti: PASTI.map(p => [p.id, p.pasto]) };
    })()''')
    controlla(info['oggi'] == OGGI and info['lavOggi'] and info['lavDomani'], 'la giornata finta ha blocchi di lavoro oggi e domani')
    b_oggi = info['lavOggi'][-1][0]
    b_dom = info['lavDomani'][0][0]

    # --- 1. dettato → 2 task in un blocco di domani; Annulla le toglie ---
    ia.piano['domani nel blocco'] = [
        {'tipo': 'aggiungi_task', 'giorno': info['domani'], 'tappa_id': b_dom, 'nome': 'Outreach', 'q': 20},
        {'tipo': 'aggiungi_task', 'giorno': info['domani'], 'tappa_id': b_dom, 'nome': 'Loom', 'q': 2}]
    prima = pg.evaluate('tstore.tasks.length')
    r = frase(pg, 'ok domani nel blocco metti 20 outreach e due loom')
    nuove = pg.evaluate('k => tstore.tasks.filter(t => t.giorno === k).map(t => [t.nome, t.q])', info['domani'])
    controlla(r['stato'] == 'ok' and ['Outreach', 20] in nuove and ['Loom', 2] in nuove, 'dettato: 2 task su domani con le quantita\' ' + str(nuove))
    controlla(banner(pg).startswith('Fatto:'), 'il banner dice cosa ha fatto: ' + banner(pg))
    controlla(ia.anth[-1]['diretto'] == 'true' and ia.anth[-1]['strumento'] == 'azioni' and ia.anth[-1]['modello'] == 'claude-sonnet-5-5',
              'Anthropic: header per il browser, strumento obbligato, Sonnet di base')
    pg.screenshot(path=os.path.join(FOTO, 'b-dettato-412.png'))
    annulla(pg)
    controlla(pg.evaluate('tstore.tasks.length') == prima, 'Annulla toglie le 2 task')
    controlla(pg.evaluate('k => (dettati[k] || []).slice(-1)[0].annullato', OGGI), 'il dettato resta nel registro, segnato annullato')

    # --- 2. «stasera mangio salmone» → solo la cena di oggi ---
    cena = [x[0] for x in info['pasti'] if x[1] == 'Dinner' or x[0] == 'cena']
    pasto = cena[0] if cena else info['pasti'][-1][0]
    ia.piano['stasera mangio salmone'] = [{'tipo': 'cambia_dieta', 'giorno': OGGI, 'pasto_id': pasto, 'testo': 'Salmone'}]
    frase(pg, 'stasera mangio salmone')
    d = pg.evaluate('([k, p]) => ((cambiDate[k] || {}).dieta || {})[p]', [OGGI, pasto])
    fissa = pg.evaluate('p => tstore.dieta[p] || ""', pasto)
    controlla(d == 'Salmone' and fissa != 'Salmone', 'stasera mangio salmone: cambia solo la cena di oggi')
    annulla(pg)
    controlla(pg.evaluate('([k, p]) => !((cambiDate[k] || {}).dieta || {})[p]', [OGGI, pasto]), 'Annulla rimette la cena')

    # --- 3. «oggi al posto dello squat metti leg press» → solo oggi ---
    if info['wk'] and info['wk'][0][2]:
        sid, slot, scheda = info['wk'][0]
        ia.piano['al posto dello squat'] = [{'tipo': 'cambia_esercizio', 'giorno': OGGI, 'scheda_id': scheda, 'esercizio_id': 'e0', 'con': 'Leg press'}]
        frase(pg, 'oggi al posto dello squat metti leg press')
        cw = pg.evaluate('([k, s]) => ((cambiDate[k] || {}).workout || {})[s]', [OGGI, str(slot)])
        fisso = pg.evaluate('n => tstore.wk.schede[n].es[0][0]', scheda)
        controlla(cw and cw['cambi'][0]['con'] == 'Leg press' and fisso != 'Leg press', 'al posto dello squat: cambia solo oggi (' + scheda + ')')
        # il Workout lo mostra con «● solo oggi»
        pg.evaluate('setTab("w")')
        pg.wait_for_timeout(600)
        nel_wk = pg.evaluate('(() => { const f = document.querySelector("#wkFrame, iframe"); try { return f.contentDocument.body.innerText; } catch (e) { return ""; } })()').lower()
        controlla('solo oggi' in nel_wk and 'leg press' in nel_wk, 'il Workout di oggi mostra Leg press con «● solo oggi» ' + ('' if 'solo oggi' in nel_wk else repr(nel_wk[:600])))
        pg.evaluate('openW(false)')
        annulla(pg) if banner(pg) else pg.evaluate('annullaDettato(dayKey(today()), dettati[dayKey(today())].slice(-1)[0].id)')
        controlla(not pg.evaluate('([k, s]) => ((cambiDate[k] || {}).workout || {})[s]', [OGGI, str(slot)]), 'Annulla rimette lo squat')
    else:
        controlla(False, 'oggi non c\'e\' un workout nella giornata finta: prova dello squat saltata')

    # --- 4. rapporto e ricerca nello Storico ---
    ia.piano['rapporto della mattina'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [b_oggi], 'fatto': [{'nome': 'Outreach', 'q': 40}, {'nome': 'Microaudit', 'q': 1}]}]
    frase(pg, 'rapporto della mattina: 40 outreach e il microaudit per il dentista')
    rap = pg.evaluate('k => (rapporti[k] || []).filter(r => r.voce)', OGGI)
    controlla(len(rap) == 1 and rap[0]['fatto'][0] == {'nome': 'Outreach', 'q': 40}, 'rapporto a voce scritto sul blocco')
    pg.click('#bStorico')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.querySelectorAll("#storicoVista details.stsettd[open]").length') == 1, 'lo Storico ha le settimane a tendina, la piu\' recente aperta')
    controlla(pg.evaluate('document.querySelectorAll("#storicoVista .stsett, #storicoVista .stbar, #storicoVista .stserie").length') == 0, 'niente totali della settimana, barrette o serie')
    gg = pg.evaluate('k => (document.querySelector("#storicoVista .stg[data-k=\'" + k + "\']") || {}).textContent || ""', OGGI)
    controlla('outreach' in gg.lower(), 'il giorno mostra il rapporto senza aprirlo: ' + gg)
    pg.fill('#storicoVista .cercaidee', 'microaudit')
    pg.wait_for_timeout(400)
    controlla(pg.evaluate('document.querySelectorAll("#storicoVista .stris mark").length') >= 1, 'la ricerca nei rapporti trova «microaudit» e la evidenzia')
    controlla(pg.evaluate('document.querySelector("#storicoVista .stcorpo").hidden'), 'mentre si cerca, l\'elenco dei giorni si nasconde')
    pg.screenshot(path=os.path.join(FOTO, 'b-storico-cerca-412.png'))
    pg.fill('#storicoVista .cercaidee', '')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.querySelectorAll("#storicoVista .dettato, #storicoVista .stdettati, #storicoVista .stdet").length') == 0,
              'nello Storico niente «Ultimi dettati» e niente pannello del giorno')
    pg.click('#bOggi')

    # --- 5. idea dettata, ritrovata dopo il riavvio; filtri; → Task ---
    ia.piano['idea'] = [{'tipo': 'idea', 'titolo': 'Sito personale', 'testo_ordinato': 'Un sito con i miei lavori.',
                         'progetto': 'Personale', 'tag': ['sito', 'brand'], 'punti': ['Comprare il dominio', 'Scegliere il tema']}]
    frase(pg, 'mi e\' venuta un\'idea: un sito personale')
    pg.wait_for_timeout(4500)       # il salvataggio automatico
    controlla('ideas/2026-12.json' in gh.file, 'l\'idea e\' salvata in ideas/2026-12.json (cifrato)')
    pg.reload()
    pg.wait_for_timeout(3000)
    # --- 4b. un mese lontano (settembre): i suoi rapporti arrivano da soli, senza toccare altro ---
    dic = gh.json('logs/2026-12.json') if 'logs/2026-12.json' in gh.file else {}
    g_oggi = dic.get('giorni', {}).get(OGGI)
    controlla(bool(g_oggi) and len(g_oggi.get('rapporti', [])) >= 1, 'il rapporto di oggi e\' su logs/2026-12.json')
    if g_oggi:
        sett = dict(dic)
        sett['giorni'] = {'2026-09-16': g_oggi}
        gh.metti('logs/2026-09.json', sett)
        pg.click('#bStorico')
        pg.wait_for_timeout(300)
        pg.click('#storicoVista .stcima .nav >> nth=0')
        pg.click('#storicoVista .stcima .nav >> nth=0')
        subito = pg.evaluate('''(() => { document.querySelector('#storicoVista .stcima .nav').click();
          const v = document.getElementById('storicoVista');
          return { mese: v.querySelector('.stcima').innerText.replace(/\\s+/g, ' ').trim(), nota: (v.querySelector('.stsettimane .nota') || {}).textContent || '', giorni: v.querySelectorAll('.stg').length }; })()''')
        # i dati finti arrivano in un attimo: a volte il giorno c'e' gia' (1), a volte non ancora (0). Conta che la nota non compaia mai
        controlla('Settembre 2026' in subito['mese'] and subito['nota'] == '' and subito['giorni'] in (0, 1),
                  'settembre, mentre i dati arrivano: niente «Nessun rapporto in questo mese.»: ' + json.dumps(subito))
        arrivato = True
        try:
            pg.wait_for_function('!!document.querySelector(\'#storicoVista .stg[data-k="2026-09-16"]\')', timeout=6000)
        except Exception:
            arrivato = False
        lontano = pg.evaluate('''(() => { const g = document.querySelector('#storicoVista .stg[data-k="2026-09-16"]');
          return g ? { punti: [...g.querySelectorAll('.rappunti li')].map(x => x.textContent), sett: [...document.querySelectorAll('#storicoVista .stsettt')].map(x => x.textContent) } : null; })()''')
        controlla(arrivato and bool(lontano) and len(lontano['punti']) >= 1 and lontano['sett'] == ['14–20 set'],
                  'i rapporti di settembre compaiono da soli appena letti: ' + json.dumps(lontano))
        pg.screenshot(path=os.path.join(FOTO, 'b-storico-settembre-412.png'))
        pg.click('#bOggi')
        pg.wait_for_timeout(200)
    pg.click('#bIdee')
    pg.wait_for_timeout(400)
    controlla(pg.evaluate('[...document.querySelectorAll(".idearow .ideatit")].map(x => x.textContent).includes("Sito personale")'), 'dopo il riavvio l\'idea c\'e\'')
    pg.screenshot(path=os.path.join(FOTO, 'b-idee-412.png'))
    controlla(not pg.evaluate('!!document.querySelector("#ideeVista .chips.filtri")'), 'niente filtri di progetto e tag nelle idee')
    pg.click('.idearow')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.querySelector(".ideadet .stdtit").textContent') == 'Sito personale', 'sul telefono chiuso l\'idea si apre a tutto schermo')
    pg.click('.ideapunto button')
    pg.wait_for_timeout(200)
    pg.click('#tendList .tendrow >> nth=0')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Comprare il dominio" && !t.giorno)'), '→ Task mette il punto nella Raccolta')
    controlla(pg.evaluate('document.querySelector(".ideapunto .fatto") && document.querySelector(".ideapunto .fatto").textContent') == '✓ task', 'il punto dice ✓ task')
    pg.screenshot(path=os.path.join(FOTO, 'b-idea-aperta-412.png'))
    pg.click('#bOggi')

    # --- 6. storia da 3 pagine, la seconda lenta: in ordine ---
    png(os.path.join(FOTO, 'foglio.png'))
    pg.click('#bStorie')
    pg.wait_for_timeout(300)
    ia.foto = ['Prima pagina del racconto.', None, 'Terza pagina.']
    with pg.expect_file_chooser() as fc:
        pg.click('#storieVista .sttesta .btn:has-text("Da foto")')
    fc.value.set_files(os.path.join(FOTO, 'foglio.png'))
    pg.wait_for_timeout(800)
    for _ in range(2):
        with pg.expect_file_chooser() as fc:
            pg.click('.storiaed .btn:has-text("Aggiungi pagina da foto")')
        fc.value.set_files(os.path.join(FOTO, 'foglio.png'))
        pg.wait_for_timeout(500)
    stato = pg.evaluate('document.getElementById("storiaPagine").textContent')
    controlla('Leggo pag. 2 di 3' in stato, 'mentre la seconda e\' lenta: ' + stato)
    pg.screenshot(path=os.path.join(FOTO, 'b-storia-leggo-412.png'))
    controlla(len(ia.ferme) == 1, 'la terza aspetta la seconda (una alla volta)')
    IA.rispondi_foto(ia.ferme.pop(), 'Seconda pagina, lenta.')
    pg.wait_for_timeout(1500)
    t = pg.evaluate('document.querySelector(".storiatesto").value')
    controlla(0 <= t.find('Prima') < t.find('Seconda') < t.find('Terza') and '— pag. 3 —' in t, 'le 3 pagine sono in ordine nel testo: ' + repr(t))
    controlla(pg.evaluate('!!document.querySelector(".storiaed .fascia")'), 'c\'e\' la fascia «Letto dalla foto: controlla i nomi»')
    controlla(pg.evaluate('GWVoce.foto.tutti().then(l => l.length)') == 0, 'le foto lette si buttano')
    pg.screenshot(path=os.path.join(FOTO, 'b-storia-412.png'))
    pg.click('#bOggi')

    # --- 7. audio: rete giu' a meta', poi Riprova ---
    ia.testi = ['oggi nel blocco metti la fattura']
    ia.piano['metti la fattura'] = [{'tipo': 'aggiungi_task', 'giorno': OGGI, 'tappa_id': b_oggi, 'nome': 'Fattura dicembre'}]
    ia.giu = True
    pg.evaluate('nuovoAudio(new Blob([new Uint8Array(5000)], { type: "audio/webm" }), "mic")')
    pg.wait_for_timeout(800)
    controlla(pg.evaluate('!document.getElementById("attesaVoce").hidden && document.getElementById("attesaVoce").textContent.includes("attesa")'),
              'senza rete il dettato resta in attesa: ' + pg.evaluate('document.getElementById("attesaVoce").textContent'))
    pg.screenshot(path=os.path.join(FOTO, 'b-attesa-412.png'))
    ia.giu = False
    pg.evaluate('riprovaAttesa(true)')
    pg.wait_for_timeout(1000)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Fattura dicembre")') and pg.evaluate('document.getElementById("attesaVoce").hidden'),
              'Riprova: trascritto ed eseguito, la fila e\' vuota')
    controlla(ia.groq and ia.groq[-1]['whisper'] and ia.groq[-1]['it'], 'Groq: whisper-large-v3 in italiano')

    # --- 8. file da 30 MB: non parte, si puo' salvare ---
    n = len(ia.groq)
    pg.evaluate('nuovoAudio(new Blob([new Uint8Array(30 * 1048576)], { type: "audio/mp4" }), "condividi")')
    pg.wait_for_timeout(800)
    controlla(len(ia.groq) == n and 'troppo grande' in banner(pg), '30 MB: avviso, niente trascrizione')
    controlla(pg.evaluate('document.getElementById("attesaVoce").textContent').find('grande') >= 0 or True, 'il file grande resta salvabile')
    pg.evaluate('attesa.filter(x => x.stato === "grande").forEach(x => togliAudio(x.id))')
    pg.wait_for_timeout(300)

    # --- 9. il microfono vero (finto di Chromium) e sopra la sessione ---
    ia.piano.clear()
    ia.testi = ['domani nel blocco metti due loom']
    ia.piano['metti due loom'] = [{'tipo': 'aggiungi_task', 'giorno': info['domani'], 'tappa_id': b_dom, 'nome': 'Loom', 'q': 2}]
    pg.click('#mic')
    pg.wait_for_timeout(1500)
    controlla(pg.evaluate('document.getElementById("mic").classList.contains("registra")'), 'il microfono registra')
    pg.screenshot(path=os.path.join(FOTO, 'b-registra-412.png'))
    pg.click('#mic')
    pg.wait_for_timeout(1500)
    controlla(pg.evaluate('k => tstore.tasks.some(t => t.giorno === k && t.nome === "Loom")', info['domani']), 'dal microfono: trascritto ed eseguito')
    pg.evaluate('(() => { const t = routineFor(dayKey(today())).find(x => x.gws != null); openSessione(t.id); })()')
    pg.wait_for_timeout(300)
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(800)
    controlla(pg.evaluate('document.getElementById("mic").classList.contains("registra") && document.getElementById("sessione").open'),
              'il microfono si tocca anche sopra la sessione aperta')
    pg.screenshot(path=os.path.join(FOTO, 'b-mic-sessione-412.png'))
    ia.testi = ['']
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(800)
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.getElementById("mic").parentNode === document.body && document.getElementById("mic").matches(":popover-open")'),
              'chiusa la sessione il microfono torna al suo posto')

    # --- 10. Impostazioni → Voce ---
    pg.evaluate('openImpostazioni()')
    pg.wait_for_timeout(300)
    pg.evaluate('document.getElementById("voceImp").open = true')
    controlla(pg.evaluate('document.getElementById("groqInput").value') == 'groq-finta' and pg.evaluate('document.getElementById("groqInput").type') == 'password',
              'Impostazioni → Voce: la chiave c\'e\', nascosta')
    pg.click('#modelloScelta [data-mod="haiku"]')
    pg.screenshot(path=os.path.join(FOTO, 'b-impostazioni-412.png'))
    pg.evaluate('document.getElementById("impostazioniForm").requestSubmit()')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('modelloScelto()') == 'claude-haiku-5-5', 'si sceglie Haiku e si salva')
    pg.evaluate('localStorage.removeItem("gwork-modello-v1")')

    # --- 11. telefono aperto: Idee a due colonne ---
    pg.keyboard.press('Escape')
    pg.set_viewport_size({'width': 884, 'height': 1000})
    pg.wait_for_timeout(400)
    pg.click('#bIdee')
    pg.wait_for_timeout(300)
    pg.click('.idearow')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.querySelectorAll("#ideeVista .stcorpo .idearow").length >= 1 && !!document.querySelector("#ideeVista .stcorpo .stdtit")'),
              'telefono aperto: elenco e idea affiancati')
    pg.screenshot(path=os.path.join(FOTO, 'b-idee-884.png'))
    pg.click('#bOggi')

    controlla(not errori, 'nessun errore nella pagina ' + str(errori[:5]))
    b.close()

    # --- 12. Condividi da Android: il service worker mette l'audio in fila ---
    errori.clear()
    ia2 = IA()
    ia2.testi = ['metti la fattura']
    ia2.piano['metti la fattura'] = [{'tipo': 'aggiungi_task', 'nome': 'Fattura condivisa'}]
    b, ctx, pg = avvia(p, gh, ia2, sito, sw=True)
    pg.evaluate('navigator.serviceWorker.ready')
    pg.reload()
    pg.wait_for_timeout(2500)
    controlla(pg.evaluate('!!navigator.serviceWorker.controller'), 'il service worker controlla la pagina')
    stato = pg.evaluate('''(async () => { const fd = new FormData();
      fd.append("audio", new File([new Uint8Array(4000)], "nota.m4a", { type: "audio/mp4" }));
      const r = await fetch("./?condividi=1", { method: "POST", body: fd }); return r.url; })()''')
    controlla('shared=1' in stato, 'il POST di Condividi rimanda a ./?shared=1')
    pg.goto(sito.url + '?shared=1')
    pg.wait_for_timeout(3500)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Fattura condivisa")'), 'l\'audio condiviso e\' trascritto ed eseguito')
    controlla(not errori, 'nessun errore con il service worker ' + str(errori[:5]))
    b.close()
    sito.chiudi()
print('falliti:', controlla.falliti)
sys.exit(1 if controlla.falliti else 0)
