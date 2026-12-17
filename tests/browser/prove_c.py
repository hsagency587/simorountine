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
        self.giu = False        # senza rete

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
        if self.giu:
            return route.abort('internetdisconnected')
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
    pg.wait_for_function('() => typeof tstore !== "undefined" && typeof render === "function" && !!document.querySelector("#list .blk")', timeout=30000)
    pg.wait_for_timeout(3500)
    return b, ctx, pg


def quieta(pg, prima=700):
    """Dopo lo stop di un dettato: aspetta che il microfono sia fermo e che la coda dell'audio abbia finito."""
    pg.wait_for_timeout(prima)
    pg.wait_for_function('() => reg === null && !lavorando', timeout=20000)
    pg.wait_for_timeout(200)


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
    vista = pg.evaluate('''(() => { const g = id => document.getElementById(id);
      return { punti: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent),
               tolte: g('sesRapTolte').hidden ? '' : g('sesRapTolte').textContent,
               vecchi: ['sesRapTab', 'sesRapNota', 'sesRapVecchi', 'sesRapWk'].filter(id => g(id)),
               scheda: !g('sesRapScheda').hidden, segna: g('sesRapTesto').placeholder,
               salva: !g('sesRapSalva').hidden, mic: !g('sesMic').hidden,
               ordine: [...g('sesRapScrivi').children].map(x => x.id),
               pag: Math.round(g('sesPagR').getBoundingClientRect().height),
               finestra: Math.round(g('sessione').getBoundingClientRect().height),
               linguette: [...document.querySelectorAll('#sessione .sestabs .chip')].map(x => x.offsetHeight) }; })()''')
    controlla(len(vista['punti']) == 5 and vista['punti'][0] == '2 follow up fatti', 'la linguetta Rapporto mostra i 5 punti: ' + ' | '.join(vista['punti']))
    controlla(vista['tolte'] == '', '«Loom non fatti» e\' gia\' un punto: la riga «Tornate nella Raccolta» non lo ripete: ' + repr(vista['tolte']))
    senza = pg.evaluate('''k => { const r = rapporti[k].slice(-1)[0], p = r.punti.slice(); r.punti = p.slice(0, 4); render();
      const e = document.getElementById('sesRapTolte'), t = e.hidden ? '' : e.textContent; r.punti = p; render(); return t; }''', OGGI)
    controlla(senza == 'Tornate nella Raccolta: Loom', 'se nessun punto la nomina, la task tolta si legge in una riga sola: ' + repr(senza))
    controlla(not vista['vecchi'] and not vista['scheda'], 'niente tabella Previsto/Fatto, nota, rapporti vecchi; niente scheda fuori dal workout: ' + json.dumps(vista['vecchi']))
    controlla(vista['segna'] == 'Cosa hai fatto?' and vista['mic'] and not vista['salva'] and vista['ordine'] == ['sesRapTesto', 'sesRapSalva', 'sesMic'],
              'in fondo il campo «Cosa hai fatto?» e a destra il microfono: ' + json.dumps(vista['ordine']))
    controlla(vista['pag'] <= 148 and vista['finestra'] <= 315, 'il rapporto fatto (5 punti) occupa %d px, la finestra %d (prima 683)' % (vista['pag'], vista['finestra']))
    controlla(all(h == 32 for h in vista['linguette']), 'le linguette Task / Rapporto sono alte 32 px: ' + json.dumps(vista['linguette']))
    pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-fatto-412.png'))
    # scrivere: «Salva» prende il posto del microfono; il campo cresce fino a 3 righe
    largo0 = pg.evaluate('document.getElementById("sesRapTesto").getBoundingClientRect().width')
    pg.fill('#sesRapTesto', 'una riga')
    v1 = pg.evaluate('({ salva: !document.getElementById("sesRapSalva").hidden, mic: !document.getElementById("sesMic").hidden, h: document.getElementById("sesRapTesto").offsetHeight, s: document.getElementById("sesRapSalva").offsetHeight })')
    largo1 = pg.evaluate('''(() => { const s = document.getElementById('sesRapSalva'); const rg = document.createRange(); rg.selectNodeContents(s);
      return [document.getElementById('sesRapTesto').getBoundingClientRect().width, s.offsetWidth, rg.getBoundingClientRect().width <= s.clientWidth]; })()''')
    controlla(largo1[0] == largo0 and largo1[1] == 40 and largo1[2],
              'il campo non cambia larghezza mentre scrivi (%s px): «Salva» e\' largo 40 px come il microfono e la scritta ci sta' % largo0)
    pg.fill('#sesRapTesto', 'riga uno\nriga due\nriga tre\nriga quattro\nriga cinque')
    h5 = pg.evaluate('document.getElementById("sesRapTesto").offsetHeight')
    pg.fill('#sesRapTesto', '')
    v0 = pg.evaluate('({ salva: !document.getElementById("sesRapSalva").hidden, mic: !document.getElementById("sesMic").hidden, h: document.getElementById("sesRapTesto").offsetHeight })')
    controlla(v1 == {'salva': True, 'mic': False, 'h': 40, 's': 40} and v0 == {'salva': False, 'mic': True, 'h': 40},
              'con del testo «Salva» (40 px) al posto del microfono; svuotato torna il microfono: ' + json.dumps([v1, v0]))
    controlla(h5 == 80, 'il campo cresce da solo fino a 3 righe (80 px) e non oltre: %d' % h5)
    # la linguetta Task: righe da 40 px con la linea; il numero fatto accanto ai bottoni; la task tolta
    pg.click('#sessione .sestabs .chip >> nth=0')
    pg.wait_for_timeout(200)
    ses = pg.evaluate('''o => { const r = document.querySelector('#sesLista .tr[data-task="' + o.ids.out + '"]');
      const s = getComputedStyle(r), tq = r.querySelector('.tq.tqfatto'), qb = r.querySelector('.qbox'), p = r.querySelector('.tpal').getBoundingClientRect();
      const m = document.querySelector('#sesLista .tr.trs.mancata');
      const mis = e => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
      return { alto: r.offsetHeight, linea: [s.borderLeftWidth, s.borderLeftStyle], fatto: tq ? tq.textContent : '', grassetto: tq && tq.querySelector('b') ? tq.querySelector('b').textContent : '',
               prima: !!tq && !!qb && tq.getBoundingClientRect().right <= qb.getBoundingClientRect().left + 1, previsto: r.querySelector('.qn').textContent,
               spunta: [Math.round(p.width), Math.round(p.height)], meno: mis(r.querySelector('.qb')), num: mis(r.querySelector('.qn')), more: mis(r.querySelector('.more')),
               mancata: m ? m.innerText.replace(/\\s+/g, ' ').trim() : '', mancataLinea: m ? getComputedStyle(m).borderLeftStyle : '',
               vecchia: !!document.querySelector('#sesLista .ev.task.mancata'), colore: document.getElementById('sesLista').className,
               binario: getComputedStyle(document.getElementById('sesLista'), '::before').content }; }''', info)
    controlla(ses['alto'] >= 40 and ses['linea'] == ['3px', 'solid'], 'nella sessione le task sono righe da 40 px con la linea verticale: ' + json.dumps([ses['alto'], ses['linea']]))
    controlla(ses['binario'] == 'none', 'nella sessione la linea e\' una sola: niente seconda linea grigia accanto (' + ses['binario'] + ')')
    controlla(ses['fatto'] == '40/' and ses['grassetto'] == '40' and ses['prima'] and ses['previsto'] == '20', 'il numero fatto si legge accanto ai bottoni: «40/» [− 20 +]')
    controlla(ses['spunta'][0] >= 40 and ses['spunta'][1] >= 40 and ses['meno'] == [34, 32] and ses['num'][1] == 32 and ses['more'] == [36, 36],
              'i tocchi nella sessione: spunta %s, − %s, ⋯ %s' % (ses['spunta'], ses['meno'], ses['more']))
    controlla(ses['mancata'] == 'Loom nella Raccolta' and ses['mancataLinea'] == 'dashed' and not ses['vecchia'],
              'la task tornata nella Raccolta e\' una riga come le altre, tratteggiata: ' + repr(ses['mancata']))
    pg.screenshot(path=os.path.join(FOTO, 'c-sessione-task-412.png'))
    # riaperta a mano, la task non tiene «40/»; Annulla lo rimette
    stato_out = lambda: pg.evaluate('o => { const x = findTask(o.ids.out); return [taskFatta(x, dayChecks(o.k)), x.qFatto === undefined ? null : x.qFatto]; }', info)
    pg.click('#sesLista .tr[data-task="%s"] .tpal' % info['ids']['out'])
    pg.wait_for_timeout(200)
    ria = stato_out()
    pg.click('#undo .undob')
    pg.wait_for_timeout(200)
    tor = stato_out()
    controlla(ria == [False, None] and tor == [True, 40], 'riaperta a mano la task perde il numero fatto dettato; Annulla lo rimette: ' + json.dumps([ria, tor]))
    # cambiare il previsto a mano toglie il numero dettato (errore 4)
    pg.click('#sesLista .tr[data-task="%s"] .qb >> nth=1' % info['ids']['out'])
    pg.wait_for_timeout(200)
    q = pg.evaluate('o => { const x = findTask(o.ids.out); return [x.q, x.qFatto === undefined, !!document.querySelector(\'#sesLista .tr[data-task="\' + o.ids.out + \'"] .tq.tqfatto\')]; }', info)
    controlla(q == [21, True, False], '«+» sul previsto: 21, e il numero fatto dettato sparisce: ' + json.dumps(q))
    pg.evaluate('o => { const x = findTask(o.ids.out); x.q = 20; x.qFatto = 40; touch(); render(); }', info)
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(300)
    vista = pg.evaluate('''[...document.querySelectorAll("#list .tq.tqfatto")].map(x => [x.textContent, x.querySelector('b') ? x.querySelector('b').textContent : ''])''')
    controlla(['40/20', '40'] in vista, 'nel blocco Outreach mostra 40/20, col fatto in evidenza: ' + json.dumps(vista))
    blocco = pg.evaluate('''(() => { const m = document.querySelector('#list .tr.mancata'); const b = document.querySelector('#list .blog');
      const bb = b.getBoundingClientRect(); const z = getComputedStyle(b, '::before');
      const righe = m ? [...m.parentNode.children] : [];
      return { mancata: m ? m.innerText.replace(/\\s+/g, ' ').trim() : '', linea: m ? getComputedStyle(m).borderLeftStyle : '', pallini: document.querySelectorAll('#list .tpal.spenta').length,
               inFondo: !!m && righe.indexOf(m) > Math.max(...righe.map((r, i) => r.dataset.task ? i : -1)),
               rapporto: b.textContent, tocco: Math.round(bb.height + 4 + 10), bordo: getComputedStyle(b).borderTopWidth }; })()''')
    controlla(blocco['mancata'] == 'Loom nella Raccolta' and blocco['linea'] == 'dashed' and blocco['pallini'] == 0,
              'nel blocco la task tolta: linea tratteggiata, a destra «nella Raccolta»: ' + json.dumps(blocco))
    controlla(blocco['inFondo'], 'nel blocco la task tornata nella Raccolta sta in fondo, dopo le task, come nella sessione')
    controlla(blocco['rapporto'] == 'Rapporto' and blocco['bordo'] == '1px' and blocco['tocco'] >= 30, 'l\'etichetta «Rapporto» e\' un riquadro tenue, con %d px da toccare' % blocco['tocco'])
    pg.evaluate('() => { const t = document.querySelector(".tq.tqfatto"); if (t) t.scrollIntoView({ block: "center" }); }')
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'c-blocco-dopo-412.png'))
    # un tocco vero sul nome del blocco che ha gia' un rapporto: si apre sul rapporto, senza cercare l'etichetta
    pagina = lambda: pg.evaluate('({ aperta: document.getElementById("sessione").open, rap: !document.getElementById("sesPagR").hidden, task: !document.getElementById("sesPagT").hidden, punti: document.querySelectorAll("#sesRapPunti li").length })')
    pg.click('#list .blk[data-tappa="%s"] .ttl' % info['tid'])
    pg.wait_for_timeout(300)
    t1 = pagina()
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(300)
    altro = pg.evaluate('(() => { const k = dayKey(today()); return blocchiDi(k).filter(b => b.task && b.a - b.da >= 60 && !rapportiDi(k, b.tid).length)[0].tid; })()')
    pg.click('#list .blk[data-tappa="%s"] .ttl' % altro)
    pg.wait_for_timeout(300)
    t2 = pagina()
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(300)
    controlla(t1 == {'aperta': True, 'rap': True, 'task': False, 'punti': 5}, 'un tocco sul blocco che ha un rapporto lo apre sul rapporto: ' + json.dumps(t1))
    controlla(t2['aperta'] and t2['task'] and not t2['rap'], 'un blocco senza rapporto si apre sulle task: ' + json.dumps(t2))

    # --- 4. lo Storico mostra il rapporto breve ---
    pg.click('#bStorico')
    pg.wait_for_timeout(500)
    stp = pg.evaluate('''k => { const g = document.querySelector('#storicoVista .stg[data-k="' + k + '"]');
      return g ? { punti: [...g.querySelectorAll('.rappunti li')].map(x => x.textContent), nomi: [...g.querySelectorAll('.strappn')].map(x => x.textContent),
                   aperto: g.classList.contains('on'), testo: g.innerText } : null; }''', OGGI)
    controlla(bool(stp) and not stp['aperto'] and '40 outreach (previsti 20)' in stp['punti'] and len(stp['punti']) == 5 and stp['nomi'] == [info['nome']],
              'lo Storico mostra il rapporto a punti gia\' nella lista, sotto il nome del blocco: ' + json.dumps(stp and [stp['nomi'], stp['punti']]))
    controlla(bool(stp) and 'Tornate' not in stp['testo'] and '«' not in stp['testo'], 'nello Storico niente frase citata e niente «Tornate nella Raccolta»')
    pg.screenshot(path=os.path.join(FOTO, 'c-storico-412.png'))
    pg.click('#bOggi')
    pg.wait_for_timeout(300)

    # --- 5. Annulla rimette tutto ---
    pg.evaluate('(() => { const k = dayKey(today()); const l = dettati[k]; annullaDettato(k, l[l.length - 1].id); })()')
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

    # --- 6a. lo scritto non si perde: senza rete, o se il modello fa una domanda, il testo torna nel campo ---
    campo = lambda: pg.evaluate('''k => ({ campo: document.getElementById('sesRapTesto').value, salva: !document.getElementById('sesRapSalva').hidden,
      n: (rapporti[k] || []).length, banner: (document.querySelector('#undo .undot') || {}).textContent || '' })''', OGGI)
    ia.giu = True
    pg.fill('#sesRapTesto', 'ho mandato anche il contratto')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(1200)
    giu = campo()
    controlla(giu['campo'] == 'ho mandato anche il contratto' and giu['salva'] and giu['n'] == 1 and 'niente rete' in giu['banner'] and 'resta nel campo' in giu['banner'],
              'senza rete il rapporto scritto non si perde: torna nel campo, con «Salva»: ' + json.dumps(giu))
    ia.giu = False
    piano_sessione = ia.piano.pop('RAPPORTO DETTATO DENTRO LA SESSIONE')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(1200)
    dom = campo()
    controlla(dom['campo'] == 'ho mandato anche il contratto' and dom['n'] == 1 and 'Non ho capito' in dom['banner'],
              'se il modello fa una domanda il testo resta nel campo: ' + json.dumps(dom))
    # la bozza e' della sua sessione: in un'altra il campo e' vuoto, tornando c'e' ancora
    pg.evaluate('id => openSessione(id, "rapporto")', altro)
    pg.wait_for_timeout(300)
    v_altra = campo()
    pg.evaluate('id => openSessione(id, "rapporto")', info['tid'])
    pg.wait_for_timeout(300)
    v_torna = campo()
    controlla(v_altra['campo'] == '' and not v_altra['salva'] and v_torna['campo'] == 'ho mandato anche il contratto' and v_torna['salva'],
              'il testo non salvato resta nella sua sessione: in un\'altra il campo e\' vuoto: ' + json.dumps([v_altra['campo'], v_torna['campo']]))
    pg.fill('#sesRapTesto', '')

    # --- 6a2. giro 4: anche il rapporto DETTATO non capito torna nel campo (una domanda, un'azione scartata), e aspetta nella sua sessione ---
    detta = lambda testo, ferma='#sesMic': (ia.testi.__setitem__(slice(None), [testo]), pg.click('#sesMic'), pg.wait_for_timeout(1300), pg.click(ferma), quieta(pg, 1000), pg.wait_for_timeout(300))
    detta('allora oggi ho sentito il cliente nuovo')
    dd = campo()
    controlla(dd['campo'] == 'allora oggi ho sentito il cliente nuovo' and dd['salva'] and dd['n'] == 1 and 'Non ho capito' in dd['banner'],
              'il rapporto dettato che il modello non capisce (una domanda) torna nel campo, con «Salva»: ' + json.dumps(dd, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'c-g4-dettato-domanda-412.png'))
    pg.fill('#sesRapTesto', '')
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': ['blocco-che-non-esiste'], 'fatto': [], 'punti': ['Cliente sentito']}]
    detta('ho sentito il cliente')
    sc = campo()
    controlla(sc['campo'] == 'ho sentito il cliente' and sc['salva'] and sc['n'] == 1,
              'anche se il modello risponde con un\'azione che non vale (scartata) le parole tornano nel campo: ' + json.dumps(sc, ensure_ascii=False))
    del ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE']
    pg.fill('#sesRapTesto', '')
    # la sessione chiusa prima della risposta: le parole aspettano nel suo campo, non in quello di un'altra
    detta('terza prova', ferma='#sesChiudi')
    pg.evaluate('id => openSessione(id, "rapporto")', altro)
    pg.wait_for_timeout(300)
    ch_altra = campo()
    pg.evaluate('id => openSessione(id, "rapporto")', info['tid'])
    pg.wait_for_timeout(300)
    ch = campo()
    controlla(ch_altra['campo'] == '' and ch['campo'] == 'terza prova' and ch['salva'] and ch['n'] == 1,
              'chiusa la sessione prima della risposta, le parole dettate aspettano nel suo campo: ' + json.dumps([ch_altra['campo'], ch['campo']]))
    pg.fill('#sesRapTesto', '')
    pg.evaluate('nascondiUndo()')
    # il banner lungo (un rapporto con due task tornate nella Raccolta) sta tutto nello schermo
    BAN = '''(() => { const u = document.getElementById('undo'), U = u.getBoundingClientRect(), t = u.querySelector('.undot');
      const libero = innerWidth - (document.body.classList.contains('conpannello') ? document.getElementById('sessione').getBoundingClientRect().width : 0);
      return { sx: Math.round(U.left), dx: Math.round(U.right), libero: Math.round(libero), centro: Math.round((U.left + U.right) / 2 - libero / 2),
               tagliato: t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1, annulla: Math.round(u.querySelector('.undob').getBoundingClientRect().right) }; })()'''
    LUNGO = 'Rapporto salvato: 3 fatte in Outreach / Loom. Tornate nella Raccolta: Loom video per il prospect, Follow up dei preventivi'
    pg.evaluate('t => mostraUndo(t, () => {})', LUNGO)
    pg.wait_for_timeout(300)
    bl = pg.evaluate(BAN)
    controlla(bl['sx'] >= 8 and bl['dx'] <= bl['libero'] - 8 and not bl['tagliato'] and bl['annulla'] <= bl['dx'],
              'a 412 il banner lungo sta tutto nello schermo, con «Annulla» (prima usciva a sinistra): ' + json.dumps(bl))
    pg.screenshot(path=os.path.join(FOTO, 'c-g4-banner-lungo-412.png'))
    pg.evaluate('mostraUndo("Task eliminata", () => {})')
    pg.wait_for_timeout(200)
    bc = pg.evaluate(BAN)
    controlla(abs(bc['centro']) <= 1 and bc['dx'] - bc['sx'] < 260 and not bc['tagliato'], 'a 412 il banner corto resta piccolo e al centro: ' + json.dumps(bc))
    pg.evaluate('nascondiUndo()')

    # --- 6c. un secondo rapporto nomina le task tolte dal primo: rientrano, e non sono piu' «nella Raccolta» ---
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE'] = [{
        'tipo': 'rapporto', 'fatto': [{'nome': 'Loom', 'q': 2, 'task_id': info['ids']['loom']}, {'nome': 'Fattura', 'q': 3, 'task_id': 't1'}],
        'punti': ['2 Loom fatti dopo pranzo', '3 fatture']}]
    pg.fill('#sesRapTesto', 'poi ho fatto anche i due loom e tre fatture')
    pg.click('#sesRapSalva')
    pg.wait_for_timeout(1500)
    due = pg.evaluate('''o => { const k = o.k, loom = findTask(o.ids.loom), g = id => document.getElementById(id);
      const riga = (dove, id) => { const r = document.querySelector(dove + ' .tr[data-task="' + id + '"] .tq'); return r ? r.textContent : ''; };
      const md = monthMarkdown(k.slice(0, 7)); const lasciate = (md.split('\\n').find(l => l.indexOf('lasciate indietro') >= 0) || '');
      g('sesTabT').click();
      return { fatta: loom.giorno === k && taskFatta(loom, dayChecks(k)), mancata: (mancate[k] || []).some(m => m.id === o.ids.loom),
               righeSes: document.querySelectorAll('#sesLista .tr.mancata').length, righeBlocco: document.querySelectorAll('#list .tr.mancata').length,
               tolte: g('sesRapTolte').hidden ? '' : g('sesRapTolte').textContent, lasciate: lasciate, rapporti: (rapporti[k] || []).length,
               fatturaSes: riga('#sesLista', 't1'), fatturaBlocco: riga('#list', 't1') }; }''', info)
    controlla(due['rapporti'] == 2 and due['fatta'] and not due['mancata'] and due['righeSes'] == 0 and due['righeBlocco'] == 0,
              'nominata nel secondo rapporto, Loom rientra fatta e non c\'e\' piu\' la riga «nella Raccolta»: ' + json.dumps(due))
    controlla(due['tolte'] == '' and 'Loom' not in due['lasciate'], 'il rapporto e «Scarica .md» non la dicono piu\' lasciata indietro: ' + repr(due['lasciate']))
    controlla(due['fatturaSes'] == '3' and due['fatturaBlocco'] == '3', 'una task senza numero previsto col numero fatto (Fattura 3): si legge nel blocco e nella sessione')
    pg.evaluate('(() => { const k = dayKey(today()); const l = dettati[k]; annullaDettato(k, l[l.length - 1].id); })()')
    pg.wait_for_timeout(300)
    ann = pg.evaluate('o => [(mancate[o.k] || []).some(m => m.id === o.ids.loom), !findTask(o.ids.loom).giorno, (rapporti[o.k] || []).length]', info)
    controlla(ann == [True, True, 1], 'Annulla del secondo rapporto: Loom torna fra le mancate: ' + json.dumps(ann))
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE'] = piano_sessione
    pg.evaluate('document.getElementById("sessione").close()')
    pg.wait_for_timeout(200)

    # --- 6b. il rapporto in un blocco senza task: non crea task, restano le cose fatte e i punti (errore 2) ---
    senza = pg.evaluate('(() => { const k = dayKey(today()); const b = blocchiDi(k).find(b => !b.task && b.slot == null); return b ? { sid: b.id, tid: b.tid, nome: b.nome } : null; })()')
    controlla(senza is not None, 'oggi c\'e\' un blocco senza task: ' + json.dumps(senza))
    if senza:
        prima = pg.evaluate('tstore.tasks.length')
        man0 = pg.evaluate('(mancate[dayKey(today())] || []).length')
        ia.piano['meditazione'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [senza['sid']],
                                    'fatto': [{'nome': 'Meditazione', 'q': 10}], 'punti': ['Meditazione 10 minuti', 'Niente telefono']}]
        pg.evaluate('t => eseguiFrase(t, "mic")', 'nella routine ho fatto la meditazione')
        pg.wait_for_timeout(300)
        st = pg.evaluate('''o => { const r = (rapporti[dayKey(today())] || []).slice(-1)[0] || {};
          return { task: tstore.tasks.length, tappe: r.tappe, fatto: r.fatto, punti: r.punti, tolte: r.tolte || [], mancate: (mancate[dayKey(today())] || []).length }; }''', senza)
        controlla(st['task'] == prima and st['tappe'] == [senza['tid']] and st['fatto'] == [{'nome': 'Meditazione', 'q': 10}]
                  and st['punti'] == ['Meditazione 10 minuti', 'Niente telefono'] and not st['tolte'] and st['mancate'] == man0,
                  'in un blocco senza task il rapporto non crea e non toglie task; restano cose fatte e punti: ' + json.dumps(st))
        ia.piano['solo punti'] = [{'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [senza['sid']], 'fatto': [], 'punti': ['Stretching']}]
        r = pg.evaluate('t => eseguiFrase(t, "mic")', 'solo punti: stretching')
        pg.wait_for_timeout(300)
        controlla(r['stato'] == 'ok' and pg.evaluate('(rapporti[dayKey(today())] || []).slice(-1)[0].punti') == ['Stretching'], 'bastano i punti, senza cose fatte')
        # scritto a mano dentro quella sessione: vale per quella sessione
        del ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE']
        ia.piano['venti pagine'] = [{'tipo': 'rapporto', 'fatto': [], 'punti': ['Lettura 20 pagine']}]     # senza giorno e senza blocco: valgono quelli della sessione
        pg.evaluate('id => openSessione(id, "rapporto")', senza['tid'])
        pg.wait_for_timeout(300)
        pg.fill('#sesRapTesto', 'ho letto venti pagine')
        pg.press('#sesRapTesto', 'Enter')
        pg.wait_for_timeout(1200)
        pu = pg.evaluate('[...document.querySelectorAll("#sesRapPunti li")].map(x => x.textContent)')
        controlla(pu == ['Meditazione 10 minuti', 'Niente telefono', 'Stretching', 'Lettura 20 pagine'] and pg.evaluate('tstore.tasks.length') == prima,
                  'scritto nella sessione senza task: il rapporto va su quella sessione (giorno e blocco della sessione), niente task nuove: ' + json.dumps(pu))
        controlla(pg.evaluate('document.querySelectorAll("#sesRapPunti li.nuovo").length') == 2, 'fra un rapporto e l\'altro una linea sottile')
        pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-senza-task-412.png'))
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

    # un'idea col numero in testa al titolo diventa una task con lo stesso nome (errore 13)
    idn = pg.evaluate('''creaIdea({ titolo: '3 video per il sito', testo_ordinato: 'Tre video brevi.' }, 'tre video').id''')
    r13 = pg.evaluate('id => { const r = ideaDiventaTask(id, null); return r ? [r.x.nome, r.x.q === undefined, r.x.giorno] : null; }', idn)
    controlla(r13 == ['3 video per il sito', True, None], 'Idea → Task: «3 video per il sito» resta il nome intero, senza numero staccato: ' + json.dumps(r13))
    # dal microfono delle Idee la task va sempre nella Raccolta (errore 11)
    idb = pg.evaluate('''creaIdea({ titolo: 'Newsletter', testo_ordinato: 'Una al mese.' }, 'newsletter').id''')
    ia.piano['newsletter diventa'] = [{'tipo': 'idea_task', 'idea_id': idb, 'giorno': OGGI, 'tappa_id': info['sid']}]
    pg.evaluate('t => eseguiFrase(t, "idee")', 'la newsletter diventa una task nel blocco di oggi')
    pg.wait_for_timeout(300)
    r11 = pg.evaluate('(() => { const x = tstore.tasks.find(t => t.nome === "Newsletter"); return x ? [x.giorno, x.gws] : null; })()')
    controlla(r11 == [None, None], 'microfono delle Idee: idea → task va nella Raccolta, non in un blocco: ' + json.dumps(r11))
    controlla(any('la task va nella Raccolta' in m for m in ia.messaggi), 'e il modello lo sa («la task va nella Raccolta»)')

    # --- 8b. giro 3: il microfono centrale sulla linguetta Rapporto; «Segna fatto» resta dopo un rapporto; due tocchi svelti ---
    pg.click('#bOggi')
    pg.wait_for_timeout(300)
    pg.evaluate('(() => { if (typeof nascondiUndo === "function") nascondiUndo(); })()')
    g3 = pg.evaluate('''(() => { const k = dayKey(today()); const b = blocchiDi(k).filter(b => b.task && !rapportiDi(k, b.tid).length).pop();
      const x = nuovaTask('Preventivo', null, null, true); render(); return { k: k, sid: b.id, tid: b.tid, nome: b.nome, prev: x.id }; })()''')
    vecchio = ia.piano.pop('RAPPORTO DETTATO DENTRO LA SESSIONE', None)
    ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE ' + g3['sid']] = [{
        'tipo': 'rapporto', 'giorno': OGGI, 'tappe_id': [g3['sid']],
        'fatto': [{'nome': 'Preventivo', 'task_id': g3['prev']}, {'nome': 'Chiamata con Luca'}],
        'punti': ['Preventivo mandato', 'Chiamata con Luca']}]
    # la sessione e' gia' segnata fatta; linguetta Rapporto aperta; tocco il microfono grande in basso
    pg.evaluate('o => { setCheck(o.k, o.tid, true); render(); openSessione(o.tid, "rapporto"); }', g3)
    pg.wait_for_timeout(300)
    prima3 = pg.evaluate('o => ({ sessione: !!dayChecks(o.k)[o.tid], bottone: document.getElementById("sesFatto").textContent })', g3)
    n0 = len(ia.messaggi)
    ia.testi = ['ho mandato il preventivo e ho chiamato Luca']
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1500)
    st3 = pg.evaluate('''({ centrale: document.getElementById('mic').classList.contains('registra'), piccolo: document.getElementById('sesMic').classList.contains('registra'),
      sessione: reg && reg.sessione ? reg.sessione.tappa_id : null, segna: document.getElementById('sesRapTesto').placeholder.slice(0, 9) })''')
    controlla(st3 == {'centrale': True, 'piccolo': True, 'sessione': g3['sid'], 'segna': 'Registro…'},
              'linguetta Rapporto aperta: il microfono centrale registra il rapporto di quella sessione (rossi lui e quello accanto al campo): ' + json.dumps(st3, ensure_ascii=False))
    pg.screenshot(path=os.path.join(FOTO, 'c-g3-mic-centrale-rapporto-412.png'))
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(2000)
    nuovi = ia.messaggi[n0:]
    controlla(len(nuovi) == 1 and 'RAPPORTO DETTATO DENTRO LA SESSIONE ' + g3['sid'] in nuovi[0] and '"rapporto_della_sessione"' in nuovi[0] and 'FRASE DETTATA:' not in nuovi[0],
              'un secondo tocco lo ferma e al modello arriva «RAPPORTO DETTATO DENTRO LA SESSIONE %s», non «FRASE DETTATA»' % g3['sid'])
    leggi3 = '''o => { const r = (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0); const x = findTask(o.prev), n = tstore.tasks.find(t => t.nome === 'Chiamata con Luca');
      return { rapporti: r.length, punti: r.length ? r[0].punti : [], vista: [...document.querySelectorAll('#sesRapPunti li')].map(x => x.textContent),
               prev: !!x && x.giorno === o.k && taskFatta(x, dayChecks(o.k)), nuova: !!n && taskFatta(n, dayChecks(o.k)), raccolta: !!x && !x.giorno,
               sessione: !!dayChecks(o.k)[o.tid], bottone: document.getElementById('sesFatto').textContent }; }'''
    dopo3 = pg.evaluate(leggi3, g3)
    controlla(dopo3['rapporti'] == 1 and dopo3['punti'] == ['Preventivo mandato', 'Chiamata con Luca'] and dopo3['vista'] == dopo3['punti'] and dopo3['prev'] and dopo3['nuova'],
              'il rapporto va nella sessione aperta (non nel blocco in corso) e si vede subito: ' + json.dumps([dopo3['rapporti'], dopo3['vista']], ensure_ascii=False))
    controlla(prima3['sessione'] and dopo3['sessione'] and dopo3['bottone'] == prima3['bottone'] and dopo3['bottone'] != 'Segna fatto',
              '«Segna fatto» resta dopo un rapporto con una task della Raccolta e una cosa nuova (prima la sessione tornava non fatta): bottone «%s»' % dopo3['bottone'])
    pg.click('#undo .undob')
    pg.wait_for_timeout(400)
    ann3 = pg.evaluate(leggi3, g3)
    controlla(ann3['rapporti'] == 0 and ann3['raccolta'] and not ann3['nuova'] and ann3['sessione'] and ann3['bottone'] == prima3['bottone'],
              'dopo «Annulla» il rapporto non c\'e\' piu\' e la sessione e\' ancora fatta: ' + json.dumps(ann3, ensure_ascii=False))
    # sulla linguetta Task il microfono centrale resta il comando generale, ma dice al modello quale sessione Simone ha davanti (giro 4)
    pg.click('#sesTabT')
    pg.wait_for_timeout(200)
    n1 = len(ia.messaggi)
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1000)
    tk3 = pg.evaluate('({ origine: reg && reg.origine, sessione: reg ? reg.sessione : "?", piccolo: document.getElementById("sesMic").classList.contains("registra") })')
    ia.testi = ['domani ricordami la newsletter']
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1500)
    dett3 = ia.messaggi[n1:]
    controlla(tk3['origine'] == 'mic' and not tk3['piccolo'] and (tk3['sessione'] or {}).get('aperta') is True and tk3['sessione']['tappa_id'] == g3['sid']
              and len(dett3) == 1 and 'FRASE DETTATA:' in dett3[0] and 'RAPPORTO DETTATO' not in dett3[0]
              and '"sessione_aperta"' in dett3[0] and '"rapporto_della_sessione"' not in dett3[0],
              'sulla linguetta Task il microfono centrale resta il comando generale («FRASE DETTATA») e dice quale sessione e\' aperta: ' + json.dumps(tk3, ensure_ascii=False))
    # un rapporto dettato li', senza nominare un blocco: va nella sessione aperta, non nel blocco in corso (prima finiva in quello delle 15)
    pg.evaluate('nascondiUndo()')
    in_corso = pg.evaluate('''(() => { const k = dayKey(today()), m = minutiAdesso(); const b = blocchiDi(k).find(b => m >= b.da && m < b.a); return b ? b.tid : ''; })()''')
    ia.piano['ho rifatto la pagina dei prezzi'] = [{'tipo': 'rapporto', 'fatto': [], 'punti': ['Pagina dei prezzi rifatta']}]
    ia.testi = ['ho rifatto la pagina dei prezzi']
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1300)
    pg.click('#mic', timeout=3000)
    quieta(pg, 1000)
    pg.wait_for_timeout(300)
    dove3 = pg.evaluate('''o => ({ qui: (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0).map(r => r.punti),
      altrove: (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) < 0 && (r.punti || []).indexOf('Pagina dei prezzi rifatta') >= 0).length,
      nome: ((rapporti[o.k] || []).find(r => (r.tappe || []).indexOf(o.tid) >= 0) || {}).nome || '' })''', g3)
    controlla(in_corso != g3['tid'] and dove3['qui'] == [['Pagina dei prezzi rifatta']] and dove3['altrove'] == 0 and dove3['nome'] == g3['nome'],
              'dettato dal microfono centrale sulla linguetta Task, il rapporto va nella sessione aperta («%s»), non nel blocco in corso, e porta il suo nome: %s' % (g3['nome'], json.dumps(dove3, ensure_ascii=False)))
    pg.click('#undo .undob')
    pg.wait_for_timeout(400)
    controlla(pg.evaluate('o => (rapporti[o.k] || []).filter(r => (r.tappe || []).indexOf(o.tid) >= 0).length', g3) == 0, '«Annulla» toglie quel rapporto')
    del ia.piano['ho rifatto la pagina dei prezzi']
    pg.evaluate('o => { nascondiUndo(); setCheck(o.k, o.tid, false); chiudiSessione(); render(); }', g3)
    del ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE ' + g3['sid']]
    if vecchio is not None:
        ia.piano['RAPPORTO DETTATO DENTRO LA SESSIONE'] = vecchio
    # due tocchi svelti sullo stesso microfono: una registrazione sola, e dopo lo stop nessun microfono resta acceso
    pg.evaluate('''(() => { const v = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window._flussi = [];
      navigator.mediaDevices.getUserMedia = async c => { const s = await v(c); window._flussi.push(s); return s; }; })()''')
    for chi, apri in (('mic', None), ('sesMic', g3['tid'])):
        if apri:
            pg.evaluate('id => openSessione(id, "rapporto")', apri)
            pg.wait_for_timeout(300)
        pg.evaluate('id => { window._flussi.length = 0; const m = document.getElementById(id); m.click(); m.click(); }', chi)
        pg.wait_for_timeout(1300)
        due3 = pg.evaluate('({ flussi: window._flussi.length, registra: !!reg })')
        ia.testi = ['']
        pg.evaluate('id => document.getElementById(id).click()', chi)
        pg.wait_for_timeout(1000)
        due3['vivi'] = pg.evaluate('window._flussi.filter(s => s.getTracks().some(t => t.readyState === "live")).length')
        due3['fermo'] = pg.evaluate('reg === null')
        controlla(due3 == {'flussi': 1, 'registra': True, 'vivi': 0, 'fermo': True},
                  'due tocchi svelti su #%s: parte una registrazione sola e dopo lo stop nessun microfono resta acceso (prima 2 flussi, 1 vivo): %s' % (chi, json.dumps(due3)))
        if apri:
            pg.evaluate('chiudiSessione()')
    pg.evaluate('(() => { if (typeof nascondiUndo === "function") nascondiUndo(); })()')
    pg.wait_for_timeout(300)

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
    # nel pannello a destra il campo del rapporto e «Segna fatto» stanno in fondo
    pg.evaluate('id => openSessione(id, "rapporto")', info['tid'])
    pg.wait_for_timeout(400)
    pan = pg.evaluate('''(() => { const g = id => document.getElementById(id); const r = e => e.getBoundingClientRect();
      return { pannello: document.body.classList.contains('conpannello'), punti: Math.round(r(g('sesRapPunti')).top), campo: Math.round(r(g('sesRapTesto')).bottom),
               fatto: Math.round(r(g('sesFatto')).bottom), fondo: Math.round(r(g('sessione')).bottom), mic: Math.round(r(g('sesMic')).width) }; })()''')
    controlla(pan['pannello'] and pan['fondo'] - pan['fatto'] <= 13 and pan['fatto'] - pan['campo'] <= 80 and pan['campo'] - pan['punti'] > 300,
              'a 884 px: i punti in alto, il campo col microfono e «Segna fatto» in fondo al pannello: ' + json.dumps(pan))
    pg.screenshot(path=os.path.join(FOTO, 'c-rapporto-884.png'))
    # a 884, con il rapporto aperto nel pannello, il microfono centrale resta il comando generale (giro 3) e dice quale sessione Simone ha scelto (giro 4)
    n884 = len(ia.messaggi)
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1000)
    lg3 = pg.evaluate('({ origine: reg && reg.origine, sessione: reg ? reg.sessione : "?", rapporto: !document.getElementById("sesPagR").hidden, piccolo: document.getElementById("sesMic").classList.contains("registra") })')
    ia.testi = ['domani ricordami il commercialista']
    pg.click('#mic', timeout=3000)
    pg.wait_for_timeout(1500)
    m884 = ia.messaggi[n884:]
    controlla(lg3['origine'] == 'mic' and lg3['rapporto'] and not lg3['piccolo'] and (lg3['sessione'] or {}).get('aperta') is True and lg3['sessione']['tappa_id'] == info['sid']
              and len(m884) == 1 and 'FRASE DETTATA:' in m884[0] and '"sessione_aperta"' in m884[0] and 'RAPPORTO DETTATO' not in m884[0],
              'a 884 il microfono centrale resta il comando generale anche col rapporto aperto nel pannello, e dice quale sessione e\' scelta: ' + json.dumps(lg3, ensure_ascii=False))
    # a 884 il banner lungo sta nella colonna della giornata, non esce a sinistra e non va sotto il pannello
    pg.evaluate('t => mostraUndo(t, () => {})', LUNGO)
    pg.wait_for_timeout(300)
    bl8 = pg.evaluate(BAN)
    controlla(bl8['sx'] >= 8 and bl8['dx'] <= bl8['libero'] - 8 and not bl8['tagliato'] and bl8['annulla'] <= bl8['dx'],
              'a 884 il banner lungo sta tutto nella colonna della giornata (prima usciva di 77 px a sinistra): ' + json.dumps(bl8))
    pg.screenshot(path=os.path.join(FOTO, 'c-g4-banner-lungo-884.png'))
    pg.evaluate('mostraUndo("Task eliminata", () => {})')
    pg.wait_for_timeout(200)
    bc8 = pg.evaluate(BAN)
    controlla(abs(bc8['centro']) <= 1 and not bc8['tagliato'], 'a 884 il banner corto resta al centro della colonna della giornata: ' + json.dumps(bc8))
    pg.evaluate('nascondiUndo()')

    controlla(not errori, 'nessun errore nella pagina' + ('' if not errori else ': ' + ' | '.join(errori[:3])))
    b.close()
    sito.chiudi()

print('falliti: %d' % controlla.falliti)
sys.exit(1 if controlla.falliti else 0)
