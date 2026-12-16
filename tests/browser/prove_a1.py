"""A1 nel browser: copia di sicurezza, migrazione del registro, salvataggio
automatico. Uso: python tests/browser/prove_a1.py"""
import json, sys, time, os
sys.path.insert(0, os.path.dirname(__file__))
from finto import Sito, GitHub, tasks_v55
from playwright.sync_api import sync_playwright

errori = []

def avvia(p, gh, sito, locale):
    b = p.chromium.launch()
    ctx = b.new_context(service_workers='block', viewport={'width': 412, 'height': 915})
    gh.aggancia(ctx)
    ctx.add_init_script('(() => { if (sessionStorage.getItem("gia")) return; sessionStorage.setItem("gia", "1");'
                        + ''.join('localStorage.setItem(%s, %s);' % (json.dumps(k), json.dumps(v)) for k, v in locale.items())
                        + '})()')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errori.append(str(e)))
    pg.on('console', lambda m: errori.append(m.text) if m.type == 'error' else None)
    pg.goto(sito.url)
    return b, pg


def controlla(cond, testo):
    print(('OK   ' if cond else 'NO   ') + testo)
    if not cond:
        controlla.falliti += 1
controlla.falliti = 0


with sync_playwright() as p:
    sito = Sito()
    gh = GitHub()
    gh.metti('tasks.json', tasks_v55())
    v55 = gh.file['tasks.json']['content']
    locale = {
        'gwork-token-v1': 'finto',
        'gwork-checks-v1': json.dumps({'2026-12-15': {'sveglia': 1}, '2026-11-30': {'sveglia': 1, 'serale': 1}}),
        'gwork-records-v1': json.dumps({'2026-11-30': {'fatte': 2, 'totale': 9, 'percentuale': 22, 'completo': False}}),
        'gwork-diario-v1': json.dumps({'2026-11-30': {'voto': 7.5, 'commento': 'bene'}}),
    }
    b, pg = avvia(p, gh, sito, locale)
    pg.wait_for_timeout(6000)

    controlla('backup/tasks-v55.json' in gh.file, 'la copia di sicurezza e\' su GitHub')
    if 'backup/tasks-v55.json' in gh.file:
        controlla(gh.file['backup/tasks-v55.json']['content'] == v55, 'la copia e\' identica al tasks.json v55')
    controlla('logs/2026-11.json' in gh.file and 'logs/2026-12.json' in gh.file, 'il registro di novembre e dicembre e\' su GitHub')
    if 'logs/2026-11.json' in gh.file:
        g = gh.json('logs/2026-11.json')['giorni']['2026-11-30']
        controlla(g.get('voto') == 7.5 and g.get('fatte', {}).get('serale') == 1, 'il 30 novembre ha voto e spunte')
    mig = json.loads(pg.evaluate('localStorage.getItem("gwork-migrazione-v1")') or '{}')
    controlla(mig.get('prima') == mig.get('dopo') and mig.get('prima', {}).get('spunte') == 3, 'migrazione: numeri identici prima e dopo')
    controlla(pg.evaluate('!!localStorage.getItem("gwork-backup-v55")'), 'la copia delle voci del telefono c\'e\'')
    # backup prima di ogni scrittura nuova
    put = gh.scritti()
    controlla(put and put[0] == 'PUT backup/tasks-v55.json', 'la copia di sicurezza e\' la prima scrittura: ' + str(put[:3]))

    # una spunta: entra nel registro da sola entro 4 secondi
    pg.evaluate('setCheck(dayKey(today()), "prova-spunta", true)')
    pg.wait_for_timeout(4000)
    oggi = pg.evaluate('dayKey(today())')
    g = gh.json('logs/%s.json' % oggi[:7])['giorni'].get(oggi, {})
    controlla(g.get('fatte', {}).get('prova-spunta') == 1, 'una spunta scrive su logs/ da sola')

    # un cambio di una data sola
    pg.evaluate('salvaCambiData(dayKey(today()), { nota: "prova" })')
    pg.wait_for_timeout(4000)
    controlla(('overrides/%s.json' % oggi[:7]) in gh.file, 'un cambio di una data scrive su overrides/')

    # una task: agg e salvataggio automatico
    pg.evaluate('tstore.tasks.push({ id: "t9", nome: "Nuova", desc: "", rank: "B", cliente: null, giorno: null, gws: null, creata: "" }); touch();')
    pg.wait_for_timeout(4000)
    t = gh.json('tasks.json')
    nuova = [x for x in t['tasks'] if x['id'] == 't9']
    controlla(nuova and nuova[0].get('agg'), 'una task nuova parte da sola, con agg')
    controlla('agg' in t and 'routine' in t['agg'], 'le sezioni hanno agg')

    # conflitto: il PC cambia tasks.json; il telefono unisce senza perdere niente
    t['tasks'].append({'id': 'pc1', 'nome': 'Dal PC', 'desc': '', 'rank': 'C', 'cliente': None, 'giorno': None,
                       'gws': None, 'creata': '', 'agg': '2026-12-16T23:59:00.000Z'})
    gh.metti('tasks.json', t)
    pg.evaluate('tstore.tasks.push({ id: "tel1", nome: "Dal telefono", desc: "", rank: "B", cliente: null, giorno: null, gws: null, creata: "" }); touch();')
    pg.wait_for_timeout(5000)
    ids = [x['id'] for x in gh.json('tasks.json')['tasks']]
    controlla('pc1' in ids and 'tel1' in ids, 'conflitto: tutte e due le task restano ' + str(ids))

    # senza rete: resta in coda, poi parte
    gh.giu = True
    pg.evaluate('setCheck(dayKey(today()), "senza-rete", true)')
    pg.wait_for_timeout(4000)
    stato = pg.evaluate('salvaAuto.stato()')
    controlla(stato['livello'] in ('giallo', 'rosso'), 'senza rete lo stato lo dice: ' + stato['testo'])
    gh.giu = False
    pg.evaluate('window.dispatchEvent(new Event("online"))')
    pg.wait_for_timeout(5000)
    g = gh.json('logs/%s.json' % oggi[:7])['giorni'].get(oggi, {})
    controlla(g.get('fatte', {}).get('senza-rete') == 1, 'tornata la rete, la spunta e\' salita')

    vere = [e for e in errori if 'Failed to load resource' not in e]
    controlla(not vere, 'nessun errore nella pagina ' + str(vere[:5]))
    b.close()
    sito.chiudi()

print('falliti:', controlla.falliti)
sys.exit(1 if controlla.falliti else 0)
