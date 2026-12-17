"""I pezzi comuni delle prove nel browser della voce (copiati da prove_b.py):
Groq e Anthropic finti, avvio della pagina, banner e Annulla."""
import json, sys, os, struct, zlib, base64
sys.path.insert(0, os.path.dirname(__file__))
from finto import Sito, GitHub, tasks_v55
from playwright.sync_api import sync_playwright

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
        self.anth_corpi = []   # il testo mandato ad Anthropic (contesto e frase)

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
        if isinstance(c, str):
            self.anth_corpi.append(c)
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
    # con il PC carico la pagina puo' metterci piu' di 3,5 secondi: prima si aspetta che l'app ci sia, poi il tempo della prima lettura
    pg.wait_for_function('() => typeof tstore !== "undefined" && typeof render === "function" && !!document.querySelector("#list .blk")', timeout=30000)
    pg.wait_for_timeout(3500)
    return b, ctx, pg


def quieta(pg, prima=700):
    """Dopo lo stop di un dettato: aspetta che il microfono sia fermo e che la
    coda dell'audio abbia finito (la condizione, non un tempo fisso)."""
    pg.wait_for_timeout(prima)
    pg.wait_for_function('() => reg === null && !lavorando', timeout=20000)
    pg.wait_for_timeout(200)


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


