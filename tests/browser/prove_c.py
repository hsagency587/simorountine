"""Ritocchi dopo il Rilascio B, nel browser, con GitHub, Groq e Anthropic finti:
il microfono a bordo colorato, le scritte di sistema tolte, Idee e Storie
senza filtri, l'idea che diventa task e si chiude, il rapporto dettato dentro
la sessione (task nominate spuntate, task della Raccolta tirate dentro, cose
nuove aggiunte, non fatte tolte, rapporto breve a punti nello Storico).
Uso: python tests/browser/prove_c.py [cartella delle foto]"""
import json, sys, os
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


class IA:
    """Groq e Anthropic finti: piano = pezzo del messaggio -> azioni."""
    def __init__(self):
        self.piano = {}
        self.testi = []
        self.messaggi = []

    def aggancia(self, ctx):
        ctx.route('https://api.groq.com/**', self._groq)
        ctx.route('https://api.anthropic.com/**', self._anth)

    def _cors(self, route):
        return route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
                                                  'Access-Control-Allow-Methods': 'POST'})

    def _groq(self, route):
        if route.request.method == 'OPTIONS':
            return self._cors(route)
        t = self.testi.pop(0) if self.testi else ''
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'text': t}))

    def _anth(self, route):
        if route.request.method == 'OPTIONS':
            return self._cors(route)
        j = json.loads(route.request.post_data)
        c = j['messages'][0]['content']
        self.messaggi.append(c if isinstance(c, str) else '')
        for k, azioni in self.piano.items():
            if isinstance(c, str) and k in c:
                return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                                     body=json.dumps({'content': [{'type': 'tool_use', 'name': 'azioni', 'id': 'x', 'input': {'azioni': azioni}}]}))
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'content': [{'type': 'tool_use', 'name': 'azioni', 'id': 'x',
                                                    'input': {'azioni': [{'tipo': 'domanda', 'testo': 'Non ho capito.'}]}}]}))


def avvia(p, gh, ia, sito, larghezza=412):
    b = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    ctx = b.new_context(service_workers='block', viewport={'width': larghezza, 'height': 915},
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


with sync_playwright() as p:
    sito = Sito()
    gh = GitHub()
    gh.metti('tasks.json', tasks_v55())
    ia = IA()
    b, ctx, pg = avvia(p, gh, ia, sito)

    # --- 1. le scritte di sistema e il microfono ---
    testi = pg.evaluate('''(() => {
      const t = s => [...document.querySelectorAll(s)].map(x => x.textContent.replace(/[▤☰⋯◉✎❡▦\\s]/g, '')).join('');
      return { alto: t('.top .menu.ico'), barra: t('#barra .bb'), rel: document.getElementById('dateRel').textContent,
               aggiungi: [...document.querySelectorAll('.taddb')].map(x => x.textContent),
               etichette: [...document.querySelectorAll('.top .menu.ico, #barra .bb[id]')].map(x => x.getAttribute('aria-label')) };
    })()''')
    controlla(testi['alto'] == '' and testi['barra'] == '', 'niente scritte sotto le icone, in alto e nella barra: ' + json.dumps(testi['alto'] + '|' + testi['barra']))
    controlla(testi['rel'] == '', 'accanto alla data di oggi niente «oggi»')
    controlla(testi['aggiungi'] and all(x == '+' for x in testi['aggiungi']), 'nei blocchi solo «+»')
    controlla(all(testi['etichette']), 'le icone hanno ancora il nome per chi legge lo schermo: ' + ', '.join(testi['etichette']))
    mic = pg.evaluate('''(() => { const m = document.getElementById('mic'); const s = getComputedStyle(m);
      return { svg: !!m.querySelector('svg'), bordo: s.borderTopWidth, fondo: s.backgroundColor, barra: getComputedStyle(document.getElementById('barra')).backgroundColor }; })()''')
    controlla(mic['svg'] and mic['bordo'] == '2px' and mic['fondo'] == mic['barra'], 'il microfono: icona a linee, bordo colorato, fondo della barra ' + json.dumps(mic))
    pg.screenshot(path=os.path.join(FOTO, 'c-giornata-412.png'))

    # --- 2. una giornata con un blocco pieno: Outreach 20, Loom 2, Follow up 2 ---
    info = pg.evaluate('''(() => {
      const k = dayKey(today());
      const b = blocchiDi(k).filter(b => b.task && b.a - b.da >= 60)[0];
      const fai = (n, q) => { const x = nuovaTask(n, k, b.gws); x.q = q; return x.id; };
      const ids = { out: fai('Outreach', 20), loom: fai('Loom', 2), fu: fai('Follow up', 2) };
      render();
      return { k: k, sid: b.id, tid: b.tid, nome: b.nome, ids: ids };
    })()''')
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE'] = [{
        'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [info['sid']],
        'fatto': [{'nome': 'Follow up', 'q': 2, 'task_id': info['ids']['fu']},
                  {'nome': 'Outreach', 'q': 40, 'task_id': info['ids']['out']},
                  {'nome': 'Fattura', 'task_id': 't1'},
                  {'nome': 'Chiamata con Marco'}],
        'punti': ['2 follow up fatti', '40 outreach (previsti 20)', 'Fattura fatta', 'Chiamata con Marco', 'Loom non fatti']}]

    pg.evaluate('id => openSessione(id, "rapporto")', info['tid'])
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('!document.getElementById("sesMic").hidden && !!document.querySelector("#sesMic svg")'),
              'nella linguetta Rapporto c\'e\' il microfono del rapporto')
    pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-vuoto-412.png'))

    # --- 3. il rapporto dettato col microfono della sessione ---
    ia.testi = ['ho fatto i due follow up, 40 outreach, la fattura e ho chiamato Marco']
    pg.click('#sesMic')
    pg.wait_for_timeout(1500)
    controlla(pg.evaluate('document.getElementById("sesMic").classList.contains("registra")'), 'il microfono della sessione registra')
    pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-registra-412.png'))
    pg.click('#sesMic')
    pg.wait_for_timeout(2000)
    controlla(any('RAPPORTO DETTATO DENTRO LA SESSIONE ' + info['sid'] in m for m in ia.messaggi),
              'al modello arriva che e\' il rapporto di quella sessione')
    controlla(any('"rapporto_della_sessione"' in m for m in ia.messaggi), 'il contesto ha la sessione del rapporto')
    st = pg.evaluate('''o => {
      const k = o.k, c = dayChecks(k), T = id => findTask(id);
      const fatta = x => !!x && x.giorno === k && taskFatta(x, c);
      const fattura = T('t1'), nuova = tstore.tasks.find(x => x.nome === 'Chiamata con Marco');
      const loom = T(o.ids.loom);
      const r = (rapporti[k] || []).slice(-1)[0] || {};
      return { fu: fatta(T(o.ids.fu)), out: fatta(T(o.ids.out)), outQ: T(o.ids.out).qFatto,
               fattura: fatta(fattura), nuova: fatta(nuova),
               loomFuori: !!loom && !loom.giorno, loomMancata: (mancate[k] || []).some(m => m.id === o.ids.loom),
               punti: r.punti || [], tolte: r.tolte || [], fatto: r.fatto || [] };
    }''', info)
    controlla(st['fu'] and st['out'], 'le task nominate restano nel blocco, spuntate')
    controlla(st['outQ'] == 40, 'Outreach ricorda 40 fatti su 20 previsti')
    controlla(st['fattura'], 'la task della Raccolta nominata entra nel blocco, spuntata')
    controlla(st['nuova'], 'la cosa nuova diventa una task del blocco, spuntata')
    controlla(st['loomFuori'] and st['loomMancata'], 'la task non nominata esce dal blocco e il giorno la ricorda come mancata')
    controlla(len(st['punti']) == 5 and st['tolte'] == ['Loom'], 'il rapporto ha i 5 punti e dice cosa e\' stato tolto')
    vista = pg.evaluate('''(() => ({ punti: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent),
      tq: [...document.querySelectorAll('.tq.tqfatto')].map(x => x.textContent) }))()''')
    controlla(len(vista['punti']) == 6 and vista['punti'][0] == '2 follow up fatti', 'la linguetta Rapporto mostra i punti: ' + ' | '.join(vista['punti']))
    pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-fatto-412.png'))
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(300)
    vista = pg.evaluate('[...document.querySelectorAll(".tq.tqfatto")].map(x => x.textContent)')
    controlla('40/20' in vista, 'nel blocco Outreach mostra 40/20: ' + ', '.join(vista))
    pg.evaluate('() => { const t = document.querySelector(".tq.tqfatto"); if (t) t.scrollIntoView({ block: "center" }); }')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'c-blocco-dopo-412.png'))

    # --- 4. lo Storico mostra il rapporto breve ---
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    pg.evaluate('k => { if (typeof apriGiornoStorico === "function") apriGiornoStorico(k); }', OGGI)
    pg.wait_for_timeout(300)
    stp = pg.evaluate('[...document.querySelectorAll("#storicoVista .rappunti li")].map(x => x.textContent)')
    if not stp:
        # il giorno si apre col tocco sulla sua riga
        pg.evaluate('k => { const r = [...document.querySelectorAll("#storicoVista [data-k], #storicoVista li")].find(x => (x.dataset.k || "") === k); if (r) r.click(); }', OGGI)
        pg.wait_for_timeout(300)
        stp = pg.evaluate('[...document.querySelectorAll("#storicoVista .rappunti li")].map(x => x.textContent)')
    controlla('40 outreach (previsti 20)' in stp, 'lo Storico mostra il rapporto a punti: ' + ' | '.join(stp))
    pg.screenshot(path=os.path.join(FOTO, 'c-storico-412.png'))
    pg.click('#bOggi')
    pg.wait_for_timeout(300)

    # --- 5. Annulla rimette tutto ---
    pg.evaluate('(() => { const l = ultimiDettati(1); annullaDettato(l[0].k, l[0].v.id); })()')
    pg.wait_for_timeout(300)
    st = pg.evaluate('''o => {
      const k = o.k, c = dayChecks(k), T = id => findTask(id);
      return { fu: taskFatta(T(o.ids.fu), c), loom: T(o.ids.loom).giorno === k, fattura: !T('t1').giorno,
               nuova: tstore.tasks.some(x => x.nome === 'Chiamata con Marco'), mancate: (mancate[k] || []).length,
               rapporti: (rapporti[k] || []).length, q: T(o.ids.out).qFatto };
    }''', info)
    controlla(not st['fu'] and st['loom'] and st['fattura'] and not st['nuova'] and st['mancate'] == 0 and st['rapporti'] == 0 and st['q'] is None,
              'Annulla rimette il blocco com\'era ' + json.dumps(st))

    # --- 6. il rapporto scritto, con le chiavi, fa come il dettato ---
    pg.evaluate('id => openSessione(id, "rapporto")', info['tid'])
    pg.wait_for_timeout(300)
    pg.fill('#sesRapTesto', 'fatti 40 outreach e i follow up')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(1500)
    controlla(pg.evaluate('o => taskFatta(findTask(o.ids.out), dayChecks(o.k)) && (rapporti[o.k] || []).length === 1', info),
              'il rapporto scritto passa dal modello e cambia il blocco')
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(200)

    # --- 7. Idee: niente filtri, → Task dell'idea intera, ✓ Chiudi ---
    pg.evaluate('''creaIdea({ titolo: 'Sito personale', testo_ordinato: 'Un sito con i miei lavori.', progetto: 'Personale', tag: ['sito'],
                              punti: ['Comprare il dominio'] }, 'un sito personale')''')
    pg.click('#bIdee')
    pg.wait_for_timeout(400)
    controlla(not pg.evaluate('!!document.querySelector("#ideeVista .chips.filtri")'), 'Idee: niente filtri')
    controlla('Personale' not in pg.evaluate('document.querySelector(".idearow .ideameta").textContent'), 'Idee: nella riga niente progetto e tag')
    pg.click('.idearow')
    pg.wait_for_timeout(300)
    controlla(not pg.evaluate('!!document.querySelector(".ideadet .ideachips")'), 'Idea aperta: niente chip di progetto e tag')
    pg.screenshot(path=os.path.join(FOTO, 'c-idea-412.png'))
    pg.click('.ideabtn .btn:has-text("Idea → Task")')
    pg.wait_for_timeout(200)
    pg.click('#tendList .tendrow >> nth=0')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('tstore.tasks.some(t => t.nome === "Sito personale" && !t.giorno && t.desc === "Un sito con i miei lavori.")'),
              '→ Task: l\'idea intera diventa una task nella Raccolta, col testo come descrizione')
    pg.click('.ideabtn .btn:has-text("Chiudi")')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('ideeVive().length') == 0, '✓ Chiudi: l\'idea si cancella')
    pg.click('#undo .undob')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('ideeVive().length') == 1, 'Annulla la rimette')

    # --- 8. le idee a voce: idea_task e chiudi_idea ---
    iid = pg.evaluate('ideeVive()[0].id')
    ia.piano['chiudi idea sito'] = [{'tipo': 'chiudi_idea', 'idea_id': iid}]
    pg.evaluate('t => eseguiFrase(t, "mic")', 'chiudi idea sito')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('ideeVive().length') == 0, 'a voce: «chiudi l\'idea» la cancella')

    # --- 9. Storie: niente filtri ---
    pg.click('#bStorie')
    pg.wait_for_timeout(400)
    controlla(not pg.evaluate('!!document.querySelector("#storieVista .chips.filtri")'), 'Storie: niente filtri')
    pg.screenshot(path=os.path.join(FOTO, 'c-storie-412.png'))

    # --- 10. telefono aperto ---
    pg.set_viewport_size({'width': 884, 'height': 915})
    pg.click('#bOggi')
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(FOTO, 'c-giornata-884.png'))

    controlla(not errori, 'nessun errore nella pagina' + ('' if not errori else ': ' + ' | '.join(errori[:3])))
    b.close()
    sito.chiudi()

print('falliti: %d' % controlla.falliti)
sys.exit(1 if controlla.falliti else 0)
