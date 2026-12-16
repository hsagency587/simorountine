"""Un GitHub finto e un sito locale, per provare G Work nel browser (Playwright).
Uso: python tests/browser/prove_a.py  (dal deposito). Niente rete vera: le
chiamate a api.github.com e raw.githubusercontent.com le risponde questo file."""
import base64, json, threading, functools, http.server, socketserver, os, re, time

RADICE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
API = 'https://api.github.com/repos/hsagency587/simorountine/contents/'
CAL = 'https://raw.githubusercontent.com/hsagency587/simorountine/dati/calendar.json'


class Sito:
    """Il sito servito dalla cartella del deposito, su una porta libera."""
    def __init__(self):
        h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=RADICE)
        h.log_message = lambda *a: None
        socketserver.TCPServer.allow_reuse_address = True
        self.srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h)
        self.url = 'http://127.0.0.1:%d/' % self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def chiudi(self):
        self.srv.shutdown()


class GitHub:
    """I file del ramo task, con sha e conflitti come la Contents API."""
    def __init__(self):
        self.file = {}      # path -> {sha, content(b64)}
        self.log = []
        self.n = 0
        self.giu = False    # senza rete
        self.calendario = {'generatedAt': '2026-12-16T08:00:00Z', 'days': {}}

    def metti(self, path, dati):
        testo = dati if isinstance(dati, str) else json.dumps(dati, indent=2) + '\n'
        self.n += 1
        self.file[path] = {'sha': 'f%d' % self.n, 'content': base64.b64encode(testo.encode('utf-8')).decode()}

    def testo(self, path):
        return base64.b64decode(self.file[path]['content']).decode('utf-8')

    def json(self, path):
        return json.loads(self.testo(path))

    def scritti(self):
        return [l for l in self.log if l.startswith('PUT')]

    def aggancia(self, ctx):
        ctx.route('https://api.github.com/**', self._api)
        ctx.route('https://raw.githubusercontent.com/**', self._raw)

    def _rispondi(self, route, status, body):
        route.fulfill(status=status, content_type='application/json',
                      headers={'Access-Control-Allow-Origin': '*', 'Date': time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime())},
                      body=json.dumps(body))

    def _api(self, route):
        req = route.request
        if self.giu:
            return route.abort('internetdisconnected')
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*',
                                 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, PUT'})
        url = req.url
        if '/actions/' in url:
            return self._rispondi(route, 200, {'workflow_runs': []})
        if not url.startswith(API):
            return self._rispondi(route, 404, {})
        path = url[len(API):].split('?')[0]
        self.log.append(req.method + ' ' + path)
        if req.method == 'GET':
            f = self.file.get(path)
            if not f:
                return self._rispondi(route, 404, {'message': 'Not Found'})
            return self._rispondi(route, 200, {'sha': f['sha'], 'content': f['content']})
        if req.method == 'PUT':
            p = json.loads(req.post_data)
            f = self.file.get(path)
            if f and p.get('sha') != f['sha']:
                return self._rispondi(route, 409, {'message': 'conflict'})
            if not f and p.get('sha'):
                return self._rispondi(route, 422, {'message': 'sha'})
            self.n += 1
            self.file[path] = {'sha': 's%d' % self.n, 'content': p['content']}
            return self._rispondi(route, 201, {'content': {'sha': 's%d' % self.n}})
        return self._rispondi(route, 405, {})

    def _raw(self, route):
        if self.giu:
            return route.abort('internetdisconnected')
        if route.request.url.split('?')[0] == CAL:
            return route.fulfill(status=200, content_type='text/plain',
                                 headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(self.calendario))
        return route.fulfill(status=404, body='')


def tasks_v55():
    """Un tasks.json come quello di oggi (v55): senza agg, senza tolti."""
    return {'tasks': [
        {'id': 't1', 'nome': 'Fattura', 'desc': '', 'rank': 'B', 'cliente': None, 'giorno': None, 'gws': None, 'creata': '2026-12-10T10:00:00.000Z'},
        {'id': 't2', 'nome': 'Preventivo sito', 'desc': '', 'rank': 'A', 'cliente': None, 'giorno': None, 'gws': None, 'creata': '2026-12-11T10:00:00.000Z'}],
        'dieta': {}, 'limiti': [], 'schede': {}, 'routine': {'v': 3}}
