"""A2 nel browser: l'interfaccia del Rilascio A, con GitHub finto.
Uso: python tests/browser/prove_a2.py [cartella delle foto]"""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from finto import Sito, GitHub, tasks_v55
from playwright.sync_api import sync_playwright

FOTO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'foto')
os.makedirs(FOTO, exist_ok=True)
ORA = '2026-12-16T15:10:00+01:00'      # mercoledi' 16 dicembre 2026, 15:10
errori = []


def controlla(cond, testo):
    print(('OK   ' if cond else 'NO   ') + testo)
    if not cond:
        controlla.falliti += 1
controlla.falliti = 0


def avvia(p, gh, sito, larghezza, altezza=915):
    b = p.chromium.launch()
    ctx = b.new_context(service_workers='block', viewport={'width': larghezza, 'height': altezza},
                        timezone_id='Europe/Rome', locale='it-IT')
    gh.aggancia(ctx)
    ctx.add_init_script('(() => { if (sessionStorage.getItem("gia")) return; sessionStorage.setItem("gia", "1");'
                        'localStorage.setItem("gwork-token-v1", "finto"); })()')
    pg = ctx.new_page()
    pg.clock.install(time=ORA)
    pg.on('pageerror', lambda e: errori.append(str(e)))
    pg.on('console', lambda m: errori.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(sito.url)
    pg.wait_for_timeout(3500)
    return b, pg


def task_file(gh):
    return {t['id']: t for t in gh.json('tasks.json')['tasks']}


with sync_playwright() as p:
    sito = Sito()
    gh = GitHub()
    gh.metti('tasks.json', tasks_v55())
    b, pg = avvia(p, gh, sito, 412)

    # --- un blocco da 30 minuti con 2 task: «Titolo · prima task · 0/2» (E2) ---
    pg.evaluate('''(() => {
      const k = dayKey(today());
      salvaCambiData(k, { sess: { provaCorta: { nuova: true, da: 1385, a: 1415, t: 'Libero', cat: '' } } });
      const t = routineFor(k).find(x => x.sid === 'provaCorta');
      const g = t.gws;
      tstore.tasks.push({ id: 'cB', nome: 'Seconda B', desc: '', rank: 'B', cliente: null, giorno: k, gws: [g], creata: '2026-12-16T08:00:00Z' });
      tstore.tasks.push({ id: 'cA', nome: 'Chiama commercialista', desc: '', rank: 'A', cliente: null, giorno: k, gws: [g], creata: '2026-12-16T09:00:00Z' });
      touch(); render();
    })()''')
    for w in (360, 412):
        pg.set_viewport_size({'width': w, 'height': 915})
        pg.wait_for_timeout(200)
        riga = pg.evaluate('''(() => { const t = routineFor(dayKey(today())).find(x => x.sid === 'provaCorta');
          const b = document.querySelector('.blk[data-tappa="' + t.id + '"]');
          const r = b.querySelector('.row'); const p = b.querySelector('.bprima');
          return { testo: r.innerText.replace(/\\s+/g, ' '), prima: p ? p.textContent : '', vis: p ? p.getBoundingClientRect().width : 0,
                   tit: b.querySelector('.ttl').getBoundingClientRect().width }; })()''')
        controlla(riga['prima'] == 'Chiama commercialista' and '0/2' in riga['testo'] and riga['vis'] > 20,
                  'blocco corto a %d px: %s' % (w, riga['testo']))
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.wait_for_timeout(200)
    # giro 4: il «·» davanti alla task e' della task stessa. Col titolo lungo la task non ha posto: non resta un «·» da solo
    LEGGI = '''(() => { const k = dayKey(today()); const t = routineFor(k).find(x => x.sid === 'provaCorta');
        const b = document.querySelector('.blk[data-tappa="' + t.id + '"]'), p = b.querySelector('.bprima'); b.scrollIntoView({ block: 'center' });
        return { sep: [...b.querySelectorAll('.bsep')].map(x => x.textContent), prima: getComputedStyle(p, '::before').content, larga: Math.round(p.getBoundingClientRect().width), riga: b.querySelector('.row').innerText.replace(/\\s+/g, ' ') }; })()'''
    TITOLO = '''t => { const k = dayKey(today()); salvaCambiData(k, { sess: { provaCorta: { nuova: true, da: 1385, a: 1415, t: t, cat: '' } } }); render(); }'''
    punto = {'corto': pg.evaluate(LEGGI)}
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'a2-blocco-corto-412.png'))
    pg.evaluate(TITOLO, 'Revisione dei conti del trimestre con lo studio nuovo')
    punto['lungo'] = pg.evaluate(LEGGI)
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(FOTO, 'a2-blocco-corto-titolo-lungo-412.png'))
    pg.evaluate(TITOLO, 'Libero')
    punto['dopo'] = pg.evaluate(LEGGI)
    controlla(punto['corto']['sep'] == [] and punto['lungo']['sep'] == [] and '·' in punto['corto']['prima'] and punto['corto']['larga'] > 20 and punto['lungo']['larga'] <= 2
              and '0/2' in punto['lungo']['riga'] and punto['dopo']['larga'] == punto['corto']['larga'],
              'blocco corto: il «·» e\' della task (col titolo lungo la task e\' larga %d px e il punto sparisce con lei, non resta da solo): %s' % (punto['lungo']['larga'], json.dumps(punto, ensure_ascii=False)))

    # --- una task scritta nel blocco parte da sola entro 4 secondi ---
    k_g = pg.evaluate('''(() => { const k = dayKey(today()); const r = routineFor(k);
      const i = r.findIndex((t, i) => t.gws != null && !t.linea && fineTappa(r, i) - t.da >= 60 && t.da >= 900);
      return i < 0 ? null : r[i].id; })()''')
    controlla(k_g is not None, 'c\'e\' un blocco di lavoro di oggi dopo le 15')
    pg.evaluate('id => document.querySelector(\'.blk[data-tappa="\' + id + \'"]\').scrollIntoView({block:"center"})', k_g)
    pg.click('.blk[data-tappa="%s"] .taddb' % k_g)
    pg.keyboard.type('20 outreach')
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(4000)
    nuove = [t for t in task_file(gh).values() if t['nome'] == 'Outreach']
    controlla(len(nuove) == 1 and nuove[0].get('q') == 20 and nuove[0].get('rank') == 'B', 'la task «20 outreach» e\' su GitHub entro 4 s, con q 20 e B')
    controlla(pg.evaluate('!!document.querySelector(".blk .tcampo")'), 'il campo resta aperto per la prossima')
    pg.keyboard.press('Escape')

    # --- una spunta (un tocco a sinistra della riga: il pallino non c'e' piu') scrive su logs/ ---
    pal = pg.evaluate('''id => { const r = document.querySelector('.tr[data-task="' + id + '"]'); const p = r.querySelector('.tpal'); const s = getComputedStyle(p), b = p.getBoundingClientRect();
      return { fondo: s.backgroundColor, bordo: s.borderTopWidth, w: b.width, h: b.height, linea: getComputedStyle(r).borderLeftWidth + ' ' + getComputedStyle(r).borderLeftStyle }; }''', nuove[0]['id'])
    controlla(pal['fondo'] == 'rgba(0, 0, 0, 0)' and pal['bordo'] == '0px' and pal['linea'] == '3px solid' and pal['w'] >= 40 and pal['h'] >= 32,
              'la task ha la linea verticale, niente pallino; la zona della spunta e\' %d x %d px' % (pal['w'], pal['h']))
    pg.click('.tr[data-task="%s"] .tpal' % nuove[0]['id'])
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('!document.getElementById("undo").hidden') and 'Fatta' in pg.inner_text('#undo'), 'arriva il banner «Fatta: …»')
    pg.wait_for_timeout(3500)
    lg = gh.json('logs/2026-12.json')['giorni'].get('2026-12-16', {}) if 'logs/2026-12.json' in gh.file else {}
    controlla(any(k.startswith(nuove[0]['id']) for k in lg.get('fatte', {})), 'la spunta e\' su logs/2026-12.json')

    # --- «Salta oggi» scrive su overrides/ ---
    pg.evaluate('id => openSessione(id)', k_g)
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.getElementById("sessione").matches(":modal")'), 'a 412 px la sessione e\' una finestra')
    controlla(pg.evaluate('(() => { const f = document.getElementById("sesFatto").getBoundingClientRect(); const c = document.getElementById("sesChiudi").getBoundingClientRect(); return Math.abs(f.top - c.top) < 2; })()'),
              '«Fatto» sta in basso, accanto a «Chiudi»')
    pg.screenshot(path=os.path.join(FOTO, 'sessione-412.png'))
    pg.click('#sesMenu')
    pg.click('#tendList li[data-v="salta"]')
    pg.wait_for_timeout(3500)
    sid = pg.evaluate('id => (routineFor(dayKey(today())).find(t => t.id === id) || {}).sid || null', k_g)
    ov = gh.json('overrides/2026-12.json') if 'overrides/2026-12.json' in gh.file else {}
    sess = ov.get('date', {}).get('2026-12-16', {}).get('sess', {})
    controlla(any(v.get('via') for v in sess.values()), '«Salta oggi» e\' su overrides/2026-12.json')
    controlla(pg.evaluate('!!document.querySelector(".salt")'), 'il blocco saltato resta come striscia tratteggiata')
    # un tocco lo rimette
    pg.click('.salt')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('id => !!document.querySelector(\'.blk[data-tappa="\' + id + \'"]\')', k_g), 'un tocco sulla striscia rimette il blocco')

    # --- le task di ieri: → la porta nel blocco di adesso; → Oggi tutte e un solo Annulla (E3) ---
    pg.evaluate('''(() => {
      const ieri = dayKey(shift(today(), -1));
      const r = routineFor(ieri); const g = r.find((t, i) => t.gws != null && fineTappa(r, i) - t.da >= 90).gws;
      for (const [id, n] of [['y1', 'Ieri uno'], ['y2', 'Ieri due'], ['y3', 'Ieri tre']])
        tstore.tasks.push({ id: id, nome: n, desc: '', rank: 'B', cliente: null, giorno: ieri, gws: [g], creata: '2026-12-15T08:00:00Z' });
      touch(); render();
    })()''')
    controlla('3 rimaste ieri' in pg.inner_text('#rimaste'), 'in cima a oggi: «3 rimaste ieri»')
    pg.click('#rimaste .rimb:has-text("Vedi")')
    pg.wait_for_timeout(200)
    pg.click('.tr.mancata:has-text("Ieri uno") .tfr')
    pg.wait_for_timeout(200)
    dove = pg.evaluate('(() => { const x = findTask("y1"); const t = bloccoAdesso(); return [x.giorno, JSON.stringify(x.gws), t ? JSON.stringify([t.g]) : null]; })()')
    controlla(dove[0] == '2026-12-16' and dove[1] == dove[2], '«→» porta la task di ieri nel blocco di adesso: ' + str(dove))
    pg.click('#bOggi')
    pg.wait_for_timeout(200)
    controlla('2 rimaste ieri' in pg.inner_text('#rimaste'), 'ne restano 2')
    pg.click('#rimaste .rimb:has-text("Oggi tutte")')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('findTask("y2").giorno === dayKey(today()) && findTask("y3").giorno === dayKey(today())'), '«→ Oggi tutte» le sposta tutte')
    pg.click('#undo .undob')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('!findTask("y2").giorno && !findTask("y3").giorno'), 'un solo Annulla le rimette tutte e due nella Raccolta')

    # --- foto ---
    pg.evaluate('vaiAdesso(true)')
    for w in (360, 412, 884):
        pg.set_viewport_size({'width': w, 'height': 915 if w < 800 else 1000})
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(FOTO, 'giornata-%d.png' % w))

    # --- telefono aperto e chiuso con la sessione aperta ---
    pg.set_viewport_size({'width': 884, 'height': 1000})
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.body.classList.contains("conpannello") && document.getElementById("sessione").open && !document.getElementById("sessione").matches(":modal")'),
              'a 884 px il pannello mostra la sessione, senza bloccare la pagina')
    pg.click('.blk[data-tappa="%s"]' % k_g, position={'x': 30, 'y': 8})
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('id => sesId === id && document.querySelector(\'.blk.scelto[data-tappa="\' + id + \'"]\') !== null', k_g), 'un tocco su un blocco lo mostra nel pannello, col bordo chiaro')
    pg.screenshot(path=os.path.join(FOTO, 'pannello-884.png'))
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('id => sesId === id && document.getElementById("sessione").matches(":modal")', k_g), 'chiuso il telefono, la sessione diventa la finestra')
    pg.set_viewport_size({'width': 884, 'height': 1000})
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.querySelectorAll("dialog:modal").length === 0 && document.getElementById("velo").hidden && document.getElementById("sessione").open'),
              'riaperto, la finestra torna nel pannello e non resta nessuno sfondo scuro')
    pg.click('.ptab[data-pan="r"]')
    pg.wait_for_timeout(200)
    controlla(pg.evaluate('document.getElementById("drawer").classList.contains("open") && !document.getElementById("sessione").open'), 'la linguetta Raccolta mostra il Task Menu')
    pg.screenshot(path=os.path.join(FOTO, 'raccolta-884.png'))
    pg.click('.ptab[data-pan="d"]')
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(FOTO, 'dieta-884.png'))
    pg.click('.ptab[data-pan="s"]')
    pg.set_viewport_size({'width': 412, 'height': 915})
    pg.wait_for_timeout(300)
    pg.evaluate('(() => { const d = document.getElementById("sessione"); if (d.open) d.close(); })()')

    # --- Storico ---
    # la riga «Nessun rapporto…» arriva appena i mesi della pagina sono letti (non mentre arrivano)
    controlla(pg.evaluate('(async () => { apriStorico(); await new Promise(r => setTimeout(r, 300)); const n = document.querySelectorAll(".stg").length; const t = (document.querySelector(".stsettimane .nota") || {}).textContent; chiudiStorico(); return [n, t]; })()')
              == [0, 'Nessun rapporto in questo mese.'], 'lo Storico elenca solo i giorni con un rapporto o la sveglia: senza, «Nessun rapporto in questo mese.»')
    pg.evaluate('(() => { const k = dayKey(today()); sveglie[k] = "06:40"; writeStore(SVEGLIE_KEY, sveglie); segnaLog(k); })()')
    pg.click('#bStorico')
    pg.wait_for_timeout(300)
    controlla(pg.evaluate('document.body.classList.contains("vistastorico") && document.querySelectorAll(".stg").length') == 1, 'lo Storico si apre dalla barra, col giorno che ha la sveglia')
    nav = pg.evaluate('[...document.querySelectorAll("#storicoVista .stcima .nav")].map(b => [b.offsetWidth, b.offsetHeight])')
    controlla(nav == [[36, 36], [36, 36]], '‹ › dello Storico sono da 36 x 36 px: ' + str(nav))
    pg.screenshot(path=os.path.join(FOTO, 'storico-412.png'))
    pg.click('#bOggi')

    # --- chiudere la giornata: ±0,1 ---
    pg.evaluate('openChiusura()')
    pg.click('#votoPiu'); pg.click('#votoPiu'); pg.click('#votoMeno')
    controlla(pg.inner_text('#votoNum') == '5.6', '±0,1 accanto al voto: 5,5 → 5,6')
    pg.screenshot(path=os.path.join(FOTO, 'chiusura-412.png'))
    pg.click('#chiusuraAnnulla')

    controlla(not errori, 'nessun errore nella pagina ' + str(errori[:5]))
    b.close()
    sito.chiudi()
print('falliti:', controlla.falliti)
sys.exit(1 if controlla.falliti else 0)
