/* G Work — la voce (piano 6.1, Rilascio B): il contesto per il modello, il
   formato fisso delle azioni, i controlli, le chiamate a Groq (trascrizione)
   e ad Anthropic (modello), la coda dell'audio in IndexedDB.
   Qui non si tocca la giornata: le azioni le esegue l'app (voce-ui.js).
   Script normale: espone window.GWVoce (e self.GWVoce nel service worker).
   In node: require(). */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------ costanti --- */

  const MAX_AUDIO = 24 * 1024 * 1024;           /* E6: Groq rifiuta oltre i 25 MB */
  const MAX_RACCOLTA = 30;                      /* E5 */
  const SIMILI = 5;
  const MODELLI = { sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' };
  const GROQ_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
  const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
  const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
                'settembre', 'ottobre', 'novembre', 'dicembre'];

  /* ---------------------------------------------------------- le date --- */

  const pad = n => String(n).padStart(2, '0');
  const chiave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const daChiave = k => new Date(k + 'T00:00:00');
  const sposta = (k, n) => { const d = daChiave(k); d.setDate(d.getDate() + n); return chiave(d); };
  const nelProgramma = (k, oggi) => k >= sposta(oggi, -1) && k <= sposta(oggi, 60);
  const minuti = s => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(s || '').trim()); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
  const ora = m => Math.floor(m / 60) + ':' + pad(m % 60);

  /* senza maiuscole e accenti */
  const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();

  /* I giorni nominati nella frase, fra ieri e fra 60 giorni (3.7). Oggi e
     domani ci sono sempre. */
  function giorniNominati(frase, oggi) {
    const f = ' ' + norma(frase) + ' ';
    const out = [oggi, sposta(oggi, 1)];
    const metti = k => { if (nelProgramma(k, oggi) && out.indexOf(k) < 0) out.push(k); };
    if (/ ieri /.test(f) && !/ l altro ieri /.test(f)) metti(sposta(oggi, -1));
    if (/ dopodomani /.test(f)) metti(sposta(oggi, 2));
    let m;
    const fra = / (?:fra|tra) (\d{1,2}) giorni /g;
    while ((m = fra.exec(f))) metti(sposta(oggi, +m[1]));
    const wd = daChiave(oggi).getDay();
    GIORNI.forEach((g, i) => {
      if (f.indexOf(' ' + norma(g) + ' ') < 0) return;
      let n = (i - wd + 7) % 7;
      if (n === 0) { metti(oggi); n = 7; }
      metti(sposta(oggi, n));
      if (new RegExp(' ' + norma(g) + ' (?:prossimo|della prossima settimana) ').test(f)) metti(sposta(oggi, n + 7));
    });
    const anno = daChiave(oggi).getFullYear();
    const data = (g, me) => {
      if (!(g >= 1 && g <= 31 && me >= 1 && me <= 12)) return;
      let k = anno + '-' + pad(me) + '-' + pad(g);
      if (k < sposta(oggi, -1)) k = (anno + 1) + '-' + pad(me) + '-' + pad(g);
      metti(k);
    };
    const conMese = new RegExp(' (\\d{1,2}) (' + MESI.join('|') + ') ', 'g');
    while ((m = conMese.exec(f))) data(+m[1], MESI.indexOf(m[2]) + 1);
    const barra = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/g;
    const conBarra = String(frase || '');
    while ((m = barra.exec(conBarra))) data(+m[1], +m[2]);
    return out;
  }

  /* La frase parla di workout o dieta? Allora servono anche gli altri giorni. */
  const parlaDiCorpo = frase => /esercizi|eserciz|workout|scheda|serie|allenament|pasto|pasti|dieta|pranzo|cena|merenda|spuntino|snack|colazione|mangio|mangiare|squat|panca|trazioni/.test(norma(frase));

  /* ------------------------------------------------- la Raccolta (E5) --- */

  const RANGO = { A: 0, B: 1, C: 2 };
  const tempo = a => { const t = Date.parse(a || ''); return isNaN(t) ? 0 : t; };

  /* Quanto il nome di una task somiglia a quello che dice la frase: le
     parole del nome (da 3 lettere) trovate nella frase, sul totale. */
  function somiglianza(nome, frase) {
    const p = norma(nome).split(' ').filter(w => w.length >= 3);
    if (!p.length) return 0;
    const f = ' ' + norma(frase) + ' ';
    if (f.indexOf(' ' + norma(nome) + ' ') >= 0) return 1;
    let n = 0;
    for (const w of p) if (f.indexOf(' ' + w) >= 0) n++;
    return n / p.length;
  }

  /* Al massimo 30 task: prima quelle rimaste indietro, poi A, B, C; in ogni
     gruppo la piu' recente prima. Se la frase nomina una task che non e' fra
     le 30, si aggiungono le 5 piu' simili. */
  function scegliRaccolta(tasks, frase, max) {
    max = max || MAX_RACCOLTA;
    const ordine = (a, b) => ((a.indietro ? 0 : 1) - (b.indietro ? 0 : 1))
      || ((RANGO[a.rank] == null ? 1 : RANGO[a.rank]) - (RANGO[b.rank] == null ? 1 : RANGO[b.rank]))
      || (tempo(b.agg || b.creata) - tempo(a.agg || a.creata));
    const tutte = (tasks || []).slice().sort(ordine);
    const scelte = tutte.slice(0, max);
    const dentro = new Set(scelte.map(x => x.id));
    const simili = tutte.filter(x => !dentro.has(x.id))
      .map(x => ({ x: x, s: somiglianza(x.nome, frase) }))
      .filter(o => o.s >= 0.5)
      .sort((a, b) => b.s - a.s)
      .slice(0, SIMILI)
      .map(o => o.x);
    return scelte.concat(simili);
  }

  /* ------------------------------------------------------ il contesto --- */

  /* fonte: quello che l'app sa, in forma semplice.
     { oggi, ora, blocchi(k) → [{id, nome, da, a, task:bool}], taskDi(k) → [{id, nome, q, qFatto, blocco, fatta}],
       raccolta() → [{id, nome, rank, q, agg, creata, indietro}], clienti → [{id, nome}],
       routine → [{id, dow, nome, da, a, cat}], categorie → [{id, nome}],
       idee → [{id, titolo, minuti_fa}], pasti(k) → [{id, nome, testo, solo_oggi}],
       esercizi(k) → [{scheda_id, slot, nome, esercizi: [{id, nome, q}]}] } */
  function contesto(fonte, frase, ambito) {
    const oggi = fonte.oggi;
    const tipo = ambito && AMBITI[ambito.tipo] ? ambito.tipo : null;
    if (tipo === 'idee' || tipo === 'storie') return contestoSezione(fonte, tipo, ambito);
    const giorni = giorniNominati(frase, oggi);
    /* il rapporto dettato o scritto nella sessione aperta (ambito.sessione) */
    const ses = ambito && ambito.sessione;
    if (ses && ses.giorno && giorni.indexOf(ses.giorno) < 0) giorni.push(ses.giorno);
    if (tipo === 'workout' && ambito.giorno && nelProgramma(ambito.giorno, oggi) && giorni.indexOf(ambito.giorno) < 0) giorni.push(ambito.giorno);
    /* di corpo anche se nomina un esercizio dei giorni detti */
    const corpo = tipo === 'workout' || parlaDiCorpo(frase) || giorni.some(k => (fonte.esercizi(k) || []).some(s =>
      (s.esercizi || []).some(e => somiglianza(e.nome, frase) >= 0.5)));
    const desc = k => {
      const d = daChiave(k);
      const n = k === oggi ? 'oggi' : k === sposta(oggi, 1) ? 'domani' : k === sposta(oggi, -1) ? 'ieri' : '';
      return (n ? n + ', ' : '') + GIORNI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()];
    };
    const out = {
      adesso: { data: oggi, ora: fonte.ora, giorno: desc(oggi) },
      giorni: giorni.map(k => {
        const g = {
          data: k, quale: desc(k),
          blocchi: (fonte.blocchi(k) || []).map(b => b.id + ' · ' + ora(b.da) + '-' + ora(b.a) + ' · ' + b.nome + (b.task ? '' : ' · (senza task)')),
          task: (fonte.taskDi(k) || []).map(x => x.id + ' · ' + x.nome + (x.q ? ' · q ' + x.q : '') + (x.qFatto ? ' · fatti ' + x.qFatto : '') + ' · blocco ' + x.blocco + (x.fatta ? ' · fatta' : ''))
        };
        if (k === oggi || corpo) {
          g.pasti = (fonte.pasti(k) || []).map(p => p.id + ' · ' + p.nome + ' · ' + (p.testo || '—') + (p.solo_oggi ? ' · (cambiato solo quel giorno)' : ''));
          g.workout = (fonte.esercizi(k) || []).map(s => ({
            scheda_id: s.scheda_id, nome: s.nome,
            esercizi: (s.esercizi || []).map(e => e.id + ' · ' + e.nome + (e.q ? ' · ' + e.q : ''))
          }));
        }
        return g;
      }),
      raccolta: scegliRaccolta(fonte.raccolta() || [], frase).map(x =>
        x.id + ' · ' + x.nome + ' · ' + (x.rank || 'B') + (x.q ? ' · q ' + x.q : '') + (x.indietro ? ' · rimasta indietro' : '')),
      clienti: (fonte.clienti || []).map(c => c.id + ' · ' + c.nome),
      categorie: (fonte.categorie || []).map(c => c.id + ' · ' + c.nome),
      routine: (fonte.routine || []).map(s => s.id + ' · ' + GIORNI[s.dow] + ' · ' + ora(s.da) + '-' + ora(s.a) + ' · ' + s.nome + (s.cat ? ' · ' + s.cat : '')),
      idee: (fonte.idee || []).slice(0, 15).map(i => i.id + ' · ' + i.titolo + ' · ' + i.minuti_fa + ' minuti fa')
    };
    /* rapporto_della_sessione: la frase e' il rapporto di quel blocco.
       sessione_aperta: un comando generale (il microfono centrale) dettato
       con quella sessione davanti */
    if (ses && ses.giorno && ses.tappa_id) out[ses.aperta ? 'sessione_aperta' : 'rapporto_della_sessione'] = { giorno: ses.giorno, tappa_id: ses.tappa_id, nome: ses.nome || '' };
    if (tipo) {
      out.microfono = DESCR_AMBITO[tipo];
      /* al microfono di una sezione serve solo la sua parte */
      delete out.routine; delete out.categorie; delete out.idee;
      if (tipo === 'workout') {
        delete out.raccolta; delete out.clienti;
        for (const g of out.giorni) { delete g.task; delete g.pasti; }
        if (ambito.giorno && ambito.scheda_id) out.workout_aperto = { giorno: ambito.giorno, scheda_id: ambito.scheda_id };
      }
    }
    return out;
  }

  /* Idee e Storie: il loro microfono non ha bisogno della giornata. */
  function contestoSezione(fonte, tipo, ambito) {
    const d = daChiave(fonte.oggi);
    const out = { adesso: { data: fonte.oggi, ora: fonte.ora, giorno: GIORNI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()] },
                  microfono: DESCR_AMBITO[tipo] };
    if (tipo === 'idee') {
      out.idee = (fonte.idee || []).map(i => i.id + ' · ' + i.titolo + ' · ' + i.minuti_fa + ' minuti fa');
      if (ambito.idea) out.aperta = { id: ambito.idea.id, titolo: ambito.idea.titolo, testo: String(ambito.idea.testo || '').slice(0, 6000) };
    } else if (ambito.storia) {
      out.aperta = { id: ambito.storia.id, titolo: ambito.storia.titolo, testo: String(ambito.storia.testo || '').slice(0, 12000) };
    }
    return out;
  }

  /* -------------------------------------------- le istruzioni e le azioni --- */

  const TIPI = ['aggiungi_task', 'togli_tappa_giorno', 'metti_tappa_giorno', 'cambia_routine',
                'aggiungi_sessione_routine', 'togli_sessione_routine', 'cambia_esercizio', 'cambia_dieta',
                'sposta_task', 'completa_task', 'togli_task', 'rapporto', 'idea', 'aggiorna_idea',
                'storia', 'idea_task', 'chiudi_idea', 'domanda', 'rapporto_workout', 'aggiorna_storia'];

  /* I microfoni delle sezioni: ognuno fa solo le sue azioni. Quello centrale
     (nessun ambito) le fa tutte. */
  const AMBITI = {
    raccolta: ['aggiungi_task', 'sposta_task', 'completa_task', 'togli_task', 'domanda'],
    idee: ['idea', 'aggiorna_idea', 'idea_task', 'chiudi_idea', 'domanda'],
    storie: ['storia', 'aggiorna_storia', 'domanda'],
    workout: ['rapporto_workout', 'cambia_esercizio', 'domanda']
  };
  const DESCR_AMBITO = {
    raccolta: 'il microfono della Raccolta: solo task (nuove, spostate, fatte, tolte). Senza giorno detto, la task va nella raccolta.',
    idee: 'il microfono delle Idee: solo idee nuove, da aggiornare, da trasformare in task (la task va nella Raccolta) o da chiudere.',
    storie: 'il microfono delle Storie: solo storie nuove o da cambiare.',
    workout: 'il microfono del Workout: solo il rapporto del workout e i cambi degli esercizi.'
  };

  const STRUMENTO = {
    name: 'azioni',
    description: 'Le azioni da fare in G Work per la frase dettata. Sempre almeno una.',
    input_schema: {
      type: 'object',
      properties: {
        azioni: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              tipo: { type: 'string', enum: TIPI },
              giorno: { type: 'string', description: 'YYYY-MM-DD' },
              tappa_id: { type: 'string', description: 'id del blocco di quel giorno' },
              tappe_id: { type: 'array', items: { type: 'string' } },
              nome: { type: 'string' },
              q: { type: 'integer' },
              rank: { type: 'string', enum: ['A', 'B', 'C'] },
              cliente_id: { type: 'string' },
              da: { type: 'string', description: 'HH:MM' },
              a: { type: 'string', description: 'HH:MM' },
              sostituisce_id: { type: 'string' },
              sess_id: { type: 'string' },
              campi: { type: 'object', properties: { t: { type: 'string' }, da: { type: 'string' }, a: { type: 'string' }, cat: { type: 'string' }, nota: { type: 'string' } } },
              dow: { type: 'integer', description: '0 domenica … 6 sabato' },
              t: { type: 'string' },
              cat: { type: 'string' },
              scheda_id: { type: 'string' },
              esercizio_id: { type: 'string' },
              con: { type: 'string' },
              serie: { type: 'string', description: 'per cambia_esercizio: quante serie e ripetizioni, es. 4x8' },
              pasto_id: { type: 'string' },
              testo: { type: 'string' },
              task_id: { type: 'string' },
              fatto: { type: 'array', items: { type: 'object', properties: { nome: { type: 'string' }, q: { type: 'integer' }, task_id: { type: 'string', description: 'la task del blocco o della raccolta che corrisponde' } }, required: ['nome'] } },
              titolo: { type: 'string' },
              testo_ordinato: { type: 'string' },
              punti: { type: 'array', items: { type: 'string' } },
              idea_id: { type: 'string' },
              aggiunta_ordinata: { type: 'string' },
              seguita: { type: 'boolean', description: 'per rapporto_workout: true se ha fatto la scheda com\'era' },
              storia_id: { type: 'string' }
            },
            required: ['tipo']
          }
        }
      },
      required: ['azioni']
    }
  };

  const ISTRUZIONI = [
    'Sei il motore dei comandi a voce di G Work, l\'app della giornata di Simone. Ricevi il CONTESTO (la sua giornata, in JSON) e una FRASE dettata, trascritta da Whisper con qualche errore. Rispondi solo chiamando lo strumento «azioni».',
    '',
    'Regole generali:',
    '- Usa solo gli id che stanno nel contesto (la parte prima del primo « · »). Mai id inventati. Le date sono YYYY-MM-DD, le ore HH:MM.',
    '- La trascrizione sbaglia: «tasche», «tasca», «tas» = task; «autrici», «outrich», «autrich» = il blocco Outreach / Loom; «follow app» = follow up. Collega i nomi ai blocchi, alle task e ai clienti del contesto per somiglianza di suono.',
    '- Una frase puo\' chiedere piu\' cose: fai tutte le azioni, nell\'ordine detto.',
    '- Se non capisci cosa fare, o manca un dato che non si puo\' dedurre, una sola azione «domanda» con la domanda breve. Non fare niente a caso.',
    '',
    'Task:',
    '- «metti/aggiungi X nel blocco Y (oggi/domani/lunedi\'…)» → aggiungi_task con giorno e tappa_id del blocco di quel giorno. Senza giorno detto: oggi. Senza blocco detto e con un giorno: il primo blocco con task di quel giorno dopo l\'ora attuale (se e\' oggi). Senza giorno e senza blocco, o «nella raccolta»: aggiungi_task senza giorno e senza tappa_id.',
    '- Il numero detto («20 outreach») va in q, e il nome resta senza numero («Outreach»). Importanza: A se dice urgente/importante, C se dice «quando capita», altrimenti non metterla.',
    '- Una task che c\'e\' gia\' (nella raccolta o in un giorno) si sposta con sposta_task, non si ricrea. «fatta/ho finito X» → completa_task. «togli/cancella la task X» → togli_task.',
    '',
    'Blocchi della giornata:',
    '- «oggi il blocco X non si fa» → togli_tappa_giorno. «oggi metti un blocco Y dalle… alle…» → metti_tappa_giorno. «al posto di X metti Y» → metti_tappa_giorno con sostituisce_id = X (da e a: se non detti, quelli di X).',
    '- «X non si fa, metti Y» senza orari vale come «al posto di X metti Y»: una sola metti_tappa_giorno con sostituisce_id = X, senza togli_tappa_giorno.',
    '- Questi valgono solo per quel giorno. Cambia la routine fissa (cambia_routine, aggiungi_sessione_routine, togli_sessione_routine) solo se la frase dice «sempre», «ogni lunedi\'», «nella routine» o simili.',
    '',
    'Workout e dieta:',
    '- «oggi al posto dello squat metti leg press», «stasera mangio salmone»: cambiano solo quel giorno → cambia_esercizio con giorno, cambia_dieta con giorno. Senza giorno detto: oggi.',
    '- Cambia la scheda o la dieta fissa (cambia_esercizio senza giorno, cambia_dieta senza giorno) solo se la frase dice «sempre», «ogni giorno», «ogni lunedi\'», «nella scheda» o «nella dieta».',
    '- cambia_esercizio: scheda_id ed esercizio_id dal contesto, con = il nuovo esercizio, serie = le serie se dette (es. «4x8»).',
    '- cambia_dieta: pasto_id dal contesto, testo = il pasto nuovo scritto bene. «stasera» = la cena; «a pranzo» = il pranzo.',
    '',
    'Rapporto (quello che ha fatto in una sessione, con i numeri):',
    '- «ho fatto i due follow up ma 40 outreach», «nella sessione ho fatto…», «rapporto: …» → una sola azione rapporto.',
    '- fatto = un elemento per ogni cosa fatta: nome, q = il numero fatto davvero (se lo dice), task_id = la task che corrisponde. Cerca prima fra le task del blocco, poi nella raccolta: se nomina una task della raccolta, metti il suo task_id (verra\' portata nel blocco). Se non corrisponde a nessuna task, niente task_id (diventa una task nuova, gia\' fatta). Il nome senza il numero. Se la task ha gia\' «fatti N» (un rapporto di prima) e dice «altri M», q = N + M.',
    '- Le task del blocco che non nomina sono quelle non fatte: non metterle in fatto. L\'app le toglie dal blocco da sola.',
    '- punti = il rapporto breve della sessione: da 1 a 5 righe corte, in italiano pulito, come appunti (cosa ha fatto, con i numeri; cosa non ha fatto; un problema o una nota se lo dice). Ogni riga al massimo 40 caratteri (6-7 parole): deve stare in una riga sul telefono. Niente frasi lunghe, niente commenti tuoi. Niente ripetizioni: una cosa, una riga.',
    '- Se il blocco del rapporto e\' «(senza task)» (una routine, un pasto): metti solo punti, con fatto vuoto. Li\' non si creano task.',
    '- tappe_id: il blocco nominato; se il contesto ha rapporto_della_sessione, quel blocco e quel giorno; se no e non nomina un blocco lascia tappe_id vuoto (vale quello in corso o appena finito). «della mattina» = tutti i blocchi con task della mattina. giorno: oggi, salvo che dica ieri; con rapporto_della_sessione sempre il giorno della sessione. Se il contesto ha sessione_aperta (la sessione che Simone ha davanti) e la frase e\' un rapporto che non nomina un altro blocco: quel blocco e quel giorno.',
    '- Con rapporto_della_sessione nel contesto, la frase e\' il rapporto di quella sessione: rispondi con l\'azione rapporto, salvo che chieda chiaramente altro.',
    '- Non aggiungere completa_task o togli_task per le cose del rapporto: le fa gia\' il rapporto.',
    '',
    'Idee e storie:',
    '- Un pensiero da sviluppare, un progetto, un\'idea (non una cosa da fare oggi) → idea: titolo breve, testo_ordinato = tutto quello che ha detto, in italiano pulito e ordinato a paragrafi, senza perdere niente; punti = le cose concrete da fare che contiene, se ci sono.',
    '- Aggiungi a un\'idea che c\'e\' (aggiorna_idea) solo se la frase la nomina, oppure se l\'idea e\' di meno di 20 minuti fa e parla della stessa cosa. Nel dubbio crea un\'idea nuova.',
    '- «storia», «racconto», «scrivi la storia di oggi» → storia con titolo e testo (il testo dettato, pulito, senza riassumere).',
    '- «l\'idea X diventa una task», «fai una task dall\'idea X» → idea_task con idea_id (giorno e tappa_id se dice dove; se no va nella raccolta).',
    '- «chiudi l\'idea X», «l\'idea X e\' fatta/chiusa» → chiudi_idea con idea_id: l\'idea si cancella.',
    '- Cambiare una storia che c\'e\' (aggiorna_storia, storia_id dal contesto): «aggiungi…», «continua…» → aggiunta_ordinata = il testo da mettere in fondo, pulito. «correggi…», «cambia… in…», «togli…» → testo = la storia intera gia\' corretta, uguale in tutto il resto.',
    '',
    'Rapporto del workout:',
    '- «ho fatto la scheda», «fatta tutta», «ho seguito la scheda» → rapporto_workout con seguita = true. Se dice cosa ha fatto di diverso («ho fatto tutto ma solo 3 serie di squat», «ho saltato le trazioni») → seguita = false e testo = quello che ha fatto di diverso, breve e pulito. scheda_id: il workout del giorno (se ce ne sono due, quello nominato o quello del microfono). giorno: quello di workout_aperto se c\'e\'; se no oggi, salvo che dica ieri. Se dice piu\' cose, mettile anche in punti (al massimo 4 righe corte, ognuna al massimo 40 caratteri).',
    '- Il rapporto del workout non cambia la scheda: cambia_esercizio solo se chiede di cambiare un esercizio.',
    '',
    'Microfoni delle sezioni:',
    '- Se il contesto ha «microfono», la frase arriva da quel microfono: fai solo le azioni di quella sezione. «aperta» (idea o storia) e\' quella che Simone ha davanti: «aggiungi», «cambia», «correggi» senza nome valgono per quella. Se la frase chiede altro, una «domanda» che dica di usare il microfono centrale.'
  ].join('\n');

  /* --------------------------------------------------------- i controlli --- */

  /* Ogni azione si ricontrolla: gli id devono esistere, i giorni stare fra ieri
     e fra 60 giorni. ctx = { oggi, blocchi(k) → [{id, task}], task: Set id,
     sess: Set id, categorie: Set id, clienti: Set id, idee: Set id,
     pasti: Set id, schede: { scheda_id: Set esercizio_id }, ambito?,
     sessione?: { giorno, tappa_id, aperta? } (il rapporto della sessione
     aperta; con aperta: la sessione davanti a un comando generale),
     workout?: { giorno, scheda_id } (il blocco del workout aperto) }.
     Torna { buone: [], scartate: [{ azione, motivo }] }. */
  function controlla(azioni, ctx) {
    const buone = [], scartate = [];
    const no = (a, m) => scartate.push({ azione: a, motivo: m });
    const giornoOk = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && nelProgramma(k, ctx.oggi);
    const blocco = (k, id) => (ctx.blocchi(k) || []).find(b => b.id === id) || null;
    const permesse = ctx.ambito && AMBITI[ctx.ambito] ? AMBITI[ctx.ambito] : null;
    for (const a of Array.isArray(azioni) ? azioni : []) {
      if (!a || TIPI.indexOf(a.tipo) < 0) { no(a, 'azione sconosciuta'); continue; }
      if (permesse && permesse.indexOf(a.tipo) < 0) { no(a, 'non è di questo microfono: usa quello centrale'); continue; }
      /* il rapporto dettato dentro una sessione (un blocco del workout che
         quel giorno non ha una scheda, o un'altra sessione): se il modello
         risponde col rapporto del workout di un'altra scheda, resta il
         rapporto a punti di quella sessione, non va sotto l'altra scheda */
      const sesRap = ctx.sessione && !ctx.sessione.aperta && ctx.sessione.giorno && ctx.sessione.tappa_id ? ctx.sessione : null;
      if (a.tipo === 'rapporto_workout' && sesRap) {
        const pp = (Array.isArray(a.punti) ? a.punti : []).map(x => String(x || '').trim()).filter(Boolean);
        const t = String(a.testo || '').trim();
        a.tipo = 'rapporto'; a.tappe_id = [sesRap.tappa_id]; a.giorno = sesRap.giorno; a.fatto = [];
        a.punti = pp.length ? pp : t ? [t] : a.seguita === true ? ['Scheda seguita'] : [];
        delete a.scheda_id; delete a.seguita; delete a.testo;
      }
      const g = a.giorno;
      switch (a.tipo) {
        case 'aggiungi_task':
          if (!String(a.nome || '').trim()) { no(a, 'manca il nome'); continue; }
          if (g != null || a.tappa_id != null) {
            if (!giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
            const b = blocco(g, a.tappa_id);
            if (!b) { no(a, 'blocco che non c\'e\' quel giorno'); continue; }
            if (!b.task) { no(a, 'in quel blocco non si mettono task'); continue; }
          }
          if (a.cliente_id && !ctx.clienti.has(a.cliente_id)) { no(a, 'cliente che non c\'e\''); continue; }
          break;
        case 'sposta_task':
          if (!ctx.task.has(a.task_id)) { no(a, 'task che non c\'e\''); continue; }
          if (g != null || a.tappa_id != null) {
            if (!giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
            const b = blocco(g, a.tappa_id);
            if (!b || !b.task) { no(a, 'blocco che non c\'e\' o senza task'); continue; }
          }
          break;
        case 'completa_task':
        case 'togli_task':
          if (!ctx.task.has(a.task_id)) { no(a, 'task che non c\'e\''); continue; }
          break;
        case 'togli_tappa_giorno':
          if (!giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
          if (!blocco(g, a.tappa_id)) { no(a, 'blocco che non c\'e\' quel giorno'); continue; }
          break;
        case 'metti_tappa_giorno': {
          if (!giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
          if (!String(a.nome || '').trim()) { no(a, 'manca il nome'); continue; }
          const s = a.sostituisce_id != null ? blocco(g, a.sostituisce_id) : null;
          if (a.sostituisce_id != null && !s) { no(a, 'il blocco da sostituire non c\'e\''); continue; }
          const da = a.da != null ? minuti(a.da) : s ? s.da : null;
          const fine = a.a != null ? minuti(a.a) : s ? s.a : null;
          if (da == null || fine == null || fine <= da) { no(a, 'orario mancante o sbagliato'); continue; }
          if (a.cat && !ctx.categorie.has(a.cat)) { no(a, 'categoria che non c\'e\''); continue; }
          break;
        }
        case 'cambia_routine':
          if (!ctx.sess.has(a.sess_id)) { no(a, 'sessione della routine che non c\'e\''); continue; }
          if (!a.campi || typeof a.campi !== 'object' || !Object.keys(a.campi).length) { no(a, 'niente da cambiare'); continue; }
          if (a.campi.da != null && minuti(a.campi.da) == null) { no(a, 'ora sbagliata'); continue; }
          if (a.campi.a != null && minuti(a.campi.a) == null) { no(a, 'ora sbagliata'); continue; }
          if (a.campi.cat && !ctx.categorie.has(a.campi.cat)) { no(a, 'categoria che non c\'e\''); continue; }
          break;
        case 'aggiungi_sessione_routine': {
          if (!(Number.isInteger(a.dow) && a.dow >= 0 && a.dow <= 6)) { no(a, 'giorno della settimana sbagliato'); continue; }
          const da = minuti(a.da), fine = minuti(a.a);
          if (!String(a.t || '').trim() || da == null || fine == null || fine <= da) { no(a, 'nome o orario mancante'); continue; }
          if (a.cat && !ctx.categorie.has(a.cat)) { no(a, 'categoria che non c\'e\''); continue; }
          break;
        }
        case 'togli_sessione_routine':
          if (!ctx.sess.has(a.sess_id)) { no(a, 'sessione della routine che non c\'e\''); continue; }
          break;
        case 'cambia_esercizio': {
          const sc = ctx.schede[a.scheda_id];
          if (!sc) { no(a, 'scheda che non c\'e\''); continue; }
          if (!sc.has(a.esercizio_id)) { no(a, 'esercizio che non c\'e\''); continue; }
          if (!String(a.con || '').trim()) { no(a, 'manca l\'esercizio nuovo'); continue; }
          if (g != null && !giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
          break;
        }
        case 'cambia_dieta':
          if (!ctx.pasti.has(a.pasto_id)) { no(a, 'pasto che non c\'e\''); continue; }
          if (typeof a.testo !== 'string') { no(a, 'manca il pasto'); continue; }
          if (g != null && !giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
          break;
        case 'rapporto': {
          /* dettato o scritto dentro una sessione aperta: senza giorno e
             senza blocco valgono quelli della sessione, non oggi. Anche
             l'«oggi» messo dal modello vale il giorno della sessione, se il
             blocco e' il suo o se oggi quel blocco non c'e' (come per il
             rapporto del workout, piu' sotto) */
          const ses = ctx.sessione && ctx.sessione.giorno && ctx.sessione.tappa_id ? ctx.sessione : null;
          if (ses) {
            const vuote = !(Array.isArray(a.tappe_id) && a.tappe_id.length);
            if (vuote) a.tappe_id = [ses.tappa_id];
            const sua = a.tappe_id.every(id => id === ses.tappa_id);
            const oggiNo = a.giorno === ctx.oggi && a.tappe_id.some(id => !blocco(ctx.oggi, id)) &&
              a.tappe_id.every(id => blocco(ses.giorno, id));
            if (!a.giorno || (a.giorno === ctx.oggi && (sua || oggiNo))) a.giorno = ses.giorno;
          }
          const k = a.giorno || ctx.oggi;
          if (!giornoOk(k)) { no(a, 'giorno fuori dal programma'); continue; }
          if ((a.tappe_id || []).some(id => !blocco(k, id))) { no(a, 'blocco che non c\'e\''); continue; }
          /* una task_id inventata non si scarta l'azione: si toglie l'id e
             la cosa fatta diventa una task nuova */
          a.fatto = (Array.isArray(a.fatto) ? a.fatto : []).filter(x => x && String(x.nome || '').trim())
            .map(x => (x.task_id && !ctx.task.has(x.task_id) ? Object.assign({}, x, { task_id: undefined }) : x));
          /* senza cose fatte il rapporto vale lo stesso se ha i punti
             (un blocco senza task: una routine, un pasto) */
          const punti = (Array.isArray(a.punti) ? a.punti : []).filter(x => String(x || '').trim());
          if (!a.fatto.length && !punti.length) { no(a, 'niente di fatto'); continue; }
          break;
        }
        case 'idea_task':
          if (!ctx.idee.has(a.idea_id)) { no(a, 'idea che non c\'e\''); continue; }
          /* dal microfono delle Idee la task va sempre nella Raccolta */
          if (ctx.ambito === 'idee') { delete a.giorno; delete a.tappa_id; break; }
          if (g != null || a.tappa_id != null) {
            if (!giornoOk(g)) { no(a, 'giorno fuori dal programma'); continue; }
            const b = blocco(g, a.tappa_id);
            if (!b || !b.task) { no(a, 'blocco che non c\'e\' o senza task'); continue; }
          }
          break;
        case 'chiudi_idea':
          if (!ctx.idee.has(a.idea_id)) { no(a, 'idea che non c\'e\''); continue; }
          break;
        case 'idea':
          if (!String(a.titolo || '').trim() || !String(a.testo_ordinato || '').trim()) { no(a, 'idea vuota'); continue; }
          break;
        case 'aggiorna_idea':
          if (!ctx.idee.has(a.idea_id)) { no(a, 'idea che non c\'e\''); continue; }
          if (!String(a.aggiunta_ordinata || '').trim()) { no(a, 'niente da aggiungere'); continue; }
          break;
        case 'storia':
          if (!String(a.testo || '').trim()) { no(a, 'storia vuota'); continue; }
          break;
        case 'domanda':
          if (!String(a.testo || '').trim()) { no(a, 'domanda vuota'); continue; }
          break;
        case 'rapporto_workout':
          /* dettato o scritto dentro il blocco di un workout: senza un giorno
             detto (o con «oggi» messo dal modello) vale il giorno di quel
             blocco, non oggi; una scheda che non c'e' diventa la sua */
          if (ctx.workout && ctx.workout.giorno) {
            if (!a.giorno || a.giorno === ctx.oggi) a.giorno = ctx.workout.giorno;
            if (!ctx.schede[a.scheda_id] && ctx.workout.scheda_id) a.scheda_id = ctx.workout.scheda_id;
          }
          if (!giornoOk(a.giorno || ctx.oggi)) { no(a, 'giorno fuori dal programma'); continue; }
          if (!ctx.schede[a.scheda_id]) { no(a, 'scheda che non c\'e\''); continue; }
          if (a.seguita !== true && !String(a.testo || '').trim()) { no(a, 'niente da scrivere nel rapporto'); continue; }
          break;
        case 'aggiorna_storia':
          if (!ctx.storie || !ctx.storie.has(a.storia_id)) { no(a, 'storia che non c\'e\''); continue; }
          if (!String(a.aggiunta_ordinata || '').trim() && !String(a.testo || '').trim()) { no(a, 'niente da cambiare'); continue; }
          break;
      }
      buone.push(a);
    }
    return { buone: buone, scartate: scartate };
  }

  /* ----------------------------------------------------- le chiamate --- */

  /* errore di una chiamata, in parole: chiave, limite, rete, servizio */
  function errore(status) {
    if (status === 401 || status === 403) return 'chiave';
    if (status === 429) return 'limite';
    if (status === 413) return 'grande';
    return 'servizio ' + status;
  }

  const estensione = tipo => /webm/.test(tipo) ? 'webm' : /ogg/.test(tipo) ? 'ogg' : /mp4|m4a|aac/.test(tipo) ? 'm4a'
                           : /mpeg|mp3/.test(tipo) ? 'mp3' : /wav/.test(tipo) ? 'wav' : 'webm';

  /* Groq whisper-large-v3, in italiano, con i nomi veri nel prompt.
     Torna { ok, testo } o { ok:false, errore }. */
  async function trascrivi(o) {
    const fd = new FormData();
    fd.append('file', o.audio, 'dettato.' + estensione(o.audio.type || ''));
    fd.append('model', 'whisper-large-v3');
    fd.append('language', 'it');
    fd.append('response_format', 'json');
    if (o.prompt) fd.append('prompt', String(o.prompt).slice(0, 800));
    let r;
    try {
      r = await (o.fetch || root.fetch)(GROQ_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + o.chiave }, body: fd });
    } catch (e) { return { ok: false, errore: 'rete' }; }
    if (!r.ok) return { ok: false, errore: errore(r.status) };
    try {
      const j = await r.json();
      return { ok: true, testo: String(j.text || '').trim() };
    } catch (e) { return { ok: false, errore: 'risposta' }; }
  }

  async function anthropic(o, corpo) {
    let r;
    try {
      r = await (o.fetch || root.fetch)(ANTHROPIC_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': o.chiave,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(corpo)
      });
    } catch (e) { return { ok: false, errore: 'rete' }; }
    if (!r.ok) return { ok: false, errore: errore(r.status) };
    try { return { ok: true, j: await r.json() }; } catch (e) { return { ok: false, errore: 'risposta' }; }
  }

  /* Il modello: torna { ok, azioni } o { ok:false, errore }. */
  async function capisci(o) {
    const testo = 'CONTESTO:\n' + JSON.stringify(o.contesto) + '\n\n'
      + (o.contesto && o.contesto.rapporto_della_sessione ? 'RAPPORTO DETTATO DENTRO LA SESSIONE ' + o.contesto.rapporto_della_sessione.tappa_id + ':\n' : 'FRASE DETTATA:\n') + o.frase;
    const r = await anthropic(o, {
      model: o.modello || MODELLI.sonnet,
      max_tokens: 4000,
      system: ISTRUZIONI,
      tools: [STRUMENTO],
      tool_choice: { type: 'tool', name: 'azioni' },
      messages: [{ role: 'user', content: testo }]
    });
    if (!r.ok) return r;
    const uso = (r.j.content || []).find(c => c.type === 'tool_use' && c.name === 'azioni');
    if (!uso || !uso.input || !Array.isArray(uso.input.azioni)) return { ok: false, errore: 'risposta' };
    return { ok: true, azioni: uso.input.azioni };
  }

  /* La foto di un foglio scritto (storie, 6.4): torna { ok, testo }. */
  async function leggiFoto(o) {
    const r = await anthropic(o, {
      model: o.modello || MODELLI.sonnet,
      max_tokens: 4000,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: o.jpeg } },
        { type: 'text', text: 'Trascrivi fedelmente il testo scritto in questa foto, in italiano, mantenendo gli a capo dei paragrafi. Non correggere lo stile, non riassumere, non aggiungere commenti: scrivi solo il testo. Una parola che non si legge va scritta come [?].' }
      ] }]
    });
    if (!r.ok) return r;
    const t = (r.j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    return t ? { ok: true, testo: t } : { ok: false, errore: 'vuoto' };
  }

  /* ------------------------------------------- l'audio in attesa (IDB) --- */

  /* Un audio si salva appena finisci di registrare, e si toglie solo quando il
     testo e' salvato. Un file oltre 24 MB non entra nei tentativi (E6). */
  function controllaAudio(byte) {
    return byte > MAX_AUDIO ? { ok: false, mb: Math.ceil(byte / 1048576) } : { ok: true };
  }

  const DB = 'gwork-voce', STORE = 'audio', STORE_FOTO = 'foto';
  function apriDb() {
    return new Promise((ok, ko) => {
      const idb = root.indexedDB;
      if (!idb) return ko(new Error('niente IndexedDB'));
      const q = idb.open(DB, 2);
      q.onupgradeneeded = () => {
        const db = q.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(STORE_FOTO)) db.createObjectStore(STORE_FOTO, { keyPath: 'id' });
      };
      q.onsuccess = () => ok(q.result);
      q.onerror = () => ko(q.error);
    });
  }
  async function fai(store, modo, f) {
    const db = await apriDb();
    return new Promise((ok, ko) => {
      const t = db.transaction(store, modo);
      const s = t.objectStore(store);
      let out;
      const q = f(s);
      if (q) q.onsuccess = () => { out = q.result; };
      t.oncomplete = () => { db.close(); ok(out); };
      t.onerror = () => { db.close(); ko(t.error); };
    });
  }
  const Attesa = store => ({
    metti: x => fai(store, 'readwrite', s => s.put(x)),
    togli: id => fai(store, 'readwrite', s => s.delete(id)),
    prendi: id => fai(store, 'readonly', s => s.get(id)),
    tutti: () => fai(store, 'readonly', s => s.getAll()).then(l => (l || []).sort((a, b) => a.quando < b.quando ? -1 : 1))
  });
  const audio = Attesa(STORE);
  const foto = Attesa(STORE_FOTO);

  /* un id che comincia dalla data locale, cosi' il mese si legge dall'id */
  const nuovoId = (k, p) => (p || '') + k + '-' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);

  const GWVoce = { MAX_AUDIO, MAX_RACCOLTA, MODELLI, TIPI, AMBITI, DESCR_AMBITO, STRUMENTO, ISTRUZIONI, GROQ_URL, ANTHROPIC_URL,
                   norma, minuti, ora, sposta, nelProgramma, giorniNominati, parlaDiCorpo, somiglianza,
                   scegliRaccolta, contesto, controlla, trascrivi, capisci, leggiFoto, controllaAudio,
                   estensione, audio, foto, nuovoId, chiave };
  root.GWVoce = GWVoce;
  if (typeof module !== 'undefined' && module.exports) module.exports = GWVoce;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
