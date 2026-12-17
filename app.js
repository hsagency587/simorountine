'use strict';

/* =========================================================================
   G Work — vista in sola lettura su routine fissa + calendario G WORK.
   Nessuna dipendenza. Nessuna scrittura verso Google.
   ========================================================================= */

const CHECKS_KEY  = 'gwork-checks-v1';
const RECORDS_KEY = 'gwork-records-v1';
const DIARIO_KEY  = 'gwork-diario-v1';
const LEGACY_KEY  = 'hs-personal-routine-v1';

/* Il serbatoio delle task. La copia che comanda sta nel telefono; Salva la
   manda su GitHub in un commit solo, sul branch "task", via API con il token
   incollato in Impostazioni. Leggere funziona anche senza token: il repo e'
   pubblico. */
const TASKS_KEY    = 'gwork-tasks-v1';       /* { tasks, sha, dirty, known } */
const TOKEN_KEY    = 'gwork-token-v1';
/* La chiave con cui si aprono calendario e task, quando sono cifrati. La stessa
   parola sta nel secret DATA_KEY del repository: la usa il workflow per
   chiudere il calendario, questa la usa il telefono per aprirlo. Senza chiave
   l'app funziona come prima, in chiaro. */
const CHIAVE_KEY   = 'gwork-chiave-v1';
const ARCHIVIO_KEY = 'gwork-taskfatte-v1';   /* task fatte uscite dalla finestra */
const MANCATE_KEY  = 'gwork-taskmancate-v1'; /* task lasciate indietro, giorno per giorno */
const TASK_BRANCH  = 'task';
const TASK_API     = 'https://api.github.com/repos/hsagency587/simorountine/contents/tasks.json';
const RANKS        = ['A', 'B', 'C'];

/* I clienti su cui possono stare le task. L'id e' quello che resta scritto
   dentro le task gia' fatte: non si cambia mai. Il nome invece si corregge
   quando si vuole. L'elenco vero si scrive nell'editor dei clienti, sta in
   tstore.clienti e viaggia nel file delle task: con la chiave impostata quel
   file parte cifrato (DATA_KEY). Nel codice, che e' pubblico, i nomi dei
   clienti non ci stanno: di fabbrica c'e' solo l'agenzia, e vale finche' il
   file delle task non e' stato letto la prima volta. */
const CLIENTI_BASE = [
  { id: 'hs-agency', nome: 'HS Agency', mia: true }
];

/* L'elenco in uso. E' sempre lo stesso array, che si svuota e si riempie:
   chi lo legge lo trova aggiornato senza doverlo richiedere. */
const CLIENTI = CLIENTI_BASE.slice();

/* Un elenco arrivato dal file si prende con le pinze: un id e un nome, senno'
   la riga non c'e'. Non un elenco, null: vale quello di fabbrica. */
function validClienti(v) {
  if (!Array.isArray(v)) return null;
  const visti = new Set();
  return v.filter(c => c && typeof c.id === 'string' && c.id && !visti.has(c.id)
                       && typeof c.nome === 'string' && c.nome.trim() && visti.add(c.id))
          .map(c => {
            const o = { id: c.id, nome: c.nome.trim().slice(0, 60) };
            if (typeof c.tag === 'string' && c.tag.trim()) o.tag = c.tag.trim().slice(0, 30);
            if (c.mia) o.mia = true;
            return o;
          });
}

function applicaClienti(v) {
  CLIENTI.length = 0;
  for (const c of (v || CLIENTI_BASE)) CLIENTI.push(c);
}
const clienteNome = id => {
  const c = CLIENTI.find(x => x.id === id);
  return c ? c.nome : '';
};

/* Il nome corto, per le righe strette: via quello che sta fra parentesi, che
   dice il tipo di lavoro e dentro una sessione non serve. */
const clienteCorto = id => clienteNome(id).replace(/\s*\(.*$/, '').trim();

/* i clienti aperti nel menu': restano aperti fra un'apertura e l'altra */
const CLIAPERTI_KEY = 'gwork-clientiaperti-v1';
const CLIROOT_KEY   = 'gwork-radiciaperte-v1';

/* Le due tendine del menu': i clienti da una parte, le attivita' mie
   dall'altra. Un cliente finisce nell'una o nell'altra a seconda di `mia`. */
const RADICI = [
  { k: 'mie',     nome: 'MIE ATTIVITÀ', mie: true,  oro: true },
  { k: 'clienti', nome: 'CLIENTI',      mie: false, oro: true }
];
/* Il calendario sta sul branch "dati" e non dentro il sito: si aggiorna con un
   commit, non ripubblicando Pages. La cache di raw dura cinque minuti, che e'
   la vera freschezza del file. */
const CAL_URL = 'https://raw.githubusercontent.com/hsagency587/simorountine/dati/calendar.json';

/* Il battito non lo scrive nessuno: si chiede a GitHub quando il ponte ha
   girato l'ultima volta. E' una lettura pubblica di metadati — niente commit,
   niente deploy, nessuno dei tetti in cui siamo gia' finiti. Sessanta letture
   l'ora per indirizzo: l'app ne fa una all'apertura e una ogni due minuti
   mentre resta aperta, quindi trenta scarse. */
const RUNS_URL = 'https://api.github.com/repos/hsagency587/simorountine/actions/workflows/'
               + 'calendar.yml/runs?per_page=5&exclude_pull_requests=true';
const BEAT_MS  = 2 * 60 * 1000;

/* Le soglie del battito: la sveglia suona ogni due minuti, quindi oltre 4
   minuti senza un giro riuscito il ponte e' in ritardo; oltre 10 (cinque giri
   persi) e' fermo davvero. */
const LATE_MS     =  4 * 60 * 1000;
const DOWN_MS     = 10 * 60 * 1000;


/* Un evento del calendario finisce nella tappa che copre la sua ora di inizio,
   qualunque tappa sia: una sessione, il pranzo, il wing chun. Le finestre si
   ricavano dal campo `da` delle tappe — l'ora d'inizio in minuti dalla
   mezzanotte — e ognuna arriva fino all'inizio di quella dopo. La prima parte
   da mezzanotte e l'ultima ci arriva, cosi' nessun evento resta fuori. */

/* Quanto dura una tappa: la distanza dall'orario di quella dopo. Serve ai pasti,
   che durano quanto lo spazio che hanno. */
function durataTappa(k, i) {
  const f = finestre(k)[i];
  if (!f) return '';
  const m = f[1] - f[0];
  if (m <= 0 || m >= 300) return '';        /* le tappe lunghe non hanno bisogno di dirlo */
  return m < 60 ? m + '\u2032'
       : m % 60 === 0 ? (m / 60) + 'h'
       : Math.floor(m / 60) + 'h' + pad(m % 60);
}

/* Il nome di una sessione senza l'orario davanti. */
const nomeTappa = t => { const i = t.t.indexOf('|'); return (i >= 0 ? t.t.slice(i + 1) : t.t).trim(); };

/* Dove finisce una sessione: l'ora scritta, se c'e'; senno' l'inizio della
   prossima. Una linea (la merenda, il PM) non dura. */
function fineTappa(l, i) {
  const t = l[i];
  if (t.linea) return t.da;
  if (Number.isInteger(t.a) && t.a > t.da) return t.a;
  for (let j = i + 1; j < l.length; j++) if (!l[j].linea && l[j].da > t.da) return l[j].da;
  return Math.min(1440, t.da + 30);
}

/* Le finestre delle sessioni: ognuna va dal suo inizio all'inizio di quella
   dopo. Le linee non hanno finestra: un evento non ci finisce mai dentro. */
function finestre(k) {
  const r = routineFor(k);
  const veri = [];
  r.forEach((t, i) => { if (!t.linea) veri.push(i); });
  return r.map((t, i) => {
    if (t.linea) return [t.da, t.da];
    const n = veri.indexOf(i);
    return [n === 0 ? 0 : t.da, n === veri.length - 1 ? 1440 : r[veri[n + 1]].da];
  });
}

/* Le finestre protette: la notte prima della prima sessione e dopo l'ultima,
   e le sessioni segnate `prot` (sveglia e routine, workout, pasti). Un evento
   del calendario che ci cade dentro diventa rosso. Si leggono dalla routine
   del giorno com'e' adesso: spostata una sessione, la finestra la segue. */
function protetteOf(k) {
  const l = routineFor(k);
  const veri = l.filter(t => !t.linea);
  if (!veri.length) return [];
  const out = [[0, veri[0].da]];
  l.forEach((t, i) => { if (t.prot && !t.linea) out.push([t.da, fineTappa(l, i)]); });
  out.push([fineTappa(l, l.indexOf(veri[veri.length - 1])), 1440]);
  return out.filter(w => w[1] > w[0]);
}

/* La routine di fabbrica, giorno per giorno: 0 domenica ... 6 sabato. E' la
   settimana da cui si parte, finche' non la si cambia nell'editor.
   Sono le sessioni del calendario «Routine simone»: ognuna ha l'ora d'inizio
   (`da`) e di fine (`a`) in minuti dalla mezzanotte, il nome, il colore della
   categoria (`col`) e, se c'e', la nota. Niente sottotappe: si spunta la
   sessione e basta.
   - `gws`: il numero della sessione di lavoro, lo stesso in tutti i giorni
     (Client Work e' sempre la 3): su queste si mettono le task.
   - `slot`: il workout del piano che si fa li' (0 il primo, 1 il secondo).
   - `pasto`: il pasto della dieta che si mostra li'.
   - `linea`: un momento senza durata (merenda, PM): una riga, non si spunta.
   - `prot`: finestra protetta, un evento del calendario li' dentro e' rosso. */
const SETTIMANA = [
  /* domenica */ [
    {"id": "sveglia", "da": 420, "a": 450, "t": "7:00 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 450, "a": 480, "t": "7:30 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 480, "a": 510, "t": "8:00 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "libero", "da": 510, "a": 750, "t": "8:30 | Libero"},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "libero-2", "da": 840, "a": 960, "t": "14:00 | Libero"},
    {"id": "power-up", "da": 960, "a": 1020, "t": "16:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "prospect", "da": 1020, "a": 1050, "t": "17:00 | Check Prospect", "col": 2, "gws": 5},
    {"id": "organizzazione", "da": 1050, "a": 1140, "t": "17:30 | Organizzazione task settimana", "col": 6, "gws": 7},
    {"id": "workout-2", "da": 1140, "a": 1200, "t": "19:00 | Workout 2", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1200, "a": 1230, "t": "20:00 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "libero-3", "da": 1230, "a": 1290, "t": "20:30 | Libero"},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* lunedi' */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine + colazione", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "outreach", "da": 480, "a": 690, "t": "8:00 | Outreach / Loom", "col": 2, "gws": 1},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "asset", "da": 690, "a": 750, "t": "11:30 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "client-work", "da": 840, "a": 960, "t": "14:00 | Client Work", "col": 5, "gws": 3},
    {"id": "power-up", "da": 960, "a": 1020, "t": "16:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "prospect", "da": 1020, "a": 1095, "t": "17:00 | F.u. e Check Prospect", "col": 2, "gws": 5},
    {"id": "libero", "da": 1095, "a": 1140, "t": "18:15 | Libero"},
    {"id": "workout-2", "da": 1140, "a": 1200, "t": "19:00 | Workout 2", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1200, "a": 1230, "t": "20:00 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "pulizia", "da": 1230, "a": 1260, "t": "20:30 | Pulizia", "col": 7},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "libero-2", "da": 1260, "a": 1290, "t": "21:00 | Libero"},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* martedi' */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "outreach", "da": 480, "a": 690, "t": "8:00 | Outreach / Loom", "col": 2, "gws": 1},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "asset", "da": 690, "a": 750, "t": "11:30 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "client-work", "da": 840, "a": 960, "t": "14:00 | Client Work", "col": 5, "gws": 3},
    {"id": "power-up", "da": 960, "a": 1020, "t": "16:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "prospect", "da": 1020, "a": 1080, "t": "17:00 | F.u. e Check Prospect", "col": 2, "gws": 5},
    {"id": "cena", "da": 1080, "a": 1110, "t": "18:00 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "workout-2", "da": 1110, "a": 1290, "t": "18:30 | Wing Chun", "col": 4, "slot": 1, "prot": true},
    {"id": "pm", "da": 1290, "a": 1290, "t": "21:30 | PM", "linea": true},
    {"id": "immondizia", "da": 1290, "a": 1320, "t": "21:30 | immondizia", "col": 7},
    {"id": "serale", "da": 1320, "a": 1350, "t": "22:00 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* mercoledi' */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "outreach", "da": 480, "a": 690, "t": "8:00 | Outreach / Loom", "col": 2, "gws": 1},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "asset", "da": 690, "a": 750, "t": "11:30 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "client-work", "da": 840, "a": 960, "t": "14:00 | Client Work", "col": 5, "gws": 3},
    {"id": "power-up", "da": 960, "a": 1020, "t": "16:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "prospect", "da": 1020, "a": 1095, "t": "17:00 | F.u e Check Prospect", "col": 2, "gws": 5},
    {"id": "workout-2", "da": 1095, "a": 1230, "t": "18:15 | Wing Chun", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1230, "a": 1260, "t": "20:30 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "libero", "da": 1260, "a": 1290, "t": "21:00 | Libero"},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* giovedi' */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "outreach", "da": 480, "a": 690, "t": "8:00 | Outreach / Loom", "col": 2, "gws": 1},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "asset", "da": 690, "a": 750, "t": "11:30 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "client-work", "da": 840, "a": 960, "t": "14:00 | Client Work", "col": 5, "gws": 3},
    {"id": "prospect", "da": 960, "a": 1020, "t": "16:00 | F.u e Check Prospect", "col": 2, "gws": 5},
    {"id": "workout-2", "da": 1020, "a": 1140, "t": "17:00 | Wing chun", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1140, "a": 1170, "t": "19:00 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "power-up", "da": 1170, "a": 1260, "t": "19:30 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "libero", "da": 1260, "a": 1290, "t": "21:00 | Libero"},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* venerdi' */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "outreach", "da": 480, "a": 690, "t": "8:00 | Outreach / Loom", "col": 2, "gws": 1},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "asset", "da": 690, "a": 750, "t": "11:30 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "client-work", "da": 840, "a": 960, "t": "14:00 | Client Work", "col": 5, "gws": 3},
    {"id": "power-up", "da": 960, "a": 1020, "t": "16:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "prospect", "da": 1020, "a": 1095, "t": "17:00 | F.u e Check Prospect", "col": 2, "gws": 5},
    {"id": "workout-2", "da": 1095, "a": 1230, "t": "18:15 | Wing Chun", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1230, "a": 1260, "t": "20:30 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "libero", "da": 1260, "a": 1290, "t": "21:00 | Libero"},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ],
  /* sabato */ [
    {"id": "sveglia", "da": 375, "a": 405, "t": "6:15 | Sveglia", "col": 1, "prot": true},
    {"id": "morning", "da": 405, "a": 450, "t": "6:45 | Morning routine", "col": 1, "prot": true},
    {"id": "daily", "da": 450, "a": 480, "t": "7:30 | Lezioni Daily + GM + check e-mail/mess", "gws": 0},
    {"id": "content", "da": 480, "a": 750, "t": "8:00 | Content", "col": 8, "gws": 6},
    {"id": "snack-mattina", "da": 600, "a": 600, "t": "10:00 | Merenda + Fireblood", "col": 3, "linea": true, "pasto": "Morning snack"},
    {"id": "workout-1", "da": 750, "a": 780, "t": "12:30 | Workout 1", "col": 4, "slot": 0, "prot": true},
    {"id": "pranzo", "da": 780, "a": 840, "t": "13:00 | Pranzo + Pausa", "col": 3, "pasto": "Lunch", "prot": true},
    {"id": "asset", "da": 840, "a": 900, "t": "14:00 | Asset & Offerta", "col": 6, "nota": "materiale per vendere ad high ticket\n\npreparazione asset \nx outreach:\n- micro-audit\n- pdf breve\n- breve screen o asset rapidi da preparare\nx sales:\n- demo landing page\n- mini presentazione", "gws": 2},
    {"id": "power-up", "da": 900, "a": 975, "t": "15:00 | Power up agenzia", "col": 6, "nota": "- Procedure e SOP\n- Costruzione sistema IA\n- Content\n...", "gws": 4},
    {"id": "client-work", "da": 975, "a": 1095, "t": "16:15 | Client Work", "col": 5, "gws": 3},
    {"id": "libero", "da": 1095, "a": 1140, "t": "18:15 | Libero"},
    {"id": "workout-2", "da": 1140, "a": 1200, "t": "19:00 | Workout 2", "col": 4, "slot": 1, "prot": true},
    {"id": "cena", "da": 1200, "a": 1230, "t": "20:00 | Cena", "col": 3, "pasto": "Dinner", "prot": true},
    {"id": "pulizia", "da": 1230, "a": 1260, "t": "20:30 | Pulizia", "col": 7},
    {"id": "pm", "da": 1260, "a": 1260, "t": "21:00 | PM", "linea": true},
    {"id": "libero-2", "da": 1260, "a": 1290, "t": "21:00 | Libero"},
    {"id": "serale", "da": 1290, "a": 1320, "t": "21:30 | Evening routine", "col": 1, "nota": "shoutdown\nLa storia di oggi", "prot": true}
  ]
];

/* i minuti dalla mezzanotte, scritti come negli orari della routine: 7:30 */
const oraDa = m => Math.floor(m / 60) + ':' + pad(m % 60);

/* Anche nel tempo libero si mettono le task. Un giorno ne ha fino a tre: il
   primo Libero e' la sessione 8, il secondo la 9, il terzo la 10. */
for (const g of SETTIMANA) {
  let n = 8;
  for (const t of g) if (/^libero/.test(t.id) && t.gws == null) t.gws = n++;
}

/* La routine di fabbrica di quel giorno della settimana. */
function fabbricaFor(k) {
  return SETTIMANA[new Date(k + 'T00:00:00').getDay()] || [];
}

/* Sopra la fabbrica, quello che si e' scritto a mano: l'orario, il nome della
   sessione e la nota. Cambiato un orario, le tappe si rimettono in ordine. */
function applicaRoutine(l, ov) {
  if (!Object.keys(ov).length) return l;
  /* le tappe aggiunte a mano: non stanno nella fabbrica, nascono da qui e
     prendono il loro posto in ordine d'orario */
  const nuove = Object.keys(ov)
    .filter(id => ov[id].nuova && Number.isInteger(ov[id].da) && !l.some(t => t.id === id))
    .map(id => ({ id, da: ov[id].da, t: ov[id].nome || 'Nuova sessione', nuova: true }));
  let spostata = nuove.length > 0;
  const out = l.concat(nuove).map(t => {
    const o = ov[t.id];
    if (!o) return t;
    const c = Object.assign({}, t);
    const i = t.t.indexOf('|');
    let ora = i >= 0 ? t.t.slice(0, i).trim() : '';
    let nome = i >= 0 ? t.t.slice(i + 1).trim() : t.t.trim();
    /* spostata: la fine scritta non vale piu', si arriva fino alla prossima */
    if (Number.isInteger(o.da)) { c.da = o.da; ora = oraDa(o.da); spostata = true; delete c.a; }
    /* la fine scritta a mano, se viene dopo l'inizio */
    if (Number.isInteger(o.a) && o.a > c.da) c.a = o.a;
    if (Number.isInteger(o.col)) c.col = o.col;
    /* una sessione aggiunta a mano si porta dietro anche il suo numero, per
       poterci mettere le task */
    if (t.nuova && Number.isInteger(o.gws)) c.gws = o.gws;
    if (o.nome) nome = o.nome;
    c.t = ora ? ora + ' | ' + nome : nome;
    /* la nota scritta a mano vince su quella di fabbrica; vuota, la toglie */
    if (typeof o.nota === 'string') { if (o.nota.trim()) c.nota = o.nota; else delete c.nota; }
    /* tolta: resta segnata qui, e la giornata la salta. Un false scritto da
       una data la rimette, anche se il giorno della settimana l'ha tolta. */
    if (o.via === true) c.via = true; else delete c.via;
    return c;
  });
  return spostata ? out.sort((a, b) => a.da - b.da) : out;
}

/* Con le tappe tolte l'editor le vede ancora, per poterle rimettere: la
   giornata no. */
/* La settimana. E' l'elenco delle sessioni com'e' nell'editor della routine,
   quello del calendario «Routine simone»: ogni sessione ha il giorno, dalle,
   alle, il nome, la categoria, la nota. Finche' non si tocca niente e' quella
   di fabbrica; dalla prima modifica sta scritta per intero in
   tstore.routine.week e viaggia nel file con Save.

   Di una sessione:
   - id: unico in tutta la settimana;
   - tid: l'id con cui si spunta nel suo giorno (pranzo, serale...): quello
     delle sessioni di fabbrica resta, cosi' le spunte e la chiusura valgono;
   - day: 0 domenica ... 6 sabato;  da, a: minuti dalla mezzanotte;
   - t: il nome;  cat: l'id della categoria;  nota;  linea: senza durata;
   - group: le copie collegate in piu' giorni hanno lo stesso;
   - g: il numero con cui le task la trovano; null vuol dire niente task. */
const CATS_BASE = [
  { id: 'c1', name: 'rouitine',    color: 1 },
  { id: 'c2', name: 'Outreach',    color: 2 },
  { id: 'c6', name: 'Agency Care', color: 6 },
  { id: 'c4', name: 'Workout',     color: 4 },
  { id: 'c3', name: 'cibo',        color: 3 },
  { id: 'c5', name: 'Client Work', color: 5 },
  { id: 'c7', name: 'Mestieri',    color: 7 },
  { id: 'c8', name: 'Content',     color: 8 }
];

/* Dalla fabbrica (piu' le modifiche scritte a mano com'erano prima, giorno per
   giorno) alla settimana intera. Le sessioni uguali in piu' giorni nascono
   collegate: cambiata una nell'editor, cambiano tutte. */
function settimanaIniziale(giorni) {
  const sess = [];
  for (let wd = 0; wd <= 6; wd++) {
    const l = applicaRoutine(SETTIMANA[wd] || [], (giorni || {})[wd] || {}).filter(t => !t.via);
    l.forEach((t, i) => sess.push({
      id: t.id + '~' + wd, tid: t.id, day: wd, da: t.da, a: fineTappa(l, i), t: nomeTappa(t),
      cat: t.col ? 'c' + t.col : '', nota: t.nota || '', linea: !!t.linea, group: '',
      g: t.gws != null ? t.gws : null
    }));
  }
  const per = {};
  for (const x of sess) {
    const k = [x.tid, x.t, x.da, x.a, x.cat, x.nota].join('|');
    (per[k] = per[k] || []).push(x);
  }
  for (const k of Object.keys(per)) {
    if (per[k].length > 1) for (const x of per[k]) x.group = 'g' + per[k][0].id;
  }
  return { cats: CATS_BASE.map(c => Object.assign({}, c)), sess: sess, settings: { startHour: 6, endHour: 23 } };
}

/* Una settimana arrivata da fuori (dal file, dall'editor) si prende con le
   pinze: solo campi noti, nella forma attesa. Non una settimana: null. */
/* I pasti della dieta a cui una sessione o una linea si puo' collegare, piu'
   «none»: scollegata. Senza una scelta, il nome decide (vedi tappeDaSettimana). */
const PASTO_SCELTE = ['Morning snack', 'Lunch', 'Afternoon snack', 'Dinner', 'none'];

function validWeek(w) {
  if (!w || typeof w !== 'object' || !Array.isArray(w.sess)) return null;
  const cats = (Array.isArray(w.cats) ? w.cats : [])
    .filter(c => c && typeof c.id === 'string' && c.id)
    .map(c => ({ id: c.id.slice(0, 40), name: String(c.name || '').slice(0, 30),
                 color: Number.isInteger(c.color) && c.color >= 1 && c.color <= 8 ? c.color : 1 }));
  const visti = new Set();
  const sess = [];
  for (const x of w.sess) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id || visti.has(x.id)) continue;
    if (!Number.isInteger(x.day) || x.day < 0 || x.day > 6) continue;
    if (!Number.isInteger(x.da) || x.da < 0 || x.da >= 1440) continue;
    /* la merenda delle 17 aggiunta per sbaglio da una versione di prima */
    if (x.tid === 'snack-pomeriggio' && x.linea && x.t === 'Snack' && x.da === 1020) continue;
    visti.add(x.id);
    const linea = !!x.linea;
    const a = linea ? x.da : Number.isInteger(x.a) && x.a > x.da ? Math.min(1440, x.a) : Math.min(1440, x.da + 15);
    const o = {
      id: x.id.slice(0, 60), day: x.day, da: x.da, a: a,
      t: String(x.t || '').trim().slice(0, 80) || 'Sessione',
      cat: cats.some(c => c.id === x.cat) ? x.cat : '',
      nota: String(x.nota || '').slice(0, 4000), linea: linea,
      group: String(x.group || '').slice(0, 60)
    };
    if (typeof x.tid === 'string' && x.tid) o.tid = x.tid.slice(0, 60);
    if (PASTO_SCELTE.indexOf(x.pasto) >= 0) o.pasto = x.pasto;   /* il pasto della dieta scelto a mano */
    o.g = linea || x.g === null ? null : Number.isInteger(x.g) && x.g >= 0 && x.g <= 23 ? x.g : undefined;
    /* un Libero rimasto senza numero (una settimana scritta dalla v36, che
       l'aveva perso) lo riprende: sul tempo libero le task si mettono */
    if (!linea && o.g === null && /^libero( |$)/i.test(o.t)) o.g = undefined;
    sess.push(o);
  }
  /* il numero per le task: uno per sessione nel suo giorno, senza doppioni.
     Una sessione nuova (o copiata su un giorno dove il suo numero c'e' gia')
     prende il primo libero. */
  for (let wd = 0; wd <= 6; wd++) {
    const l = sess.filter(x => x.day === wd && !x.linea);
    const usati = new Set();
    for (const x of l) {
      if (!Number.isInteger(x.g)) continue;
      if (usati.has(x.g)) x.g = undefined; else usati.add(x.g);
    }
    for (const x of l) {
      if (x.g !== undefined) continue;
      let n = 0;
      while (n <= 23 && usati.has(n)) n++;
      if (n <= 23) { x.g = n; usati.add(n); } else x.g = null;
    }
  }
  const st = (w.settings && typeof w.settings === 'object') ? w.settings : {};
  const sh = Number.isInteger(st.startHour) ? Math.max(0, Math.min(23, st.startHour)) : 6;
  const eh = Number.isInteger(st.endHour) ? Math.max(sh + 1, Math.min(24, st.endHour)) : 23;
  return { cats: cats, sess: sess, settings: { startHour: sh, endHour: eh } };
}

let settimanaFab = null;          /* la settimana di fabbrica, fatta una volta sola */
function settimana() {
  if (typeof tstore === 'object' && tstore && tstore.routine && tstore.routine.week) return tstore.routine.week;
  if (!settimanaFab) settimanaFab = validWeek(settimanaIniziale({}));
  return settimanaFab;
}

/* Per scriverci dentro: se e' ancora quella di fabbrica, se ne fa una copia
   che da qui in poi e' la settimana vera. */
function settimanaDaScrivere() {
  if (!tstore.routine.week) tstore.routine.week = JSON.parse(JSON.stringify(settimana()));
  settimanaCambiata();
  return tstore.routine.week;
}

/* Le sessioni di un giorno della settimana, nella forma che la giornata sa
   disegnare. Quello che una sessione fa oltre a esserci si capisce dal nome e
   dalla categoria, come li ha scritti Simone:
   - un pasto (pranzo, cena, merenda, snack) mostra la dieta;
   - un workout (categoria Workout, o wing chun nel nome) mostra la scheda del
     piano: il primo del giorno la prima, il secondo la seconda;
   - sveglia, routine, workout e pasti sono finestre protette;
   - sulle altre si mettono le task, se hanno il loro numero. */
/* Il pasto della dieta che il nome di una sessione o linea dice, se non c'e'
   una scelta fatta a mano nell'editor. «PM» non collega niente: la merenda del
   pomeriggio si collega scrivendo merenda o snack, o scegliendola nell'editor. */
function pastoDaNome(testo, da) {
  const t = String(testo || '');
  return /pranzo|lunch/i.test(t) ? 'Lunch'
       : /cena|dinner/i.test(t) ? 'Dinner'
       : /merenda|snack|spuntino/i.test(t) ? (da < 840 ? 'Morning snack' : 'Afternoon snack') : '';
}

function tappeDaSettimana(w, wd) {
  const l = w.sess.filter(x => x.day === wd)
    .sort((x, y) => x.da - y.da || (x.linea ? 0 : 1) - (y.linea ? 0 : 1));
  const visti = new Set(), pasti = new Set();
  /* i pasti scelti a mano hanno la precedenza su quelli letti dal nome */
  for (const x of l) if (x.pasto && x.pasto !== 'none' && PASTO_SCELTE.indexOf(x.pasto) >= 0) pasti.add(x.pasto);
  let nw = 0;
  return l.map(x => {
    const c = w.cats.find(v => v.id === x.cat) || null;
    const cn = c ? c.name : '';
    const t = { id: x.tid || x.id, sid: x.id, da: x.da, a: x.a, t: oraDa(x.da) + ' | ' + x.t, col: c ? c.color : 0 };
    if (visti.has(t.id)) t.id = x.id;          /* due con lo stesso id nello stesso giorno: la seconda usa il suo */
    visti.add(t.id);
    if (x.nota) t.nota = x.nota;
    if (x.linea) t.linea = true;
    if (x.cambiata) t.soloOggi = true;          /* un cambio di quella data sola */
    /* la PM e' l'ultimo pasto della giornata: li' si legge quello che nella
       dieta sta alla voce dello snack del pomeriggio */
    if (x.pasto && PASTO_SCELTE.indexOf(x.pasto) >= 0) {
      /* scelto a mano nel pannello della sessione: «none» la scollega */
      if (x.pasto !== 'none') t.pasto = x.pasto;
    } else {
      /* senza scelta decide il nome (vedi pastoDaNome) */
      const p = pastoDaNome(x.t, x.da);
      if (p && !pasti.has(p)) { t.pasto = p; pasti.add(p); }
    }
    const wk = !x.linea && (/workout|allen|sport/i.test(cn) || /workout|wing ?chun|allenamento/i.test(x.t));
    if (wk && nw < 2) t.slot = nw++;
    const rout = /ro?u?i?tine/i.test(cn) || /sveglia|routine/i.test(x.t);
    if (!x.linea && (t.pasto || t.slot != null || rout)) t.prot = true;
    if (!x.linea && !t.prot && Number.isInteger(x.g)) t.gws = x.g;
    return t;
  });
}

/* La routine di un giorno: si calcola una volta per giorno della settimana, e
   si rifa' quando la settimana cambia. */
let rtCache = { w: undefined, per: {}, date: {} };
function settimanaCambiata() { rtCache = { w: undefined, per: {}, date: {} }; }
function routineFor(k) {
  const w = settimana();
  if (rtCache.w !== w) rtCache = { w: w, per: {}, date: {} };
  const wd = new Date(k + 'T00:00:00').getDay();
  /* una data con i suoi cambi (overrides/): la sua routine, a parte */
  const c = typeof cambiDate === 'object' ? cambiDate[k] : null;
  if (c && c.sess && Object.keys(c.sess).length) {
    const hit = rtCache.date[k];
    if (hit && hit.agg === c.agg) return hit.l;
    const l = tappeDaSettimana(GWDate.applicaCambi(w, c, wd), wd);
    rtCache.date[k] = { agg: c.agg, l: l };
    return l;
  }
  return rtCache.per[wd] || (rtCache.per[wd] = tappeDaSettimana(w, wd));
}

/* Le sessioni tolte quel giorno solo: si disegnano tratteggiate */
function saltateDi(k) {
  const c = typeof cambiDate === 'object' ? cambiDate[k] : null;
  if (!c || !c.sess) return [];
  const wd = new Date(k + 'T00:00:00').getDay();
  return settimana().sess.filter(x => x.day === wd && !x.linea && c.sess[x.id] && c.sess[x.id].via);
}


/* La sessione che chiude la giornata: spuntare la Evening routine chiede il
   voto e il commento. Prima la chiusura stava su una sottotappa: i giorni
   chiusi allora vanno letti lo stesso. */
const CLOSE_ID  = 'serale';
const CLOSE_OLD = 'serale-voto';

/* Le sessioni di quel giorno su cui si possono mettere le task, col nome. */
function sessioniDi(k) {
  const l = routineFor(k || dayKey(today())).filter(t => t.gws != null)
    .sort((a, b) => a.da - b.da);
  /* due sessioni con lo stesso nome nello stesso giorno (Libero) si
     distinguono dall'ora */
  const doppio = n => l.filter(t => nomeTappa(t) === n).length > 1;
  return l.map(t => ({ g: t.gws, nome: nomeTappa(t) + (doppio(nomeTappa(t)) ? ' ' + oraDa(t.da) : '') }));
}
function nomeSessione(k, g) {
  const o = sessioniDi(k).find(v => v.g === g);
  return o ? o.nome : 'Sessione ' + (g + 1);
}

/* ---------------------------------------------------------------- date --- */

const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

function shift(d, n) {
  const c = new Date(d.getTime());
  c.setDate(c.getDate() + n);
  return c;
}

function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const fmtDate = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/* Quanti giorni mancano da oggi a una data: serve alle scritte "in N days". */
const fraQuanti = k =>
  Math.round((new Date(k + 'T00:00:00') - today()) / 86400000);

/* La finestra si calcola in locale, non si legge dal file: se il ponte si
   ferma, oggi resta comunque spuntabile. Va da ieri a fra sette giorni: ieri
   per chiudere la giornata appena passata, sette avanti per vedere e spuntare
   quello che arriva. */
function windowKeys() {
  const t = today();
  return [-1, 0, 1, 2, 3, 4, 5, 6, 7].map(n => dayKey(shift(t, n)));
}

/* Unica regola per le spunte e per il registro: dentro la finestra si scrive,
   fuori si guarda e basta. Cosi' schermo e registro non possono divergere. */
const isEditable = k => windowKeys().indexOf(k) >= 0;

/* ------------------------------------------------------- archiviazione --- */

function readStore(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const v = JSON.parse(raw);
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  } catch (e) {
    return {};                    /* JSON corrotto = stato vuoto, non app rotta */
  }
}

function writeStore(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    /* quota piena o modalita' privata: le spunte restano solo in memoria */
  }
}

let checks  = readStore(CHECKS_KEY);
let records = readStore(RECORDS_KEY);
let diario  = readStore(DIARIO_KEY);

const dayChecks = k => (checks[k] && typeof checks[k] === 'object') ? checks[k] : {};

/* Un giorno e' chiuso quando la tappa di chiusura e' spuntata e il voto c'e'.
   Togliendo la spunta il giorno si riapre, ma voto e commento restano scritti:
   tornano nel pop-up se la giornata si richiude. */
const isClosed = k => { const c = dayChecks(k); return !!((c[CLOSE_ID] || c[CLOSE_OLD]) && diario[k]); };

function setDiario(k, voto, commento) {
  if (!isEditable(k)) return;
  diario[k] = { voto: voto, commento: commento };
  writeStore(DIARIO_KEY, diario);
  segnaLog(k);
}

function setCheck(k, id, on) {
  if (!isEditable(k)) return;
  if (!checks[k] || typeof checks[k] !== 'object') checks[k] = {};
  if (on) checks[k][id] = 1;
  else delete checks[k][id];      /* esistono solo le spunte attive */
  if (Object.keys(checks[k]).length === 0) delete checks[k];
  writeStore(CHECKS_KEY, checks);
  segnaLog(k);
}

/* ------------------------------------------------------------ eventi ----- */

let cal = null;                   /* contenuto di calendar.json, oppure null */
let calAt  = 0;                   /* quando e' arrivata l'ultima lettura buona (ms) */
let calErr = false;               /* l'ultima lettura e' fallita: si tiene la copia buona */
let loaded = false;               /* true dopo il primo tentativo di lettura */

const isCovered = k => !!(cal && cal.days && Object.prototype.hasOwnProperty.call(cal.days, k));

const minutesOf = hhmm => (+hhmm.slice(0, 2)) * 60 + (+hhmm.slice(3, 5));

/* Gli orari nel JSON sono gia' in ora di Roma: si leggono dalla stringa, cosi'
   il risultato non dipende dal fuso orario del telefono. */
function prepEvent(ev, k) {
  const start = String(ev.start || '');
  const sTxt = start.slice(11, 16);
  const sMin = minutesOf(sTxt);

  let eMin = sMin, eTxt = sTxt;
  if (ev.end) {
    if (String(ev.end).slice(0, 10) === start.slice(0, 10)) {
      eTxt = String(ev.end).slice(11, 16);
      eMin = minutesOf(eTxt);
    } else {
      eMin = 1440;                /* finisce oltre la mezzanotte, o dura tutto il giorno */
      eTxt = '24:00';
    }
  }

  const span = Math.max(eMin, sMin + 1);
  const fin = finestre(k);
  const fascia = fin.findIndex(f => sMin >= f[0] && sMin < f[1]);
  /* le tappe che l'evento attraversa: una riunione dalle 18:30 alle 21 tocca il
     workout, la cena e la quinta sessione, e va vista in tutte e tre */
  const fasce = fin.reduce((a, f, i) => (sMin < f[1] && span > f[0] ? a.concat(i) : a), []);

  return {
    id:     String(ev.id || (start + '|' + ev.title)),
    title:  String(ev.title || '(senza titolo)'),
    desc:   String(ev.description || '').trim(),
    txt:    sTxt + '–' + eTxt,
    alarm:  protetteOf(k).some(w => sMin < w[1] && span > w[0]),
    fascia: fascia < 0 ? 0 : fascia,
    fasce:  fasce.length ? fasce : [fascia < 0 ? 0 : fascia]
  };
}

/* Le cinque fasce coprono le 24 ore: nessun evento puo' restare fuori. */
/* L'evento vivo dietro una riga 'ev:...', se il calendario copre ancora quel
   giorno. Null se il giorno non e' coperto o se l'evento non c'e' piu'. */
function eventoDi(x) {
  if (!x.evento || !isCovered(x.giorno)) return null;
  const raw = cal.days[x.giorno];
  if (!Array.isArray(raw)) return null;
  return raw.map(v => prepEvent(v, x.giorno)).find(v => v.id === x.evento) || null;
}

/* Le chiavi con cui un evento si spunta nella giornata: una per ogni tappa che
   attraversa. Con una tappa sola e' l'id dell'evento, com'e' sempre stato. */
function chiaviEvento(x) {
  const e = eventoDi(x);
  if (!e || e.fasce.length < 2) return [x.evento];
  return e.fasce.map(f => x.evento + '@' + f);
}

/* Il titolo salvato e' una copia presa quando si e' dato il cliente. Finche' il
   calendario copre quel giorno si rilegge da li': un evento rinominato su
   Google cambia nome anche nel menu'. */
function titoloEvento(x) {
  const e = x.evento ? eventoDi(x) : null;
  return e && e.title ? e.title : x.nome;
}

function groupEvents(k) {
  const out = routineFor(k).map(() => []);
  if (!isCovered(k)) return out;
  const list = Array.isArray(cal.days[k]) ? cal.days[k] : [];
  for (const raw of list) {
    const e = prepEvent(raw, k);
    const n = e.fasce.length;
    /* un pezzo per tappa. Con una tappa sola la chiave resta l'id dell'evento,
       com'e' sempre stata: le spunte gia' scritte continuano a valere. */
    e.fasce.forEach((f, j) => {
      out[f].push(Object.assign({}, e, {
        evId:   e.id,
        id:     n > 1 ? e.id + '@' + f : e.id,
        pezzi:  n,
        ultimo: j === n - 1
      }));
    });
  }
  return out;
}

/* Le task si schedulano ancora per sessione, non per ora: qui il numero della
   sessione diventa la posizione della sua tappa nell'elenco del giorno. */
function postoDellaSessione(k) {
  const posto = {};
  routineFor(k).forEach((t, i) => { if (t.gws != null) posto[t.gws] = i; });
  return posto;
}

/* Il contrario: dalla posizione nell'elenco al numero della sessione. */
function sessioneDelPosto(k) {
  const s = {};
  routineFor(k).forEach((t, i) => { if (t.gws != null) s[i] = t.gws; });
  return s;
}

/* Le sessioni di una task, sempre come elenco: nel file puo' esserci un numero
   solo, com'era prima, o l'elenco di adesso. */
const gwsDi = v => v == null ? [] : Array.isArray(v) ? v : [v];

/* Una task puo' stare su piu' sessioni, e in ognuna ha la sua spunta: la
   chiave se la porta dentro. Da qui passa ogni spunta di task, cosi' la
   giornata e il menu' non possono guardare due caselle diverse. */
const chiaveTask = (x, g) => x.id + '@' + g;

/* Fatta vuol dire fatta in tutte le sessioni su cui sta. */
const taskFatta = (x, c) => {
  const l = gwsDi(x.gws);
  return l.length > 0 && l.every(g => c[chiaveTask(x, g)]);
};

/* Una task rimasta indietro: il suo giorno e' passato e non l'ha mai spuntata.
   Resta attaccata al suo giorno — li' si spunta ancora, finche' il giorno e'
   dentro la finestra — e insieme torna nel serbatoio, cosi' la si puo' rimettere
   su oggi. Spuntata, non e' piu' indietro: sparisce dal serbatoio da sola.
   Non e' un dato scritto da nessuna parte: si ricalcola ogni volta, cosi' non
   puo' restare indietro rispetto alle spunte. */
const restaIndietro = x =>
  !x.evento && !!x.giorno && x.giorno < dayKey(today()) && !taskFatta(x, dayChecks(x.giorno));

/* Una task del serbatoio spuntata dal menu' e' fatta: non entra nella
   giornata, resta nel menu' spuntata per un'ora — il tempo di ripensarci — e
   poi va in archivio sul giorno in cui e' stata spuntata. */
const FATTA_MS = 60 * 60 * 1000;
const fattaMenu = x => !x.giorno && !x.evento && !!x.fatta && !isNaN(Date.parse(x.fatta));
const fattaDaPoco = x => fattaMenu(x) && Date.now() - Date.parse(x.fatta) < FATTA_MS;

function dayTasks(k) {
  const out = routineFor(k).map(() => []);
  const posto = postoDellaSessione(k);
  for (const x of tstore.tasks) {
    if (x.giorno !== k) continue;
    for (const g of gwsDi(x.gws)) if (posto[g] != null) out[posto[g]].push(x);
  }
  for (const l of out) l.sort(byRank);
  return out;
}

/* Le figlie di una sessione: gli eventi nell'ordine del calendario, poi le
   task. Una task e' un evento senza orario e senza sirena: ha un id, si spunta,
   conta uno. Tutto il conteggio passa di qui, cosi' non puo' divergere. */
function childrenOf(k) {
  const g = groupEvents(k), t = dayTasks(k);
  const m = mancate[k] || [];
  /* le task lasciate indietro restano figlie del giorno, non fatte, con un id
     che nessuno spuntera' mai: cosi' il conteggio di ieri non cambia */
  const sess = sessioneDelPosto(k);
  return g.map((evs, i) => evs
    .concat(t[i].map(x => ({ id: chiaveTask(x, sess[i]), task: x })))
    /* una mancata che e' di nuovo nel blocco (rimessa a mano, o nominata in un
       rapporto dopo) non si mostra: sarebbe la stessa task detta due volte */
    .concat(m.filter(x => gwsDi(x.gws).indexOf(sess[i]) >= 0 && !t[i].some(y => y.id === x.id))
             .map((x, n) => ({ id: 'mancata:' + k + ':' + i + ':' + n, mancata: x }))));
}

/* ---------------------------------------------------------- conteggio --- */

/* Conta la sessione, e basta: una spunta per sessione. Le task e gli eventi
   dentro si guardano, non si spuntano li'; le linee non contano. */
function tappaState(t, c) {
  if (t.linea) return { total: 0, done: 0 };
  return { total: 1, done: c[t.id] ? 1 : 0 };
}

function tally(k) {
  const c = dayChecks(k);
  const g = childrenOf(k);
  let total = 0, done = 0;
  routineFor(k).forEach((t, i) => {
    const st = tappaState(t, c, g[i]);
    total += st.total;
    done  += st.done;
  });
  return { total, done };
}

/* Il record si riscrive per i giorni della finestra, gli stessi in cui si
   puo' spuntare. Fuori resta congelato. Se calendar.json non copre un giorno della
   finestra i suoi eventi valgono zero: meglio un totale parziale che un buco nella
   serie quando il ponte si ferma. */
function refreshRecords() {
  if (!loaded) return;            /* prima della lettura non conosco ancora gli eventi */
  for (const k of windowKeys()) {
    const r = tally(k);
    const nuovo = {
      fatte:       r.done,
      totale:      r.total,
      percentuale: r.total ? Math.round(r.done / r.total * 100) : 0,
      completo:    r.total > 0 && r.done === r.total
    };
    const prima = JSON.stringify(records[k] || null);
    records[k] = nuovo;
    /* nel registro solo un giorno che ha qualcosa, e solo se e' cambiato */
    if (prima !== JSON.stringify(nuovo) && (r.done > 0 || prima !== 'null')) segnaLog(k);
  }
  writeStore(RECORDS_KEY, records);
}

/* ------------------------------------------------------------ storico --- */

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
              'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

const monthKey  = k => k.slice(0, 7);
const monthName = m => MESI[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);

const fmtLong = new Intl.DateTimeFormat('it-IT',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/* Un giorno entra nello storico se ha lasciato una traccia: almeno una spunta,
   oppure una chiusura. I giorni vuoti non si scrivono. */
const hasTrace = k => !!((records[k] && records[k].fatte > 0) || diario[k]
                         || (archivio[k] && archivio[k].length)
                         || (mancate[k] && mancate[k].length));

function storicoDays(m, suo) {
  const set = {};
  const mio = suo || (k => monthKey(k) === m);
  for (const k of Object.keys(records))  if (mio(k) && hasTrace(k)) set[k] = 1;
  for (const k of Object.keys(diario))   if (mio(k)) set[k] = 1;
  for (const k of Object.keys(archivio)) if (mio(k)) set[k] = 1;
  for (const k of Object.keys(mancate))  if (mio(k)) set[k] = 1;
  return Object.keys(set).sort();
}

function storicoMonths() {
  const set = {};
  for (const k of Object.keys(records))  if (hasTrace(k)) set[monthKey(k)] = 1;
  for (const k of Object.keys(diario))   set[monthKey(k)] = 1;
  for (const k of Object.keys(archivio)) set[monthKey(k)] = 1;
  for (const k of Object.keys(mancate))  set[monthKey(k)] = 1;
  return Object.keys(set).sort().reverse();   /* il mese in corso per primo */
}

/* Le task fatte in un giorno: quelle gia' in archivio piu' quelle ancora nel
   file, se il giorno e' in finestra e la spunta c'e'. */
function doneTasks(k) {
  const c = dayChecks(k);
  const vive = tstore.tasks.filter(x => x.giorno === k ? taskFatta(x, c)
                                        : fattaMenu(x) && dayKey(new Date(x.fatta)) === k)
                           .map(x => ({ nome: x.nome, rank: x.rank, gws: x.gws }));
  return (archivio[k] || []).concat(vive).sort(byRank);
}

/* L'ora della sveglia come si legge: «6:40», senza lo zero davanti. */
const oraSveglia = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? +m[1] + ':' + m[2] : ''; };

/* I workout segnati fatti quel giorno («Segna fatto» sul blocco), col nome
   della scheda di quel giorno, senza « ●». [{ id, nome }] */
function workoutFatti(k) {
  const c = dayChecks(k);
  if (!Object.keys(c).length) return [];
  return routineFor(k).filter(t => t.slot != null && c[t.id])
    .map(t => ({ id: t.id, nome: (mostra.w && workoutDi(k, t.slot)) || nomeTappa(t) }));
}

/* I rapporti di un giorno come si leggono nello Storico e in «Scarica .md»:
   in ordine d'ora, quelli della stessa sessione (gli stessi blocchi) insieme,
   con i punti in fila. Si uniscono per blocchi, non per nome: due sessioni
   diverse con lo stesso nome, o due sessioni tolte dalla routine (tutte e due
   «Rapporto»), restano due gruppi. In fondo i workout segnati fatti senza un
   rapporto: il nome della scheda e, sulla stessa riga, «fatto» (Simone: «se
   mi sono allenato e cosa ho fatto»).
   [{ chi, nome, punti, scheda, fatto }] */
function rapportiDelGiorno(k) {
  const gruppi = [];
  const rps = (rapporti[k] || []).slice().sort((x, y) => String(x.ora || '').localeCompare(String(y.ora || '')));
  for (const rp of rps) {
    const nome = nomeRapporto(rp, k);
    const chi = (rp.tappe || []).join('+') || nome;
    let g = gruppi.find(x => x.chi === chi);
    if (!g) { g = { chi: chi, nome: nome, punti: [], scheda: null }; gruppi.push(g); }
    for (const p of GWRegistro.puntiDi(rp)) g.punti.push(p);
    if (rp.workout && Array.isArray(rp.workout.esercizi)) g.scheda = rp.workout.esercizi;
  }
  for (const w of workoutFatti(k)) {
    if (rps.some(rp => (rp.tappe || []).indexOf(w.id) >= 0) || gruppi.some(g => g.nome === w.nome)) continue;
    gruppi.push({ nome: w.nome, punti: [], scheda: null, fatto: true });
  }
  return gruppi;
}

/* Un mese, un file. I giorni uno sotto l'altro invece che in tabella: cosi' si
   legge ordinato sul telefono anche senza niente che interpreti il Markdown.
   Dentro: la sveglia, il voto e il commento, i rapporti a punti (del workout
   anche la scheda), le task fatte e quelle lasciate indietro. suo(k), se
   c'e', dice quali giorni entrano (lo Storico: le settimane intere della
   pagina); senza, i giorni del mese. */
function monthMarkdown(m, suo) {
  const set = {};
  const mio = suo || (k => monthKey(k) === m);
  for (const k of storicoDays(m, mio)) set[k] = 1;
  for (const k of Object.keys(rapporti)) if (mio(k) && rapporti[k].length) set[k] = 1;
  for (const k of Object.keys(sveglie))  if (mio(k) && oraSveglia(sveglie[k])) set[k] = 1;
  const days   = Object.keys(set).sort();

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const out = ['# Storico G Work — ' + monthName(m)];

  for (const k of days) {
    const d = isClosed(k) ? diario[k] : null;
    const sv = oraSveglia(sveglie[k]);

    out.push('', '---', '');
    out.push('## ' + cap(fmtLong.format(new Date(k + 'T00:00:00'))));
    const riga = [sv ? 'Sveglia ' + sv : '', d ? 'Voto ' + d.voto.toFixed(1).replace('.', ',') : ''].filter(Boolean).join(' · ');
    if (riga) out.push('', riga);

    const c = d && String(d.commento || '').trim();
    if (c) out.push('', c);

    for (const g of rapportiDelGiorno(k)) {
      out.push('', '### ' + g.nome + (g.fatto ? ' · fatto' : ''));
      for (const p of g.punti) out.push('- ' + p);
      const es = (g.scheda || []).filter(e => e && e.nome);
      if (es.length) out.push('', 'Scheda: ' + es.map(e => e.nome + (e.q ? ' ' + e.q : '')).join(' · '));
    }

    const fatte = doneTasks(k);
    if (fatte.length) {
      out.push('', 'Task fatte: ' + fatte.map(x => '[' + x.rank + '] ' + x.nome).join(' · '));
    }
    const lasciate = (mancate[k] || []).slice().sort(byRank);
    if (lasciate.length) {
      out.push('', 'Task lasciate indietro: ' + lasciate.map(x => '[' + x.rank + '] ' + x.nome).join(' · '));
    }
  }

  return out.join('\n') + '\n';
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------- pagina --- */

const $ = id => document.getElementById(id);
/* Le viste della barra in basso che prendono il posto della giornata */
const VISTE_B = ['vistastorico', 'vistaidee', 'vistastorie'];
const inVistaB = () => VISTE_B.some(c => document.body.classList.contains(c));

let view = today();
let viewKey = dayKey(view);
let rows = [];                    /* [{ t, el, evs }] per gli aggiornamenti mirati */
const rtAscolta = new Set();      /* le viste Settimana aperte: si ridisegnano con l'app */

function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

function checkRow(id, label, cls, on, choiceOf) {
  const l = el('label', 'row' + (cls ? ' ' + cls : '') + (on ? ' on' : ''));
  const i = el('input');
  i.type = 'checkbox';
  i.checked = on;
  i.dataset.key = id;
  if (choiceOf) i.dataset.choice = choiceOf;
  l.appendChild(i);
  l.appendChild(el('span', 'ttl', label));
  return l;
}

function eventNode(e, on) {
  const li = el('li', 'ev' + (e.alarm ? ' alarm' : ''));
  const bar = el('div', 'evrow');

  /* niente casella: si spunta la sessione, non quello che c'e' dentro */
  const l = el('div', 'row' + (on ? ' on' : ''));
  l.appendChild(el('span', 'time', e.txt));
  /* se all'evento e' stato dato un cliente, il nome sta davanti al titolo,
     come nelle task dentro la sessione */
  const rec = findTask('ev:' + (e.evId || e.id));
  const cli = rec ? clienteCorto(rec.cliente) : '';
  if (cli) {
    l.appendChild(el('span', 'tcli', cli));
    l.appendChild(el('span', 'tsep', '|'));
  }
  l.appendChild(el('span', 'ttl', e.title));
  bar.appendChild(l);

  if (e.desc) {
    const b = el('button', 'toggle', '▼');
    b.type = 'button';
    b.dataset.role = 'desc';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', 'Mostra la descrizione');
    bar.appendChild(b);
  }

  /* i tre puntini: all'evento si puo' dare un cliente, e basta */
  if (isEditable(viewKey)) {
    const m = el('button', 'more', '⋯');
    m.type = 'button';
    m.dataset.evento = e.evId || e.id;
    m.setAttribute('aria-label', 'Dai un cliente');
    bar.appendChild(m);
  }

  li.appendChild(bar);

  if (e.desc) {
    const p = el('p', 'desc', e.desc);   /* textContent: il testo di Google non e' HTML */
    p.hidden = true;
    li.appendChild(p);
  }
  return li;
}

/* Una task dentro la sessione: come un evento, con la lettera del rank al
   posto dell'orario e i tre puntini che aprono l'editor. Tutta la riga spunta. */
function taskNode(x, on, key) {
  const li = el('li', 'ev task');
  const bar = el('div', 'evrow');

  /* niente casella: una task si chiude dai tre puntini, o dal menu' */
  const l = el('div', 'row' + (on ? ' on' : ''));
  /* niente rank qui: A, B e C dicono quanto una cosa puo' aspettare, e una
     task messa su un giorno non aspetta piu'. Servono nel menu', dove si
     decide cosa fare prima. */
  /* dentro la sessione il cliente sta davanti al titolo: qui non c'e' il
     gruppo del menu' a dire di chi e' la task */
  const cli = clienteCorto(x.cliente);
  if (cli) {
    /* la barra sta fuori dal nome: cosi' quando il nome e' lungo e viene
       tagliato, la barra resta comunque visibile e si capisce dove finisce
       il cliente e dove comincia il titolo */
    l.appendChild(el('span', 'tcli', cli));
    l.appendChild(el('span', 'tsep', '|'));
  }
  l.appendChild(el('span', 'ttl', x.nome));
  bar.appendChild(l);

  if (x.desc) {
    const b = el('button', 'toggle', '▼');
    b.type = 'button';
    b.dataset.role = 'desc';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', 'Mostra la descrizione');
    bar.appendChild(b);
  }

  const m = el('button', 'more', '⋯');
  m.type = 'button';
  m.dataset.task = x.id;
  /* la sessione da cui si sta guardando la task: serve a toglierla di qui
     senza toccare le altre sessioni su cui sta */
  m.dataset.gws = String(key).split('@').pop();
  m.setAttribute('aria-label', 'Opzioni della task');
  bar.appendChild(m);

  li.appendChild(bar);

  if (x.desc) {
    /* aperta, la descrizione porta sopra il titolo intero: nella riga sta
       stretto e viene tagliato, qui c'e' posto */
    const p = el('p', 'desc');
    p.appendChild(el('span', 'desctit', x.nome));
    p.appendChild(document.createTextNode(x.desc));
    p.hidden = true;
    li.appendChild(p);
  }
  return li;
}

/* Una task lasciata indietro: a mezzanotte e' tornata nella Raccolta, ma il
   giorno la ricorda com'era, non fatta. Si guarda e basta: la linea e'
   tratteggiata, niente spunta. Uguale nel blocco e nella sessione; nel blocco
   di ieri, se si puo' ancora, «→» la porta a oggi (indice: il suo posto fra
   le mancate del giorno). */
function rigaMancata(x, indice) {
  const li = el('li', 'tr mancata');
  li.appendChild(el('span', 'tnome', x.nome));
  if (indice != null) {
    const f = el('button', 'tfr', '→');
    f.type = 'button';
    f.dataset.az = 'oggi';
    f.dataset.mancata = indice;
    f.setAttribute('aria-label', 'Porta a oggi');
    li.appendChild(f);
  } else li.appendChild(el('span', 'tcli', 'nella Raccolta'));
  return li;
}

let renderedDay = null;           /* il giorno "oggi" dell'ultimo disegno */

/* La giornata e' un calendario: ogni sessione e' un blocco alto quanto dura.
   Con 72 pixel per ora, mezz'ora (36 px) tiene il titolo e una riga; quello
   che non ci sta non si mostra, e si legge aprendo la sessione con un tocco. */
const ORA_PX = 72;
let grigliaDa = 360;              /* da che ora parte la griglia disegnata (minuti) */
const yDi = m => (m - grigliaDa) / 60 * ORA_PX;

/* --- la giornata (piano 5.4) ---------------------------------------------
   Un blocco e' alto quanto dura (72 px l'ora). La riga del titolo e' alta 22
   px (TESTA_PX); sotto, righe da 22 px con 2 di stacco, cioe' un passo di 24
   (RIGA_PX): eventi, task da fare (A, B, C), task fatte, «+», il pasto o il
   workout, la nota. Quello che non ci sta diventa «+N altre», e un tocco apre
   la sessione. Le due misure sono le stesse di styles.css (.blk .row, .tr).
   La nota ha righe da 16 px (NOTA_PX, .bnota): se ne mostrano solo di intere. */
const TESTA_PX = 22, RIGA_PX = 24, NOTA_PX = 16;

/* le task di un blocco: da fare per rank e, a parita', la messa prima; poi le fatte */
const perRankCreata = (a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)
  || String(a.creata || '').localeCompare(String(b.creata || ''))
  || a.nome.localeCompare(b.nome);
function taskDelBlocco(evs, c) {
  const t = evs.filter(e => e.task);
  const ordina = l => l.sort((x, y) => perRankCreata(x.task, y.task));
  const da = ordina(t.filter(e => !c[e.id]));
  const fatte = ordina(t.filter(e => c[e.id]));
  return { da: da, fatte: fatte, n: t.length };
}

const minutiAdesso = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const ieriKey = () => dayKey(shift(today(), -1));

/* Una task non fatta in un blocco di oggi gia' finito: «→» apre → Ora / → Domani. */
function frecciaDi(k, fine, fatta) {
  if (fatta || k !== dayKey(today())) return '';
  return fine <= minutiAdesso() ? 'ora' : '';
}

/* Quello che si legge sotto il nome: il pasto della dieta, quel giorno. */
function infoDi(t, k) {
  if (!t.pasto || !mostra.d) return '';
  const p = PASTI.find(v => v.pasto === t.pasto);
  if (!p) return '';
  return GWDate.pastoDel(cambiDate[k || viewKey], p.id, tstore.dieta[p.id] || '').testo;
}
/* il pasto di quel giorno e' cambiato solo quel giorno? */
function pastoSoloOggi(t, k) {
  const p = t.pasto && PASTI.find(v => v.pasto === t.pasto);
  return !!p && GWDate.pastoDel(cambiDate[k || viewKey], p.id, '').soloOggi;
}

/* Il nome che si legge sulla sessione. Su un workout e' il nome della scheda
   che il piano mette li' quel giorno («Fascia 1», «Wing chun»): cosi' la
   giornata e il piano dicono la stessa cosa. Se quel giorno il piano non ha
   niente, o il piano e' spento, resta il nome della sessione. */
function schedaDi(t, k) {
  if (t.slot == null || !mostra.w) return '';
  const n = workoutDi(k || viewKey, t.slot) || '';
  const c = cambiDate[k || viewKey];
  const w = c && c.workout && c.workout[t.slot];
  return n && w && Array.isArray(w.cambi) && w.cambi.length ? n + ' ●' : n;
}
const nomeVisto = (t, k) => schedaDi(t, k) || nomeTappa(t);
const notaDi = t => [infoDi(t), t.nota || ''].filter(Boolean).join('\n');

/* Il blocco del workout ha una scheda quel giorno (un nome nel piano)? Un
   «Workout 1» o un «Wing Chun» senza scheda non ce l'ha: il rapporto di quel
   blocco e' a punti, come in una sessione senza task. */
function haScheda(k, slot) {
  return slot != null && !!workoutDi(k, slot);
}

/* quanti esercizi ha la scheda di quel workout */
function eserciziDi(nome) {
  const sc = nome && tstore.wk && tstore.wk.schede ? tstore.wk.schede[nome] : null;
  return sc && Array.isArray(sc.es) ? sc.es.filter(r => r && r[0]).length : 0;
}

/* i rapporti di quel giorno su quella sessione */
const rapportiDi = (k, id) => (rapporti[k] || []).filter(r => (r.tappe || []).indexOf(id) >= 0);

/* Una riga dentro il blocco: un evento del calendario (blu, rosso se cade in
   finestra protetta). Si guarda e basta. */
function chipNode(e) {
  const li = el('li', 'cx cev' + (e.alarm ? ' alarm' : ''));
  li.appendChild(el('span', 'ctime', e.txt.slice(0, 5)));
  const rec = findTask('ev:' + (e.evId || e.id));
  const cli = clienteCorto(rec ? rec.cliente : null);
  if (cli) li.appendChild(el('span', 'ccli', cli));
  li.appendChild(el('span', 'cttl', e.title));
  return li;
}

/* Una task nel blocco: una striscia con la linea verticale (--accent, come
   nella v55); nome, cliente in grigio, numero, «→». La spunta (.tpal) non si
   vede: e' la zona a sinistra della riga. Se il fatto e' diverso dal previsto
   il numero e' «40/20», col fatto in evidenza. */
function rigaTask(e, k, g, fatta, freccia, ro) {
  const x = e.task;
  const li = el('li', 'tr' + (fatta ? ' fatta' : ''));
  li.dataset.task = x.id;
  li.dataset.gws = g;
  const p = el('button', 'tpal');
  p.type = 'button';
  p.dataset.az = 'spunta';
  p.disabled = ro;
  p.setAttribute('aria-pressed', fatta ? 'true' : 'false');
  p.setAttribute('aria-label', (fatta ? 'Riapri: ' : 'Fatta: ') + x.nome);
  li.appendChild(p);
  const n = el('span', 'tnome', x.nome);
  n.dataset.az = 'apri';
  li.appendChild(n);
  const cli = clienteCorto(x.cliente);
  if (cli) li.appendChild(el('span', 'tcli', cli));
  if (x.qFatto && x.q && x.qFatto !== x.q) {
    const tq = el('span', 'tq tqfatto');
    tq.appendChild(el('b', null, String(x.qFatto)));
    tq.appendChild(document.createTextNode('/' + x.q));
    tq.title = 'fatti ' + x.qFatto + ', previsti ' + x.q;
    li.appendChild(tq);
  } else if (x.q || x.qFatto) li.appendChild(el('span', 'tq', String(x.q || x.qFatto)));
  if (freccia) {
    const f = el('button', 'tfr', '→');
    f.type = 'button';
    f.dataset.az = freccia;
    f.setAttribute('aria-label', freccia === 'oggi' ? 'Porta a oggi' : 'Sposta avanti');
    li.appendChild(f);
  }
  return li;
}

/* La riga «+ aggiungi…»: un tocco e diventa un campo, nello stesso punto. */
function rigaAggiungi(g) {
  const li = el('li', 'tr tadd');
  const b = el('button', 'taddb', '+');
  b.setAttribute('aria-label', 'Aggiungi una task');
  b.type = 'button';
  b.dataset.az = 'aggiungi';
  b.dataset.gws = g;
  li.appendChild(b);
  return li;
}

/* Il campo che scrive una task in un blocco: Invio la crea (B, il numero letto
   dal testo) e resta aperto per la prossima; Esc o uscire vuoto lo chiude. */
function campoTask(casa, k, g, dopo) {
  const inp = el('input', 'tcampo');
  inp.type = 'text';
  inp.maxLength = 120;
  inp.placeholder = 'scrivi una task e premi Invio';
  inp.setAttribute('enterkeyhint', 'done');
  inp.setAttribute('aria-label', 'Nuova task in ' + nomeSessione(k, g));
  casa.appendChild(inp);
  /* il campo puo' sparire con un ridisegno: allora non c'e' niente da togliere */
  const chiudi = () => { try { inp.remove(); } catch (e) { /* gia' tolto */ } if (dopo) dopo(); };
  inp.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { ev.preventDefault(); chiudi(); return; }
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const x = nuovaTask(inp.value, k, g);
    if (!x) return;
    inp.value = '';
    campoAperto = { k: k, g: g, casa: casa.closest('[data-tappa]') ? 'blk' : 'ses' };
    render(); paintDrawer();
  });
  inp.addEventListener('blur', () => { if (!inp.value.trim() && !campoAperto) chiudi(); });
  inp.addEventListener('focus', () => { campoAperto = null; centraCampo(inp); });
  return inp;
}
let campoAperto = null;          /* il campo «+ aggiungi» da riaprire dopo il disegno */

/* Se la tastiera copre il campo, il campo scorre al centro. */
function centraCampo(inp) {
  setTimeout(() => { if (document.activeElement === inp) inp.scrollIntoView({ block: 'center' }); }, 300);
}

/* Una task nuova dal testo: nome e numero letti dalla stessa regola (5.4). */
function nuovaTask(testo, k, g, intero) {
  /* intero: il titolo resta com'e' (un'idea che diventa task), senza leggere il numero */
  const q = intero ? { nome: String(testo || '').trim(), q: null } : GWQuantita.leggi(testo);
  if (!q.nome) return null;
  const x = { id: newId(), creata: new Date().toISOString(), nome: q.nome, desc: '', rank: 'B',
              cliente: null, giorno: k || null, gws: k != null && g != null ? [g] : null };
  if (q.q) x.q = q.q;
  tstore.tasks.push(x);
  if (x.giorno) riapriSessione(x);
  touch();
  return x;
}

/* --- portare avanti le task (→ Ora, → Domani, → Oggi) --- */

/* Il blocco con le task in cui sei adesso, o il prossimo di oggi; null se oggi
   non ce ne sono piu'. */
function bloccoAdesso() {
  const k = dayKey(today()), m = minutiAdesso();
  const r = routineFor(k);
  const l = r.map((t, i) => ({ t: t, fine: fineTappa(r, i) })).filter(o => o.t.gws != null);
  const o = l.find(v => m >= v.t.da && m < v.fine) || l.find(v => v.t.da >= m);
  return o ? { k: k, g: o.t.gws, nome: nomeTappa(o.t) } : null;
}
/* Domani: il blocco con lo stesso nome, o il primo con le task. */
function bloccoDomani(nome) {
  const k = dayKey(shift(today(), 1));
  const l = routineFor(k).filter(t => t.gws != null);
  const t = l.find(v => nomeTappa(v) === nome) || l[0];
  return t ? { k: k, g: t.gws, nome: nomeTappa(t) } : null;
}
/* Mette la task in quel blocco. Ritorna come tornare indietro. */
function mettiIn(x, dove) {
  const prima = { giorno: x.giorno, gws: x.gws ? gwsDi(x.gws).slice() : null, fatta: x.fatta };
  if (x.giorno && x.giorno !== dove.k) togliSpunte(x);
  x.giorno = dove.k;
  x.gws = [dove.g];
  delete x.fatta;
  riapriSessione(x);
  return () => {
    const y = findTask(x.id);
    if (!y) return;
    if (y.giorno) togliSpunte(y);
    y.giorno = prima.giorno; y.gws = prima.gws;
    if (prima.fatta) y.fatta = prima.fatta; else delete y.fatta;
  };
}
function portaAvanti(id, verso, bottone) {
  const x = findTask(id);
  if (!x) return;
  const ses = (routineFor(x.giorno || viewKey).find(t => gwsDi(x.gws).indexOf(t.gws) >= 0));
  const nome = ses ? nomeTappa(ses) : '';
  const vai = dove => {
    if (!dove) return;
    const torna = mettiIn(x, dove);
    touch(); render(); paintDrawer();
    mostraUndo('Spostata in ' + dove.nome + (dove.k !== dayKey(today()) ? ' (domani)' : ''), () => {
      torna(); touch(); render(); paintDrawer();
    });
  };
  if (verso === 'domani') { vai(bloccoDomani(nome)); return; }
  vai(bloccoAdesso() || bloccoDomani(nome));
}

/* Le task di ieri non fatte: a mezzanotte tornano nella Raccolta, e ieri le
   ricorda (mancate). Quelle ancora senza giorno si possono portare a oggi. */
function rimasteIeri() {
  const k = ieriKey();
  const out = [];
  const viste = new Set();
  for (const m of mancate[k] || []) {
    const x = m.id ? findTask(m.id)
                   : tstore.tasks.find(t => !t.giorno && !t.evento && t.nome === m.nome && !viste.has(t.id));
    if (x && !x.giorno && !x.evento && !viste.has(x.id) && !fattaMenu(x)) { out.push({ m: m, x: x }); viste.add(x.id); }
  }
  return out;
}
function portaAOggi(lista) {
  const dove = bloccoAdesso() || bloccoDomani('');
  if (!dove || !lista.length) return;
  const torni = lista.map(x => mettiIn(x, dove));
  touch(); render(); paintDrawer();
  const n = lista.length;
  mostraUndo((n === 1 ? 'Spostata in ' : n + ' spostate in ') + dove.nome
             + (dove.k !== dayKey(today()) ? ' (domani: oggi non ci sono piu\' blocchi)' : ''), () => {
    torni.forEach(f => f()); touch(); render(); paintDrawer();
  });
}
const RIMASTE_KEY = 'gwork-rimaste-chiuso-v1';

/* La riga in cima alla giornata di oggi: «3 rimaste ieri · → Oggi tutte · Vedi · ×» */
function rigaRimaste() {
  const box = $('rimaste');
  if (!box) return;
  const t0 = dayKey(today());
  let chiusa = '';
  try { chiusa = localStorage.getItem(RIMASTE_KEY) || ''; } catch (e) { /* niente */ }
  const l = viewKey === t0 && chiusa !== t0 && vista === 'day' ? rimasteIeri() : [];
  box.hidden = !l.length;
  if (!l.length) return;
  box.textContent = '';
  box.appendChild(el('span', 'rimt', l.length + (l.length === 1 ? ' rimasta ieri' : ' rimaste ieri')));
  const tutte = el('button', 'rimb', '→ Oggi tutte');
  tutte.type = 'button';
  tutte.addEventListener('click', () => portaAOggi(rimasteIeri().map(o => o.x)));
  const vedi = el('button', 'rimb', 'Vedi');
  vedi.type = 'button';
  vedi.addEventListener('click', () => goTo(shift(today(), -1)));
  const x = el('button', 'rimx', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Nascondi fino a domani');
  x.addEventListener('click', () => { try { localStorage.setItem(RIMASTE_KEY, t0); } catch (e) { /* niente */ } rigaRimaste(); });
  box.appendChild(tutte); box.appendChild(vedi); box.appendChild(x);
}

/* Il blocco corto (30 minuti o meno): titolo · prima task da fare · fatte/totali · ora */
function rigaCorta(row, x, k, tb, end, stretta) {
  const tot = tb.n, fatte = tb.fatte.length;
  if (tot && !stretta) {
    if (tb.da.length) {
      /* il «·» davanti e' della task stessa (.bprima::before): quando la
         task non ha posto sparisce anche lui, non resta da solo */
      const n = el('span', 'tnome bprima', tb.da[0].task.nome);
      n.dataset.az = 'apri';
      n.dataset.task = tb.da[0].task.id;
      row.appendChild(n);
    } else {
      row.appendChild(el('span', 'bsep', '· ✓'));
      row.appendChild(el('span', 'bvuoto'));
    }
  } else if (!stretta) {
    const corto = notaDi(x).split('\n')[0].trim();
    if (corto) row.appendChild(el('span', 'bi', corto));
  }
  if (tot) row.appendChild(el('span', 'bn', fatte + '/' + tot));
  if (!stretta) row.appendChild(el('span', 'bt', oraDa(x.da)));
}

function render() {
  /* La mezzanotte si scopre qui, da chiunque ridisegni: se si stava guardando
     oggi si passa al nuovo oggi. E' sicuro anche sotto un dialogo aperto: il
     pop-up di chiusura ricorda il suo giorno, l'editor e la pesca guardano
     l'oggi vero al momento della conferma. */
  const t = dayKey(today());
  if (renderedDay && t !== renderedDay && viewKey === renderedDay) {
    view = today();
    viewKey = t;
  }
  renderedDay = t;
  tidyTasks();                    /* mezzanotte: chi torna nel serbatoio, chi va in archivio */
  const c = dayChecks(viewKey);
  const g = childrenOf(viewKey);
  const list = $('list');
  const ro = !isEditable(viewKey);
  const posa = canSchedule(viewKey);
  const ieri = viewKey === ieriKey();
  /* le mancate di ieri che si possono ancora portare a oggi */
  const portabili = ieri ? new Set(rimasteIeri().map(o => o.m)) : new Set();

  list.classList.add('cal');
  list.textContent = '';
  rows = [];

  const r = routineFor(viewKey);
  const saltate = saltateDi(viewKey);
  let primo = 1440, ultimo = 0;
  r.forEach((x, i) => { primo = Math.min(primo, x.da); ultimo = Math.max(ultimo, fineTappa(r, i)); });
  for (const x of saltate) { primo = Math.min(primo, x.da); ultimo = Math.max(ultimo, x.da + 30); }
  if (!r.length) { primo = 420; ultimo = 480; }
  grigliaDa = Math.floor(primo / 60) * 60;
  const fine = Math.ceil(ultimo / 60) * 60;
  list.style.height = (yDi(fine) + 10) + 'px';

  /* due sessioni che si accavallano stanno una accanto all'altra, come in un
     calendario: ognuna prende la sua colonna */
  const posti = {};
  {
    let gruppo = [], fineG = -1, fini = [];
    const chiudi = () => { for (const x of gruppo) posti[x.id].cols = fini.length; gruppo = []; fini = []; fineG = -1; };
    r.forEach((x, i) => {
      if (x.linea) return;
      const e = fineTappa(r, i);
      if (gruppo.length && x.da >= fineG) chiudi();
      let col = fini.findIndex(f => f <= x.da);
      if (col < 0) { col = fini.length; fini.push(e); } else fini[col] = e;
      posti[x.id] = { col: col, cols: 1 };
      gruppo.push(x);
      fineG = Math.max(fineG, e);
    });
    if (gruppo.length) chiudi();
  }

  /* le ore a sinistra, con la riga che attraversa la giornata */
  for (let m = grigliaDa; m <= fine; m += 60) {
    const h = el('li', 'hora');
    h.setAttribute('aria-hidden', 'true');
    h.style.top = yDi(m) + 'px';
    h.appendChild(el('span', null, oraDa(m)));
    list.appendChild(h);
  }

  /* i blocchi saltati oggi: una striscia tratteggiata; un tocco li rimette */
  for (const x of saltate) {
    const li = el('li', 'salt');
    li.dataset.salt = x.id;
    li.style.top = yDi(x.da) + 'px';
    li.appendChild(el('span', 'ttl', x.t));
    li.appendChild(el('span', 'bi', 'saltato oggi · tocca per rimetterlo'));
    list.appendChild(li);
  }

  r.forEach((x, i) => {
    const evs = g[i];

    /* una linea: un momento senza durata, non si spunta e non conta */
    if (x.linea) {
      const li = el('li', 'linea k' + (x.col || 0));
      li.style.top = yDi(x.da) + 'px';
      const lab = el('span', 'lineal');
      lab.appendChild(el('b', null, oraDa(x.da)));
      /* «PM» e' il nome della linea (la merenda): accanto all'ora si legge
         come «21:00 PM», un orario all'inglese. Si mostra solo l'ora. */
      if (!/^(am|pm)$/i.test(nomeTappa(x))) lab.appendChild(el('span', null, nomeTappa(x)));
      const cosa = infoDi(x);
      if (cosa) lab.appendChild(el('i', null, cosa));
      li.appendChild(lab);
      list.appendChild(li);
      rows.push({ t: x, el: li, evs: evs });
      return;
    }

    const end = fineTappa(r, i);
    const on = !!c[x.id];
    const alto = Math.max(TESTA_PX, yDi(end) - yDi(x.da) - 2);
    const corta = end - x.da <= 30;
    const li = el('li', 'blk k' + (x.col || 0) + (corta ? ' corta' : '') + (on ? ' done' : '')
                        + (x.slot != null ? ' wk' : ''));
    li.dataset.tappa = x.id;
    li.style.top = yDi(x.da) + 'px';
    li.style.height = alto + 'px';
    if (evs.some(e => e.alarm)) li.classList.add('ha-alarm');
    if (sesScelta && sesId === x.id) li.classList.add('scelto');
    const po = posti[x.id];
    const stretta = !!(po && po.cols > 1);
    if (stretta) {
      li.classList.add('stretta');      /* mezza larghezza: l'orario lascia il posto al nome */
      li.style.left = 'calc(36px + (100% - 36px) * ' + (po.col / po.cols) + ')';
      li.style.right = 'auto';
      li.style.width = 'calc((100% - 36px) / ' + po.cols + ' - 2px)';
    }

    const tb = taskDelBlocco(evs, c);
    const row = el('div', 'row row-t' + (on ? ' on' : ''));
    const nome = nomeVisto(x);
    const ttl = el('span', 'ttl', (on ? '✓ ' : '') + nome);
    if (nome.length > 8) ttl.classList.add('m8');
    row.appendChild(ttl);
    if (x.soloOggi) row.appendChild(el('i', 'bsolo', '· solo oggi'));
    if (rapportiDi(viewKey, x.id).length) {
      const lg = el('button', 'blog', 'Rapporto');
      lg.type = 'button';
      lg.dataset.az = 'log';
      lg.setAttribute('aria-label', 'Apri il rapporto');
      row.appendChild(lg);
    }

    if (corta) {
      rigaCorta(row, x, viewKey, tb, end, stretta);
      li.appendChild(row);
      list.appendChild(li);
      rows.push({ t: x, el: li, evs: evs });
      return;
    }
    if (tb.n) row.appendChild(el('span', 'bn', tb.fatte.length + '/' + tb.n));
    if (!stretta || end - x.da >= 60) row.appendChild(el('span', 'bt', oraDa(x.da) + '–' + oraDa(end)));
    li.appendChild(row);

    /* il corpo: quante righe (passo RIGA_PX) ci stanno */
    const posto = Math.max(0, Math.floor((alto - TESTA_PX) / RIGA_PX));
    const prima = [];
    for (const e of evs) if (!e.task && !e.mancata) prima.push(() => chipNode(e));
    for (const e of tb.da) prima.push(() => rigaTask(e, viewKey, x.gws, false, frecciaDi(viewKey, end, false), ro));
    for (const e of tb.fatte) prima.push(() => rigaTask(e, viewKey, x.gws, true, '', ro));
    /* in fondo, come nella sessione: le task tornate nella Raccolta (ieri con
       «→», se si possono ancora portare a oggi) */
    for (const e of evs) {
      if (!e.mancata) continue;
      prima.push(() => rigaMancata(e.mancata, portabili.has(e.mancata) ? (mancate[viewKey] || []).indexOf(e.mancata) : null));
    }
    const dopo = [];
    /* il campo appena usato resta aperto: la riga «+ aggiungi» c'e' sempre */
    const forza = !!(campoAperto && campoAperto.casa === 'blk' && campoAperto.k === viewKey && campoAperto.g === x.gws);
    if (x.gws != null && posa && !forza) dopo.push(() => rigaAggiungi(x.gws));
    const cibo = infoDi(x);
    if (cibo) {
      dopo.push(() => {
        const li2 = el('li', 'tr tcibo');
        li2.appendChild(el('span', 'tic', '🍽'));
        li2.appendChild(el('span', 'tnome', cibo.split('\n')[0] + (pastoSoloOggi(x) ? ' · solo oggi' : '')));
        const v = el('button', 'tvedi', 'Vedi');
        v.type = 'button';
        v.dataset.az = 'vedi';
        li2.appendChild(v);
        return li2;
      });
    }
    const sch = schedaDi(x);
    const nes = sch ? eserciziDi(sch) : 0;
    if (nes) dopo.push(() => { const li2 = el('li', 'tr tcibo'); li2.appendChild(el('span', 'tic', '🏋')); li2.appendChild(el('span', 'tnome', nes + ' esercizi')); return li2; });

    const ul = el('ul', 'bx');
    let usate = 0;
    const libere = Math.max(forza ? 1 : 0, posto - (forza ? 1 : 0));
    if (prima.length > libere) {
      /* non entrano tutte. Col contatore nel titolo («0/4») si mostrano tante
         righe quante ne entrano: il numero e' gia' detto li', e un tocco sul
         blocco apre la sessione con tutte. Senza contatore (solo eventi)
         l'ultima riga dice quante ne restano */
      const conta = tb.n > 0;
      const n = conta ? libere : Math.max(0, libere - 1);
      for (let j = 0; j < n; j++) ul.appendChild(prima[j]());
      if (!conta && (libere > 0 || !forza)) ul.appendChild(el('li', 'tr tpiu', '+' + (prima.length - n) + ' altre'));
      if (forza) ul.appendChild(rigaAggiungi(x.gws));
      usate = posto;
    } else {
      for (const f of prima) ul.appendChild(f());
      usate = prima.length;
      if (forza) { ul.appendChild(rigaAggiungi(x.gws)); usate++; }
      for (const f of dopo) { if (usate >= posto) break; ul.appendChild(f()); usate++; }
    }
    const corpo = el('div', 'bcorpo');
    if (ul.childNodes.length) corpo.appendChild(ul);
    /* la nota sta nel posto che resta, a righe intere: mai una riga tagliata a meta' */
    const righeNota = Math.floor((alto - TESTA_PX - usate * RIGA_PX - 2) / NOTA_PX);
    if (x.nota && righeNota > 0) {
      const pn = el('p', 'bnota', x.nota);
      pn.style.maxHeight = righeNota * NOTA_PX + 'px';
      corpo.appendChild(pn);
    }
    if (corpo.childNodes.length) li.appendChild(corpo);

    list.appendChild(li);
    rows.push({ t: x, el: li, evs: evs });
  });

  /* il campo «+ aggiungi» resta aperto per la task dopo */
  if (campoAperto && campoAperto.casa === 'blk' && campoAperto.k === viewKey) {
    const a = list.querySelector('button.taddb[data-gws="' + campoAperto.g + '"]');
    if (a) apriCampoBlocco(a);
  }

  list.classList.toggle('ro', ro);

  paintDate();
  syncDerived();          /* accende o spegne anche la sirena */
  paintAdesso();
  rigaRimaste();
  paintRiga1();
  if (sesAperta()) paintSessione();
  for (const fn of rtAscolta) { try { fn(); } catch (e) { rtAscolta.delete(fn); } }
  misuraSett();
}

function apriCampoBlocco(b) {
  const li = b.closest('li');
  const k = viewKey, g = +b.dataset.gws;
  b.hidden = true;
  const inp = campoTask(li, k, g, () => { b.hidden = false; });
  inp.focus();
}

/* La riga dell'ora: solo su oggi, e la sessione in cui si e' adesso prende il
   bordo verde. Si ridisegna da sola ogni minuto. */
function paintAdesso() {
  const list = $('list');
  const old = list.querySelector('.adesso');
  if (old) old.remove();
  for (const r of rows) r.el.classList.remove('ora-qui');
  if (viewKey !== dayKey(today())) { paintOraBtn(); return; }
  const m = minutiAdesso();
  const l = routineFor(viewKey);
  for (const r of rows) {
    if (r.t.linea) continue;
    const i = l.indexOf(r.t);
    if (i >= 0 && m >= r.t.da && m < fineTappa(l, i)) r.el.classList.add('ora-qui');
  }
  const fine = parseFloat(list.style.height) || 0;
  const y = yDi(m);
  if (y < 0 || y > fine) { paintOraBtn(); return; }
  const n = el('li', 'adesso');
  n.setAttribute('aria-hidden', 'true');
  n.style.top = y + 'px';
  list.appendChild(n);
  paintOraBtn();
}

/* «Adesso»: la riga rossa a un terzo dello schermo. Non scorre se si sta
   scrivendo o se si e' toccato lo schermo negli ultimi 10 secondi. */
let toccatoAlle = 0;
['touchstart', 'pointerdown', 'wheel'].forEach(t =>
  window.addEventListener(t, () => { toccatoAlle = Date.now(); }, { passive: true, capture: true }));
function vaiAdesso(forza) {
  const n = $('list').querySelector('.adesso');
  if (!n) return;
  if (!forza) {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    if (Date.now() - toccatoAlle < 10000) return;
  }
  const y = n.getBoundingClientRect().top + window.scrollY - window.innerHeight / 3;
  window.scrollTo({ top: Math.max(0, y), behavior: forza ? 'smooth' : 'auto' });
  paintOraBtn();
}
/* «Ora ↓» / «Ora ↑»: la riga rossa e' lontana piu' di 1,5 schermi */
function paintOraBtn() {
  const b = $('oraBtn');
  if (!b) return;
  const n = vista === 'day' && !inVistaB() ? $('list').querySelector('.adesso') : null;
  if (!n) { b.hidden = true; return; }
  const y = n.getBoundingClientRect().top - window.innerHeight / 2;
  const lontano = Math.abs(y) > window.innerHeight * 1.5;
  b.hidden = !lontano;
  b.textContent = y > 0 ? 'Ora ↓' : 'Ora ↑';
}
window.addEventListener('scroll', () => paintOraBtn(), { passive: true });

function paintDate() {
  $('dateMain').textContent = fmtDate.format(view);
  const t0 = today();
  const rel = $('dateRel');
  const readOnly = !isEditable(viewKey);
  rel.classList.toggle('ro', readOnly);
  rel.textContent = readOnly                     ? 'sola lettura'
            : viewKey === dayKey(t0)             ? ''
            : viewKey === dayKey(shift(t0, -1))  ? 'ieri'
            : viewKey === dayKey(shift(t0,  1))  ? 'domani'
            :                                      'fra ' + fraQuanti(viewKey) + ' giorni';
}

/* La sirena gira finche' resta almeno un evento in finestra protetta da spuntare.
   Spuntati tutti, sparisce. Chiusa la tappa non suona piu': quegli eventi ormai
   sono congelati e non si possono piu' spuntare. Il margine rosso invece resta:
   dice dov'era il conflitto. */
function paintSiren(c) {
  const any = rows.some(r => r.evs && !c[r.t.id] && r.evs.some(e => e.alarm && !c[e.id]));
  $('siren').hidden = !any;
  $('top').classList.toggle('has-siren', any);
}

/* Tappa spuntata: resta segnata come chiusa (il + della sessione sparisce),
   ma le figlie restano spuntabili. Si blocca solo fuori dalla finestra dei
   la finestra, dove tutto e' in sola lettura. */
function lockRow(r, closed, ro) {
  r.el.classList.toggle('closed', closed);
  r.el.querySelectorAll('input[data-key]').forEach(i => {
    if (i.dataset.key !== r.t.id && !i.dataset.mancata) i.disabled = ro;
  });
}

function syncDerived() {
  const c = dayChecks(viewKey);
  const ro = !isEditable(viewKey);
  let total = 0, done = 0, active = null;

  for (const r of rows) {
    const st = tappaState(r.t, c, r.evs);
    total += st.total;
    done  += st.done;
    const full = !!c[r.t.id];        /* la tappa spuntata e' chiusa, comunque stiano le figlie */
    lockRow(r, full, ro);
    r.el.classList.toggle('done', full);
    const rt = r.el.querySelector('.row-t');
    if (rt) rt.classList.toggle('on', full);
    r.el.classList.remove('active');
    if (!active && !full && !r.t.linea) active = r;
  }
  if (active) active.el.classList.add('active');

  paintSiren(c);

  const pct = total ? Math.round(done / total * 100) : 0;
  $('pct').textContent = pct + '%';
  $('progFill').style.width = pct + '%';
  $('act').textContent = active ? oraDa(active.t.da) + ' | ' + nomeVisto(active.t) : 'giornata completa';

  refreshRecords();
  paintMesi();
}

/* firma dell'elenco: non si ridisegna a ogni spunta. Parte da null perche' la
   firma dell'elenco vuoto e' la stringa vuota, e il primo giro deve passare. */
let mesiSig = null;

function paintMesi() {
  const ms  = storicoMonths();
  const sig = ms.join(',');
  if (sig === mesiSig) return;
  mesiSig = sig;

  const sel = $('mese');
  const cur = sel.value;
  sel.textContent = '';
  for (const m of ms) {
    const o = el('option', null, monthName(m));
    o.value = m;
    sel.appendChild(o);
  }
  if (!ms.length) sel.appendChild(el('option', null, 'nessuno storico'));
  if (ms.indexOf(cur) >= 0) sel.value = cur;   /* il mese scelto non salta via */

  sel.disabled = !ms.length;
  $('scarica').disabled = !ms.length;
}

/* Solo la durata, senza "fa": la frase intorno cambia da un caso all'altro. */
function durata(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' h';
  return Math.floor(h / 24) + ' g';
}

/* Il battito: l'ultimo giro riuscito, l'esito dell'ultimo giro finito e l'ora
   dell'ultimo giro partito, qualunque fine abbia fatto. Bastano questi tre per
   distinguere "il ponte e' vivo" da "gira ma fallisce" da "non parte piu'". */
let beat   = null;
let beatOk = false;               /* l'ultima interrogazione e' riuscita */
let beatAuth  = true;             /* col token si usa la quota personale (5000/ora) */
let beatQuota = 0;                /* quota anonima esaurita: fino a quando (ms) */
let beatSkew  = 0;                /* ora del server meno ora del telefono (ms): il giudice e' il server */

/* L'ora vera la dice il server del sito: un telefono con l'orologio sbagliato
   non deve vedere in ritardo un ponte sano. L'API di GitHub non espone la sua
   Date al browser, la stessa origine si': un file piccolo, senza cache. */
async function leggiOra() {
  try {
    const r = await fetch('manifest.webmanifest', { cache: 'no-store' });
    const d = new Date(r.headers.get('date') || '');
    if (!isNaN(d.getTime())) beatSkew = d.getTime() - Date.now();
  } catch (e) { /* si resta con l'ora del telefono */ }
}

async function loadBeat() {
  await leggiOra();
  if (beatQuota && Date.now() < beatQuota) { paintFresh(); return; }
  beatQuota = 0;
  try {
    let r = await fetch(RUNS_URL, { cache: 'no-store', headers: beatAuth && token ? ghHeaders() : {} });
    /* un fine-grained token senza il permesso Actions puo' rispondere 403
       anche su un repo pubblico: si riprova anonimi e si resta anonimi */
    if ((r.status === 401 || r.status === 403) && beatAuth && token) {
      beatAuth = false;
      r = await fetch(RUNS_URL, { cache: 'no-store' });
    }
    /* la quota anonima e' per indirizzo, e sul 5G l'indirizzo e' condiviso:
       finita, si aspetta l'ora del reset invece di gridare al lupo */
    if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') {
      const reset = (+r.headers.get('x-ratelimit-reset') || 0) * 1000;
      beatQuota = reset > Date.now() ? reset : Date.now() + 5 * 60000;
      throw new Error('quota');
    }
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const runs = Array.isArray(j.workflow_runs) ? j.workflow_runs : [];
    const ms = s => { const d = new Date(s); return isNaN(d.getTime()) ? null : d.getTime(); };

    const finiti = runs.filter(x => x.status === 'completed');
    const buono  = finiti.find(x => x.conclusion === 'success');

    beat = {
      ok:      buono       ? ms(buono.updated_at)   : null,
      partito: runs.length ? ms(runs[0].created_at) : null
    };
    beatOk = true;
  } catch (e) {
    beatOk = false;               /* non lo so: e' diverso da "e' rotto" */
  }
  paintFresh();
}

function paintFresh() {
  paintFresh0();
  if (typeof paintPallino === 'function') paintPallino();
}
function paintFresh0() {
  const f = $('fresh');
  f.classList.remove('stale', 'down', 'muto');
  const now = Date.now() + beatSkew;
  const eta = cal && calAt ? ' \u00b7 eventi di ' + durata(Math.max(0, Date.now() - calAt)) + ' fa' : '';

  /* Senza rete non e' rotto niente: si aspetta, e si dice quanto sono vecchi
     gli eventi che si stanno guardando. */
  if (navigator.onLine === false) {
    f.classList.add('muto');
    f.textContent = 'Sei senza rete' + eta;
    return;
  }

  /* la chiave dei dati manca o e' sbagliata: non e' il calendario che non risponde */
  if (chiaveKo) {
    f.classList.add('down');
    f.textContent = 'Chiave dei dati mancante';
    return;
  }

  /* Prima i dati: se il calendario non e' mai arrivato, il resto e' accademia. */
  if (loaded && !cal) {
    f.classList.add('down');
    f.textContent = 'Calendario non raggiungibile';
    return;
  }

  /* la rete c'e' ma GitHub non risponde: si tiene l'ultima copia buona */
  if (loaded && calErr) {
    f.classList.add('stale');
    f.textContent = 'GitHub non risponde' + eta;
    return;
  }

  if (beatQuota && Date.now() < beatQuota) {
    f.classList.add('muto');
    f.textContent = 'Quota di GitHub finita fino alle ' + fmtTime.format(new Date(beatQuota));
    return;
  }

  if (!beatOk || !beat) {
    f.classList.add('muto');
    f.textContent = 'Giri del calendario non verificabili';
    return;
  }

  const ok  = beat.ok;

  if (ok && now - ok <= LATE_MS) {
    f.textContent = 'Aggiornato alle ' + fmtTime.format(new Date(ok));
    return;
  }

  /* Da qui in giu' qualcosa non va, e la differenza dice cosa: se i giri
     partono ancora il guasto e' dentro — iCal irraggiungibile, secret
     revocato; se non parte piu' niente, e' la sveglia esterna che si e'
     fermata. */
  const sveglia = beat.partito && now - beat.partito <= LATE_MS;
  f.classList.add(!ok || now - ok > DOWN_MS ? 'down' : 'stale');

  if (!ok) {
    f.textContent = 'I giri del calendario falliscono';
  } else if (sveglia) {
    f.textContent = 'I giri del calendario falliscono — l\'ultimo buono alle '
      + fmtTime.format(new Date(ok)) + ' (' + durata(now - ok) + ' fa)';
  } else {
    f.textContent = 'FERMO — nessun giro da ' + durata(now - (beat.partito || ok));
  }
}

/* ---------------------------------------------------------- interazioni --- */

$('list').addEventListener('change', ev => {
  const i = ev.target;
  if (!i.dataset || !i.dataset.key) return;
  const key = i.dataset.key;

  /* la giornata finisce qui: la spunta si scrive solo dopo voto e commento,
     cosi' se l'app muore col pop-up aperto non resta una chiusura senza voto */
  if (key === CLOSE_ID && i.checked) {
    i.closest('.row').classList.add('on');
    openChiusura();
    return;
  }

  setCheck(viewKey, key, i.checked);

  /* FULL e MED sono alternative: spuntarne una esclude l'altra */
  if (i.checked && i.dataset.choice) {
    const sel = 'input[data-choice="' + i.dataset.choice + '"]';
    $('list').querySelectorAll(sel).forEach(o => {
      if (o !== i && o.checked) {
        o.checked = false;
        o.closest('.row').classList.remove('on');
        setCheck(viewKey, o.dataset.key, false);
      }
    });
  }

  i.closest('.row').classList.toggle('on', i.checked);

  syncDerived();

  /* Un evento lungo e' spezzato su piu' tappe, una spunta per tappa. Spuntando
     l'ultimo pezzo si puo' chiudere tutta la serie in un colpo: si chiede,
     perche' lasciare i pezzi rimasti da spuntare resta una scelta legittima. */
  if (i.checked && i.dataset.ultimo === '1' && i.dataset.serie) {
    const altri = [].slice.call($('list').querySelectorAll('input[data-serie="' + i.dataset.serie + '"]'))
                    .filter(o => o !== i && !o.checked && !o.disabled);
    if (altri.length) chiediSerie(altri);
  }
});

/* Le due strade, con il pannello di scelta che l'app usa gia'. */
function chiediSerie(altri) {
  apriPicker('Evento', [
    { k: 'solo',  lab: 'Solo questa' },
    { k: 'tutti', lab: altri.length > 1 ? 'Spunta le altre ' + altri.length + ' parti' : 'Spunta l\'altra parte' }
  ], 'solo', v => {
    if (v !== 'tutti') return;
    for (const o of altri) {
      o.checked = true;
      o.closest('.row').classList.add('on');
      setCheck(viewKey, o.dataset.key, true);
    }
    syncDerived();
  });
}

/* I tre puntini di una task dentro la sessione aprono una tendina con due
   strade. Togliere non cancella: la task esce da questa sessione, e se non ne
   resta nessun'altra torna nel serbatoio, da dove si puo' rimettere quando si
   vuole. Modifica apre l'editor di sempre. */
function menuTask(id, g, bottone) {
  const x = findTask(id);
  if (!x) return;
  const voci = [];
  if (x.giorno && isEditable(x.giorno)) voci.push({ k: 'togli', lab: 'Togli da questa sessione' });
  voci.push({ k: 'modifica', lab: 'Modifica' });
  voci.push({ k: 'elimina', lab: 'Elimina', rosso: true });
  /* la task non ha piu' la casella nella giornata: si chiude da qui */
  const fatta = !!(x.giorno && taskFatta(x, dayChecks(x.giorno)));
  if (x.giorno && isEditable(x.giorno)) voci.unshift({ k: 'fatta', lab: fatta ? 'Non fatta' : 'Fatta' });
  apriTendina(bottone, voci, v => {
    if (v === 'modifica') openEditor(id);
    else if (v === 'togli') togliDaSessione(id, g);
    else if (v === 'elimina') eliminaTask(id);
    else if (v === 'fatta') {
      for (const sx of gwsDi(x.gws)) setCheck(x.giorno, chiaveTask(x, sx), !fatta);
      /* riaperta: il numero fatto dettato nel rapporto non vale piu' (come in spuntaTask) */
      if (fatta && x.qFatto) { delete x.qFatto; touch(); }
      render(); paintDrawer();
    }
  });
}

function togliDaSessione(id, g) {
  const x = findTask(id);
  if (!x || !x.giorno || !isEditable(x.giorno)) return;
  /* la spunta di questa sessione non deve restare in giro */
  setCheck(x.giorno, chiaveTask(x, g), false);
  const resto = gwsDi(x.gws).filter(s => s !== g);
  if (resto.length) x.gws = resto;
  else { x.giorno = null; x.gws = null; delete x.fatta; }   /* nessuna sessione: torna nel serbatoio */
  touch(); render(); paintDrawer();
}

function clickFigli(ev) {
  const more = ev.target.closest('button.more[data-task]');
  if (more) { menuTask(more.dataset.task, +more.dataset.gws, more); return; }

  const evm = ev.target.closest('button.more[data-evento]');
  if (evm) { openEvento(evm.dataset.evento); return; }

  const plus = ev.target.closest('button.plus[data-gws]');
  if (plus) { openPesca(+plus.dataset.gws); return; }

  const b = ev.target.closest('button[data-role="desc"]');
  if (!b) return;
  const open = b.getAttribute('aria-expanded') === 'true';
  b.setAttribute('aria-expanded', open ? 'false' : 'true');
  b.setAttribute('aria-label', open ? 'Mostra la descrizione' : 'Nascondi la descrizione');
  b.closest('.ev').querySelector('.desc').hidden = open;
}

/* La zona della spunta sporge sopra e sotto la riga (40 x 32 su righe a passo
   24), quindi quelle di due task vicine si sovrappongono: vale la riga sotto
   il dito, non l'ultima disegnata. Senza un punto (Invio, Spazio) vale la sua. */
function rigaSottoIlDito(tr, ev) {
  if (!tr || !ev.clientY) return tr;
  let meglio = tr, d = Infinity;
  for (const r of tr.parentNode.children) {
    const q = r.getBoundingClientRect();
    const dist = ev.clientY < q.top ? q.top - ev.clientY : ev.clientY > q.bottom ? ev.clientY - q.bottom : 0;
    if (dist < d) { d = dist; meglio = r; }
  }
  return meglio;
}

/* Un tocco su una sessione la apre: dentro ci sono la nota, le task e gli
   eventi per intero, e la spunta. Il blocco del Workout e i blocchi senza
   task (Sveglia, routine, pasti) si aprono sul rapporto. */
$('list').addEventListener('click', ev => {
  if (Date.now() - dragFinitoAlle < 400) return;
  const t = ev.target;
  if (t.closest('input')) return;
  const salt = t.closest('.salt[data-salt]');
  if (salt) { rimettiSaltata(viewKey, salt.dataset.salt); return; }
  const blk = t.closest('.blk[data-tappa]');
  const az = t.closest('[data-az]');
  if (az) {
    const tr = az.closest('.tr[data-task]');
    const id = az.dataset.task || (tr && tr.dataset.task);
    switch (az.dataset.az) {
      case 'spunta': { const r = rigaSottoIlDito(tr, ev); if (r && r.dataset.task) spuntaTask(r.dataset.task, +r.dataset.gws, viewKey); return; }
      case 'apri': if (id) { openEditor(id); return; } break;
      case 'ora':
        apriTendina(az, [{ k: 'ora', lab: '→ Ora' }, { k: 'domani', lab: '→ Domani' }], v => portaAvanti(id, v));
        return;
      case 'oggi': {
        let x = id ? findTask(id) : null;
        if (!x && az.dataset.mancata != null) {
          const m = (mancate[viewKey] || [])[+az.dataset.mancata];
          const o = rimasteIeri().find(v => v.m === m);
          x = o ? o.x : null;
        }
        if (x) portaAOggi([x]);
        return;
      }
      case 'aggiungi': apriCampoBlocco(az); return;
      case 'log': if (blk) openSessione(blk.dataset.tappa, 'rapporto'); return;
      case 'vedi': if (blk) apriDietaSu(blk.dataset.tappa); return;
    }
  }
  if (!blk) return;
  /* il blocco del Workout si apre sul suo rapporto: la scheda del giorno, i
     punti, il campo e il microfono («il rapporto del workout lo voglio nella
     parte del workout che vedo se lo clicco»). Il piano dei workout resta sul
     tasto in alto e su «Apri il workout» nella linguetta Task. Un blocco
     senza task non ha niente nella linguetta Task: si apre anche lui sul
     rapporto (campo e microfono subito). */
  const x = routineFor(viewKey).find(r => r.id === blk.dataset.tappa);
  openSessione(blk.dataset.tappa, x && (x.slot != null || x.gws == null) ? 'rapporto' : undefined);
});

/* La spunta di una task (la zona a sinistra della riga): la segna fatta, o la
   riapre. Arriva il banner. Riaperta a mano, il numero fatto dettato nel
   rapporto non vale piu' («40/20» su una task non fatta sarebbe falso). */
function spuntaTask(id, g, k) {
  const x = findTask(id);
  if (!x || !isEditable(k)) return;
  const key = chiaveTask(x, g);
  const on = !dayChecks(k)[key];
  const qf = x.qFatto;
  setCheck(k, key, on);
  if (!on && qf) { delete x.qFatto; touch(); }
  render(); paintDrawer();
  mostraUndo((on ? 'Fatta: ' : 'Riaperta: ') + x.nome, () => {
    setCheck(k, key, !on);
    if (!on && qf) { x.qFatto = qf; touch(); }
    render(); paintDrawer();
  });
}

/* Un blocco saltato oggi: un tocco lo rimette. */
function rimettiSaltata(k, sid) {
  const c = cambiDate[k];
  if (!c || !c.sess || !c.sess[sid]) return;
  const prima = JSON.parse(JSON.stringify(c.sess));
  const sess = Object.assign({}, c.sess);
  delete sess[sid];
  salvaCambiData(k, { sess: sess });
  render();
  mostraUndo('Rimesso nella giornata', () => { salvaCambiData(k, { sess: prima }); render(); });
}

function goTo(d) {
  view = d;
  viewKey = dayKey(view);
  render();
  caricaMese(monthKey(viewKey));  /* un mese lontano: i suoi cambi si leggono adesso */
}

/* E' scattata la mezzanotte con l'app aperta, o ripresa dallo sfondo? Basta
   ridisegnare: e' render() a spostare la vista sul nuovo oggi e ad applicare
   la regola di mezzanotte. Un confronto di stringhe, nessuna rete. */
function checkDay() {
  if (dayKey(today()) !== renderedDay) render();
}

$('prev').addEventListener('click', () => goTo(shift(view, -1)));
$('next').addEventListener('click', () => goTo(shift(view, 1)));
$('dateBtn').addEventListener('click', () => { goTo(today()); vaiAdesso(); });

$('scarica').addEventListener('click', () => {
  const m = $('mese').value;
  if (!m) return;
  download('storico-' + m + '.md', monthMarkdown(m), 'text/markdown;charset=utf-8');
});

/* ------------------------------------------------------------ chiusura --- */

const dlg = $('chiusura');

/* Dal rosso dell'1 al verde del 10: il numero e il cursore prendono lo stesso
   colore, cosi' il voto si legge anche senza guardare la cifra. */
function paintVoto(v) {
  $('votoNum').textContent = v.toFixed(1);
  const q = (v - 1) / 9;                 /* 0 in fondo alla scala, 1 in cima */
  const r = document.documentElement.style;
  /* dal rosso caldo al verde dell'app, meno acceso di prima: il colore deve
     dire com'e' andata, non gridarlo */
  r.setProperty('--voto-col', 'hsl(' + Math.round(6 + q * 141) + ' 64% 56%)');
  r.setProperty('--voto-pct', (q * 100).toFixed(1) + '%');
}

let chiusuraKey = null;           /* il giorno per cui il pop-up e' aperto */

function openChiusura() {
  chiusuraKey = viewKey;
  const d = diario[viewKey] || {};
  const v = typeof d.voto === 'number' ? d.voto : 5.5;   /* il centro esatto della scala */
  $('voto').value = v;
  paintVoto(v);
  $('commento').value = d.commento || '';
  $('chiusuraDay').textContent = fmtLong.format(view);
  dlg.returnValue = '';
  apri(dlg);
}

$('voto').addEventListener('input', e => paintVoto(+e.target.value));

/* Annullare — bottone o tasto Esc — vuol dire che la giornata non e' chiusa:
   la spunta torna indietro. Voto e commento gia' scritti restano dov'erano. */
/* La casella sullo schermo segue lo stato scritto, ma solo se la lista mostra
   ancora il giorno del pop-up: un ridisegno nel frattempo l'ha ricreata dallo
   storage, spenta, e va riaccesa. */
function paintClose(on) {
  if (viewKey !== chiusuraKey) return;
  const box = $('list').querySelector('input[data-key="' + CLOSE_ID + '"]');
  if (!box) return;
  box.checked = on;
  box.closest('.row').classList.toggle('on', on);
}

function annullaChiusura() {
  setCheck(chiusuraKey || viewKey, CLOSE_ID, false);
  paintClose(false);
  syncDerived();
}

/* Confermare scrive la spunta di chiusura insieme a voto e commento, sul
   giorno per cui il pop-up era stato aperto: a cavallo della mezzanotte non
   e' detto che sia ancora quello mostrato. */
function confermaChiusura() {
  const k = chiusuraKey || viewKey;
  setCheck(k, CLOSE_ID, true);
  setDiario(k, +$('voto').value, $('commento').value);
  paintClose(true);
  syncDerived();
}

$('chiusuraForm').addEventListener('submit', confermaChiusura);

$('chiusuraAnnulla').addEventListener('click', () => {
  annullaChiusura();
  dlg.close();
});

/* Esc, e sul telefono il tasto indietro: il dialogo si chiude comunque, ma la
   chiusura esplicita vale anche dove il browser non la fa da solo. */
dlg.addEventListener('cancel', () => {
  annullaChiusura();
  dlg.close();
});

/* Rete di sicurezza: se il dialogo si chiude per una via che non ho previsto,
   quello che conta e' se la conferma e' passata o no. Le due strade qui sopra
   sono ripetibili senza danno, quindi ripassarci non cambia niente. */
dlg.addEventListener('close', () => {
  if (dlg.returnValue === 'ok') confermaChiusura();
  else annullaChiusura();
});

/* ---------------------------------------------------------------- task --- */

/* Il serbatoio. La copia che comanda e' quella nel telefono: ogni tocco e'
   istantaneo e resta qui anche se non salvi. Le spunte sulle task stanno con
   le altre spunte, in locale: nel file una task e' solo cosa, quanto conta e
   quando. */
let tstore = readStore(TASKS_KEY);
if (!Array.isArray(tstore.tasks)) tstore = { tasks: [], sha: null, dirty: false, known: [] };
if (!Array.isArray(tstore.known)) tstore.known = [];
/* Dieta e limiti: la forma buona la danno le funzioni piu' sotto, chiamate
   appena esistono. Fino ad allora bastano due contenitori vuoti. Il piano dei
   workout sta in `wk`, e la sua forma viene da workout/dati.js. */
if (!tstore.dieta || typeof tstore.dieta !== 'object') tstore.dieta = {};
if (!Array.isArray(tstore.limiti)) tstore.limiti = [];
/* Gli integratori stanno fra le schede, come l'attivita' del mattino: stesso
   editor dei workout, coi gruppi. La prima versione li teneva in un elenco
   piatto come le info: se in giro c'e' ancora quello, le sue righe passano
   nella scheda e l'elenco sparisce. */
if (Array.isArray(tstore.integratori) && tstore.integratori.length) {
  tstore.vecchiInt = tstore.integratori;
}
delete tstore.integratori;
/* Le schede della dieta: gli integratori e le info. Quelle dei workout stanno
   nel piano dei workout. */
if (!tstore.schede || typeof tstore.schede !== 'object') tstore.schede = {};

let archivio = readStore(ARCHIVIO_KEY);
let mancate  = readStore(MANCATE_KEY);

/* ---- Rilascio A: registro dei giorni e cambi di una data sola ----
   I rapporti (previsto e fatto di un blocco) stanno nel telefono qui, e su
   GitHub nel registro del mese (logs/). logAgg e' l'ora dell'ultima modifica
   di ogni giorno. I cambi di una data sola stanno in cambiDate, e su GitHub
   in overrides/. */
const RAPPORTI_KEY = 'gwork-rapporti-v1';
const LOGAGG_KEY   = 'gwork-logagg-v1';
const OV_KEY       = 'gwork-overrides-v1';
const VOCE_KEY     = 'gwork-voce-v1';         /* i dettati, giorno per giorno (logs.voce[]) */
const SVEGLIE_KEY  = 'gwork-sveglie-v1';      /* l'ora vera della sveglia, giorno per giorno (logs.sveglia) */
let rapporti  = readStore(RAPPORTI_KEY);
let sveglie   = readStore(SVEGLIE_KEY);
let dettati   = readStore(VOCE_KEY);
let logAgg    = readStore(LOGAGG_KEY);
let cambiDate = readStore(OV_KEY);
let salvaAuto = null;             /* il salvataggio automatico, acceso all'avvio */

const regStore = () => ({ checks: checks, records: records, diario: diario, archivio: archivio,
                          mancate: mancate, rapporti: rapporti, voce: dettati, sveglie: sveglie, agg: logAgg });
const deposito = GWFile.Deposito();
const logMensile = new GWFile.Mensile({
  prefisso: 'logs/', radice: 'giorni', deposito: deposito,
  locale: m => GWRegistro.mese(regStore(), m),
  applica: (k, g) => {
    GWRegistro.applica(regStore(), k, g);
    writeStore(CHECKS_KEY, checks); writeStore(RECORDS_KEY, records); writeStore(DIARIO_KEY, diario);
    writeStore(ARCHIVIO_KEY, archivio); writeStore(MANCATE_KEY, mancate);
    writeStore(RAPPORTI_KEY, rapporti); writeStore(LOGAGG_KEY, logAgg); writeStore(VOCE_KEY, dettati);
    writeStore(SVEGLIE_KEY, sveglie);
    daRidisegnare = true;
  },
  prima: () => assicuraBackup(),
  messaggio: m => 'registro ' + m
});
const ovMensile = new GWFile.Mensile({
  prefisso: 'overrides/', radice: 'date', deposito: deposito,
  locale: m => { const o = {}; for (const k of Object.keys(cambiDate)) if (k.slice(0, 7) === m) o[k] = cambiDate[k]; return o; },
  applica: (k, g) => { cambiDate[k] = g; writeStore(OV_KEY, cambiDate); settimanaCambiata(); daRidisegnare = true; },
  prima: () => assicuraBackup(),
  messaggio: m => 'cambi di una data ' + m
});
let daRidisegnare = false;

/* Un giorno del registro e' cambiato: prende l'ora e va in coda. */
function segnaLog(k) {
  logAgg[k] = new Date().toISOString();
  writeStore(LOGAGG_KEY, logAgg);
  logMensile.segna(k);
  if (salvaAuto) salvaAuto.cambio();
}

/* Un cambio di una data sola (piano 3.3). cambi = { sess, workout, dieta, nota };
   un campo vuoto si toglie; una data senza cambi resta con l'agg, cosi' la
   cancellazione arriva anche alle altre copie. */
function salvaCambiData(k, cambi) {
  const c = Object.assign({}, cambiDate[k] || {}, cambi || {});
  for (const f of ['sess', 'workout', 'dieta']) if (c[f] && !Object.keys(c[f]).length) delete c[f];
  if (!c.nota) delete c.nota;
  c.agg = new Date().toISOString();
  cambiDate[k] = c;
  writeStore(OV_KEY, cambiDate);
  settimanaCambiata();
  ovMensile.segna(k);
  if (salvaAuto) salvaAuto.cambio();
}

/* La copia di sicurezza su GitHub: prima di scrivere per la prima volta i file
   nuovi, il tasks.json di oggi (v55) si copia identico in backup/tasks-v55.json.
   Una volta sola: se c'e' gia', non si riscrive. */
const BACKUP_REMOTO_KEY = 'gwork-backupremoto-v1';
let backupFatto = (() => { try { return localStorage.getItem(BACKUP_REMOTO_KEY) === '1'; } catch (e) { return false; } })();
let backupInCorso = null;
function assicuraBackup() {
  if (backupFatto) return Promise.resolve(true);
  if (!token) return Promise.resolve(false);
  if (backupInCorso) return backupInCorso;
  const fatto = () => { backupFatto = true; try { localStorage.setItem(BACKUP_REMOTO_KEY, '1'); } catch (e) {} return true; };
  backupInCorso = (async () => {
    const b = await GWFile.leggiGrezzo('backup/tasks-v55.json');
    if (b.stato === 'ok') return fatto();
    if (b.stato !== 'nessuno') return false;
    const t = await GWFile.leggiGrezzo('tasks.json');
    if (t.stato === 'nessuno') return fatto();
    if (t.stato !== 'ok') return false;
    const w = await GWFile.scriviGrezzo('backup/tasks-v55.json', t.contenuto, null,
                                        'copia di sicurezza di tasks.json (v55), prima del Rilascio A');
    if (w.stato === 'ok' || w.stato === 'conflitto') return fatto();
    return false;
  })();
  backupInCorso.then(() => { backupInCorso = null; }, () => { backupInCorso = null; });
  return backupInCorso;
}

let token = '';
try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { /* niente token */ }
let chiave = '';
let chiaveKo = false;          /* l'ultima lettura non si e' aperta */
try { chiave = localStorage.getItem(CHIAVE_KEY) || ''; } catch (e) { /* niente chiave */ }

const newId    = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const findTask = id => tstore.tasks.find(x => x.id === id) || null;
const byRank   = (a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.nome.localeCompare(b.nome);
/* Dove sta una task nel tempo, come testo che si ordina da solo: il giorno e
   la prima sessione. Il serbatoio non ha data e torna null. */
const quandoTask = x => x.giorno ? x.giorno + ':' + String(gwsDi(x.gws)[0]).padStart(2, '0') : null;

/* Dentro lo stesso rank vengono prima le cose che hanno una data, dalla piu'
   vicina alla piu' lontana; poi il serbatoio, che una data non ce l'ha. */
function byQuando(a, b) {
  const A = quandoTask(a), B = quandoTask(b);
  if (A === B) return 0;
  if (A === null) return 1;
  if (B === null) return -1;
  return A < B ? -1 : 1;
}

/* Nel menu' gli eventi del calendario vengono prima di tutto, in ordine di
   giorno e ora; poi le task, per rank e dentro il rank per orario. */
const byMenu   = (a, b) => (a.evento ? 0 : 1) - (b.evento ? 0 : 1)
  || (a.evento && b.evento ? (a.giorno + a.ora).localeCompare(b.giorno + b.ora) : 0)
  || (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)
  || byQuando(a, b)
  || a.nome.localeCompare(b.nome);

/* Si schedula da oggi in avanti, dentro la finestra. Ieri no. */
/* Le spunte vanno da ieri a fra 7 giorni (isEditable); le task si mettono
   fino a fra 60 giorni (piano 3.7). */
const canSchedule = k => GWDate.inProgramma(k, dayKey(today())) && k >= dayKey(today());

/* Un file arrivato da fuori si prende con le pinze: solo campi noti, nella
   forma attesa. Quello che non torna si ripulisce, non si scarta. */
function validTask(x) {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || typeof x.nome !== 'string') return null;
  /* Un evento del calendario a cui si e' dato un cliente: sta nel file come una
     task di rank A, col giorno e l'orario di Google. Senza cliente o senza
     giorno non ha senso, e non c'e'. */
  const evento = typeof x.evento === 'string' && x.evento ? x.evento : null;
  const cliente = CLIENTI.some(c => c.id === x.cliente) ? x.cliente : null;
  /* le sessioni: un numero solo nei file di prima, un elenco adesso. Ordinate
     e senza doppioni, cosi' due file con le stesse sessioni sono lo stesso
     file e non si committa per niente. */
  const s = gwsDi(x.gws).filter(n => Number.isInteger(n) && n >= 0 && n <= 23);
  const gws = s.length ? s.filter((n, i) => s.indexOf(n) === i).sort((a, b) => a - b) : null;
  const giorno = typeof x.giorno === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.giorno)
                 && (gws != null || evento) ? x.giorno : null;
  if (evento && (!giorno || !cliente)) return null;
  const out = {
    id:     x.id,
    nome:   x.nome,
    desc:   typeof x.desc === 'string' ? x.desc : '',
    rank:   evento ? 'A' : RANKS.indexOf(x.rank) >= 0 ? x.rank : 'B',
    cliente: cliente,
    giorno: giorno,
    gws:    giorno && !evento ? gws : null,
    creata: typeof x.creata === 'string' ? x.creata : ''
  };
  if (evento) { out.evento = evento; out.ora = typeof x.ora === 'string' ? x.ora : ''; }
  /* il numero letto dal nome («20 outreach») e l'ora dell'ultima modifica */
  if (Number.isInteger(x.q) && x.q >= 1 && x.q <= GWQuantita.MAX) out.q = x.q;
  /* il numero fatto davvero, dal rapporto della sessione («40» di «20 outreach») */
  if (Number.isInteger(x.qFatto) && x.qFatto >= 1 && x.qFatto <= GWQuantita.MAX) out.qFatto = x.qFatto;
  if (typeof x.agg === 'string' && !isNaN(Date.parse(x.agg))) out.agg = x.agg;
  /* spuntata dal menu' senza giorno: quando, per sapere quando sparisce */
  if (!giorno && !evento && typeof x.fatta === 'string' && !isNaN(Date.parse(x.fatta))) out.fatta = x.fatta;
  return out;
}

/* Tutto quello che viaggia nel file, in una riga sola: task, piano, dieta,
   limiti, schede, routine e clienti. Due copie sono la stessa solo se e'
   uguale tutto. Prima si guardavano solo le task: una modifica alla routine,
   con le task ferme, passava per "gia' salvata" e non partiva mai. */
function fotoDati(x) {
  x = x || {};
  return JSON.stringify([(x.tasks || []).map(validTask), WK.contenuto(wkFile(x)),
                         validDieta(x.dieta), validLimiti(x.limiti), schedeDieta(x),
                         validRoutine(x.routine), validClienti(x.clienti)]);
}
const sameDati = (a, b) => fotoDati(a) === fotoDati(b);

/* Il piano dei workout: quello dell'app che sta nella tendina Workout, con le
   sue settimane, le preparazioni, le schede, le liste di tutti i giorni e la
   libreria degli esercizi. Nel file sta alla voce `wk`.

   Prima la Routine aveva un piano suo: due caselle per giorno (`workout`) e
   le schede mescolate a quelle della dieta (`schede`). Un file o un telefono
   di prima si converte qui, la prima volta che lo si legge, senza cambiare
   niente di quello che c'e' scritto: stessi workout negli stessi giorni,
   stesse schede. Gli integratori e le info restano alla dieta. */
const SCHEDE_DIETA = ['Supplements', 'Info'];

function wkDi(x) {
  if (x.wk && typeof x.wk === 'object') return WK.valida(x.wk);
  return WK.migra(x.workout, x.schede, SCHEDE_DIETA);
}

/* Le schede della dieta, e solo quelle. */
function schedeDieta(x) {
  const s = validSchede(x.schede);
  const out = {};
  for (const k of SCHEDE_DIETA) if (s[k]) out[k] = s[k];
  return out;
}

/* Il piano dei workout al suo posto, le schede della dieta al loro.

   Del piano il telefono tiene due copie: `wk`, quella su cui si lavora, che
   l'app e la giornata mostrano, e `wkPub`, quella pubblicata, l'unica che
   va nel file. Le modifiche ai workout restano nel telefono finche' non si
   preme Publish nell'editor: i salvataggi di task, routine e dieta scrivono
   il piano pubblicato, e cosi' un workout cambiato non fa un commit a ogni
   ritocco. */
function sistemaWk(x) {
  x.wk = wkDi(x);
  x.wkPub = x.wkPub && typeof x.wkPub === 'object' ? WK.valida(x.wkPub) : WK.valida(x.wk);
  x.schede = schedeDieta(x);
  delete x.workout;
}

/* Il piano come sta nel file: quello pubblicato, se il telefono lo tiene;
   per un file letto online, quello che c'e' scritto. */
const wkFile = x => x.wkPub && typeof x.wkPub === 'object' ? WK.valida(x.wkPub) : wkDi(x);

/* Ci sono modifiche ai workout non ancora pubblicate? */
const wkDaPubblicare = () => WK.contenuto(tstore.wk) !== WK.contenuto(tstore.wkPub);

/* Un limite e' due testi liberi: a sinistra la cosa, a destra il limite.
   Nessun tipo da scegliere: si scrive come si vuole, e la forma resta la stessa
   perche' a disporli e' la tabella, non il testo. */

/* I limiti che arrivano dal file. I file scritti prima avevano un 'tipo' e il
   valore senza la parolina davanti: si convertono, cosi' non si perde niente. */
function validLimiti(l) {
  if (!Array.isArray(l)) return [];
  const vecchio = { until: 'until ', max: 'max ' };
  return l.map(x => {
    if (!x || typeof x !== 'object') return null;
    let cosa = String(x.cosa == null ? '' : x.cosa).slice(0, 40).trim();
    let valore = String(x.valore == null ? '' : x.valore).slice(0, 40).trim();
    if (x.tipo) {
      if (x.tipo === 'stop' && !cosa) cosa = 'Nothing after';
      else if (vecchio[x.tipo]) valore = vecchio[x.tipo] + valore;
    }
    if (!cosa && !valore) return null;
    return { id: typeof x.id === 'string' && x.id ? x.id : newId(), cosa: cosa, valore: valore };
  }).filter(Boolean);
}

/* La dieta che arriva dal file: una casella per pasto, testo corto. */
function validDieta(w) {
  const out = {};
  if (!w || typeof w !== 'object') return out;
  for (const t of PASTI) {
    const v = String(w[t.id] == null ? '' : w[t.id]).slice(0, 120).trim();
    if (v) out[t.id] = v;
  }
  return out;
}

/* Le schede che arrivano dal file: per ogni nome, un elenco di esercizi (due
   testi liberi ciascuno) e il recupero. Le righe vuote non si tengono. */
/* La via dei gruppi, ripulita: al massimo quattro scatole una dentro l'altra,
   nomi corti, niente vuoti in mezzo. */
function viaGruppi(v) {
  const a = Array.isArray(v) ? v : (v ? [v] : []);
  return a.map(x => String(x == null ? '' : x).slice(0, 40).trim()).filter(Boolean).slice(0, 4);
}

function validSchede(w) {
  const out = {};
  if (!w || typeof w !== 'object') return out;
  for (const k of Object.keys(w)) {
    const nome = String(k).slice(0, 60).trim();
    if (!nome) continue;
    const v = w[k] || {};
    /* terza casella: la via dei gruppi in cui sta la riga, dal piu' esterno al
       piu' interno. Vuota vuol dire nessun gruppo, ed e' cosi' per tutte le
       righe scritte prima che i gruppi esistessero. Un nome solo, scritto senza
       elenco, vale come un gruppo solo. */
    /* quarta casella: la descrizione dell'esercizio, testo libero e piu' lungo.
       Le righe scritte prima non ce l'hanno e restano vuote. */
    const es = (Array.isArray(v.es) ? v.es : []).map(r => [
      String((Array.isArray(r) ? r[0] : '') || '').slice(0, 60).trim(),
      String((Array.isArray(r) ? r[1] : '') || '').slice(0, 60).trim(),
      viaGruppi(Array.isArray(r) ? r[2] : null),
      String((Array.isArray(r) ? r[3] : '') || '').slice(0, 2000)
    ]).filter(r => r[0] || r[1]);
    const rec = String(v.rec == null ? '' : v.rec).slice(0, 60).trim();
    if (es.length || rec) out[nome] = { es: es, rec: rec };
  }
  return out;
}

/* I pasti della giornata, nell'ordine in cui capitano. Uguali tutti i giorni:
   si prendono dalla routine standard, che li ha tutti. */
const PASTI = [
  { id: 'snack-mattina',    pasto: 'Morning snack',   t: '10:00 | Morning snack' },
  { id: 'pranzo',           pasto: 'Lunch',           t: '13:00 | Lunch' },
  { id: 'snack-pomeriggio', pasto: 'Afternoon snack', nome: 'PM', t: '21:00 | PM' },
  { id: 'cena',             pasto: 'Dinner',          t: '20:00 | Dinner' }
];

/* Le modifiche della routine per un giorno: per ogni tappa l'orario, il nome
   nuovo e le sottotappe nuove. Quello che arriva mal fatto si butta: una
   routine rotta spegnerebbe la giornata intera. */
function validTappeRt(t) {
  const res = {};
  if (!t || typeof t !== 'object') return res;
  for (const k of Object.keys(t)) {
    const o = t[k];
    if (!o || typeof o !== 'object') continue;
    const v = {};
    if (Number.isInteger(o.da) && o.da >= 0 && o.da < 1440) v.da = o.da;
    if (typeof o.nome === 'string' && o.nome.trim()) v.nome = o.nome.trim().slice(0, 80);
    if (typeof o.nota === 'string') v.nota = o.nota.slice(0, 2000);
    if (Number.isInteger(o.a) && o.a > 0 && o.a <= 1440) v.a = o.a;
    if (Number.isInteger(o.col) && o.col >= 0 && o.col <= 8) v.col = o.col;
    if (Number.isInteger(o.gws) && o.gws >= 0 && o.gws <= 11) v.gws = o.gws;
    /* la tappa tolta (via) e quella aggiunta a mano (nuova) devono passare:
       prima si buttavano, e alla riapertura la tolta tornava e l'aggiunta
       spariva. Una tappa nuova senza orario non saprebbe dove stare. */
    if (typeof o.via === 'boolean') v.via = o.via;
    if (o.nuova === true && v.da != null) v.nuova = true;
    if (v.da != null || v.nome || v.nota != null || v.via != null || v.nuova || v.a != null || v.col != null) res[k] = v;
  }
  return res;
}

/* La routine riscritta a mano per giorno della settimana, piu' il registro di
   cosa e' stato cambiato. Viaggia nel file delle task. */
function validRoutine(r) {
  /* v 3: la settimana intera, come la scrive l'editor. Senza settimana vale
     quella di fabbrica. v 2 (stanotte): la fabbrica piu' le modifiche scritte
     a mano giorno per giorno; se ce ne sono, diventano la settimana. Le
     modifiche della routine a tappe e sottotappe non si leggono. Il registro
     resta. */
  const out = { v: 3, week: null, log: [] };
  if (!r || typeof r !== 'object') return out;
  if (r.v === 3) out.week = validWeek(r.week);
  else if (r.v === 2 && r.giorni && typeof r.giorni === 'object') {
    const g = {};
    for (let n = 0; n <= 6; n++) {
      const v = validTappeRt(r.giorni[n]);
      if (Object.keys(v).length) g[n] = v;
    }
    if (Object.keys(g).length) out.week = validWeek(settimanaIniziale(g));
  }
  if (Array.isArray(r.log)) {
    out.log = r.log.filter(v => v && typeof v.t === 'string')
                   .map(v => ({ q: String(v.q || ''), t: String(v.t).slice(0, 200) }))
                   .slice(0, 200);
  }
  return out;
}

/* Anche quello che sta gia' nel telefono passa dal controllo, non solo quello
   che arriva dal file: cosi' un piano scritto da una versione precedente si
   converte all'apertura invece di restare a meta'. Sta qui e non piu' in alto
   perche' le tre funzioni hanno bisogno di PASTI e di newId. */
tstore.dieta   = validDieta(tstore.dieta);
tstore.limiti  = validLimiti(tstore.limiti);
sistemaWk(tstore);
tstore.routine = validRoutine(tstore.routine);
tstore.clienti = validClienti(tstore.clienti);
applicaClienti(tstore.clienti);

/* Le info erano un elenco a parte, con la loro finestra. Ora sono una scheda
   come gli integratori. Quello che c'era nell'elenco passa nella scheda la
   prima volta che l'app lo trova, e l'elenco resta vuoto. Vale sia per quello
   che sta nel telefono sia per quello che arriva dal file: si richiama dopo
   ogni lettura. Il nome sta qui perche' serve prima di tutto il resto. */
const INFO = 'Info';

function migraInfo() {
  if (!tstore.limiti.length) return false;
  const sc = tstore.schede[INFO] || { es: [], rec: '' };
  sc.es = sc.es.concat(tstore.limiti.map(x => [x.cosa, x.valore, []]));
  tstore.schede[INFO] = sc;
  tstore.limiti = [];
  return true;
}
if (migraInfo()) { tstore.dirty = true; saveLocal(); }
/* le righe della prima versione degli integratori entrano nella scheda, una
   volta sola, e poi l'elenco vecchio non serve piu' */
if (Array.isArray(tstore.vecchiInt)) {
  const sc = tstore.schede['Supplements'] || { es: [], rec: '' };
  for (const x of validLimiti(tstore.vecchiInt)) sc.es.push([x.cosa, x.valore, []]);
  if (sc.es.length) tstore.schede['Supplements'] = sc;
  delete tstore.vecchiInt;
  saveLocal();
}

/* Cosa si fa in quel workout, quel giorno: la casella del piano che vale in
   quella data (una preparazione in corso vince sul piano di sempre). */
function workoutDi(k, slot) {
  return WK.workoutDi(tstore.wk, k, slot);
}

/* Ogni scrittura nel telefono lascia l'ora. Serve a capire chi e' piu' recente
   fra quello che ha in memoria questa pagina e quello che c'e' scritto nel
   telefono: due copie della stessa app aperte insieme scrivono nello stesso
   posto, ma ognuna ha la sua memoria, e la memoria non si aggiorna da sola. */
function saveLocal() {
  tstore.stamp = Date.now();
  writeStore(TASKS_KEY, tstore);
}

/* Una pagina rimasta in secondo piano per ore ha in memoria la situazione di
   allora. Se nel frattempo un'altra copia dell'app ha scritto nel telefono,
   quella e' la buona: questa se la riprende invece di riscriverci sopra.
   Senza, la pagina che si sveglia salva il passato — ed e' cosi' che una
   giornata di lavoro puo' sparire. */
function ripescaLocale() {
  const v = readStore(TASKS_KEY);
  if (!v || !Array.isArray(v.tasks)) return false;
  /* la nostra memoria e' aggiornata a ogni nostra scrittura: se quello scritto
     nel telefono e' piu' recente, non l'abbiamo scritto noi */
  if (!(v.stamp > (tstore.stamp || 0))) return false;
  tstore = v;
  if (!Array.isArray(tstore.known)) tstore.known = [];
  tstore.dieta   = validDieta(tstore.dieta);
  tstore.limiti  = validLimiti(tstore.limiti);
  sistemaWk(tstore);
  tstore.routine = validRoutine(tstore.routine);
  tstore.clienti = validClienti(tstore.clienti);
  applicaClienti(tstore.clienti);
  return true;
}

/* Ripesca e ridisegna. Torna true se qualcosa e' cambiato. */
function sincronizzaLocale() {
  if (!ripescaLocale()) return false;
  render();
  paintDrawer();
  paintSalva();
  if ($('wdrawer').classList.contains('open')) paintW();
  wkRicarica();
  return true;
}

/* Ogni modifica passa di qui: si segna, e compare Salva. */
function touch() {
  tstore.dirty = true;
  stampa();
  saveLocal();
  paintSalva();
  paintSync();
  if (salvaAuto) salvaAuto.cambio();
}

/* L'ora dell'ultima modifica (agg) di ogni task e di ogni sezione del file:
   serve a unire due copie senza perdere niente (gw-unisci.js). Si capisce
   cosa e' cambiato dall'impronta: un numero ricavato dal contenuto.
   Con soloImpronte (dopo aver preso una copia da fuori) si rifanno solo le
   impronte, senza dare l'ora di adesso a quello che e' arrivato. */
const impronta = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const sezioniFile = () => ({ wk: WK.daFile(tstore.wkPub), dieta: tstore.dieta, limiti: tstore.limiti,
                             schede: tstore.schede, routine: tstore.routine, clienti: tstore.clienti || null });
function stampa(soloImpronte) {
  const ora = new Date().toISOString();
  const imp = (tstore.impronte && tstore.impronte.t) ? tstore.impronte : { t: {}, s: {} };
  const nuove = { t: {}, s: {} };
  if (!tstore.agg || typeof tstore.agg !== 'object') tstore.agg = {};
  if (!Array.isArray(tstore.tolti)) tstore.tolti = [];
  const vive = new Set();
  for (const x of tstore.tasks) {
    const c = Object.assign({}, x); delete c.agg;
    const f = impronta(JSON.stringify(c));
    nuove.t[x.id] = f;
    vive.add(x.id);
    if (!x.agg) x.agg = ora;
    else if (!soloImpronte && imp.t[x.id] !== undefined && imp.t[x.id] !== f) x.agg = ora;
  }
  /* una task tornata (Annulla) non e' piu' tolta */
  tstore.tolti = tstore.tolti.filter(x => !vive.has(x.id));
  if (!soloImpronte) {
    for (const id of Object.keys(imp.t)) {
      if (!vive.has(id)) tstore.tolti.push({ id: id, tolto: true, agg: ora });
    }
  }
  const sez = sezioniFile();
  for (const k of Object.keys(sez)) {
    const f = impronta(JSON.stringify(sez[k]));
    nuove.s[k] = f;
    /* una sezione senza ora (un file di prima) prende l'ora della migrazione */
    if (!tstore.agg[k]) { tstore.agg[k] = ora; continue; }
    if (soloImpronte) continue;
    if (imp.s[k] !== f) tstore.agg[k] = ora;
  }
  tstore.impronte = nuove;
}

/* Le cancellazioni e le ore arrivate da fuori: solo la forma buona */
const validTolti = v => (Array.isArray(v) ? v : [])
  .filter(x => x && typeof x.id === 'string' && x.tolto === true && !isNaN(Date.parse(x.agg)))
  .map(x => ({ id: x.id, tolto: true, agg: x.agg }));
function validAgg(v) {
  const out = {};
  if (v && typeof v === 'object') for (const k of GWUnisci.SEZIONI) if (typeof v[k] === 'string' && !isNaN(Date.parse(v[k]))) out[k] = v[k];
  return out;
}

/* Una sezione presa dalla copia di fuori, nella forma buona */
function prendiSezione(data, sez) {
  if (sez === 'wk') {
    const piano = wkDi(data);
    if (!wkDaPubblicare()) tstore.wk = WK.valida(piano);
    tstore.wkPub = piano;
    delete tstore.workout;
  }
  else if (sez === 'dieta')   tstore.dieta = validDieta(data.dieta);
  else if (sez === 'limiti')  tstore.limiti = validLimiti(data.limiti);
  else if (sez === 'schede')  tstore.schede = schedeDieta(data);
  else if (sez === 'routine') { tstore.routine = validRoutine(data.routine); settimanaCambiata(); }
  else if (sez === 'clienti') { tstore.clienti = validClienti(data.clienti); applicaClienti(tstore.clienti); }
}

/* La copia del telefono ha modifiche e online ce n'e' un'altra: si uniscono
   (piano 3.5). Le task per id con l'agg piu' recente, le cancellazioni
   restano 30 giorni, ogni sezione intera con l'agg piu' recente. */
function uniscoDaFuori(data) {
  const aggR = validAgg(data.agg), aggL = tstore.agg || {};
  /* i clienti prima: una task tiene il suo cliente solo se il cliente esiste */
  if (GWUnisci.piuNuovo(aggR.clienti, aggL.clienti) || (!tstore.clienti && data.clienti)) prendiSezione(data, 'clienti');
  const remote = Array.isArray(data.tasks) ? data.tasks.map(validTask).filter(Boolean) : [];
  const u = GWUnisci.unisciTasks({ tasks: tstore.tasks, tolti: tstore.tolti, agg: {} },
                                 { tasks: remote, tolti: validTolti(data.tolti), agg: {} });
  tstore.tasks = u.tasks;
  tstore.tolti = u.tolti;
  for (const sez of GWUnisci.SEZIONI) {
    if (sez === 'clienti') continue;
    if (GWUnisci.piuNuovo(aggR[sez], aggL[sez])) { prendiSezione(data, sez); tstore.agg[sez] = aggR[sez]; }
  }
  if (aggR.clienti && GWUnisci.piuNuovo(aggR.clienti, aggL.clienti)) tstore.agg.clienti = aggR.clienti;
  migraInfo();
  stampa(true);
}

/* A mezzanotte le task lasciate indietro tornano nel serbatoio: il giorno
   passato resta contato com'era, non fatta. Quelle fatte restano nel loro
   giorno finche' e' in finestra, poi passano in archivio, da dove le legge lo
   storico del mese. */
function tidyTasks() {
  const t0 = dayKey(today());
  const win = windowKeys();
  let changed = false;
  const toccati = new Set();

  tstore.tasks = tstore.tasks.filter(x => {
    /* un evento del calendario vive quanto la finestra, e
       solo finche' esiste su Google: cancellato la', qui non ha piu' niente a
       cui appartenere. Se il calendario non copre quel giorno non si tocca:
       assente non vuol dire cancellato. */
    if (x.evento) {
      if (win.indexOf(x.giorno) < 0 || (isCovered(x.giorno) && !eventoDi(x))) {
        changed = true;
        return false;
      }
      return true;
    }
    if (fattaMenu(x)) {
      if (fattaDaPoco(x)) return true;
      const k = dayKey(new Date(x.fatta));
      if (!archivio[k]) archivio[k] = [];
      archivio[k].push({ nome: x.nome, rank: x.rank, gws: null });
      toccati.add(k);
      changed = true;
      return false;
    }
    if (!x.giorno) return true;
    if (taskFatta(x, dayChecks(x.giorno))) {
      /* tolta da un rapporto, rimessa a mano nel blocco e poi fatta: non e'
         piu' fra le lasciate indietro di quel giorno */
      const mm = mancate[x.giorno];
      if (mm && mm.some(m => m.id === x.id)) {
        mancate[x.giorno] = mm.filter(m => m.id !== x.id);
        if (!mancate[x.giorno].length) delete mancate[x.giorno];
        toccati.add(x.giorno);
        changed = true;
      }
      if (win.indexOf(x.giorno) >= 0) return true;
      if (!archivio[x.giorno]) archivio[x.giorno] = [];
      archivio[x.giorno].push({ nome: x.nome, rank: x.rank, gws: x.gws });
      toccati.add(x.giorno);
      changed = true;
      return false;
    }
    if (x.giorno < t0) {
      /* Finito il giorno, una task non spuntata torna nel serbatoio senza
         giorno e senza sessione: la si rimette in calendario a mano, se serve.
         Il giorno passato la ricorda con la riga grigia, non spuntabile. */
      /* gia' fra le mancate di quel giorno (tolta da un rapporto e rimessa a
         mano): una volta sola */
      if (!mancate[x.giorno]) mancate[x.giorno] = [];
      if (!mancate[x.giorno].some(m => m.id === x.id)) mancate[x.giorno].push({ id: x.id, nome: x.nome, rank: x.rank, gws: x.gws });
      toccati.add(x.giorno);
      x.giorno = null; x.gws = null; delete x.fatta; changed = true;
    }
    return true;
  });

  if (changed) {
    writeStore(ARCHIVIO_KEY, archivio);
    writeStore(MANCATE_KEY, mancate);
    toccati.forEach(segnaLog);
    touch();
  }
}

/* Una sessione gia' chiusa che riceve una task non e' piu' finita: si riapre,
   cosi' la task si puo' spuntare e non nasce gia' contata come fatta. */
function riapriSessione(x) {
  if (!x.giorno) return;
  for (const g of gwsDi(x.gws)) {
    const t = routineFor(x.giorno).find(r => r.gws === g);
    if (t && dayChecks(x.giorno)[t.id]) setCheck(x.giorno, t.id, false);
  }
}

/* Le spunte di una task dove sta adesso: si tolgono quando cambia giorno,
   quando torna nel serbatoio e quando la task viene eliminata. */
function togliSpunte(x) {
  if (!x.giorno) return;
  for (const g of gwsDi(x.gws)) setCheck(x.giorno, chiaveTask(x, g), false);
}

/* ------------------------------------------------------------- menu' ---- */

/* Il filtro "Calendar": acceso, gli eventi del calendario a cui si e' dato un
   cliente entrano nel menu', con giorno e ora, primi fra i rank A. Spento, nel
   menu' non esistono: stanno gia' nella giornata. Si ricorda. */
/* Piano e dieta si possono spegnere: la tabella resta scritta, ma sotto le
   tappe non compare niente. E' una preferenza di questo schermo, quindi sta nel
   telefono e non nel file: spegnerla qui non accende il tasto Salva. */
const MOSTRA_KEY = 'gwork-mostra-v1';
let mostra = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(MOSTRA_KEY) || 'null');
    if (v && typeof v === 'object')
      return { w: v.w !== false, d: v.d !== false, mw: !!v.mw, md: !!v.md, sch: !!v.sch,
               off: (Array.isArray(v.off) ? v.off : []).map(String) };
  } catch (e) { /* si parte accesi, e senza i campi per scrivere */ }
  return { w: true, d: true, mw: false, md: false, sch: false, off: [] };
})();
function salvaMostra() {
  try { localStorage.setItem(MOSTRA_KEY, JSON.stringify(mostra)); } catch (e) {}
}
/* i campi per scrivere si vedono solo con l'interruttore Edit acceso: di norma
   il pannello e' una cosa da leggere */
const modifica = () => mostra.md;

const CALENDAR_KEY = 'gwork-calendar-v1';
let calendar = (() => {
  try { return localStorage.getItem(CALENDAR_KEY) === '1'; } catch (e) { return false; }
})();

/* La spunta "Scheduled" del menu': accesa fa vedere anche le task gia' messe
   su un giorno, spenta lascia solo il serbatoio. Resta com'e' stata lasciata,
   anche chiudendo l'app. */
const SCHED_KEY = 'gwork-sched-v1';
let vedeSchedulate = (() => {
  try { return localStorage.getItem(SCHED_KEY) === '1'; } catch (e) { return false; }
})();

function openMenu(on) {
  $('drawer').classList.toggle('open', on);
  $('velo').hidden = !on;
  document.body.classList.toggle('menu-open', on);
  $('menuBtn').setAttribute('aria-expanded', on ? 'true' : 'false');
  if (on) paintDrawer();
}

function whenText(x) {
  const t0 = today();
  const lab = x.giorno === dayKey(t0)            ? 'oggi'
            : x.giorno === dayKey(shift(t0, 1))  ? 'domani'
            : x.giorno === dayKey(shift(t0, -1)) ? 'ieri'
            : fraQuanti(x.giorno) > 0            ? 'fra ' + fraQuanti(x.giorno) + ' giorni'
            : fmtDate.format(new Date(x.giorno + 'T00:00:00'));
  return lab + ' · ' + (x.evento ? x.ora
                                 : gwsDi(x.gws).map(g => nomeSessione(x.giorno, g)).join(' + '));
}

/* Una riga del menu' (o dell'elenco da cui pescare, senza i tre puntini). */
function trowNode(x, pick) {
  /* il colore del bordino: verde se e' una task messa su un giorno, blu se e'
     un evento del calendario, rosso se quell'evento cade in finestra protetta —
     gli stessi colori che ha nella giornata */
  const ev = x.evento ? eventoDi(x) : null;
  const li = el('li', 'trow' + (x.evento ? (ev && ev.alarm ? ' evento alarm' : ' evento')
                                         : x.giorno ? ' sched' : ''));
  li.dataset.task = x.id;

  const riga = li;

  if (!pick) {
    /* la casella per spuntarla senza aprirla: sta fuori dall'area che apre
       l'editor, cosi' un tocco storto non fa l'una per l'altra */
    const i = el('input', 'tcheck');
    i.type = 'checkbox';
    i.dataset.tcheck = x.id;
    i.checked = fattaMenu(x) || !!(x.giorno && (x.evento ? chiaviEvento(x).every(kk => dayChecks(x.giorno)[kk])
                                         : taskFatta(x, dayChecks(x.giorno))));
    i.disabled = !!(x.giorno && !isEditable(x.giorno));
    i.setAttribute('aria-label', 'Segna fatta');
    riga.appendChild(i);
  }
  riga.appendChild(el('span', 'rank r' + x.rank, x.rank));
  riga.appendChild(el('span', 'tname', titoloEvento(x)));
  if (x.giorno) riga.appendChild(el('span', 'twhen', whenText(x)));
  if (!pick) {
    const b = el('button', 'more', '⋯');
    b.type = 'button';
    b.dataset.task = x.id;
    b.setAttribute('aria-label', 'Modifica la task');
    riga.appendChild(b);
  }
  return li;
}

/* Il menu': A, B, C. Di base solo il serbatoio; con l'interruttore anche le
   schedulate, col bordino giallo. */
/* Quali clienti sono aperti nel menu'. Piu' di uno alla volta: aprendone uno
   gli altri restano come stanno, l'elenco si allunga e si scorre. */
let cliAperti = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(CLIAPERTI_KEY));
    return new Set(Array.isArray(v) ? v : []);
  } catch (e) { return new Set(); }
})();

/* Quali delle due tendine sono aperte. Chiuse tutte e due, il menu' comincia
   con due righe sole. */
let rootAperte = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(CLIROOT_KEY));
    return new Set(Array.isArray(v) ? v : []);
  } catch (e) { return new Set(); }
})();

function salvaAperti() {
  try {
    localStorage.setItem(CLIAPERTI_KEY, JSON.stringify([...cliAperti]));
    localStorage.setItem(CLIROOT_KEY, JSON.stringify([...rootAperte]));
  } catch (e) {}
}

/* L'ordine dei gruppi e' quello di CLIENTI, con le task senza cliente in
   fondo. Dentro un gruppo l'ordine resta quello di sempre: prima il rank. */
/* Tutti i clienti compaiono sempre, anche quelli senza niente dentro: l'elenco
   e' anche la mappa di chi si sta seguendo. Le task senza cliente qui non
   entrano: stanno nel serbatoio qui sotto, che le mostra tutte. */
function gruppiCliente(list, mie) {
  return CLIENTI.filter(c => !!c.mia === mie).map(c => ({
    g: { k: c.id, nome: c.nome, tag: c.tag },
    tasks: list.filter(x => x.cliente === c.id).sort(byMenu)
  }));
}

/* Il menu' e il pescone della sessione mostrano lo stesso elenco, diviso allo
   stesso modo: prima le due tendine dei clienti, poi i blocchi per rank
   separati da una linea, e dentro ogni blocco le task dello stesso cliente
   insieme. Cambia solo cosa si vede — nel pescone tutto, senza interruttori —
   e cosa succede toccando una riga. */
/* Un elenco di task diviso per cliente: il nome una volta sola sopra il suo
   gruppo, e chi non ha cliente per primo. L'ordine dei gruppi e' quello della
   prima task di ognuno, cioe' sempre per data. */
function bloccoPerCliente(box, l, pick) {
  const ordine = [], per = new Map();
  for (const x of l) {
    const c = x.cliente || '';
    if (!per.has(c)) { per.set(c, []); ordine.push(c); }
    per.get(c).push(x);
  }
  /* quelle senza cliente per prime: non hanno un nome sopra, e sotto il nome
     di un cliente ci deve stare solo roba sua */
  ordine.sort((a, b) => (a ? 1 : 0) - (b ? 1 : 0));
  for (const c of ordine) {
    if (c) box.appendChild(el('p', 'grpsub', clienteCorto(c)));
    const ul = el('ul', 'trows');
    for (const x of per.get(c)) ul.appendChild(trowNode(x, pick));
    box.appendChild(ul);
  }
}

/* Gli eventi del calendario da oggi a fra sette giorni, in forma di riga:
   quelli a cui si e' gia' dato un cliente sono la riga vera che sta nel file,
   gli altri una copia usa e getta, solo da guardare. */
function eventiFinestra() {
  const out = [];
  const t0 = today();
  for (let n = 0; n <= 7; n++) {
    const k = dayKey(shift(t0, n));
    if (!isCovered(k)) continue;
    const raw = cal.days[k];
    if (!Array.isArray(raw)) continue;
    for (const v of raw) {
      const e = prepEvent(v, k);
      out.push(findTask('ev:' + e.id) || {
        id: 'ev:' + e.id, evento: e.id, giorno: k, nome: e.title,
        ora: e.txt, rank: 'A', cliente: null, desc: ''
      });
    }
  }
  return out;
}

/* Una cosa gia' messa su un giorno e' fatta se nel suo giorno e' spuntata: la
   task in tutte le sue sessioni, l'evento in tutte le tappe che attraversa. */
function schedFatta(x) {
  const c = dayChecks(x.giorno);
  return x.evento ? chiaviEvento(x).every(k => c[k]) : taskFatta(x, c);
}

function paintLista(box, opt) {
  const pick = !!opt.pick;
  const vedeSched = !!opt.tutte;
  const vedeCal = !!opt.cal;
  box.textContent = '';
  /* le task del serbatoio, o anche le schedulate. Nei blocchi RANK qui sotto
     gli eventi del calendario entrano solo col filtro Calendar; dentro un
     cliente ci sono sempre, come le schedulate. */
  /* Nel pescone quello che e' gia' su un giorno e non e' ancora spuntato sta in
     cima, sotto le tendine dei clienti, senza tendina sua: il bordino colorato
     basta a riconoscerlo. Quello gia' spuntato non c'e', come nel menu'. */
  const schedPrima = !!opt.schedPrima;
  /* Nel pescone ci sono anche gli eventi del calendario di oggi e dei sette
     giorni dopo, non solo quelli a cui si e' dato un cliente: sono gia'
     collocati, di li' non si pesca niente. Nel menu' invece restano come
     prima, sotto il filtro Calendar. */
  /* Nel pescone, degli eventi della settimana prossima restano solo i rossi
     (quelli in finestra protetta): gli altri tornano quando quella settimana
     diventa la corrente. La settimana va da lunedi' a domenica. */
  const t0 = today();
  const fineSett = dayKey(shift(t0, (7 - t0.getDay()) % 7));
  const evSched = opt.calSched
    ? eventiFinestra().filter(x => x.giorno <= fineSett || (eventoDi(x) || {}).alarm)
    : [];
  /* Una task rimasta indietro non e' "gia' collocata": il suo giorno e' passato.
     Resta nel serbatoio, col bordino verde e la scritta del giorno, che dicono
     dov'e' ancora spuntabile. */
  const sched = schedPrima ? tstore.tasks.filter(x => !x.evento && x.giorno && !restaIndietro(x)).concat(evSched) : [];
  const prima = sched.filter(x => !schedFatta(x));
  const inPrima = new Set(prima.map(x => x.id));
  /* Quello che e' fatto se ne va: la task spuntata dal menu' resta un'ora nel
     menu', quella messa su un giorno e l'evento spariscono appena spuntati.
     Nel pescone vale lo stesso, e una task gia' fatta dal menu' non si pesca. */
  const vivo = x => fattaMenu(x) ? !pick && fattaDaPoco(x)
                                 : !x.giorno || !schedFatta(x);
  const list = tstore.tasks.filter(x => !x.evento && (vedeSched || !x.giorno || restaIndietro(x)) && !inPrima.has(x.id) && vivo(x));
  const eventi = opt.calSched ? [] : tstore.tasks.filter(x => x.evento);
  /* Col filtro Calendar nel menu' si vedono gli eventi da oggi a fra sette
     giorni, anche quelli senza cliente, piu' quelli col cliente che stanno
     fuori da quella finestra. */
  /* Nel pescone gli eventi ci sono gia', fra le cose gia' collocate in cima:
     il filtro qui li metterebbe una seconda volta. */
  let evs = [];
  if (vedeCal && !opt.calSched) {
    evs = eventiFinestra();
    const visti = new Set(evs.map(x => x.id));
    evs = evs.concat(eventi.filter(x => !visti.has(x.id))).filter(vivo);
  }
  const tutto = list.concat(evs);
  /* Dentro un cliente si vede sempre tutto: il serbatoio e anche quello che e'
     gia' su un giorno, che si riconosce dal bordino verde. L'interruttore delle
     schedulate vale per i blocchi RANK qui sotto, non per i clienti: aprire un
     cliente e' gia' chiedere di vedere le sue cose. */
  const perCli = tstore.tasks.filter(x => !x.evento).concat(eventi).filter(vivo);
  /* Quello che si e' gia' letto dentro un cliente aperto non si ripete nei
     blocchi RANK: aprire un cliente e' gia' averlo guardato. Chiuso il cliente,
     le sue task tornano sotto. */
  const gia = new Set();

  /* Nel pescone le due tendine stanno su una riga sola: la' lo spazio in
     altezza e' poco e due righe intere se lo mangiavano. Nel menu' restano
     una sopra l'altra come sempre. */
  const riga = opt.riga ? el('div', 'radici') : null;
  if (riga) box.appendChild(riga);

  for (const rad of RADICI) {
    const gruppi = gruppiCliente(perCli, rad.mie);
    if (!gruppi.length) continue;
    const aperta = rootAperte.has(rad.k);

    const r = el('button', 'grp grpcli grproot' + (rad.oro ? ' oro' : '') + (aperta ? ' open' : ''));
    r.type = 'button';
    r.dataset.root = rad.k;
    r.setAttribute('aria-expanded', aperta ? 'true' : 'false');
    r.appendChild(el('span', 'grpfrec', aperta ? '\u25be' : '\u25b8'));
    r.appendChild(el('span', 'grpnome', rad.nome));
    (riga || box).appendChild(r);

    for (const o of aperta ? gruppi : []) {
      const open = cliAperti.has(o.g.k);
      const h = el('button', 'grp grpcli grpfiglio' + (open ? ' open' : ''));
      h.type = 'button';
      h.dataset.cli = o.g.k;
      h.setAttribute('aria-expanded', open ? 'true' : 'false');
      h.appendChild(el('span', 'grpfrec', open ? '\u25be' : '\u25b8'));
      h.appendChild(el('span', 'grpnome', o.g.nome));
      if (o.g.tag) h.appendChild(el('span', 'grptag', o.g.tag));
      box.appendChild(h);
      if (!open) continue;
      if (!o.tasks.length) {
        box.appendChild(el('p', 'vuoto vuotocli', 'Nessuna task'));
        continue;
      }
      const ul = el('ul', 'trows');
      for (const x of o.tasks) { gia.add(x.id); ul.appendChild(trowNode(x, pick)); }
      box.appendChild(ul);
    }
  }

  /* Nel pescone, subito sotto le tendine dei clienti: quello che e' gia' su un
     giorno e non e' ancora spuntato, dal piu' vicino. */
  if (schedPrima) {
    const l = prima.filter(x => !gia.has(x.id)).sort(byMenu);
    if (l.length) {
      if (box.childNodes.length) box.appendChild(el('div', 'rankgap'));
      bloccoPerCliente(box, l, pick);
    }
  }

  /* Sotto le tendine, il resto diviso per rank come e' sempre stato. Quello che
     si e' gia' visto dentro un cliente aperto non si ripete qui: si guarda una
     cosa sola per volta. Chiuso il cliente, le sue task tornano. */
  for (const r of RANKS) {
    const l = tutto.filter(x => x.rank === r && !gia.has(x.id)).sort(byMenu);
    if (!l.length) continue;
    /* I blocchi restano separati, ma la scritta RANK non c'e' piu': la lettera
       sta gia' sulla pastiglia di ogni task, e senza quella riga i nomi dei
       clienti si leggono di fila. Fra un blocco e l'altro, una linea. */
    if (box.childNodes.length) box.appendChild(el('div', 'rankgap'));
    /* dentro il rank, le task dello stesso cliente stanno insieme */
    bloccoPerCliente(box, l, pick);
  }


  /* la scritta di vuoto vale per quello che si vede: con la tendina delle
     schedulate piena, vuoto non lo e' */
  if (!tutto.length && !prima.length) box.appendChild(el('p', 'vuoto', vedeSched ? 'Nessuna task' : 'Raccolta vuota'));
}

function paintDrawer() {
  /* Nel menu' non c'e' nessuna tendina SCHEDULED: le task gia' messe su un
     giorno le comanda la spunta "Scheduled", e basta quella. Le due tendine
     dei clienti restano su una riga sola, come nel pescone. */
  paintLista($('drawerList'), { pick: false, tutte: vedeSchedulate,
                                cal: calendar, riga: true });
  paintSync();
}

/* Il menu' si apre e si chiude anche con il dito. Entra da destra, quindi il
   dito va a sinistra per aprirlo e a destra per chiuderlo.

   Il gesto vale da qualunque punto dello schermo. Partire dal bordo destro non
   funziona: su Android quella striscia e' della navigazione di sistema, e il
   dito che parte da li' fa "indietro" prima che la pagina se ne accorga.

   Per non aprirlo per sbaglio mentre si scorre l'elenco, il movimento deve
   essere lungo e deciso: almeno 70 pixel, e almeno una volta e mezza piu'
   orizzontale che verticale. Con una finestra aperta il gesto e' spento.

   Sopra l'app dei workout i tocchi restano nella sua cornice: e' lei a passare
   qui l'inizio e la fine del gesto, con le sue coordinate. Conta solo quanto
   corre il dito, quindi vanno bene lo stesso. */
const CORSA = 70;               /* quanto deve correre il dito per contare */
const DECISO = 1.5;             /* quanto dev'essere piu' orizzontale che verticale */
let gx0 = 0, gy0 = 0, gValido = false;

function gestoInizio(x, y, ok) {
  /* con l'editor dei workout aperto il dito serve all'editor */
  gValido = ok && !$('wdrawer').classList.contains('ed-largo');
  gx0 = x;
  gy0 = y;
}

function gestoFine(x, y) {
  if (!gValido) return;
  gValido = false;
  const dx = x - gx0;
  const dy = y - gy0;
  if (Math.abs(dx) < CORSA || Math.abs(dx) < Math.abs(dy) * DECISO) return;
  const aperto  = $('drawer').classList.contains('open');
  const apertoW = $('wdrawer').classList.contains('open');
  /* Verso sinistra il Menu Task, verso destra il piano. Col Menu Task aperto,
     il gesto contrario lo chiude. Col piano aperto il gesto scorre fra le due
     sezioni, e solo dall'ultima chiude: Workout -> Diet -> chiuso, e
     all'indietro Diet -> Workout. */
  if (aperto) { if (dx > 0) openMenu(false); return; }
  if (apertoW) {
    if (dx < 0) { if (wTab === 'w') setTab('d'); else openW(false); }
    else if (wTab === 'd') setTab('w');
    return;
  }
  if (dx < 0) openMenu(true); else openW(true);
}

document.addEventListener('touchstart', ev => {
  const t = ev.touches[0];
  /* La fila delle pastiglie scorre di lato per conto suo: li' dentro il dito
     sposta le pastiglie, non cambia sezione. */
  gestoInizio(t.clientX, t.clientY,
              ev.touches.length === 1 && !document.querySelector('dialog[open]')
              && !(ev.target.closest && ev.target.closest('.chiprow')));
}, { passive: true });

document.addEventListener('touchend', ev => {
  gestoFine(ev.changedTouches[0].clientX, ev.changedTouches[0].clientY);
}, { passive: true });

/* ------------------------------------------- workout e dieta: la tendina ---- */

/* Una riga di tabella: le celle in ordine, ognuna con le sue classi. */
function tabRiga(celle, cls) {
  const r = el('div', 'tabr' + (cls ? ' ' + cls : ''));
  for (const c of celle) {
    const d = el('div', 'tabc' + (c.cls ? ' ' + c.cls : ''), c.t);
    if (c.k) d.dataset.cella = c.k;
    r.appendChild(d);
  }
  return r;
}

/* Scrivendo in una casella si aggiorna solo la sua cella nella tabella: rifare
   la tabella intera cancellerebbe quello che si sta scrivendo accanto. */
function aggiornaCella(k, v) {
  const c = $('wlist').querySelector('.tabc[data-cella="' + k + '"]');
  if (!c) return;
  c.textContent = v || '—';
  c.classList.toggle('vuota', !v);
}

/* Il pannello ha due sezioni: i workout e la dieta. */
let wTab = 'w';

function openW(on) {
  /* chiudendo con l'editor dei workout aperto, l'editor si chiude e salva */
  if (!on) { const a = wkApp(); if (a && a.edAperto()) a.edChiudi(); }
  $('wdrawer').classList.toggle('open', on);
  $('velo').hidden = !on;
  document.body.classList.toggle('menu-open', on);
  if (on) { paintSwitch(); paintW(); riportaSu(); }
}

/* Un pasto toccato: due scelte, sotto il dito. */
function cambiaPasto(id, riga) {
  const k = giornoDieta();
  const t = PASTI.find(v => v.id === id);
  if (!t) return;
  const oggi = k === dayKey(today()) ? 'Solo oggi' : 'Solo il ' + fmtDate.format(new Date(k + 'T00:00:00'));
  apriTendina(riga, [{ k: 'oggi', lab: oggi }, { k: 'sempre', lab: 'Sempre' }], v => {
    const fisso = tstore.dieta[id] || '';
    const cd = cambiDate[k];
    const ora = GWDate.pastoDel(cd, id, fisso);
    chiediCampi(nomePasto(t) + ' · ' + (v === 'oggi' ? oggi.toLowerCase() : 'sempre'),
      [{ k: 'x', lab: v === 'oggi' ? 'Cosa mangi (vuoto: torna la dieta fissa)' : 'Cosa mangi', tipo: 'text', val: v === 'oggi' ? ora.testo : fisso }],
      r => {
        const testo = String(r.x || '').slice(0, 120).trim();
        if (v === 'sempre') {
          const prima = fisso;
          if (testo === prima) return;
          if (testo) tstore.dieta[id] = testo; else delete tstore.dieta[id];
          touch(); render(); paintW();
          mostraUndo('Dieta cambiata: ' + nomePasto(t), () => {
            if (prima) tstore.dieta[id] = prima; else delete tstore.dieta[id];
            touch(); render(); paintW();
          });
          return;
        }
        const prima = cd && cd.dieta ? Object.assign({}, cd.dieta) : {};
        const d = Object.assign({}, prima);
        if (testo && testo !== fisso) d[id] = testo; else delete d[id];
        salvaCambiData(k, { dieta: d });
        render(); paintW();
        mostraUndo((testo && testo !== fisso ? 'Solo quel giorno: ' : 'Torna la dieta fissa: ') + nomePasto(t), () => {
          salvaCambiData(k, { dieta: prima }); render(); paintW();
        });
      });
  });
}

/* La linguetta Dieta si apre sul pasto piu' vicino all'ora di adesso. */
function dietaSulPasto() {
  const m = minutiAdesso();
  const l = pastiInOrdine(giornoDieta());
  if (!l.length) return;
  const o = l.reduce((a, b) => Math.abs(b.min - m) < Math.abs(a.min - m) ? b : a);
  const r = document.querySelector('#wlist [data-pasto-riga="' + o.t.id + '"]');
  if (r) { r.classList.add('vicino'); r.scrollIntoView({ block: 'nearest' }); }
}

function setTab(t) {
  if (t !== 'w') { const a = wkApp(); if (a && a.edAperto()) a.edChiudi(); }
  wTab = t;
  $('tabW').classList.toggle('on', t === 'w');
  $('tabD').classList.toggle('on', t === 'd');
  $('tabW').setAttribute('aria-pressed', t === 'w' ? 'true' : 'false');
  $('tabD').setAttribute('aria-pressed', t === 'd' ? 'true' : 'false');
  paintSwitch();
  paintW();
  riportaSu();
  if (t === 'd') dietaSulPasto();
}

/* Nella sezione Workout il bottone apre l'editor dell'app; nella dieta
   accende e spegne i campi, come sempre. */
function paintSwitch() {
  $('wMostra').checked = wTab === 'w' ? mostra.w : mostra.d;
  const b = $('wMod');
  const on = wTab === 'd' && modifica();
  b.textContent = wTab === 'w' ? 'Modifica' : on ? 'Fine' : 'Modifica';
  b.classList.toggle('on', on);
}

$('wMostra').addEventListener('change', e => {
  if (wTab === 'w') mostra.w = e.target.checked; else mostra.d = e.target.checked;
  salvaMostra();
  render();
});

$('wMod').addEventListener('click', () => {
  if (wTab === 'w') { const a = wkApp(); if (a) a.edApri(); return; }
  mostra.md = !mostra.md;
  salvaMostra();
  paintSwitch();
  paintW();
});

$('tabW').addEventListener('click', () => setTab('w'));
$('tabD').addEventListener('click', () => setTab('d'));

/* Ridisegnare il pannello lo rifa' da zero, e da zero vuol dire anche in cima:
   toccare una pastiglia o aprire una scheda in fondo all'elenco riportava su.
   Qui la posizione si segna prima e si rimette dopo. Aprendo il pannello o
   cambiando sezione si torna in cima lo stesso: la' `riportaSu` viene dopo. */
function paintW() {
  const box = $('wlist');
  const y = box.scrollTop;
  disegnaW();
  const max = Math.max(0, box.scrollHeight - box.clientHeight);
  wY = Math.min(y, max);
  box.scrollTop = wY;
}

/* Dove sta il pannello nello scorrimento: lo legge chi ridisegna, per rimetterlo
   com'era, e chi nasconde la riga degli interruttori. */
let wY = 0;

/* La dieta si disegna qui; i workout sono l'app nella cornice, che si carica
   la prima volta che serve e da li' in poi resta viva. */
function disegnaW() {
  const w = wTab === 'w';
  $('wlist').hidden = w;
  $('wframe').hidden = !w;
  if (!w) return paintD();
  const f = $('wframe');
  if (!f.getAttribute('src')) f.src = 'workout/index.html';
  const a = wkApp();
  if (a) a.paintW();
}

/* ------------------------------------------- l'app dei workout, incorporata --- */

/* L'app della cornice, quando e' pronta; prima null. */
function wkApp() {
  const f = document.getElementById('wframe');
  try { return (f && f.contentWindow && f.contentWindow.wkApi) || null; } catch (e) { return null; }
}

/* Il piano e' cambiato sotto l'app (letto online, o scritto da un'altra copia
   della Routine): l'app si ridisegna sul piano nuovo. */
function wkRicarica() {
  const a = wkApp();
  if (a) a.ricarica();
}

/* Scorrendo l'app in giu' la riga della spunta si ritira, come per la dieta;
   risalendo torna. In fondo alla pagina non si muove. */
let wYf = 0;
function wkScorri(y, fine) {
  const sw = $('wdrawer').querySelector('.wswitch');
  if (!fine) {
    if (y > wYf + 4 && y > 24) sw.classList.add('via');
    else if (y < wYf - 4 || y <= 4) sw.classList.remove('via');
  }
  wYf = y;
}

/* Una modifica ai workout: resta nel telefono, la giornata la mostra subito,
   e nell'editor si accende Publish. Non accende Save: non e' un salvataggio
   della Routine. */
function wkCambio() {
  /* niente piu' Publish: il piano scritto e' quello pubblicato, e parte da
     solo col salvataggio automatico */
  tstore.wkPub = WK.valida(tstore.wk);
  touch();
  render();
  const a = wkApp();
  if (a) a.paintSalva();
}

/* Publish: il piano su cui si lavora diventa quello pubblicato, e il file
   parte in un commit solo, con tutto il resto della Routine. */
async function pubblicaWk() {
  if (wkDaPubblicare()) {
    tstore.wkPub = WK.valida(tstore.wk);
    touch();
  }
  if (tstore.dirty) await pushTasks();
}

/* Il ponte: tutto quello che l'app della cornice puo' chiedere alla Routine.
   Il piano si legge sempre da qui, mai una copia: `tstore` cambia oggetto
   quando arriva il file online o quando un'altra copia scrive nel telefono. */
window.ponteWk = {
  wk: () => tstore.wk,
  token: () => token,
  chiave: () => chiave,
  /* una modifica al piano: si segna, compare Save, e la giornata riscrive
     cosa si fa nei workout */
  cambio: () => wkCambio(),
  pubblica: () => pubblicaWk(),
  daPubblicare: () => wkDaPubblicare(),
  sporco: () => !!tstore.dirty,
  salvando: () => salvando,
  errore: () => salvaErr,
  /* l'editor aperto: la tendina a tutto schermo */
  editor: on => { $('wdrawer').classList.toggle('ed-largo', !!on); if (on) $('wdrawer').querySelector('.wswitch').classList.remove('via'); },
  scorri: (y, fine) => wkScorri(y, fine),
  /* i cambi del workout di una data sola (overrides.workout) */
  cambiWk: k => (cambiDate[k] && cambiDate[k].workout) || null,
  gestoInizio: (x, y, ok) => gestoInizio(x, y, ok),
  gestoFine: (x, y) => gestoFine(x, y)
};

/* Quale scheda si sta scrivendo, o null: una per volta. */
let scheda = null;

/* Una scheda da leggere: il nome nella riga grigia in alto, il recupero come
   prima riga staccata, poi gli esercizi. In fondo alla testata ci va quello che
   passa `coda`: il bottone per modificarla, o l'etichetta del turno. */
function tabScheda(nome, sc, coda) {
  const tab = el('div', 'tab tab-i');
  const cap = el('div', 'tabr capo schcapo');
  cap.appendChild(el('div', 'tabc', nome));
  /* Una quantita' scritta senza esercizio non fa una riga con mezzo lato
     vuoto: si scrive qui, nella banda grigia di fianco al nome. */
  const sole = (sc.es || []).filter(r => !r[0] && r[1]).map(r => r[1]);
  if (sole.length) cap.appendChild(el('div', 'tabc val', sole.join('  \u00b7  ')));
  /* senza niente in coda la testata e' il nome e basta */
  if (coda) {
    const cb = el('div', 'tabc tabbtn');
    cb.appendChild(coda);
    cap.appendChild(cb);
  }
  tab.appendChild(cap);
  return tab;
}

/* Le righe di una scheda: gli esercizi, e il recupero in fondo a destra. Con
   `dx` esiste solo se e' scritto: e' cosi' nelle schede tirate fuori dal piano,
   che si leggono e basta. Nell'elenco c'e' comunque, col trattino, cosi' si sa
   che il campo esiste. */
function righeScheda(tab, sc, dx, nome) {
  /* Un raggruppamento e' un bordo verde chiaro intorno alle sue righe, con il
     nome scritto di lato, per lungo: cosi' non ruba nemmeno una riga in
     altezza, e non si confonde con il nome della scheda, che e' una banda
     orizzontale. I gruppi possono stare uno dentro l'altro: `pila` tiene le
     scatole aperte, e ogni riga entra nella piu' interna. */
  const pila = new Pila(tab);
  sc.es.forEach((r, i) => {
    /* la quantita' senza esercizio sta gia' nella banda del nome */
    if (!r[0] && r[1]) return;
    const dove = pila.vai(r[2] || []);
    /* Un esercizio senza quantita' si prende tutta la riga: la colonna vuota
       col trattino faceva sembrare che mancasse qualcosa. */
    const riga = r[1]
      ? tabRiga([{ t: r[0] || '\u2014', cls: r[0] ? 'eti' : 'eti vuota' },
                 { t: r[1], cls: 'val' }])
      : tabRiga([{ t: r[0], cls: 'eti' }], 'solo');
    /* con una descrizione dentro, la riga si tocca e si apre: la freccia dice
       che sotto c'e' qualcosa da leggere */
    if (r[3] && nome) {
      riga.classList.add('condesc');
      riga.dataset.desces = nome + '|' + i;
      riga.lastChild.appendChild(el('span', 'desfrec', '\u25be'));
    }
    dove.appendChild(riga);
  });
  if (sc.rec || !dx) {
    const r = el('div', 'tabr recgiu');
    const c = el('div', 'tabc');
    c.appendChild(el('span', 'receti', 'Recupero'));
    c.appendChild(el('span', 'recval' + (sc.rec ? '' : ' vuota'), sc.rec || '\u2014'));
    r.appendChild(c);
    tab.appendChild(r);
  } else if (!sc.es.length) {
    tab.appendChild(tabRiga([{ t: '\u2014', cls: 'vuota' }, { t: '' }]));
  }
  return tab;
}

/* Le scatole dei gruppi aperte mentre si scorre le righe di una scheda. Ogni
   riga dice la sua via ("Tabata", oppure "Tabata" e dentro "Round 1"): quello
   che e' in comune con la riga prima resta aperto, il resto si chiude e si
   riapre. Una scatola non sposta niente: e' una barra lungo il fianco destro,
   un velo di verde sulle righe, e una targhetta sulla prima riga. Le scatole
   che si aprono sulla stessa riga hanno una targhetta sola, coi nomi in fila:
   "TABATA › ROUND 1". In modifica la targhetta e' un bottone che apre il
   pannello dei gruppi su quel gruppo. */
function Pila(radice, modifica) {
  this.via = [];
  this.dove = [radice];
  this.modifica = !!modifica;
}

Pila.prototype.vai = function (g) {
  let n = 0;
  while (n < this.via.length && n < g.length && this.via[n] === g[n]) n++;
  this.via = this.via.slice(0, n);
  this.dove = this.dove.slice(0, n + 1);
  let primo = null;
  for (let i = n; i < g.length; i++) {
    const box = el('div', 'grpbox');
    const corpo = el('div', 'grpcorpo');
    box.appendChild(corpo);
    this.dove[this.dove.length - 1].appendChild(box);
    this.via.push(g[i]);
    this.dove.push(corpo);
    if (!primo) primo = box;
  }
  if (primo) {
    const testo = g.slice(n).join(' \u203a ');
    const t = el(this.modifica ? 'button' : 'span', 'grpeti', testo);
    if (this.modifica) {
      t.type = 'button';
      t.dataset.gvia = JSON.stringify(g);
      t.setAttribute('aria-label', 'Modifica il gruppo ' + testo);
    }
    primo.appendChild(t);
  }
  return this.dove[this.dove.length - 1];
};

/* I campi di una scheda aperta. La scheda va tutta dentro un riquadro suo, col
   bordo verde: in mezzo a dieci tabelle uguali, altrimenti non si capisce di chi
   sono i campi che si stanno riempiendo. */
/* `voci` cambia le parole dei campi: la stessa scheda serve gli esercizi e gli
   integratori, e "how much" va bene per tutti e due. Senza, restano quelle dei
   workout. */
function campiScheda(nome, sc, tab, senzaRec, voci) {
  voci = voci || { es: 'esercizio', qta: 'quanto', piu: '+  Aggiungi un esercizio' };
  const cassa = el('div', 'schapri');
  /* quanto spazio lasciare a destra alle barre dei gruppi: quattro pixel per
     ogni scatola annidata, piu' due. Lo lasciano tutte le righe, cosi' i campi
     e la croce restano alla stessa larghezza dentro e fuori dai gruppi. */
  const prof = sc.es.reduce((m, r) => Math.max(m, (r[2] || []).length), 0);
  cassa.style.setProperty('--gres', (prof ? prof * 4 + 2 : 0) + 'px');
  cassa.appendChild(tab);

  /* prima il recupero, poi una riga per esercizio: due campi liberi e la
     croce per toglierla. Il secondo si puo' lasciare vuoto. Dove il recupero
     non si scrive non c'e' nemmeno il campo, se no si riempirebbe a vuoto. */
  if (!senzaRec) {
    const rrow = el('div', 'wrow wrec');
    rrow.appendChild(el('span', 'wslot', 'Rec.'));
    const rin = el('input', 'wcampo');
    rin.type = 'text';
    rin.maxLength = 60;
    rin.dataset.rec = nome;
    rin.value = sc.rec || '';
    rin.placeholder = 'recupero';
    rrow.appendChild(rin);
    cassa.appendChild(rrow);
  }

  const pila = new Pila(cassa, true);
  for (let i = 0; i < sc.es.length; i++) {
    /* anche qui i gruppi sono le stesse scatole, ma l'etichetta si scrive */
    const dove = pila.vai(sc.es[i][2] || []);
    const row = el('div', 'wrow');
    /* la casella per scegliere la riga: si spunta, e in fondo compare la barra
       per dare un nome a quelle scelte */
    const sel = el('input', 'schsel');
    sel.type = 'checkbox';
    sel.checked = scheda === nome && scelti.indexOf(i) >= 0;
    sel.dataset.sel = i;
    sel.dataset.selsch = nome;
    sel.setAttribute('aria-label', 'Scegli questa riga');
    row.appendChild(sel);
    for (const j of [0, 1]) {
      const inp = el('input', 'wcampo');
      inp.type = 'text';
      inp.maxLength = 60;
      inp.dataset.sch = nome;
      inp.dataset.riga = i;
      inp.dataset.col = j;
      inp.value = sc.es[i][j] || '';
      inp.placeholder = j === 0 ? voci.es : voci.qta;
      row.appendChild(inp);
    }
    /* il bottone della descrizione: acceso quando la descrizione c'e' gia' */
    const dsc = el('button', 'schbtn schdesc' + (sc.es[i][3] ? ' piena' : ''), '\u25be');
    dsc.type = 'button';
    dsc.dataset.desmod = nome + '|' + i;
    dsc.setAttribute('aria-label', 'Descrizione di questa riga');
    row.appendChild(dsc);
    const x = el('button', 'schx', '\u00d7');
    x.type = 'button';
    x.dataset.togli = nome;
    x.dataset.riga = i;
    row.appendChild(x);
    dove.appendChild(row);
  }
  /* I due bottoni dei gruppi: ci sono solo con qualcosa di spuntato. "group"
     mette le righe scelte in un riquadro nuovo, col nome da riscrivere dentro;
     "ungroup" compare solo se fra le scelte c'e' gia' una riga in un gruppo. */
  if (scheda === nome && scelti.length) {
    const row = el('div', 'wrow wgrp');
    const b = el('button', 'schbtn', 'raggruppa');
    b.type = 'button';
    b.dataset.raggruppa = nome;
    row.appendChild(b);
    if (scelti.some(i => ((sc.es[i] || [])[2] || []).length)) {
      const u = el('button', 'schbtn', 'separa');
      u.type = 'button';
      u.dataset.sgruppa = nome;
      row.appendChild(u);
    }
    /* e le due frecce, per cambiare l'ordine a mano */
    for (const f of [['su', '\u2191'], ['giu', '\u2193']]) {
      const m = el('button', 'schbtn schfrec', f[1]);
      m.type = 'button';
      m.dataset[f[0]] = nome;
      m.setAttribute('aria-label', f[0] === 'su' ? 'Sposta su' : 'Sposta giù');
      row.appendChild(m);
    }
    cassa.appendChild(row);
  }
  const piu = el('button', 'lpiu', voci.piu);
  piu.type = 'button';
  piu.dataset.piues = nome;
  cassa.appendChild(piu);
  /* i gruppi hanno il loro pannello: si creano, si riempiono, si svuotano e
     si rinominano tutti da li' */
  const pg = el('button', 'lpiu', 'Gruppi');
  pg.type = 'button';
  pg.dataset.piugrp = nome;
  cassa.appendChild(pg);
  return cassa;
}

/* Le righe scelte dentro la scheda aperta. Servono solo a raggrupparle: si
   svuotano appena la scheda cambia o le righe si spostano, perche' sono numeri
   di posto e dopo uno spostamento indicherebbero altre righe. */
let scelti = [];

/* Le righe scelte escono dalla scatola piu' interna; quelle di fuori restano.
   Vanno insieme dove sta la prima scelta, nell'ordine in cui erano: e' quello
   che "metterle in fila" vuol dire. Per entrare in un gruppo c'e' la finestra,
   che chiede il nome. */
function sgruppa(nome) {
  const sc = tstore.schede[nome];
  if (!sc || !scelti.length) return;
  const dentro = scelti.slice().sort((a, b) => a - b).filter(i => sc.es[i]);
  if (!dentro.length) { scelti = []; return paintW(); }
  const prese = dentro.map(i => sc.es[i]);
  for (const r of prese) r[2] = (r[2] || []).slice(0, -1);
  const resto = sc.es.filter((r, i) => dentro.indexOf(i) < 0);
  /* quante righe non scelte stanno prima della prima scelta: il posto dove
     rientra il blocco */
  const posto = sc.es.slice(0, dentro[0]).filter((r, i) => dentro.indexOf(i) < 0).length;
  sc.es = resto.slice(0, posto).concat(prese, resto.slice(posto));
  scelti = [];
  touch();
  paintW();
}

/* Le righe scelte salgono o scendono di un posto. La riga scavalcata dice
   anche in quale gruppo si finisce: entrando in un riquadro la riga ci entra
   davvero, uscendone ne esce. Cosi' con le frecce si fa tutto, senza dover
   passare dal pannello dei gruppi. */
function spostaScelti(nome, dir) {
  const sc = tstore.schede[nome];
  if (!sc || !scelti.length) return;
  const idx = scelti.slice().sort((a, b) => a - b).filter(i => sc.es[i]);
  if (!idx.length) return;
  const vicino = dir < 0 ? idx[0] - 1 : idx[idx.length - 1] + 1;
  if (vicino < 0 || vicino >= sc.es.length || idx.indexOf(vicino) >= 0) return;
  const blocco = idx.map(i => sc.es[i]);
  const scavalcata = sc.es[vicino];
  for (const r of blocco) r[2] = (scavalcata[2] || []).slice();
  const resto = sc.es.filter((r, i) => idx.indexOf(i) < 0);
  const posto = resto.indexOf(scavalcata) + (dir < 0 ? 0 : 1);
  sc.es = resto.slice(0, posto).concat(blocco, resto.slice(posto));
  /* le spunte seguono le righe: si puo' premere la freccia piu' volte di fila */
  scelti = blocco.map(r => sc.es.indexOf(r));
  touch();
  paintW();
}

/* Una tabella a due colonne di righe libere: a sinistra la cosa, a destra il
   valore. La usano le info e gli integratori, che sono la stessa cosa scritta
   in due elenchi diversi. `campo` e' il nome del data- che ogni riga si porta
   dietro: da li' il tocco sa quale dei due elenchi aprire. */
function tabInfo(titolo, elenco, campo) {
  const t = el('div', 'tab tab-i');
  t.appendChild(tabRiga([{ t: titolo }, { t: '' }], 'capo'));
  for (const x of elenco) {
    const riga = tabRiga([
      { t: x.cosa || '—', cls: x.cosa ? 'eti' : 'eti vuota' },
      { t: x.valore || '—', cls: x.valore ? 'val' : 'val vuota' }
    ], 'tocca');
    riga.dataset[campo] = x.id;
    t.appendChild(riga);
  }
  if (!elenco.length) t.appendChild(tabRiga([{ t: '—', cls: 'vuota' }, { t: '' }]));
  return t;
}

/* Il bottone per aggiungere una riga a una delle due tabelle: sta solo in
   modifica, come i campi. */
function piuInfo(box, testo, campo) {
  if (!modifica()) return;
  const piu = el('button', 'lpiu', testo);
  piu.type = 'button';
  piu.dataset[campo] = '1';
  box.appendChild(piu);
}

/* Gli integratori sono una scheda come quella del mattino: nome fisso, niente
   recupero, e tutto il resto — righe, gruppi, il pannello Groups — arriva dai
   pezzi che i workout usano gia'. */
const INTEGRATORI = 'Supplements';
const VOCI_INT = { es: 'integratore', qta: 'quanto', piu: '+  Aggiungi un integratore' };

function paintInt(box) {
  const sc = tstore.schede[INTEGRATORI] || { es: [], rec: '' };
  /* un solo Modifica per tutta la Dieta (piano 5.8): niente bottone suo */
  const aperta = modifica();
  const tab = tabScheda('Integratori', sc, null);
  box.appendChild(aperta ? campiScheda(INTEGRATORI, sc, tab, true, VOCI_INT)
                         : righeScheda(tab, { es: sc.es, rec: '' }, true, INTEGRATORI));
}

/* La dieta: un pasto per riga, con il suo orario e quanto dura. Non ha giorni:
   i pasti sono uguali tutti i giorni. Gli orari si leggono dalla routine di
   oggi, cosi' non c'e' un secondo posto dove tenerli aggiornati. */
/* I pasti in ordine di ora, quella vera della routine di quel giorno. */
function pastiInOrdine(k) {
  const r = routineFor(k);
  return PASTI.map(t => {
    const i = r.findIndex(v => v.pasto === t.pasto);
    const tappa = i >= 0 ? r[i] : t;
    const ora = tappa.t.split('|')[0].trim();
    return { t: t, i: i, ora: ora, min: i >= 0 ? r[i].da : (+ora.slice(0, 2) * 60 + +ora.slice(3, 5)) };
  }).sort((a, b) => a.min - b.min);
}
const NOMI_PASTO = { 'Morning snack': 'Spuntino', 'Lunch': 'Pranzo', 'Afternoon snack': 'PM', 'Dinner': 'Cena' };
const nomePasto = t => NOMI_PASTO[t.pasto] || t.nome || t.pasto;
const giornoDieta = () => (isEditable(viewKey) ? viewKey : dayKey(today()));

function paintD() {
  const box = $('wlist');
  box.textContent = '';
  const k = giornoDieta();
  const cd = cambiDate[k];

  /* o la tabella dei pasti, o i campi per riempirla */
  if (!modifica()) {
    const tab = el('div', 'tab tab-d');
    tab.appendChild(tabRiga([{ t: 'Pasto' }, { t: 'Ora', cls: 'ora' }, { t: 'Cosa' + (k !== dayKey(today()) ? ' · ' + fmtDate.format(new Date(k + 'T00:00:00')) : '') }], 'capo'));
    for (const o of pastiInOrdine(k)) {
      const t = o.t;
      const fisso = tstore.dieta[t.id] || '';
      const p = GWDate.pastoDel(cd, t.id, fisso);
      const riga = tabRiga([
        { t: nomePasto(t), cls: 'eti' },
        { t: o.ora, cls: 'ora' },
        { t: (p.soloOggi ? 'oggi: ' : '') + (p.testo || '—'), cls: p.testo ? '' : 'vuota', k: 'd' + t.id }
      ], 'tocca');
      riga.dataset.pastoRiga = t.id;
      /* cambiato solo quel giorno: sotto, in grigio, la dieta fissa */
      if (p.soloOggi) riga.lastChild.appendChild(el('span', 'dfisso', fisso || '—'));
      tab.appendChild(riga);
    }
    box.appendChild(tab);
  } else {
    /* in modifica la stessa tabella: la colonna "Cosa" e' la casella */
    const tab = el('div', 'tab tab-d tab-d-mod');
    tab.appendChild(tabRiga([{ t: 'Pasto' }, { t: 'Ora', cls: 'ora' }, { t: 'Cosa (sempre)' }], 'capo'));
    for (const o of pastiInOrdine(k)) {
      const t = o.t;
      const dur = o.i >= 0 ? durataTappa(k, o.i) : '';
      const riga = tabRiga([{ t: nomePasto(t), cls: 'eti' }, { t: o.ora, cls: 'ora' }]);
      riga.dataset.pastoRiga = t.id;
      /* quanto dura il pasto, come prima nel titolo: piccolo sotto il nome */
      if (dur) riga.children[0].appendChild(el('span', 'ddur', dur));
      const c = el('div', 'tabc tabc-campo');
      const inp = el('input', 'wcampo');
      inp.type = 'text';
      inp.maxLength = 120;
      inp.dataset.pasto = t.id;
      inp.value = tstore.dieta[t.id] || '';
      inp.placeholder = 'Cosa mangi';
      inp.setAttribute('aria-label', nomePasto(t) + ': cosa mangi');
      c.appendChild(inp);
      riga.appendChild(c);
      tab.appendChild(riga);
    }
    box.appendChild(tab);
  }

  /* Gli integratori: sotto i pasti e sopra le info, con lo stesso editor dei
     workout — righe libere, gruppi, il bottone edit nella riga grigia. Nessun
     recupero: qui non c'e' niente da recuperare. */
  paintInt(box);

  /* le info: cose che non stanno dentro un pasto. Sono una scheda come quelle
     dei workout, con lo stesso editor e gli stessi gruppi. */
  paintInfo(box);
}

/* Le info sono una scheda come gli integratori: stesso editor, stessi gruppi,
   niente recupero. Il nome e la migrazione stanno piu' su, vicino al resto del
   caricamento. */
const VOCI_INFO = { es: 'cosa', qta: 'valore', piu: '+  Aggiungi una info' };

/* La scheda delle info: sempre visibile, anche vuota, col suo bottone. */
function paintInfo(box) {
  const sc = tstore.schede[INFO] || { es: [], rec: '' };
  const aperta = modifica();
  const tab = tabScheda(INFO, sc, null);
  box.appendChild(aperta ? campiScheda(INFO, sc, tab, true, VOCI_INFO)
                         : righeScheda(tab, { es: sc.es, rec: '' }, true, INFO));
}

/* Si scrive quando si esce dalla casella: cosi' non si segna il file da salvare
   a ogni lettera battuta. */
$('wlist').addEventListener('change', ev => {
  const i = ev.target.closest('input.wcampo');
  if (!i) return;
  /* un esercizio, o il recupero: testi liberi, nessuna forma imposta, e la
     quantita' di un esercizio si puo' lasciare vuota */
  if (i.dataset.sch || i.dataset.rec) {
    const n = i.dataset.sch || i.dataset.rec;
    const sc = tstore.schede[n] || { es: [], rec: '' };
    const v = i.value.slice(0, 60).trim();
    if (i.dataset.rec) { if (sc.rec === v) return; sc.rec = v; }
    else {
      const r = +i.dataset.riga, c = +i.dataset.col;
      if (!sc.es[r]) sc.es[r] = ['', '', []];
      if (sc.es[r][c] === v) return;
      sc.es[r][c] = v;
    }
    if (sc.es.some(x => x[0] || x[1]) || sc.rec) tstore.schede[n] = sc;
    else delete tstore.schede[n];
    touch();
    return;
  }
  if (i.dataset.pasto) {
    const v = i.value.slice(0, 120).trim();
    if ((tstore.dieta[i.dataset.pasto] || '') === v) return;
    if (v) tstore.dieta[i.dataset.pasto] = v; else delete tstore.dieta[i.dataset.pasto];
    touch();
    aggiornaCella('d' + i.dataset.pasto, v);
    /* si ridisegna solo la giornata: rifare la tabella qui cancellerebbe quello
       che si sta scrivendo nella casella accanto */
    render();
  }
});

/* Scorrendo in giu' l'interruttore si ritira, come una barra che si toglie di
   mezzo; risalendo torna. In cima c'e' sempre. */
$('wlist').addEventListener('scroll', () => {
  const l = $('wlist');
  const y = l.scrollTop;
  const sw = $('wdrawer').querySelector('.wswitch');
  /* In fondo all'elenco la riga non si muove piu'. La' ritirarla allunga la
     lista, la lista fa scorrere, lo scorrimento la rimette, e i due si
     rincorrono senza fermarsi mai. */
  if (y + l.clientHeight < l.scrollHeight - 44) {
    if (y > wY + 4 && y > 24) sw.classList.add('via');
    else if (y < wY - 4 || y <= 4) sw.classList.remove('via');
  }
  wY = y;
}, { passive: true });

function riportaSu() {
  wY = 0;
  $('wlist').scrollTop = 0;
  $('wdrawer').querySelector('.wswitch').classList.remove('via');
}

/* ------------------------------------------- descrizione di un esercizio --- */

/* Si apre a tutto schermo, col testo grande: la descrizione di un esercizio si
   legge mentre lo si fa, non seduti al computer. Dalla scheda aperta la stessa
   finestra si scrive. */
const dlgDesc = $('descrizione');
let desc = null;                  /* { nome, riga } mentre si scrive, o null */

/* Il testo della descrizione, riga per riga. Una riga che comincia con un
   trattino, un asterisco o un numero e' una voce di elenco: il segno davanti si
   stacca dal testo e si colora di verde, e quello che va a capo resta
   incolonnato sotto la prima lettera. Trattino e asterisco diventano un
   pallino; i numeri restano come sono scritti. */
function testoDesc(box, txt) {
  box.textContent = '';
  for (const riga of String(txt || '').split('\n')) {
    const m = riga.match(/^\s*([-*\u2022]|\d+[.)])\s+(.*)$/);
    if (m) {
      const p = el('p', 'desriga conpunto');
      p.appendChild(el('span', 'despunto', /\d/.test(m[1]) ? m[1] : '\u2022'));
      p.appendChild(el('span', 'destesto', m[2]));
      box.appendChild(p);
    } else {
      box.appendChild(el('p', 'desriga' + (riga.trim() ? '' : ' vuota'), riga));
    }
  }
}

function apriDesc(nome, i, scrivibile) {
  const sc = tstore.schede[nome];
  const r = sc && sc.es[i];
  if (!r) return;
  $('descTit').textContent = r[0] || nome;
  testoDesc($('descTesto'), r[3]);
  $('descTesto').hidden = !!scrivibile;
  $('descCampo').hidden = !scrivibile;
  $('descCampo').value = r[3] || '';
  $('descOk').hidden = !scrivibile;
  desc = scrivibile ? { nome: nome, riga: i } : null;
  apri(dlgDesc);
  dlgDesc.focus();                /* niente tastiera addosso appena si apre */
}

$('descChiudi').addEventListener('click', () => { desc = null; dlgDesc.close(); });
dlgDesc.addEventListener('cancel', () => { desc = null; });

$('descOk').addEventListener('click', () => {
  if (desc) {
    const sc = tstore.schede[desc.nome];
    const r = sc && sc.es[desc.riga];
    if (r) {
      const v = $('descCampo').value.slice(0, 2000).trim();
      if ((r[3] || '') !== v) { r[3] = v; touch(); }
    }
  }
  desc = null;
  dlgDesc.close();
  paintW();
});

/* ------------------------------------------------ i limiti della dieta ---- */

const dlgLim = $('limite');
let lim = null;                   /* il limite che si sta scrivendo, o null */

/* Prima si sceglie che tipo di limite e', poi si riempie: i campi cambiano di
   conseguenza, cosi' non si chiede un orario a chi vuole dire "tre cucchiai". */
function apriLimite(id) {
  const x = id ? tstore.limiti.find(v => v.id === id) : null;
  lim = x ? { id: x.id } : { id: null };
  $('limiteTit').textContent = x ? 'Info' : 'Nuova info';
  $('lCosa').value = x ? x.cosa : '';
  $('lVal').value = x ? x.valore : '';
  $('lElimina').hidden = !x;
  $('lElimina').textContent = 'Elimina';
  apri(dlgLim);
  dlgLim.focus();                 /* niente tastiera addosso appena si apre */
}

$('limiteForm').addEventListener('submit', ev => {
  if (!lim) return;
  const cosa = $('lCosa').value.slice(0, 40).trim();
  const valore = $('lVal').value.slice(0, 40).trim();
  if (!cosa && !valore) {
    /* vuoto da tutte e due le parti: la finestra resta aperta */
    ev.preventDefault();
    $('lCosa').focus();
    return;
  }
  const x = lim.id ? tstore.limiti.find(v => v.id === lim.id) : null;
  if (x) { x.cosa = cosa; x.valore = valore; }
  else tstore.limiti.push({ id: newId(), cosa: cosa, valore: valore });
  lim = null;
  touch();
  paintW();
});

$('lAnnulla').addEventListener('click', () => { lim = null; dlgLim.close(); });
dlgLim.addEventListener('cancel', () => { lim = null; });

/* due tocchi per eliminare: il primo chiede, il secondo fa */
$('lElimina').addEventListener('click', () => {
  const b = $('lElimina');
  if (b.textContent !== 'Sicuro?') { b.textContent = 'Sicuro?'; return; }
  if (lim && lim.id) tstore.limiti = tstore.limiti.filter(v => v.id !== lim.id);
  lim = null;
  dlgLim.close();
  touch();
  paintW();
});

/* ------------------------------------------------- il pannello dei gruppi ---- */

/* Un gruppo e' una via: ["Tabata"], o ["Tabata", "Round 1"] per uno dentro
   l'altro. Le righe di una scheda portano ognuna la propria. Qui sotto le
   quattro operazioni che servono al pannello, tutte sul posto: ogni cambio si
   salva al volo, come il resto dell'editor. */

const stessaVia = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const dentroVia = (g, via) => g.length >= via.length && via.every((x, i) => g[i] === x);

/* Le vie diverse scritte nella scheda, nell'ordine in cui compaiono: sono i
   gruppi che esistono. Una via interna porta con se' anche quelle di fuori. */
function gruppiDi(sc) {
  const out = [];
  for (const r of sc.es) {
    const g = r[2] || [];
    for (let d = 1; d <= g.length; d++) {
      const v = g.slice(0, d);
      if (!out.some(x => stessaVia(x, v))) out.push(v);
    }
  }
  return out;
}

/* Una riga cambia posto: esce da dove sta e rientra subito dopo l'ultima riga
   che ha la via `via` (o dopo la riga `dopo`, se data). Serve a tenere ogni
   gruppo tutto attaccato, che e' quello che lo fa disegnare in una scatola
   sola. */
function accoda(sc, i, via) {
  const r = sc.es[i];
  const resto = sc.es.filter((x, j) => j !== i);
  let ultimo = -1;
  resto.forEach((x, j) => { if (dentroVia(x[2] || [], via)) ultimo = j; });
  if (ultimo < 0) return;                      /* nessuno con quella via: resta dov'e' */
  sc.es = resto.slice(0, ultimo + 1).concat([r], resto.slice(ultimo + 1));
}

const dlgGrp = $('gruppo');
/* { scheda, via } — via e' il gruppo scelto nel pannello, o null. Un gruppo
   appena creato ha la via ma nessuna riga: esiste solo qui finche' non ci si
   mette dentro qualcosa. */
let grp = null;

function apriGruppi(nome, via) {
  if (!tstore.schede[nome]) tstore.schede[nome] = { es: [], rec: '' };
  grp = { scheda: nome, via: via ? viaGruppi(via) : null };
  disegnaGruppi();
  apri(dlgGrp);
  dlgGrp.focus();                 /* niente tastiera addosso appena si apre */
}

function disegnaGruppi() {
  if (!grp) return;
  const sc = tstore.schede[grp.scheda] || { es: [] };
  const vie = gruppiDi(sc);
  /* un gruppo nuovo, ancora senza righe, sta nell'elenco lo stesso */
  if (grp.via && !vie.some(v => stessaVia(v, grp.via))) vie.push(grp.via);

  const chips = $('gElenco');
  chips.textContent = '';
  for (const v of vie) {
    const c = el('button', 'chip chipw' + (grp.via && stessaVia(v, grp.via) ? ' sel' : ''),
                 v.join(' › ') || '(senza nome)');
    c.type = 'button';
    c.dataset.gapri = JSON.stringify(v);
    chips.appendChild(c);
  }
  const piu = el('button', 'chip chipw chipnuovo', '+ nuovo');
  piu.type = 'button';
  piu.dataset.gnuovo = '1';
  chips.appendChild(piu);

  const corpo = $('gCorpo');
  corpo.hidden = !grp.via;
  if (!grp.via) return;

  const via = grp.via;
  $('gNome').value = via[via.length - 1];

  /* dentro a quale gruppo sta: nessuno, o uno degli altri — non se stesso, non
     uno che gli sta dentro */
  const sel = $('gDentro');
  sel.textContent = '';
  const nessuno = el('option', null, 'in nessun gruppo');
  nessuno.value = '';
  sel.appendChild(nessuno);
  for (const v of vie) {
    if (dentroVia(v, via)) continue;
    if (v.length >= 4) continue;                /* al massimo quattro livelli */
    const o = el('option', null, 'dentro ' + v.join(' › '));
    o.value = JSON.stringify(v);
    sel.appendChild(o);
  }
  const padre = via.slice(0, -1);
  sel.value = padre.length ? JSON.stringify(padre) : '';

  /* le righe: spuntata vuol dire dentro questo gruppo, o dentro uno dei suoi */
  const lista = $('gLista');
  lista.textContent = '';
  sc.es.forEach((r, i) => {
    if (!r[0] && !r[1]) return;
    const g = r[2] || [];
    const l = el('label', 'grigar');
    const c = el('input', 'schsel');
    c.type = 'checkbox';
    c.checked = dentroVia(g, via);
    c.dataset.gsel = i;
    l.appendChild(c);
    l.appendChild(el('span', 'grinome', r[0] || '—'));
    /* se sta in un gruppo piu' interno, o in un altro, lo dice in piccolo */
    if (g.length && !stessaVia(g, via)) {
      l.appendChild(el('span', 'grialtro', dentroVia(g, via) ? g.slice(via.length).join(' › ')
                                                             : g.join(' › ')));
    }
    if (r[1]) l.appendChild(el('span', 'grival', r[1]));
    lista.appendChild(l);
  });
  if (!lista.children.length) lista.appendChild(el('p', 'vuoto', 'Ancora niente'));
  $('gNuovoEs').value = '';
  $('gNuovoQ').value = '';
  $('gElimina').textContent = 'Elimina il gruppo';
}

/* le pastiglie: scegliere un gruppo, o farne uno nuovo */
$('gElenco').addEventListener('click', ev => {
  if (!grp) return;
  const a = ev.target.closest('button[data-gapri]');
  if (a) { grp.via = viaGruppi(JSON.parse(a.dataset.gapri)); disegnaGruppi(); return; }
  if (ev.target.closest('button[data-gnuovo]')) {
    grp.via = [''];
    disegnaGruppi();
    $('gNome').focus();
  }
});

/* il nome: si riscrive e cambia in tutte le righe del gruppo */
$('gNome').addEventListener('change', () => {
  if (!grp || !grp.via) return;
  const sc = tstore.schede[grp.scheda];
  const v = $('gNome').value.slice(0, 40).trim();
  const via = grp.via, d = via.length - 1;
  if (v === via[d]) return;
  if (!v) { $('gNome').value = via[d]; return; }   /* senza nome non si resta */
  for (const r of sc.es) {
    const g = r[2] || [];
    if (dentroVia(g, via)) g[d] = v;
  }
  grp.via = via.slice(0, d).concat([v]);
  touch();
  disegnaGruppi();
  paintW();
});

/* dentro a chi: tutte le righe del gruppo cambiano via, e il blocco si
   accoda al nuovo padre */
$('gDentro').addEventListener('change', () => {
  if (!grp || !grp.via) return;
  const sc = tstore.schede[grp.scheda];
  const via = grp.via;
  const padre = $('gDentro').value ? viaGruppi(JSON.parse($('gDentro').value)) : [];
  const nuova = padre.concat([via[via.length - 1]]).slice(0, 4);
  const righe = [];
  sc.es.forEach((r, i) => { if (dentroVia(r[2] || [], via)) righe.push(i); });
  for (const i of righe) sc.es[i][2] = nuova.concat((sc.es[i][2] || []).slice(via.length)).slice(0, 4);
  if (padre.length) {
    /* il blocco intero va in coda al padre, nell'ordine in cui era */
    const blocco = righe.map(i => sc.es[i]);
    const resto = sc.es.filter((r, i) => righe.indexOf(i) < 0);
    let ultimo = -1;
    resto.forEach((r, j) => { if (dentroVia(r[2] || [], padre)) ultimo = j; });
    sc.es = resto.slice(0, ultimo + 1).concat(blocco, resto.slice(ultimo + 1));
  }
  grp.via = nuova;
  touch();
  disegnaGruppi();
  paintW();
});

/* una spunta: la riga entra nel gruppo e si accoda alle altre, o ne esce
   restando nel gruppo di fuori, subito dopo il blocco */
$('gLista').addEventListener('change', ev => {
  const c = ev.target.closest('input[data-gsel]');
  if (!c || !grp || !grp.via) return;
  const sc = tstore.schede[grp.scheda];
  const via = grp.via;
  if (!via[via.length - 1]) {
    /* prima il nome: un gruppo senza nome non puo' avere righe */
    c.checked = false;
    $('gNome').focus();
    return;
  }
  const i = +c.dataset.gsel;
  const r = sc.es[i];
  if (!r) return;
  if (c.checked) {
    r[2] = via.slice();
    accoda(sc, i, via);
  } else {
    r[2] = via.slice(0, -1);
    accoda(sc, i, via);                   /* esce dal blocco ma gli resta accanto */
  }
  touch();
  disegnaGruppi();
  paintW();
});

/* un esercizio nuovo, scritto qui: nasce dentro il gruppo, in coda */
$('gNuovoOk').addEventListener('click', () => {
  if (!grp || !grp.via) return;
  const sc = tstore.schede[grp.scheda];
  const via = grp.via;
  const a = $('gNuovoEs').value.slice(0, 60).trim();
  const b = $('gNuovoQ').value.slice(0, 60).trim();
  if (!a && !b) { $('gNuovoEs').focus(); return; }
  if (!via[via.length - 1]) { $('gNome').focus(); return; }
  sc.es = sc.es.concat([[a, b, via.slice()]]);
  accoda(sc, sc.es.length - 1, via);
  touch();
  disegnaGruppi();
  paintW();
  $('gNuovoEs').focus();
});

/* due tocchi per sciogliere il gruppo: le righe restano, e restano in quello
   di fuori. Quelli dentro salgono di un livello. */
$('gElimina').addEventListener('click', () => {
  if (!grp || !grp.via) return;
  const b = $('gElimina');
  if (b.textContent !== 'Sicuro?') { b.textContent = 'Sicuro?'; return; }
  const sc = tstore.schede[grp.scheda];
  const via = grp.via, d = via.length - 1;
  for (const r of sc.es) {
    const g = r[2] || [];
    if (dentroVia(g, via)) g.splice(d, 1);
  }
  grp.via = null;
  touch();
  disegnaGruppi();
  paintW();
});

$('gruppoForm').addEventListener('submit', () => { grp = null; scelti = []; paintW(); });
dlgGrp.addEventListener('cancel', () => { grp = null; });

$('wlist').addEventListener('click', ev => {

  /* un pasto: Solo oggi (overrides, E1) o Sempre (la dieta fissa) */
  const pr = !modifica() && ev.target.closest('.tabr[data-pasto-riga]');
  if (pr) { cambiaPasto(pr.dataset.pastoRiga, pr); return; }

  /* il bottone di una scheda: apre i campi, o li chiude e lascia la tabella */
  const sb = ev.target.closest('button[data-scheda]');
  if (sb) {
    scheda = scheda === sb.dataset.scheda ? null : sb.dataset.scheda;
    scelti = [];
    paintW();
    return;
  }
  /* una riga scelta, o lasciata */
  const cs = ev.target.closest('input[data-sel]');
  if (cs) {
    const i = +cs.dataset.sel;
    if (cs.dataset.selsch && scheda !== cs.dataset.selsch) { scheda = cs.dataset.selsch; scelti = []; }
    scelti = scelti.indexOf(i) < 0 ? scelti.concat([i]) : scelti.filter(v => v !== i);
    paintW();
    return;
  }
  /* le righe scelte entrano in un gruppo nuovo, o escono da quello piu' interno.
     "group" apre la stessa finestra del piu', gia' spuntata su quelle righe:
     un gruppo non nasce mai con un nome messo da me. */
  const rg = ev.target.closest('button[data-raggruppa]');
  if (rg) { apriGruppi(rg.dataset.raggruppa, null); return; }
  const sg = ev.target.closest('button[data-sgruppa]');
  if (sg) { sgruppa(sg.dataset.sgruppa); return; }
  /* la descrizione: dalla scheda aperta si scrive, da quella chiusa si legge */
  const dm = ev.target.closest('button[data-desmod]');
  if (dm) {
    const q = dm.dataset.desmod.split('|');
    apriDesc(q[0], +q[1], true);
    return;
  }
  const dl = ev.target.closest('.tabr[data-desces]');
  if (dl) {
    const q = dl.dataset.desces.split('|');
    apriDesc(q[0], +q[1], false);
    return;
  }
  const su = ev.target.closest('button[data-su]');
  if (su) { spostaScelti(su.dataset.su, -1); return; }
  const giu = ev.target.closest('button[data-giu]');
  if (giu) { spostaScelti(giu.dataset.giu, 1); return; }
  /* il pannello dei gruppi, dal suo bottone o toccando una targhetta */
  const pgr = ev.target.closest('button[data-piugrp]');
  if (pgr) { apriGruppi(pgr.dataset.piugrp, null); return; }
  const tgv = ev.target.closest('button[data-gvia]');
  if (tgv && scheda) { apriGruppi(scheda, JSON.parse(tgv.dataset.gvia)); return; }
  /* un esercizio in piu' */
  const pe = ev.target.closest('button[data-piues]');
  if (pe) {
    const n = pe.dataset.piues;
    const sc = tstore.schede[n] || { es: [], rec: '' };
    sc.es = sc.es.concat([['', '', []]]);
    tstore.schede[n] = sc;
    touch();
    paintW();
    return;
  }
  /* una riga in meno */
  const tg = ev.target.closest('button[data-togli]');
  if (tg) {
    const n = tg.dataset.togli, i = +tg.dataset.riga;
    const sc = tstore.schede[n];
    if (sc) {
      sc.es = sc.es.filter((r, j) => j !== i);
      scelti = [];
      if (!sc.es.length && !sc.rec) delete tstore.schede[n];
      touch();
      paintW();
    }
    return;
  }

});

$('wBtn').addEventListener('click', () => openW(true));
$('chiudiW').addEventListener('click', () => openW(false));

$('menuBtn').addEventListener('click', () => openMenu(true));
$('chiudiMenu').addEventListener('click', () => openMenu(false));
$('velo').addEventListener('click', () => { openMenu(false); openW(false); });
$('tutte').checked = vedeSchedulate;
$('tutte').addEventListener('change', e => {
  vedeSchedulate = e.target.checked;
  try { localStorage.setItem(SCHED_KEY, vedeSchedulate ? '1' : '0'); } catch (e2) {}
  paintDrawer();
});
$('calendar').checked = calendar;
$('calendar').addEventListener('change', e => {
  calendar = e.target.checked;
  try { localStorage.setItem(CALENDAR_KEY, calendar ? '1' : '0'); } catch (e2) {}
  paintDrawer();
});
$('nuova').addEventListener('click', () => openEditor(null));
$('impostazioniBtn').addEventListener('click', openImpostazioni);

/* tutta la riga apre l'editor: i tre puntini sono il segnale, non l'unico posto */
/* Una riga del menu': la task nel file, o un evento dei prossimi sette giorni
   che un cliente non ce l'ha ancora e quindi nel file non c'e'. */
const rigaMenu = id => findTask(id)
  || (String(id).startsWith('ev:') && eventiFinestra().find(e => e.id === id)) || null;

/* Spuntare una task dal menu'. Se e' gia' su un giorno, e' come spuntarla nella
   giornata. Se sta nel serbatoio e' fatta e basta: nella giornata non entra,
   resta nel menu' spuntata per un'ora e poi va in archivio (fattaDaPoco). */
function spuntaDalMenu(id, on) {
  const x = rigaMenu(id);
  if (!x) return;
  if (!x.giorno) {
    if (on) x.fatta = new Date().toISOString(); else delete x.fatta;
    touch();
  } else {
    if (!isEditable(x.giorno)) return;
    /* un evento si spunta con la chiave che usa la giornata, non con l'id
       della riga: cosi' menu' e giornata restano la stessa spunta. Nel menu'
       una task ha una riga sola anche se sta su piu' sessioni: di li' si
       spunta tutta in una volta. */
    /* un evento lungo ha una spunta per ogni tappa che attraversa: dal menu'
       si chiudono tutte insieme */
    if (x.evento) for (const kk of chiaviEvento(x)) setCheck(x.giorno, kk, on);
    else for (const g of gwsDi(x.gws)) setCheck(x.giorno, chiaveTask(x, g), on);
    /* riaperta dalla Raccolta: via il numero fatto dettato nel rapporto */
    if (!on && x.qFatto) { delete x.qFatto; touch(); }
  }
  render();
  paintDrawer();
}

$('drawerList').addEventListener('change', ev => {
  const i = ev.target.closest('input[data-tcheck]');
  if (i) spuntaDalMenu(i.dataset.tcheck, i.checked);
});

$('drawerList').addEventListener('click', ev => {
  /* la casella si occupa da sola: non deve aprire anche l'editor */
  if (ev.target.closest('input[data-tcheck]')) return;
  /* appena lasciata una task trascinata: quel tocco non apre niente */
  if (Date.now() - dragFinitoAlle < 500) return;
  const root = ev.target.closest('button.grproot');
  if (root) {
    const k = root.dataset.root;
    if (rootAperte.has(k)) rootAperte.delete(k); else rootAperte.add(k);
    salvaAperti();
    paintDrawer();
    return;
  }
  const g = ev.target.closest('button.grpcli');
  if (g) {
    const k = g.dataset.cli;
    if (cliAperti.has(k)) cliAperti.delete(k); else cliAperti.add(k);
    salvaAperti();
    paintDrawer();
    return;
  }
  /* i tre puntini: la tendina. Tutto il resto della riga apre l'editor. */
  const more = ev.target.closest('button.more[data-task]');
  if (more) { menuDalMenu(more.dataset.task, more); return; }
  const li = ev.target.closest('.trow[data-task]');
  if (li) openEditor(li.dataset.task);
});

/* I tre puntini nel menu': modificare, oppure mandare la task dritta in una
   sessione senza passare dall'editor. */
function menuDalMenu(id, bottone) {
  const x = rigaMenu(id);
  if (!x) return;
  if (x.evento) { openEditor(id); return; }   /* un evento ha solo il cliente */
  apriTendina(bottone, [
    { k: 'modifica', lab: 'Modifica' },
    { k: 'sposta',   lab: 'Sposta in una sessione' },
    { k: 'elimina',  lab: 'Elimina', rosso: true }
  ], v => {
    if (v === 'modifica') openEditor(id);
    else if (v === 'sposta') apriSessioni(id, bottone);
    else if (v === 'elimina') eliminaTask(id);
  });
}

/* Il secondo pannellino, di fianco al primo: in quale sessione la vuoi. */
function apriSessioni(id, bottone) {
  const xs = findTask(id);
  const gs = xs && xs.giorno && canSchedule(xs.giorno) ? xs.giorno : canSchedule(viewKey) ? viewKey : dayKey(today());
  apriTendina(bottone, sessioniDi(gs).map(o => ({ k: String(o.g), lab: o.nome })),
    v => {
      const x = findTask(id);
      if (!x) return;
      /* una task senza giorno va sul giorno che si sta guardando, o su oggi se
         quello e' passato; una che ce l'ha gia' resta sul suo */
      if (!x.giorno || !canSchedule(x.giorno)) {
        x.giorno = canSchedule(viewKey) ? viewKey : dayKey(today()); delete x.fatta;
      }
      x.gws = [+v];
      riapriSessione(x);
      touch(); render(); paintDrawer();
    }, { lato: 'sx' });
}

/* ------------------------------------------------------------ editor ---- */

const dlgEd = $('editor');
/* la prima sessione di lavoro di quel giorno: dove va una task se non si sceglie */
const primaSessione = k => { const l = sessioniDi(k); return l.length ? l[0].g : 0; };
let ed = null;                   /* { id, rank, cliente, giorno, gws }: lo stato dell'editor aperto */

/* I giorni su cui si puo' mettere una task. Se la task sta gia' su un giorno
   che non e' piu' fra questi, quel giorno si mostra com'e': si puo' lasciare
   o togliere, non rimettere. */
/* I giorni lontani della finestra: da fra 3 a fra 7. I primi tre stanno gia'
   nel campo Day, questi sono quelli che restano. */
function giorniOltre() {
  const t0 = today();
  return [3, 4, 5, 6, 7].map(n => ({ k: dayKey(shift(t0, n)), lab: 'Fra ' + n + ' giorni' }));
}

function dayChoices(current) {
  const t0 = today();
  const out = [{ k: '', lab: 'Senza giorno' }];
  [['Oggi', 0], ['Domani', 1], ['Fra 2 giorni', 2]].forEach(p => out.push({ k: dayKey(shift(t0, p[1])), lab: p[0] }));
  /* e i cinque giorni lontani, di seguito agli altri: la finestra arriva a sette */
  for (const o of giorniOltre()) out.push(o);
  if (current && !out.some(o => o.k === current)) {
    out.push({ k: current, lab: fmtDate.format(new Date(current + 'T00:00:00')) });
  }
  return out;
}

/* Il pannello di scelta. La tendina di sistema non si puo' vestire: su Android
   arriva bianca, con il suo carattere, e stona con tutto il resto. Qui il campo
   e' un bottone che apre un pannello fatto con gli stessi pezzi del resto
   dell'app. Un tocco per aprire, un tocco per scegliere: come prima. */
/* La tendina dei tre puntini. Il pannello di scelta qui sotto sta in mezzo allo
   schermo e serve a scegliere fra tante voci; questa e' un'altra cosa: due
   voci, appese al bottone che l'ha aperta.

   Si apre fuori schermo, si misura e solo allora si mette al suo posto:
   misurarla prima di aprirla darebbe zero. Sta sotto il bottone; se sotto non
   ci sta, sopra. */
/* La tendina se la costruisce da sola se nel documento non c'e'. Serve a non
   dipendere dalla pagina: se il telefono carica il codice nuovo insieme a un
   index.html vecchio rimasto in cache, senza questa rete l'app andrebbe in
   errore qui e non disegnerebbe piu' niente — ne' le task ne' la routine. */
const dlgTend = (() => {
  let d = $('tendMenu');
  if (!d) {
    d = el('dialog', 'tendmenu');
    d.id = 'tendMenu';
    d.setAttribute('aria-label', 'Opzioni della task');
    const ul = el('ul', 'tendlist');
    ul.id = 'tendList';
    d.appendChild(ul);
    document.body.appendChild(d);
  }
  /* i due pezzi che la tengono in piedi anche con un foglio di stile vecchio:
     il resto e' aspetto, questi sono il suo funzionamento */
  d.style.position = 'fixed';
  d.style.margin = '0';
  return d;
})();
let tendCb = null;

function apriTendina(bottone, items, cb, opt) {
  const ul = $('tendList');
  ul.textContent = '';
  for (const it of items) {
    const li = el('li', 'tendrow' + (it.rosso ? ' rosso' : ''), it.lab);
    li.dataset.v = it.k;
    ul.appendChild(li);
  }
  tendCb = cb;
  dlgTend.style.left = '-9999px';
  dlgTend.style.top = '0px';
  apri(dlgTend);
  const M = 8;                          /* quanto sta lontana dai bordi */
  const r = bottone.getBoundingClientRect();
  const b = dlgTend.getBoundingClientRect();
  /* di norma sotto il bottone, allineata al suo bordo destro. Con lato 'sx' si
     apre di fianco, a sinistra: e' il secondo pannellino che esce dal primo. */
  const sx = !!(opt && opt.lato === 'sx');
  const x = sx
    ? Math.max(M, r.left - b.width - 4)
    : Math.max(M, Math.min(r.right - b.width, window.innerWidth - b.width - M));
  let y = sx ? r.top : r.bottom + 4;
  if (y + b.height > window.innerHeight - M) y = sx ? window.innerHeight - b.height - M
                                                   : r.top - b.height - 4;
  dlgTend.style.left = x + 'px';
  dlgTend.style.top = Math.max(M, y) + 'px';
}

$('tendList').addEventListener('click', ev => {
  const li = ev.target.closest('li[data-v]');
  if (!li) return;
  const v = li.dataset.v, cb = tendCb;
  tendCb = null;
  dlgTend.close();
  if (cb) cb(v);
});

/* un tocco fuori, o il tasto indietro, la chiudono senza fare niente */
dlgTend.addEventListener('click', ev => {
  if (ev.target === dlgTend) { tendCb = null; dlgTend.close(); }
});
dlgTend.addEventListener('cancel', () => { tendCb = null; });

const dlgPick = $('picker');
let pickCb = null;

function apriPicker(titolo, items, sel, cb) {
  $('pickerTit').textContent = titolo;
  const ul = $('pickList');
  ul.textContent = '';
  for (const it of items) {
    /* un'intestazione: divide le voci, non si sceglie */
    if (it.tit) { ul.appendChild(el('li', 'pickhead', it.tit)); continue; }
    const li = el('li', 'pickrow' + (it.back ? ' pickback' : '') + (it.k === sel ? ' sel' : ''), it.lab);
    li.dataset.v = it.k;
    ul.appendChild(li);
  }
  pickCb = cb;
  apri(dlgPick);
}

function chiudiPicker() {
  pickCb = null;
  dlgPick.close();
}

$('pickList').addEventListener('click', ev => {
  const li = ev.target.closest('li[data-v]');
  if (!li) return;
  const v = li.dataset.v;
  const cb = pickCb;
  pickCb = null;
  dlgPick.close();
  if (cb) cb(v);
});

$('pickAnnulla').addEventListener('click', chiudiPicker);
dlgPick.addEventListener('cancel', () => { pickCb = null; });

/* Le voci delle due scelte, in un posto solo: le usa il pannello e le usa
   l'etichetta del campo, cosi' non possono dire cose diverse. */
/* I clienti divisi come nel menu': prima le mie attivita', poi i clienti, ognuno
   sotto la sua intestazione. Una parte vuota non ha intestazione. */
const vociCliente = () => {
  const out = [{ k: '', lab: 'Nessuno' }];
  for (const rad of RADICI) {
    const l = CLIENTI.filter(c => !!c.mia === rad.mie);
    if (!l.length) continue;
    out.push({ tit: rad.nome });
    for (const c of l) out.push({ k: c.id, lab: c.nome });
  }
  return out;
};

const etichetta = (items, k) => (items.find(o => o.k === k) || items[0]).lab;

/* sel e' la voce scelta, oppure l'elenco delle voci scelte dove se ne puo'
   segnare piu' d'una. */
function chips(box, items, sel) {
  box.textContent = '';
  for (const it of items) {
    const on = Array.isArray(sel) ? sel.indexOf(it.k) >= 0 : it.k === sel;
    const b = el('button', 'chip' + (on ? ' sel' : ''), it.lab);
    b.type = 'button';
    b.dataset.v = it.k;
    box.appendChild(b);
  }
}

function paintEditor() {
  $('tCliente').textContent = etichetta(vociCliente(), ed.cliente || '');
  if (ed.evento) return;          /* di un evento si sceglie soltanto il cliente */
  const sched = !!ed.giorno;
  /* una task messa in una sessione ha gia' il suo posto: l'importanza non si
     chiede. Torna se la task torna nel serbatoio (Not scheduled). */
  $('tRankLab').hidden = sched;
  $('tRank').hidden = sched;
  if (!sched) chips($('tRank'), RANKS.map(r => ({ k: r, lab: r })), ed.rank);
  /* When: il giorno e la sessione in una riga sola, "Today · Client Work" */
  const giorno = etichetta(dayChoices(ed.giorno), ed.giorno || '');
  const nomi = sched ? ed.gws.map(g => (sessioniDi(ed.giorno).find(o => o.g === g) || {}).nome).filter(Boolean) : [];
  $('tGiorno').textContent = nomi.length ? giorno + ' · ' + nomi.join(', ') : giorno;
}

/* Le sessioni che il pannello offre per il giorno k. Per oggi le gia' finite
   non servono, tranne quelle gia' scelte. */
function sessioniEditor(k) {
  const k0 = dayKey(today());
  let ses = sessioniDi(k);
  if (k === k0) {
    const d = new Date(), adesso = d.getHours() * 60 + d.getMinutes();
    const ancora = new Set(routineFor(k0).filter(t => t.gws != null && t.a > adesso).map(t => t.gws));
    ses = ses.filter(o => ancora.has(o.g) || (ed.giorno === k && ed.gws.indexOf(o.g) >= 0));
  }
  return ses;
}

function openEditor(id, preset) {
  const x = id ? rigaMenu(id) : null;
  if (x && x.evento) {
    ed = { id: x.id, evento: x.evento, giorno: x.giorno, nome: titoloEvento(x),
           ora: (eventoDi(x) || x).txt || x.ora, cliente: x.cliente };
    apriEditor(false);
    return;
  }
  ed = x ? { id: x.id, rank: x.rank, cliente: x.cliente, giorno: x.giorno, gws: gwsDi(x.gws) }
         : { id: null, rank: 'B', cliente: null,
             giorno: (preset && preset.giorno) || null,
             gws: preset && preset.gws != null ? [preset.gws] : [] };
  if (ed.giorno && !ed.gws.length) ed.gws = [primaSessione(ed.giorno)];

  $('tNome').value = x ? x.nome : '';
  $('tDesc').value = x ? x.desc : '';
  apriEditor(!x);
}

/* Un evento del calendario dalla giornata: si puo' solo dargli un cliente.
   Titolo, giorno e orario sono di Google e restano in sola lettura. */
function openEvento(eid) {
  const k = viewKey;
  const raw = cal && cal.days && Array.isArray(cal.days[k]) ? cal.days[k] : [];
  const e = raw.map(v => prepEvent(v, k)).find(v => v.id === eid);
  if (!e) return;
  const rec = findTask('ev:' + eid);
  ed = { id: 'ev:' + eid, evento: eid, giorno: k, nome: e.title, ora: e.txt,
         cliente: rec ? rec.cliente : null };
  apriEditor(false);
}

/* La finestra, per una task o per un evento: per l'evento restano solo il
   titolo, la riga con giorno e ora, e la tendina del cliente. */
function apriEditor(nuova) {
  const ev = !!ed.evento;
  $('editorTit').textContent = ev ? ed.nome : nuova ? 'Nuova task' : 'Modifica task';
  $('tEvento').hidden = !ev;
  $('tEvento').textContent = ev ? whenText(ed) : '';
  $('tCampiTask').hidden = ev;
  $('tCampiGiorno').hidden = ev;
  $('tNome').disabled = ev;       /* e' required: nascosto, non deve bloccare il form */
  $('tElimina').hidden = ev || nuova;
  $('tElimina').textContent = 'Elimina';
  paintEditor();
  apri(dlgEd);
  /* Il fuoco resta sul dialogo. Senza questa riga showModal lo mette sul primo
     campo, e sul telefono la tastiera sale e copre meta' finestra prima ancora
     di aver deciso cosa scrivere. */
  dlgEd.focus();
}

$('editorForm').addEventListener('click', ev => {
  const b = ev.target.closest('button.chip');
  if (!b || !ed) return;
  const v = b.dataset.v;
  const box = b.parentNode.id;
  if (box === 'tRank') ed.rank = v;
  paintEditor();
});

$('tCliente').addEventListener('click', () => {
  if (!ed) return;
  apriPicker('Cliente', vociCliente(), ed.cliente || '', v => {
    ed.cliente = v || null;
    paintEditor();
  });
});

/* When: il pannello chiede prima il giorno, poi subito la sessione di quel
   giorno. "Not scheduled" chiude e rimette la task nel serbatoio; "‹ Day" dal
   pannello delle sessioni torna ai giorni. */
$('tGiorno').addEventListener('click', () => { if (ed) scegliGiorno(); });

function scegliGiorno() {
  apriPicker('Giorno', dayChoices(ed.giorno), ed.giorno || '', v => {
    if (!v) { ed.giorno = null; ed.gws = []; paintEditor(); return; }
    const ses = sessioniEditor(v);
    if (!ses.length) { ed.giorno = v; ed.gws = [primaSessione(v)]; paintEditor(); return; }
    scegliSessione(v, ses);
  });
}

function scegliSessione(k, ses) {
  const voci = [{ k: '‹', lab: '‹ Giorno', back: true }, { tit: etichetta(dayChoices(k), k).toUpperCase() }]
    .concat(ses.map(o => ({ k: String(o.g), lab: o.nome })));
  const sel = ed.giorno === k && ed.gws.length ? String(ed.gws[0]) : '';
  apriPicker(fmtDate.format(new Date(k + 'T00:00:00')), voci, sel, v => {
    if (v === '‹') { scegliGiorno(); return; }
    ed.giorno = k;
    ed.gws = [+v];
    paintEditor();
  });
}

$('editorForm').addEventListener('submit', ev => {
  if (ed && ed.evento) {
    /* un evento: si scrive o si toglie solo il cliente. Con "None" la riga
       sparisce dal file, l'evento resta nella giornata com'era. */
    let x = findTask(ed.id);
    const prima = x ? x.cliente : null;
    if (ed.cliente) {
      if (!x) { x = { id: ed.id, creata: new Date().toISOString() }; tstore.tasks.push(x); }
      x.evento = ed.evento; x.nome = ed.nome; x.ora = ed.ora; x.desc = '';
      x.rank = 'A'; x.cliente = ed.cliente; x.giorno = ed.giorno; x.gws = null;
    } else if (x) {
      tstore.tasks = tstore.tasks.filter(t => t.id !== ed.id);
    }
    const cambiato = prima !== ed.cliente;
    ed = null;
    if (cambiato) { touch(); render(); paintDrawer(); }
    return;
  }
  const nome = $('tNome').value.trim();
  if (!nome) {
    /* soli spazi: required passa, ma il dialogo resta aperto e niente si perde */
    ev.preventDefault();
    $('tNome').focus();
    return;
  }
  if (!ed) return;
  let x = ed.id ? findTask(ed.id) : null;
  if (!x) {
    x = { id: newId(), creata: new Date().toISOString() };
    tstore.tasks.push(x);
  }
  /* l'editor puo' restare aperto oltre la mezzanotte: un giorno scelto come
     "oggi" che nel frattempo e' diventato ieri si sposta sull'oggi vero. Una
     task che stava gia' su quel giorno invece puo' restarci. */
  const t0 = dayKey(today());
  if (ed.giorno && ed.giorno < t0 && ed.giorno !== x.giorno) ed.giorno = t0;
  const mossa = !ed.id || x.giorno !== ed.giorno
                || gwsDi(x.gws).join() !== ed.gws.join();
  /* Cambiando giorno, o tornando nel serbatoio, le vecchie spunte non seguono.
     Restando sullo stesso giorno se ne va solo quella delle sessioni lasciate:
     se un domani la task ci torna, non deve trovarsi gia' spuntata. */
  if (x.giorno && x.giorno !== ed.giorno) togliSpunte(x);
  else if (x.giorno) {
    for (const g of gwsDi(x.gws)) {
      if (ed.gws.indexOf(g) < 0) setCheck(x.giorno, chiaveTask(x, g), false);
    }
  }
  x.nome = nome;
  x.desc = $('tDesc').value;
  x.rank = ed.rank;
  x.cliente = ed.cliente;
  x.giorno = ed.giorno;
  if (x.giorno) delete x.fatta;     /* messa su un giorno, non e' piu' "fatta dal menu'" */
  x.gws = ed.giorno ? ed.gws.slice() : null;
  /* solo una task nuova o spostata riapre la sessione: un ritocco al nome no */
  if (mossa) riapriSessione(x);
  ed = null;
  touch(); render(); paintDrawer();
});

$('tAnnulla').addEventListener('click', () => { ed = null; dlgEd.close(); });
dlgEd.addEventListener('cancel', () => { ed = null; });

/* L'editor e' un foglio che sale dal basso, con le righe strette: il nome e la
   descrizione senza etichetta, poi rank, cliente, giorno e sessione uno per
   riga. Si chiude anche toccando fuori, o tirandolo giu' col dito. */
$('tNome').placeholder = 'Nome della task';
$('tDesc').placeholder = 'Descrizione (se serve)';
$('tDesc').rows = 2;
dlgEd.addEventListener('click', ev => {
  if (ev.target === dlgEd) { ed = null; dlgEd.close(); }
});
(() => {
  let y0 = null;
  dlgEd.addEventListener('touchstart', e => {
    const libero = e.touches.length === 1 && dlgEd.scrollTop <= 0
                   && !(e.target.closest && e.target.closest('textarea, input, .chips'));
    y0 = libero ? e.touches[0].clientY : null;
  }, { passive: true });
  dlgEd.addEventListener('touchend', e => {
    if (y0 != null && e.changedTouches[0].clientY - y0 > 90) { ed = null; dlgEd.close(); }
    y0 = null;
  }, { passive: true });
})();

/* Eliminare una task senza aprirla: dai tre puntini, o trascinandola in fondo
   allo schermo. Sparisce subito, e per qualche secondo una riga in basso la fa
   tornare: un dito storto non deve costare una task. */
let undoTorna = null, undoTimer = null, undoAltro = null;

function nascondiUndo() {
  const b = $('undo');
  if (b) {
    if (typeof b.hidePopover === 'function') { try { b.hidePopover(); } catch (e) { /* era chiuso */ } }
    b.hidden = true;
  }
  undoTorna = null;
  clearTimeout(undoTimer);
}

/* Il banner per annullare: 7 secondi, sopra tutto, anche sopra le finestre
   aperte (popover; inCima() lo rimette su dopo ogni finestra). */
function mostraUndo(testo, torna, altro, durata) {
  let b = $('undo');
  if (!b) {
    b = el('div', 'undo');
    b.id = 'undo';
    b.setAttribute('popover', 'manual');
    b.setAttribute('role', 'status');
    b.appendChild(el('span', 'undot'));
    const u = el('button', 'undob', 'Annulla');
    u.type = 'button';
    u.addEventListener('click', () => { const f = undoTorna; nascondiUndo(); if (f) f(); });
    b.appendChild(u);
    /* un secondo tasto, quando serve: «Vedi», «Riprova» */
    const v = el('button', 'undob undoaltro', '');
    v.type = 'button';
    v.hidden = true;
    v.addEventListener('click', () => { const f = undoAltro; nascondiUndo(); if (f) f(); });
    b.appendChild(v);
    document.body.appendChild(b);
  }
  b.querySelector('.undot').textContent = testo;
  b.classList.toggle('lungo', String(testo).length > 48);
  b.hidden = false;
  undoTorna = torna;
  b.querySelector('.undob').hidden = !torna;
  const v = b.querySelector('.undoaltro');
  undoAltro = altro ? altro.fai : null;
  v.hidden = !altro;
  if (altro) v.textContent = altro.lab;
  if (typeof b.showPopover === 'function') inCima();
  clearTimeout(undoTimer);
  undoTimer = setTimeout(nascondiUndo, durata || 7000);
}

function eliminaTask(id) {
  const i = tstore.tasks.findIndex(x => x.id === id);
  if (i < 0) return;
  const x = tstore.tasks[i];
  if (x.evento) return;            /* un evento del calendario non si elimina di qui */
  const spunte = x.giorno ? gwsDi(x.gws).filter(g => dayChecks(x.giorno)[chiaveTask(x, g)]) : [];
  togliSpunte(x);                  /* niente spunte orfane */
  tstore.tasks.splice(i, 1);
  touch(); render(); paintDrawer();
  mostraUndo('Eliminata: ' + x.nome, () => {
    if (findTask(x.id)) return;
    tstore.tasks.splice(Math.min(i, tstore.tasks.length), 0, x);
    if (x.giorno) for (const g of spunte) setCheck(x.giorno, chiaveTask(x, g), true);
    touch(); render(); paintDrawer();
  });
}

/* due tocchi per eliminare: il primo chiede, il secondo fa */
$('tElimina').addEventListener('click', () => {
  const b = $('tElimina');
  if (b.textContent !== 'Sicuro?') { b.textContent = 'Sicuro?'; return; }
  if (ed && ed.id) {
    const old = findTask(ed.id);
    if (old) togliSpunte(old);                       /* niente spunte orfane */
    tstore.tasks = tstore.tasks.filter(x => x.id !== ed.id);
  }
  ed = null;
  dlgEd.close();
  touch(); render(); paintDrawer();
});

/* ------------------------------------------------------------- pesca ---- */

const dlgPesca = $('pesca');
let pescaGws = null;
let pescaKey = null;              /* il giorno della pesca: quello mostrato, o uno della vista Settimana */

/* Il + della sessione: una task nuova gia' li' dentro, oppure una pescata dal
   serbatoio con un tocco. */
/* Nel pescone si vede tutto: il serbatoio, quello che e' gia' su un giorno col
   bordino verde, e gli eventi del calendario col bordino blu. Cosi' si sa cosa
   c'e' gia' in giro prima di aggiungere. */
function paintPesca() {
  paintLista($('pescaList'), { pick: true, tutte: true, cal: true, riga: true, schedPrima: true, calSched: true });
}

function openPesca(g, k) {
  pescaGws = g;
  pescaKey = k || viewKey;
  $('pescaDay').textContent = nomeSessione(pescaKey, g) + ' · ' + fmtLong.format(new Date(pescaKey + 'T00:00:00'));
  paintPesca();
  apri(dlgPesca);
}

$('pescaList').addEventListener('click', ev => {
  const root = ev.target.closest('button.grproot');
  if (root) {
    const k = root.dataset.root;
    if (rootAperte.has(k)) rootAperte.delete(k); else rootAperte.add(k);
    salvaAperti();
    paintPesca(); paintDrawer();
    return;
  }
  const g = ev.target.closest('button.grpcli');
  if (g) {
    const k = g.dataset.cli;
    if (cliAperti.has(k)) cliAperti.delete(k); else cliAperti.add(k);
    salvaAperti();
    paintPesca(); paintDrawer();
    return;
  }
  const li = ev.target.closest('.trow[data-task]');
  const x = li && findTask(li.dataset.task);
  if (!x) return;
  /* un evento del calendario sta li' per farsi vedere: l'orario glielo da' il
     calendario, non si sposta dentro una sessione */
  if (x.evento) return;
  /* se nel frattempo il giorno mostrato e' diventato ieri, la task va su oggi */
  x.giorno = canSchedule(pescaKey) ? pescaKey : dayKey(today()); delete x.fatta;
  x.gws = [pescaGws];
  riapriSessione(x);
  dlgPesca.close();
  touch(); render(); paintDrawer();
});
$('pescaNuova').addEventListener('click', () => {
  dlgPesca.close();
  openEditor(null, { giorno: pescaKey, gws: pescaGws });
});
$('pescaAnnulla').addEventListener('click', () => dlgPesca.close());
/* come l'editor: un foglio dal basso, che si chiude toccando fuori o
   tirandolo giu' */
dlgPesca.addEventListener('click', ev => { if (ev.target === dlgPesca) dlgPesca.close(); });
(() => {
  let y0 = null;
  dlgPesca.addEventListener('touchstart', e => {
    const lista = $('pescaList');
    const libero = e.touches.length === 1 && !(lista.contains(e.target) && lista.scrollTop > 0);
    y0 = libero ? e.touches[0].clientY : null;
  }, { passive: true });
  dlgPesca.addEventListener('touchend', e => {
    if (y0 != null && e.changedTouches[0].clientY - y0 > 90) dlgPesca.close();
    y0 = null;
  }, { passive: true });
})();
$('pescaNuova').textContent = '+ Nuova task';

/* ------------------------------------------------------ impostazioni ---- */

const dlgImp = $('impostazioni');

function openImpostazioni() {
  $('sviluppo').open = false;        /* si riapre sempre chiusa */
  $('tokenCopia').textContent = 'Copia';
  $('chiaveCopia').textContent = 'Copia';
  $('tokenInput').value = token;
  $('chiaveInput').value = chiave;
  const s = $('tokenStato');
  s.className = 'nota';
  s.textContent = token ? 'Token impostato.' : 'Niente token: le task si leggono ma non si salvano.';
  const c = $('chiaveStato');
  c.className = 'nota';
  c.textContent = chiaveKo ? 'L\'ultimo file non si apriva: chiave mancante o sbagliata.'
                : chiave   ? 'Chiave impostata.'
                :            'Niente chiave: calendario e task viaggiano in chiaro.';
  apri(dlgImp);
}

$('impostazioniForm').addEventListener('submit', () => {
  token = $('tokenInput').value.trim();
  chiave = $('chiaveInput').value.trim();
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    if (chiave) localStorage.setItem(CHIAVE_KEY, chiave);
    else localStorage.removeItem(CHIAVE_KEY);
  } catch (e) { /* restano solo in memoria */ }
  /* con la chiave nuova si riprova ad aprire quello che non si apriva */
  chiaveKo = false;
  loadCalendar();
  pullTasks();
  salvaErr = '';
  beatAuth = true;                /* col token nuovo il battito riprova la quota personale */
  beatQuota = 0;
  loadBeat();                     /* subito, senza aspettare il tick */
  paintSalva();
  if (token) provaToken();
  else paintSync('niente token');
});
$('tokenAnnulla').addEventListener('click', () => dlgImp.close());

/* Il token si copia, per incollarlo su un altro telefono: quello scritto nel
   campo, anche se non ancora salvato. Se il browser non concede gli appunti,
   il campo si mostra e si seleziona, e si copia a mano. */
/* Copiare token e Data key: il campo e il suo bottone */
function copiaCampo(idInput, idBtn) {
  $(idBtn).addEventListener('click', async () => {
    const inp = $(idInput);
    const b = $(idBtn);
    const v = inp.value.trim();
    if (!v) { b.textContent = 'Vuoto'; return; }
    try {
      await navigator.clipboard.writeText(v);
      b.textContent = 'Copiato';
    } catch (e) {
      /* la via vecchia: il testo selezionato e il comando copia */
      inp.type = 'text';
      inp.focus();
      inp.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { /* niente */ }
      b.textContent = ok ? 'Copiato' : 'Seleziona e copia';
    }
    setTimeout(() => { if (b.isConnected) b.textContent = 'Copia'; }, 2500);
  });
}
copiaCampo('tokenInput', 'tokenCopia');
copiaCampo('chiaveInput', 'chiaveCopia');
/* chiudendo, token e chiave tornano nascosti */
dlgImp.addEventListener('close', () => { $('tokenInput').type = 'password'; $('chiaveInput').type = 'password'; });

/* Il tema: scuro com'era, o chiaro su fondo bianco. Si cambia al tocco, senza
   Save: e' una preferenza di questo schermo, non un dato del file. Lo segue
   anche l'app dei workout nella tendina. */
const TEMA_KEY = 'gwork-tema-v1';
function paintTema() {
  const chiaro = document.documentElement.dataset.theme === 'light';
  for (const b of document.querySelectorAll('#temaScelta [data-tema]')) {
    b.classList.toggle('sel', (b.dataset.tema === 'light') === chiaro);
  }
}
function temaWk() {
  const f = $('wframe');
  try {
    const r = f && f.contentDocument && f.contentDocument.documentElement;
    if (!r) return;
    if (document.documentElement.dataset.theme === 'light') r.dataset.theme = 'light';
    else delete r.dataset.theme;
  } catch (e) { /* cornice non ancora pronta: prende il tema da sola */ }
}
$('temaScelta').addEventListener('click', ev => {
  const b = ev.target.closest('[data-tema]');
  if (!b) return;
  const chiaro = b.dataset.tema === 'light';
  if (chiaro) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  $('metaTema').content = chiaro ? '#ffffff' : '#0d0f12';
  try { localStorage.setItem(TEMA_KEY, chiaro ? 'light' : 'dark'); } catch (e) { /* solo per ora */ }
  paintTema();
  temaWk();
});
paintTema();

/* Una lettura autenticata: se passa, il token e' buono. Scrivere lo si
   scopre al primo Salva, e se manca il permesso lo dice lui. */
async function provaToken() {
  try {
    const r = await fetch(TASK_API + '?ref=' + TASK_BRANCH, { headers: ghHeaders(), cache: 'no-store' });
    if (r.status === 401) paintSync('token rifiutato', true);
    else if (r.ok || r.status === 404) paintSync('token accettato');
    else paintSync('token: errore ' + r.status, true);
  } catch (e) {
    paintSync('senza rete', true);
  }
}

/* -------------------------------------------------------------- sync ----- */

let salvando = false, salvaErr = '';
let syncMsg = '', syncErr = false;

function ghHeaders() {
  const h = { Accept: 'application/vnd.github+json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return h;
}

/* ----------------------------------------------------------- cifratura --- */

/* Il repository e' pubblico: chi lo trova legge calendario e task. Con una
   chiave impostata i due file diventano un pacchetto illeggibile — AES-GCM a
   256 bit, chiave ricavata dalla parola con PBKDF2. Senza chiave non cambia
   niente: si scrive e si legge in chiaro, come e' sempre stato.

   Il formato: { enc:1, fp, salt, iv, ct }. `fp` e' l'impronta del contenuto in
   chiaro e serve al workflow per capire se gli eventi sono cambiati senza
   doverlo aprire. Un file senza `enc` e' in chiaro e si legge com'e': cosi' il
   passaggio da chiaro a cifrato non rompe niente. */

/* Il codice sta in gw-cifra.js (stesso formato, stessa chiave): qui solo i
   nomi di sempre, con la chiave di questo telefono. */
const cifra   = (testo, fp) => GWCifra.cifra(testo, chiave, fp);
const decifra = testo => GWCifra.decifra(testo, chiave);
const b64enc  = GWCifra.b64enc;
const b64dec  = GWCifra.b64dec;

/* Le ultime sha viste: una risposta dell'API rimasta in cache non deve
   sovrascrivere il telefono con una versione vecchia. */
function rememberSha(sha) {
  tstore.sha = sha;
  tstore.known = [sha].concat(tstore.known.filter(x => x !== sha)).slice(0, 4);
}

/* Due bottoni, uno stato: in alto nella pagina e in testa al menu'. */
function paintSalva() {
  for (const b of [$('salva'), $('salvaMenu')]) {
    b.hidden = true;                /* si salva da solo (piano 3.5) */
    b.disabled = salvando;
    b.classList.toggle('err', !!salvaErr);
    b.textContent = salvando ? 'Salvo…' : salvaErr ? 'Salva — ' + salvaErr : 'Salva';
  }
  /* e il Save dell'editor dei workout, se e' aperto */
  const a = wkApp();
  if (a) a.paintSalva();
}

/* Lo stato del salvataggio automatico (gw-salva.js): verde, giallo, rosso */
let statoSalva = { livello: 'verde', testo: '' };
function paintStato(st) {
  if (st) statoSalva = st;
  if (typeof paintPallino === 'function') paintPallino();
}

function paintSync(msg, err) {
  if (msg !== undefined) { syncMsg = msg; syncErr = !!err; }
  const s = $('sync');
  s.textContent = syncErr ? syncMsg : tstore.dirty ? 'modifiche non salvate' : syncMsg;
  s.classList.toggle('err', syncErr);
}

/* Il file dal branch task. Senza token si legge lo stesso. Se il telefono ha
   modifiche non salvate, vince il telefono: online si guarda soltanto. */
async function pullTasks() {
  let r;
  try {
    r = await fetch(TASK_API + '?ref=' + TASK_BRANCH, { headers: ghHeaders(), cache: 'no-store' });
  } catch (e) {
    return;                       /* offline: si va avanti con la copia locale */
  }
  /* token scaduto o revocato: lo si dice, ma leggere si puo' lo stesso, anonimi.
     L'avviso resta anche dopo la rilettura, altrimenti "allineato" lo coprirebbe. */
  let tokenKo = false;
  if (r.status === 401 && token) {
    tokenKo = true;
    paintSync('token rifiutato', true);
    try {
      r = await fetch(TASK_API + '?ref=' + TASK_BRANCH, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
    } catch (e) { return; }
  }
  const fine = msg => paintSync(tokenKo ? 'token rifiutato' : msg, tokenKo);
  if (r.status === 404) { if (!tstore.sha) fine('ancora nessun file online'); return; }
  if (!r.ok) return;

  let j;
  try { j = await r.json(); } catch (e) { return; }
  if (!j || !j.sha) return;
  if (tstore.known.indexOf(j.sha) >= 0) { importaEsercizi(); return; }   /* gia' vista */

  let data;
  try {
    data = JSON.parse(await decifra(b64dec(j.content)));
  } catch (e) {
    paintSync('task cifrate: chiave mancante o sbagliata', true);
    chiaveKo = true;
    return;
  }
  /* i clienti prima delle task: una task tiene il suo cliente solo se il
     cliente esiste. Con modifiche non salvate comanda l'elenco del telefono. */
  const clienti = validClienti(data.clienti);
  if (!tstore.dirty) applicaClienti(clienti);
  /* Un telefono con modifiche ma senza un elenco suo (non ha mai letto il
     file) prende quello del file: senno' il suo Salva lo cancellerebbe, e di
     fabbrica nel codice resta solo l'agenzia. */
  else if (!tstore.clienti && clienti) {
    tstore.clienti = clienti; applicaClienti(clienti); saveLocal();
    render(); paintDrawer();
  }
  const remote = Array.isArray(data.tasks) ? data.tasks.map(validTask).filter(Boolean) : [];
  const piano  = wkDi(data);
  const dieta  = validDieta(data.dieta);
  const limiti = validLimiti(data.limiti);
  const schede = schedeDieta(data);
  const rout   = validRoutine(data.routine);

  if (tstore.dirty) {
    /* e' la nostra stessa versione, salvata dal salvagente senza risposta?
       Si guarda tutto il file, non solo le task: senno' una routine cambiata
       si spegneva qui senza partire. */
    if (sameDati(data, tstore)) {
      rememberSha(j.sha); tstore.dirty = false; saveLocal(); paintSalva();
      fine('allineato');
    } else {
      /* le due copie si uniscono: niente si perde, poi si salva da solo */
      uniscoDaFuori(data);
      rememberSha(j.sha);
      saveLocal();
      tidyTasks(); render(); paintDrawer(); wkRicarica();
      fine('unito con la copia online');
      if (salvaAuto) salvaAuto.cambio();
    }
    importaEsercizi();
    return;
  }

  tstore.tasks = remote;
  /* i workout non ancora pubblicati restano quelli del telefono */
  if (!wkDaPubblicare()) tstore.wk = WK.valida(piano);
  tstore.wkPub = piano;
  delete tstore.workout;
  tstore.dieta = dieta;
  tstore.limiti = limiti;
  tstore.schede = schede;
  tstore.routine = rout;
  tstore.clienti = clienti;
  tstore.tolti = validTolti(data.tolti);
  tstore.agg = validAgg(data.agg);
  settimanaCambiata();
  migraInfo();                    /* un file di prima: le info passano nella scheda */
  stampa(true);
  rememberSha(j.sha);
  tstore.dirty = false;
  saveLocal();
  tidyTasks(); render(); paintDrawer(); paintSalva();
  wkRicarica();
  fine('aggiornato alle ' + fmtTime.format(new Date()));
  importaEsercizi();
}

/* Gli esercizi gia' scritti nell'app dei workout (nome, descrizione, video)
   entrano nella libreria dell'editor, una volta sola. Si fa solo dopo aver
   letto il file online: cosi' l'aggiunta parte sopra l'ultima versione, e
   non sopra una copia vecchia del telefono. Poi va pubblicata come ogni
   modifica ai workout. */
let importando = false;
async function importaEsercizi() {
  if (tstore.wk.importati || importando) return;
  importando = true;
  try {
    const r = await fetch('workout/esercizi.json', { cache: 'no-store' });
    if (!r.ok) return;
    const righe = await r.json();
    if (tstore.wk.importati) return;
    WK.importa(tstore.wk, righe);
    wkCambio();
    wkRicarica();
  } catch (e) {
    /* niente rete o file rotto: si riprova alla prossima lettura */
  } finally {
    importando = false;
  }
}

/* Un commit solo, con tutto dentro. */
async function pushTasks(opts) {
  opts = opts || {};
  if (!tstore.dirty || salvando) return;
  if (!token) { salvaErr = 'token mancante'; paintSalva(); paintSync('token mancante', true); return; }

  salvando = true; salvaErr = ''; salvaRetry = false;
  paintSalva();

  /* la prima volta: la copia di sicurezza del file di prima (v55) */
  if (!(await assicuraBackup())) {
    salvando = false; salvaErr = 'copia di sicurezza non fatta'; salvaRetry = true; giriTasks++;
    paintSalva(); paintSync(salvaErr, true);
    return;
  }

  /* la fotografia di cio' che parte: se nel frattempo si tocca qualcosa,
     dirty deve restare acceso anche a salvataggio riuscito */
  const sent = fotoDati(tstore);
  const n = tstore.tasks.filter(x => !x.giorno).length;
  /* con la chiave impostata il file parte chiuso; senza, in chiaro come prima */
  const testo = JSON.stringify({ tasks: tstore.tasks, wk: WK.daFile(tstore.wkPub),
                                 dieta: tstore.dieta, limiti: tstore.limiti,
                                 schede: tstore.schede,
                                 routine: tstore.routine,
                                 clienti: tstore.clienti || undefined,
                                 agg: tstore.agg || {}, tolti: tstore.tolti || [] }, null, 2) + '\n';
  let corpo;
  try {
    corpo = await cifra(testo);
  } catch (e) {
    salvando = false; salvaErr = 'cifratura non riuscita'; paintSalva();
    paintSync('cifratura non riuscita: controlla la chiave', true);
    return;
  }
  const payload = {
    message: 'task: ' + n + ' in serbatoio, ' + (tstore.tasks.length - n) + ' schedulate',
    content: b64enc(corpo),
    branch:  TASK_BRANCH
  };
  if (tstore.sha) payload.sha = tstore.sha;
  const body = JSON.stringify(payload);

  const salvato = () => {
    giriTasks = 0;
    if (fotoDati(tstore) === sent) tstore.dirty = false;
    saveLocal(); paintSalva();
    paintSync('salvato alle ' + fmtTime.format(new Date()));
  };

  let r;
  try {
    r = await fetch(TASK_API, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders()),
      body: body,
      /* keepalive rifiuta corpi oltre 64 KiB: sopra soglia meglio un tentativo
         normale che un rifiuto certo spacciato per rete assente */
      keepalive: !!opts.keepalive && body.length < 60000
    });
  } catch (e) {
    salvando = false; salvaErr = 'senza rete'; salvaRetry = true; giriTasks++; paintSalva(); return;
  }
  salvando = false;

  /* sha vecchia: online e' cambiato qualcosa nel frattempo — di solito e' il
     salvagente di una chiusura precedente, arrivato senza che lo sapessimo.
     Si rilegge, e se e' la nostra stessa versione si e' gia' a posto;
     altrimenti si riprova una volta con la sha giusta. Vince il telefono. */
  if ((r.status === 409 || r.status === 422) && !opts.retry) {
    try {
      const cur = await fetch(TASK_API + '?ref=' + TASK_BRANCH, { headers: ghHeaders(), cache: 'no-store' });
      if (cur.status === 404) {
        /* non e' un conflitto: manca il branch, o il file */
        salvaErr = 'manca il ramo delle task'; paintSalva(); paintSync(salvaErr, true);
        return;
      }
      if (cur.ok) {
        const j = await cur.json();
        let data = null;
        try { data = JSON.parse(await decifra(b64dec(j.content))); } catch (e) { /* sotto */ }
        if (!data) {
          /* senza poterla leggere non si scrive sopra la copia di fuori */
          salvaErr = 'chiave dei dati?'; giriTasks++; paintSalva(); paintSync(salvaErr, true);
          return;
        }
        rememberSha(j.sha);
        if (sameDati(data, tstore)) { salvato(); return; }
        /* le due copie si uniscono, poi si riprova una volta con la sha nuova */
        uniscoDaFuori(data);
        saveLocal(); render(); paintDrawer();
        return pushTasks(Object.assign({}, opts, { retry: true }));
      }
    } catch (e) { /* si cade nell'errore qui sotto */ }
    salvaErr = 'conflitto'; salvaRetry = true; giriTasks++; paintSalva(); paintSync('non salvato: conflitto', true);
    return;
  }

  if (!r.ok) {
    salvaErr = r.status === 401 ? 'token rifiutato'
             : r.status === 403 ? 'token senza permesso'
             : r.status === 404 ? 'manca il ramo delle task'
             :                    'errore ' + r.status;
    salvaRetry = r.status >= 500;   /* un guasto di GitHub passa; un token no */
    giriTasks++;
    paintSalva(); paintSync(salvaErr, true);
    return;
  }

  let j = null;
  try { j = await r.json(); } catch (e) { /* salvato comunque */ }
  if (j && j.content && j.content.sha) rememberSha(j.content.sha);
  salvato();
}

/* Il salvagente: si chiama chiudendo l'app. keepalive chiede al browser di
   finire la richiesta anche se la pagina muore. Di solito basta, non sempre:
   per questo la copia locale resta comunque, e Salva ricompare alla riapertura. */
function salvagente() {
  if (!tstore.dirty || !token || salvando) return;
  pushTasks({ keepalive: true });
}

/* Un salvataggio caduto per la rete, o per un 5xx di GitHub, si riprova da
   solo: quando la rete torna, a ogni riapertura, e al passo del battito
   mentre l'app resta aperta. Token rifiutato o senza permesso no: quelli li
   sistema la persona, riprovare sarebbe solo rumore. */
let salvaRetry = false;
let giriTasks = 0;
function riprovaSalva() {
  if (!(tstore.dirty && salvaRetry && !salvando && token)) return;
  /* prima si guarda se nel telefono c'e' qualcosa di piu' fresco: non si manda
     su una copia vecchia rimasta in memoria */
  sincronizzaLocale();
  if (tstore.dirty && !salvando) pushTasks();
}

$('salva').addEventListener('click', () => pushTasks());
$('salvaMenu').addEventListener('click', () => pushTasks());

/* ------------------------------ settimana, sessione aperta, trascinamento --- */

/* Questi pezzi si costruiscono da soli, senza contare sulla pagina: se il
   telefono carica il codice nuovo insieme a un index.html vecchio rimasto in
   cache, l'app deve funzionare lo stesso. */
function nodo(tag, cls, id, txt) {
  const n = el(tag, cls, txt);
  if (id) n.id = id;
  return n;
}

/* --- la sessione aperta: tutto quello che nel blocco non ci sta. La nota si
   scrive qui, le task e gli eventi si leggono per intero, e da qui si
   aggiungono le task della sessione. */
const RAP_SEGNAPOSTO = 'Cosa hai fatto?';
const dlgSes = (() => {
  let d = $('sessione');
  if (d) return d;
  d = nodo('dialog', 'chiusura', 'sessione');
  d.setAttribute('aria-labelledby', 'sesTit');
  const box = el('div', 'chiusura-box');
  const head = el('header', 'chiusura-head seshead');
  const tt = el('div', 'sestt');
  const h = nodo('h2', 'chiusura-tit', 'sesTit');
  tt.appendChild(h);
  tt.appendChild(nodo('p', 'chiusura-day', 'sesQuando'));
  head.appendChild(tt);
  const m = nodo('button', 'more sesmenu', 'sesMenu', '⋯');
  m.type = 'button';
  m.setAttribute('aria-label', 'Solo questa data');
  head.appendChild(m);
  box.appendChild(head);

  /* due linguette: le task, e il rapporto di quello che si e' fatto */
  const tabs = el('div', 'sestabs');
  for (const [id, lab] of [['sesTabT', 'Task'], ['sesTabR', 'Rapporto']]) {
    const b = nodo('button', 'chip', id, lab);
    b.type = 'button';
    tabs.appendChild(b);
  }
  box.appendChild(tabs);

  const pt = nodo('section', 'sespag', 'sesPagT');
  pt.appendChild(nodo('ul', 'evs seslista', 'sesLista'));
  pt.appendChild(nodo('p', 'nota', 'sesVuoto', 'Ancora niente qui.'));
  pt.appendChild(nodo('div', 'sescampo', 'sesCampo'));
  pt.appendChild(nodo('p', 'sesinfo', 'sesInfo'));
  pt.appendChild(nodo('div', 'sesred', 'sesRed'));

  /* la nota: testo fisso, piccolo, con la matita sulla stessa riga (si scrive
     solo con la matita). Nella stessa riga, a destra, «Dalla Raccolta» (nel
     workout «Apri il workout»): una riga sola invece di due. I bottoni stanno
     prima del testo e a destra (float): una nota lunga gli gira intorno e
     sotto di loro torna larga quanto la finestra. */
  const nh = nodo('div', 'sesnota-head', 'sesNotaRiga');
  const naz = nodo('span', 'sesnota-az');
  const ne = nodo('button', 'sesnota-edit', 'sesNotaEdit', '✎');
  ne.setAttribute('aria-label', 'Modifica la nota');
  ne.type = 'button';
  naz.appendChild(ne);
  const piu = nodo('button', 'btn piccolo', 'sesPiu', 'Dalla Raccolta');
  piu.type = 'button';
  const sch = nodo('button', 'btn piccolo', 'sesScheda', 'Apri il workout');
  sch.type = 'button';
  naz.appendChild(piu);
  naz.appendChild(sch);
  nh.appendChild(naz);
  nh.appendChild(nodo('p', 'sesnota-testo', 'sesNotaTesto'));
  pt.appendChild(nh);
  const ta = nodo('textarea', 'commento', 'sesNota');
  ta.rows = 4;
  ta.maxLength = 4000;
  ta.hidden = true;
  ta.placeholder = 'Cosa fai qui, cosa ti serve. Si legge nella giornata quando c\'e\' posto.';
  pt.appendChild(ta);
  box.appendChild(pt);

  /* il rapporto: un modulo solo, uguale per la sessione e per il workout.
     I punti, la scheda del workout, e in fondo il campo col microfono a
     destra; appena si scrive, al posto del microfono c'e' «Salva». */
  const pr = nodo('section', 'sespag rap', 'sesPagR');
  pr.hidden = true;
  pr.appendChild(nodo('ul', 'rappunti', 'sesRapPunti'));
  pr.appendChild(nodo('p', 'raptolte', 'sesRapTolte'));
  pr.appendChild(nodo('ul', 'rapscheda', 'sesRapScheda'));
  pr.appendChild(nodo('p', 'nota', 'sesRapVuoto', 'Nessun rapporto.'));
  const scrivi = nodo('div', 'rapscrivi', 'sesRapScrivi');
  const rt = nodo('textarea', 'commento rapcampo', 'sesRapTesto');
  rt.rows = 1;
  rt.maxLength = 2000;
  rt.placeholder = RAP_SEGNAPOSTO;
  rt.setAttribute('enterkeyhint', 'send');
  rt.setAttribute('aria-label', 'Il rapporto, scritto');
  scrivi.appendChild(rt);
  const rs = nodo('button', 'btn btn-ok', 'sesRapSalva', 'Salva');
  rs.type = 'button';
  rs.hidden = true;
  scrivi.appendChild(rs);
  /* il microfono del rapporto: l'icona la mette voce-ui.js (MIC_SVG) */
  const sm = nodo('button', 'micpic', 'sesMic');
  sm.type = 'button';
  sm.setAttribute('aria-label', 'Detta il rapporto');
  sm.innerHTML = '<span class="micpicico" aria-hidden="true"></span>';
  scrivi.appendChild(sm);
  pr.appendChild(scrivi);
  box.appendChild(pr);

  /* in basso, vicino al pollice: Fatto e Chiudi */
  const btn = el('div', 'chiusura-btn sesbtn');
  const f = nodo('button', 'btn sesfatto', 'sesFatto', '✓ Fatto');
  f.type = 'button';
  btn.appendChild(f);
  const ok = nodo('button', 'btn', 'sesChiudi', 'Chiudi');
  ok.type = 'button';
  btn.appendChild(ok);
  box.appendChild(btn);
  d.appendChild(box);
  document.body.appendChild(d);
  return d;
})();
let sesId = null;                 /* la sessione aperta */
let sesScelta = false;            /* scelta con un tocco (non quella di adesso, nel pannello) */
let sesPag = 't';                 /* la linguetta: 't' task, 'r' rapporto */
const NOMI_GIORNO = ['domenica', 'lunedi\'', 'martedi\'', 'mercoledi\'', 'giovedi\'', 'venerdi\'', 'sabato'];
const sesAperta = () => dlgSes.open;
/* Il pannello a destra c'e' sul telefono aperto, nella giornata. Nella
   Settimana e nello Storico si nasconde: la sessione si apre sopra. */
const nelPannello = () => document.body.classList.contains('largo') && vista === 'day' && !inVistaB();

function logRoutine(testo) {
  const r = tstore.routine;
  r.log = [{ q: new Date().toISOString(), t: String(testo).slice(0, 200) }].concat(r.log || []).slice(0, 200);
}

/* Le righe di task dentro la sessione: come nel blocco, piu' [−] q [+] e ⋯.
   Se il fatto e' diverso dal previsto, a sinistra dei bottoni c'e' «40/»:
   il numero fatto; cambiare il previsto a mano lo toglie. Una task senza
   previsto col numero fatto dal rapporto («Follow up 3») lo tiene, come nel blocco. */
function rigaTaskSes(e, k, g, fatta, freccia, ro) {
  const li = rigaTask(e, k, g, fatta, freccia, ro);
  li.classList.add('trs');
  const x = e.task;
  const vecchio = li.querySelector('.tq');
  const diverso = !!(x.qFatto && x.q && x.qFatto !== x.q);
  if (vecchio && !(diverso && ro) && !(x.qFatto && !x.q)) vecchio.remove();
  const fr = li.querySelector('.tfr');
  if (diverso && ro) { /* resta «40/20», come nel blocco */ }
  else if (x.q && !ro) {
    if (diverso) {
      const tq = el('span', 'tq tqfatto');
      tq.appendChild(el('b', null, String(x.qFatto)));
      tq.appendChild(document.createTextNode('/'));
      tq.title = 'fatti ' + x.qFatto + ', previsti ' + x.q;
      li.insertBefore(tq, fr);
    }
    const qb = el('span', 'qbox');
    const meno = el('button', 'qb', '−'); meno.type = 'button'; meno.dataset.az = 'qmeno';
    meno.setAttribute('aria-label', 'Uno in meno');
    const num = el('button', 'qn', String(x.q)); num.type = 'button'; num.dataset.az = 'qnum';
    num.setAttribute('aria-label', 'Scrivi il numero');
    const piu = el('button', 'qb', '+'); piu.type = 'button'; piu.dataset.az = 'qpiu';
    piu.setAttribute('aria-label', 'Uno in piu\'');
    qb.appendChild(meno); qb.appendChild(num); qb.appendChild(piu);
    li.insertBefore(qb, fr);
  } else if (x.q) li.insertBefore(el('span', 'tq', String(x.q)), fr);
  const m = el('button', 'more', '⋯');
  m.type = 'button';
  m.dataset.task = x.id;
  m.dataset.gws = g;
  m.setAttribute('aria-label', 'Opzioni della task');
  li.appendChild(m);
  return li;
}

function paintSessione() {
  const r = routineFor(viewKey);
  const i = r.findIndex(t => t.id === sesId);
  if (i < 0) { chiudiSessione(); return; }
  const t = r[i];
  const c = dayChecks(viewKey);
  const evs = childrenOf(viewKey)[i] || [];
  const ro = !isEditable(viewKey);
  const end = fineTappa(r, i);

  $('sesTit').textContent = nomeVisto(t) + (t.soloOggi ? ' · solo oggi' : '');
  $('sesQuando').textContent = oraDa(t.da) + '–' + oraDa(end) + ' · ' + fmtDate.format(view);
  $('sesMenu').hidden = !canSchedule(viewKey);

  const fatto = !!c[t.id];
  const b = $('sesFatto');
  b.textContent = fatto ? '✓ Fatto' : 'Segna fatto';
  b.classList.toggle('sel', fatto);
  b.classList.toggle('btn-ok', !fatto);
  b.disabled = ro;
  $('sesChiudi').hidden = nelPannello();

  $('sesTabT').classList.toggle('sel', sesPag === 't');
  $('sesTabR').classList.toggle('sel', sesPag === 'r');
  $('sesTabT').setAttribute('aria-pressed', sesPag === 't' ? 'true' : 'false');
  $('sesTabR').setAttribute('aria-pressed', sesPag === 'r' ? 'true' : 'false');
  $('sesPagT').hidden = sesPag !== 't';
  $('sesPagR').hidden = sesPag !== 'r';

  const info = infoDi(t);
  $('sesInfo').hidden = !info;
  $('sesInfo').textContent = info ? '🍽 ' + info + (pastoSoloOggi(t) ? ' · solo oggi' : '') : '';

  /* le Red lines intere stanno nella Evening routine */
  const red = $('sesRed');
  red.textContent = '';
  red.hidden = t.id !== CLOSE_ID;
  if (t.id === CLOSE_ID) {
    red.appendChild(el('p', 'red-tit', 'Red lines'));
    const ul = el('ul', 'red-list');
    for (const v of RED_LINES) ul.appendChild(el('li', null, v));
    red.appendChild(ul);
  }

  /* la nota non si riscrive mentre la si sta scrivendo */
  if (document.activeElement !== $('sesNota')) $('sesNota').value = t.nota || '';
  /* senza nota non c'e' una scritta al suo posto: resta la matita */
  $('sesNotaTesto').textContent = t.nota || '';
  $('sesNotaEdit').hidden = ro;
  if (ro) paintNotaModo(false);

  const ul = $('sesLista');
  ul.textContent = '';
  ul.className = 'evs seslista k' + (t.col || 0);
  const tb = taskDelBlocco(evs, c);
  for (const e of evs) if (!e.task && !e.mancata) ul.appendChild(eventNode(e, !!c[e.id]));
  for (const e of tb.da) ul.appendChild(rigaTaskSes(e, viewKey, t.gws, false, frecciaDi(viewKey, end, false), ro));
  for (const e of tb.fatte) ul.appendChild(rigaTaskSes(e, viewKey, t.gws, true, '', ro));
  for (const e of evs) if (e.mancata) { const m = rigaMancata(e.mancata, null); m.classList.add('trs'); ul.appendChild(m); }
  ul.hidden = !evs.length;
  const puo = t.gws != null && canSchedule(viewKey);
  $('sesVuoto').hidden = true;
  $('sesVuoto').textContent = t.gws != null ? 'Ancora nessuna task qui.' : 'Nessun evento qui.';
  $('sesPiu').hidden = !puo;
  $('sesScheda').hidden = t.slot == null;
  /* giorno chiuso, senza nota e senza bottoni: la riga non c'e' */
  $('sesNotaRiga').hidden = ro && !t.nota && $('sesPiu').hidden && $('sesScheda').hidden;

  /* il campo per scrivere una task: come «+ aggiungi…» nel blocco */
  const cb = $('sesCampo');
  const giaQui = cb.querySelector('input');
  const chiave = viewKey + '@' + t.gws;
  if (!puo) cb.textContent = '';
  else if (!giaQui || cb.dataset.k !== chiave) {
    cb.textContent = '';
    cb.dataset.k = chiave;
    campoTask(cb, viewKey, t.gws, null).placeholder = '+ scrivi una task e premi Invio';
  }

  paintRapporto(t, evs, c);
}

/* Il nome dei blocchi di un rapporto quando nasce, uniti con « + »: si salva
   nel rapporto (rp.nome), cosi' lo Storico lo sa ancora se la sessione viene
   tolta dalla routine. ids: gli id delle tappe di quel giorno. */
function nomeBlocchi(k, ids) {
  const r = routineFor(k);
  return (ids || []).map(id => { const t = r.find(x => x.id === id); return t ? nomeTappa(t) : ''; })
    .filter(Boolean).filter((n, i, l) => l.indexOf(n) === i).join(' + ');
}
/* Il nome di un rapporto, per lo Storico e per «Scarica .md»: nel workout la
   scheda; altrimenti i blocchi del rapporto, uniti con « + », come si
   chiamano adesso nella routine. Se un blocco non c'e' piu' (sessione tolta
   dalla routine) vale il nome salvato nel rapporto; un rapporto vecchio
   senza nome resta «Rapporto». */
function nomeRapporto(rp, k) {
  if (rp.workout && rp.workout.scheda) return rp.workout.scheda;
  const r = routineFor(k);
  const ids = rp.tappe || [];
  const adesso = nomeBlocchi(k, ids);
  if (ids.length && ids.every(id => r.some(x => x.id === id))) return adesso || rp.nome || 'Rapporto';
  return rp.nome || adesso || 'Rapporto';
}

/* La scheda di un workout in forma compatta: «Squat ……… 4x8», su due colonne.
   esercizi: [{ nome, q, cambiato }]. Usata dal rapporto e dallo Storico.
   Torna quanti esercizi ha messo: senza esercizi chi la chiama non la mostra
   (niente scritta al suo posto). */
function paintScheda(ul, esercizi) {
  ul.textContent = '';
  const l = (esercizi || []).filter(e => e && e.nome);
  for (const e of l) {
    const li = el('li', e.cambiato ? 'diversa' : null);
    li.appendChild(el('span', 'n', e.nome));
    li.appendChild(el('span', 'q', e.q || ''));
    ul.appendChild(li);
  }
  /* nome lungo e quantita' lunga insieme («Bulgarian split squat con manubri ·
     3x10 per gamba»): in mezza riga andrebbero su 3 righe e 2; su una colonna
     sola ogni esercizio sta in una riga, e la scheda non viene piu' alta */
  ul.classList.toggle('una', l.some(e => e.nome.length + String(e.q || '').length > 40));
  return l.length;
}

/* Il testo scritto nel campo del rapporto e non salvato: uno per sessione
   (giorno|sessione), cosi' non finisce nel rapporto di un'altra. */
const bozzeRap = {};
/* Un rapporto scritto che il modello non ha salvato (niente rete, una
   domanda): il testo torna nel campo della sua sessione, non si perde. */
function rimettiBozzaRap(chiave, testo) {
  if (!chiave || !testo) return;
  const ta = $('sesRapTesto');
  if (ta.dataset.k === chiave) {
    ta.value = ta.value.trim() ? testo + '\n' + ta.value : testo;
    bozzeRap[chiave] = ta.value;
    paintRapScrivi();
  } else bozzeRap[chiave] = bozzeRap[chiave] ? testo + '\n' + bozzeRap[chiave] : testo;
}

/* La linguetta Rapporto, uguale per la sessione e per il workout: i punti di
   tutti i rapporti della sessione (dal piu' vecchio, una linea sottile fra uno
   e l'altro), le task tornate nella Raccolta in una riga (solo quelle che lo
   sono ancora e che nessun punto nomina gia'), la scheda del workout, e in
   fondo il campo col microfono. */
function paintRapporto(t, evs, c) {
  const k = viewKey;
  const ro = !isEditable(k);
  const tutti = rapportiDi(k, t.id).slice().sort((x, y) => String(x.ora || '').localeCompare(String(y.ora || '')));

  const pu = $('sesRapPunti');
  pu.textContent = '';
  tutti.forEach((rp, n) => {
    GWRegistro.puntiDi(rp).forEach((p, j) => pu.appendChild(el('li', n > 0 && j === 0 && pu.children.length ? 'nuovo' : null, p)));
  });
  pu.hidden = !pu.children.length;

  const ancora = new Set((evs || []).filter(e => e.mancata).map(e => e.mancata.nome));
  const detto = Array.from(pu.children).map(li => GWRegistro.norma(li.textContent));
  const parole = detto.map(p => p.split(/[^a-z0-9]+/));
  /* la prima parola delle cose fatte: «Chiamata con Marco» fatta non dice
     niente di «Chiamata Rossi» tornata nella Raccolta */
  const fatte1 = new Set();
  for (const rp of tutti) for (const v of rp.fatto || []) fatte1.add(GWRegistro.norma(v.nome).split(/[^a-z0-9]+/)[0]);
  const tolte = [];
  for (const rp of tutti) for (const n of rp.tolte || []) {
    if (tolte.indexOf(n) >= 0 || !ancora.has(n)) continue;
    /* gia' detta da un punto: col nome intero, o con la sua prima parola
       («Loom non fatto» per la task «Loom video») */
    const n0 = GWRegistro.norma(n), p0 = n0.split(/[^a-z0-9]+/)[0];
    if (detto.some(p => p.indexOf(n0) >= 0)) continue;
    if (p0.length >= 4 && !fatte1.has(p0) && parole.some(l => l.indexOf(p0) >= 0)) continue;
    tolte.push(n);
  }
  $('sesRapTolte').textContent = tolte.length ? 'Tornate nella Raccolta: ' + tolte.join(', ') : '';
  $('sesRapTolte').hidden = !tolte.length;

  /* il workout: la scheda del giorno; dopo un rapporto, quella salvata li'.
     Un blocco del workout senza scheda quel giorno (o con una scheda vuota)
     non mostra niente al suo posto: resta il rapporto a punti */
  const sc = $('sesRapScheda');
  const ultimo = t.slot != null ? tutti.filter(rp => rp.workout).pop() : null;
  const es = t.slot == null ? [] : ultimo ? ultimo.workout.esercizi
    : typeof schedaDelGiorno === 'function' ? schedaDelGiorno(k, t.slot).esercizi : [];
  sc.hidden = !paintScheda(sc, es);

  $('sesRapVuoto').hidden = !(ro && !tutti.length);
  $('sesRapScrivi').hidden = ro;
  /* il campo: ogni sessione ha la sua bozza */
  const ta = $('sesRapTesto');
  const chiave = k + '|' + t.id;
  if (ta.dataset.k !== chiave) { ta.dataset.k = chiave; ta.value = bozzeRap[chiave] || ''; }
  paintRapScrivi();
}

/* Campo vuoto: a destra il microfono. Campo con testo: al suo posto «Salva».
   Il campo cresce da solo fino a 3 righe. */
function paintRapScrivi() {
  const ta = $('sesRapTesto');
  const pieno = !!ta.value.trim();
  $('sesRapSalva').hidden = !pieno;
  $('sesMic').hidden = pieno;
  ta.style.height = '';
  if (ta.value && ta.scrollHeight > ta.clientHeight) ta.style.height = Math.min(80, ta.scrollHeight + 2) + 'px';
  /* il segnaposto e lo stato del microfono (voce-ui.js) */
  if (typeof paintMicSessione === 'function') paintMicSessione();
  else ta.placeholder = RAP_SEGNAPOSTO;
}

/* Salva il rapporto scritto: una funzione sola. Nel blocco del workout con
   la scheda e' il rapporto del workout (voce-sezioni.js); senza scheda fa
   come le altre sessioni. Con le chiavi della voce lo scritto fa come il
   dettato; senza, resta il rapporto semplice. */
function salvaRapporto() {
  const k = viewKey, id = sesId;
  const ta = $('sesRapTesto');
  const testo = ta.value.trim();
  if (!testo || !id || !isEditable(k)) return;
  const i = routineFor(k).findIndex(t => t.id === id);
  if (i < 0) return;
  const t = routineFor(k)[i];
  /* il campo si svuota subito; se il modello poi non salva (niente rete, una
     domanda), il testo torna nel campo: rimettiBozzaRap */
  const chiave = k + '|' + id;
  ta.value = '';
  delete bozzeRap[chiave];
  paintRapScrivi();
  if (haScheda(k, t.slot) && typeof salvaRapportoWorkout === 'function') { salvaRapportoWorkout(testo, k, t.slot, chiave); return; }
  if (typeof rapportoScritto === 'function' && rapportoScritto(testo, chiave)) return;
  const evs = childrenOf(k)[i] || [];
  const ora = new Date().toISOString();
  const r = { id: 'r' + Date.now().toString(36), tappe: [id], nome: nomeTappa(t), ora: ora,
              previsto: GWRegistro.previsto(evs.filter(e => e.task).map(e => e.task)),
              fatto: GWQuantita.leggiFatto(testo), testo: testo, agg: ora };
  rapporti[k] = (rapporti[k] || []).concat([r]);
  writeStore(RAPPORTI_KEY, rapporti);
  segnaLog(k);
  render();
  mostraUndo('Rapporto salvato', () => {
    rapporti[k] = (rapporti[k] || []).filter(v => v.id !== r.id);
    if (!rapporti[k].length) delete rapporti[k];
    writeStore(RAPPORTI_KEY, rapporti);
    segnaLog(k);
    render();
  });
}
$('sesRapTesto').addEventListener('input', () => {
  const ta = $('sesRapTesto');
  if (ta.dataset.k) { if (ta.value.trim()) bozzeRap[ta.dataset.k] = ta.value; else delete bozzeRap[ta.dataset.k]; }
  paintRapScrivi();
});
$('sesRapTesto').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
  ev.preventDefault();
  salvaRapporto();
});
$('sesMic').addEventListener('click', () => { if (typeof avviaMicSessione === 'function') avviaMicSessione(); });
$('sesRapSalva').addEventListener('click', salvaRapporto);
$('sesTabT').addEventListener('click', () => { sesPag = 't'; paintSessione(); });
$('sesTabR').addEventListener('click', () => { sesPag = 'r'; paintSessione(); });

/* La nota e' un testo fisso; col tasto Modifica diventa un campo, e il
   tasto diventa Salva. */
function paintNotaModo(scrivi) {
  $('sesNota').hidden = !scrivi;
  $('sesNotaTesto').hidden = scrivi;
  $('sesNotaEdit').textContent = scrivi ? 'Salva' : '✎';
}
$('sesNotaEdit').addEventListener('click', () => {
  if ($('sesNota').hidden) {
    paintNotaModo(true);
    $('sesNota').focus();
  } else {
    salvaNota(sesId, $('sesNota').value);
    paintNotaModo(false);
  }
});

/* La sessione: sul telefono chiuso una finestra (showModal), sul telefono
   aperto il pannello a destra (show, non blocca la pagina). */
function openSessione(id, pag) {
  const cambia = sesId !== id || !sesScelta;
  sesId = id;
  sesScelta = true;
  /* senza una linguetta chiesta: il blocco che ha gia' un rapporto si apre sul
     rapporto (si legge con un tocco in qualunque punto), gli altri sulle task */
  if (cambia || pag) sesPag = pag ? (pag === 'rapporto' ? 'r' : 't') : (rapportiDi(viewKey, id).length ? 'r' : 't');
  paintNotaModo(false);
  if (nelPannello()) { mostraPannello('s'); render(); fondoRapporto(); return; }
  paintSessione();
  if (!dlgSes.open) { apri(dlgSes); dlgSes.focus(); }
  fondoRapporto();
}
/* Aperta sul rapporto con tanti punti (piu' alti della finestra): si parte dal
   fondo, dove stanno l'ultimo rapporto e il campo, non dai rapporti vecchi. */
function fondoRapporto() {
  if (sesPag === 'r' && dlgSes.open) dlgSes.scrollTop = dlgSes.scrollHeight;
}
function chiudiSessione() {
  if (dlgSes.open) dlgSes.close();
}

/* La nota sta scritta sulla sessione, nella settimana: vale ogni volta che
   quel giorno torna, e sulle copie collegate negli altri giorni. */
function salvaNota(id, testo) {
  if (!id) return;
  const t = routineFor(viewKey).find(x => x.id === id);
  if (!t) return;
  testo = String(testo || '').replace(/\s+$/, '').slice(0, 4000);
  if (testo === (t.nota || '')) return;
  const w = settimanaDaScrivere();
  const x = w.sess.find(v => v.id === t.sid);
  if (!x) return;
  for (const v of w.sess) if (v === x || (x.group && v.group === x.group)) v.nota = testo;
  settimanaCambiata();
  touch();
  render();
}

$('sesNota').addEventListener('change', () => salvaNota(sesId, $('sesNota').value));
$('sesChiudi').addEventListener('click', () => { salvaNota(sesId, $('sesNota').value); chiudiSessione(); });
dlgSes.addEventListener('close', () => {
  /* l'evento arriva dopo: se nel frattempo si e' riaperta (telefono chiuso) resta */
  if (!dlgSes.open && !nelPannello()) { sesId = null; sesScelta = false; }
  for (const r of rows) r.el.classList.remove('scelto');
  /* il microfono del rapporto, se stava registrando, si ferma (voce-ui.js) */
  if (typeof paintMic === 'function') paintMic();
});
dlgSes.addEventListener('click', ev => {
  if (ev.target === dlgSes && !nelPannello()) { salvaNota(sesId, $('sesNota').value); chiudiSessione(); }
});
$('sesLista').addEventListener('click', ev => {
  const az = ev.target.closest('[data-az]');
  const tr = ev.target.closest('.tr[data-task]');
  if (az && tr) {
    const id = tr.dataset.task, g = +tr.dataset.gws;
    const x = findTask(id);
    switch (az.dataset.az) {
      case 'spunta': spuntaTask(id, g, viewKey); return;
      case 'apri': openEditor(id); return;
      case 'qmeno': case 'qpiu':
        if (x && x.q) {
          x.q = Math.max(1, Math.min(GWQuantita.MAX, x.q + (az.dataset.az === 'qpiu' ? 1 : -1)));
          delete x.qFatto;        /* il numero l'ho cambiato a mano: quello dettato non vale piu' */
          touch(); render();
        }
        return;
      case 'qnum': scriviNumero(az, x); return;
      case 'ora':
        apriTendina(az, [{ k: 'ora', lab: '→ Ora' }, { k: 'domani', lab: '→ Domani' }], v => portaAvanti(id, v));
        return;
    }
  }
  clickFigli(ev);
});

/* Un tocco sul numero lo fa scrivere; vuoto toglie il numero. */
function scriviNumero(b, x) {
  if (!x) return;
  const inp = el('input', 'qin');
  inp.type = 'number';
  inp.inputMode = 'numeric';
  inp.min = '1';
  inp.max = String(GWQuantita.MAX);
  inp.value = String(x.q || '');
  inp.setAttribute('aria-label', 'Quanti');
  b.replaceWith(inp);
  inp.focus();
  inp.select();
  let fatto = false;
  const ok = () => {
    if (fatto) return;
    fatto = true;
    const n = parseInt(inp.value, 10);
    if (!inp.value.trim()) { delete x.q; delete x.qFatto; }
    else if (n >= 1 && n <= GWQuantita.MAX) { x.q = n; delete x.qFatto; }
    touch(); render();
  };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } if (ev.key === 'Escape') { fatto = true; render(); } });
  inp.addEventListener('blur', ok);
}

/* La spunta della sessione, da dentro. Sulla Evening routine chiede voto e
   commento, come sempre. */
$('sesFatto').addEventListener('click', () => {
  const id = sesId;
  if (!id || !isEditable(viewKey)) return;
  const fatto = !!dayChecks(viewKey)[id];
  if (id === CLOSE_ID && !fatto) {
    if (!nelPannello()) chiudiSessione();
    openChiusura();
    return;
  }
  setCheck(viewKey, id, !fatto);
  render();
  const k = viewKey;
  mostraUndo((fatto ? 'Riaperta: ' : 'Fatta: ') + $('sesTit').textContent, () => { setCheck(k, id, fatto); render(); });
});
function paintCloseOn() { /* la casella nel blocco non c'e' piu': si ridisegna e basta */ }

/* dal workout della giornata alla sua scheda, nel piano dei workout */
$('sesScheda').addEventListener('click', () => {
  if (!nelPannello()) chiudiSessione();
  setTab('w');
  openW(true);
});

$('sesPiu').addEventListener('click', () => {
  const t = routineFor(viewKey).find(x => x.id === sesId);
  if (t && t.gws != null) openPesca(t.gws);
});

/* --- il menu' ⋯ della sessione: Solo questa data (piano 5.5) --- */
$('sesMenu').addEventListener('click', () => {
  const k = viewKey, id = sesId;
  const t = routineFor(k).find(x => x.id === id);
  if (!t || !canSchedule(k)) return;
  const c = cambiDate[k];
  const voci = [
    { k: 'nome', lab: 'Rinomina o sostituisci' },
    { k: 'ora', lab: 'Cambia orario' },
    { k: 'salta', lab: 'Salta oggi', rosso: true }
  ];
  if (c && c.sess && c.sess[t.sid]) voci.push({ k: 'ripristina', lab: 'Ripristina' });
  apriTendina($('sesMenu'), voci, v => cambiaSoloData(k, t, v));
});

/* Un cambio di quella data sola: va in overrides/, la routine fissa non si tocca. */
function cambiaSoloData(k, t, v) {
  const c = cambiDate[k] || {};
  const prima = JSON.parse(JSON.stringify(c.sess || {}));
  const metti = campi => {
    const sess = JSON.parse(JSON.stringify(c.sess || {}));
    if (campi === null) delete sess[t.sid];
    else sess[t.sid] = Object.assign({}, sess[t.sid] || {}, campi);
    salvaCambiData(k, { sess: sess });
    render();
    const nome = nomeTappa(t);
    mostraUndo((campi === null ? 'Ripristinata: ' : campi.via ? 'Saltata oggi: ' : 'Cambiata solo oggi: ') + nome,
               () => { salvaCambiData(k, { sess: prima }); render(); });
  };
  if (v === 'salta') { if (!nelPannello()) chiudiSessione(); metti({ via: true }); return; }
  if (v === 'ripristina') { metti(null); return; }
  const w = settimana();
  const orig = w.sess.find(x => x.id === t.sid) || {};
  if (v === 'nome') {
    chiediCampi('Solo questa data', [
      { k: 't', lab: 'Nome', tipo: 'text', val: nomeTappa(t) },
      { k: 'cat', lab: 'Categoria', tipo: 'select', val: orig.cat || '',
        opzioni: [{ k: '', lab: '—' }].concat(w.cats.map(x => ({ k: x.id, lab: x.name }))) }
    ], r => { if (r.t.trim()) metti({ t: r.t.trim().slice(0, 60), cat: r.cat }); });
    return;
  }
  if (v === 'ora') {
    const r0 = routineFor(k), i = r0.indexOf(t);
    chiediCampi('Solo questa data', [
      { k: 'da', lab: 'Inizio', tipo: 'time', val: oraDa(t.da) },
      { k: 'a', lab: 'Fine', tipo: 'time', val: oraDa(i >= 0 ? fineTappa(r0, i) : t.da + 30) }
    ], r => {
      const min = s => { const m = /^(\d\d):(\d\d)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
      const da = min(r.da), a = min(r.a);
      if (da == null || a == null || a <= da) return;
      metti({ da: da, a: a });
    });
  }
}

/* Una finestrina con pochi campi: testo, ora, scelta. cb(valori) su Conferma. */
function chiediCampi(titolo, campi, cb) {
  let d = $('chiedi');
  if (!d) {
    d = nodo('dialog', 'chiusura', 'chiedi');
    d.setAttribute('aria-labelledby', 'chiediTit');
    document.body.appendChild(d);
  }
  d.textContent = '';
  const f = el('form', 'chiusura-box');
  f.method = 'dialog';
  f.appendChild(nodo('h2', 'chiusura-tit', 'chiediTit', titolo));
  const inp = {};
  for (const c of campi) {
    const id = 'chiedi-' + c.k;
    const l = el('label', 'commento-lab', c.lab);
    l.htmlFor = id;
    f.appendChild(l);
    let x;
    if (c.tipo === 'select') {
      x = el('select', 'campo');
      for (const o of c.opzioni) { const op = el('option', null, o.lab); op.value = o.k; x.appendChild(op); }
    } else if (c.tipo === 'area') {
      x = el('textarea', 'campo campoarea');
      x.rows = c.righe || 6;
      x.maxLength = c.max || 20000;
    } else {
      x = el('input', 'campo');
      x.type = c.tipo || 'text';
      x.maxLength = c.max || 60;
    }
    x.id = id;
    x.value = c.val || '';
    inp[c.k] = x;
    f.appendChild(x);
  }
  const b = el('div', 'chiusura-btn');
  const no = el('button', 'btn', 'Annulla'); no.type = 'button';
  no.addEventListener('click', () => d.close());
  const ok = el('button', 'btn btn-ok', 'Conferma'); ok.type = 'submit'; ok.value = 'ok';
  b.appendChild(no); b.appendChild(ok);
  f.appendChild(b);
  f.addEventListener('submit', () => {
    const r = {};
    for (const k of Object.keys(inp)) r[k] = inp[k].value;
    setTimeout(() => cb(r), 0);
  });
  d.appendChild(f);
  apri(d);
}


/* --- l'editor della routine: e' la pagina del calendario «Routine simone»,
   con la settimana intera e il conto delle ore, ospitata in una cornice.
   Legge e scrive la settimana passando di qui. */
let rtFuoco = null;               /* il giorno e la sessione su cui l'editor si apre */
window.RoutineWeek = {
  get: () => JSON.parse(JSON.stringify(settimana())),
  set: w => {
    const v = validWeek(w);
    if (!v) return;
    tstore.routine.week = v;
    settimanaCambiata();
    touch();
    render();
  },
  tema: () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  fuoco: () => rtFuoco,
  /* I pasti della dieta, presi dalla dieta stessa: gli spuntini si collegano
     alle linee, gli altri pasti alle sessioni. */
  pasti: () => PASTI.map(p => ({ pasto: p.pasto, linea: /snack/i.test(p.pasto) })),
  pastoDaNome: (testo, da) => pastoDaNome(testo, da),
  chiudi: () => { const d = $('routineEd'); if (d && d.open) d.close(); },
  /* La vista Settimana dell'editor: i prossimi n giorni veri, da oggi, con le
     sessioni, gli eventi del calendario e le task messe in ogni sessione. Si
     guarda e basta: le task si aprono e si aggiungono con le finestre di qui. */
  giorni: n => {
    const out = [];
    for (let i = 0; i < (n || 7); i++) {
      const d = shift(today(), i), k = dayKey(d);
      const r = routineFor(k), g = childrenOf(k), c = dayChecks(k);
      out.push({
        k: k, wd: (d.getDay() + 6) % 7, num: d.getDate(), oggi: i === 0, posa: canSchedule(k),
        sess: r.map((x, j) => ({
          sid: x.sid, da: x.da, a: x.linea ? x.da : fineTappa(r, j), nome: nomeVisto(x, k),
          col: x.col || 0, linea: !!x.linea, gws: x.gws != null ? x.gws : null, fatta: !!c[x.id],
          eventi: g[j].filter(e => !e.task && !e.mancata
                                 && (!(e.pezzi > 1) || e.id === e.evId + '@' + e.fasce[0]))
                      .map(e => ({ t: e.title, ora: e.txt })),
          task: g[j].filter(e => e.task).map(e => ({ id: e.task.id, nome: e.task.nome,
                                                     rank: e.task.rank, fatta: !!c[e.id] }))
        }))
      });
    }
    return out;
  },
  apriTask: id => { if (findTask(id)) openEditor(id); },
  /* un blocco della Settimana: la sua sessione si apre sopra la Settimana */
  apriSessione: (k, sid) => {
    const t = routineFor(k).find(x => x.sid === sid || x.id === sid);
    if (!t) return;
    view = new Date(k + 'T00:00:00');
    viewKey = k;
    caricaMese(monthKey(k));
    openSessione(t.id);
  },
  aggiungi: (k, g) => { if (canSchedule(k)) openPesca(g, k); },
  ascolta: (fn, on) => {
    if (typeof fn !== 'function') return;
    if (on === false) rtAscolta.delete(fn); else rtAscolta.add(fn);
  }
};

/* --- Day o Week nella schermata. Day e' la giornata di sempre; Week mostra i
   prossimi 7 giorni in una cornice (routine-week.html?solo=settimana): la
   routine li' non si modifica, le task si aggiungono e si aprono con le
   finestre di qui. La scelta resta nel telefono. */
const VISTA_KEY = 'gwork-vista-v1';
let vista = 'day';
try { if (localStorage.getItem(VISTA_KEY) === 'week') vista = 'week'; } catch (e) { /* si resta sul giorno */ }

function misuraSett() {
  const f = document.getElementById('settFrame');
  if (!f) return;
  const foot = document.querySelector('.foot');
  const h = window.innerHeight - $('top').offsetHeight - (foot ? foot.offsetHeight : 0);
  f.style.height = Math.max(240, h) + 'px';
}

function paintVista() {
  document.body.classList.toggle('settimana', vista === 'week');
  for (const b of $('vista').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', b.dataset.v === vista ? 'true' : 'false');
  }
  let f = document.getElementById('settFrame');
  if (window.gwPronto) riponiPannello();
  if (vista === 'week') {
    if (!f) {
      f = document.createElement('iframe');
      f.id = 'settFrame';
      f.className = 'settframe';
      f.title = 'Settimana';
      f.src = 'routine-week.html?solo=settimana';
      $('list').after(f);
    }
    misuraSett();
  } else if (f) f.remove();       /* tolta la cornice, smette di ascoltare */
}

$('vista').addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b || b.dataset.v === vista) return;
  vista = b.dataset.v;
  try { localStorage.setItem(VISTA_KEY, vista); } catch (e) { /* vale fino alla chiusura */ }
  paintVista();
});
window.addEventListener('resize', misuraSett);
paintVista();

/* --- trascinare una task dal Task Menu dentro una sessione. Sul telefono si
   tiene premuta la riga: il menu' si sposta, restano la giornata e le sessioni
   di lavoro accese, e la task si lascia su quella giusta. Col mouse basta
   trascinare. Lasciata in fondo allo schermo, sul cestino, si elimina (e si puo'
   annullare). Lasciata altrove, non succede niente e il menu' torna. */
let drag = null;                  /* { id, x, y, attivo, timer, ghost, raf } */
const CESTINO_PX = 84;           /* quanto e' alta la fascia del cestino, in fondo */
let dragFinitoAlle = 0;           /* per non aprire l'editor col tocco che chiude il gesto */

function dragRiga(target) {
  if (!target || !target.closest) return null;
  if (target.closest('input, button')) return null;
  const li = target.closest('#drawerList .trow[data-task]');
  if (!li) return null;
  const x = findTask(li.dataset.task);
  return x && !x.evento ? li : null;      /* un evento del calendario non si sposta */
}

function dragSotto(x, y) {
  const e = document.elementFromPoint(x, y);
  return e && e.closest ? e.closest('.blk.posa') : null;
}

function dragInizia() {
  if (!drag || drag.attivo) return;
  const t = findTask(drag.id);
  /* si posa solo da oggi in avanti: su un giorno passato non c'e' dove */
  if (!t || !canSchedule(viewKey)) { drag = null; return; }
  drag.attivo = true;
  gValido = false;                /* non e' il gesto che apre e chiude i pannelli */
  document.body.classList.add('trascina');
  for (const r of rows) if (r.t.gws != null) r.el.classList.add('posa');
  const g = el('div', 'dragghost', t.nome);
  document.body.appendChild(g);
  drag.ghost = g;
  /* in fondo allo schermo: lasciata li', la task si elimina */
  const c = el('div', 'cestino', 'Lascia qui per eliminare');
  document.body.appendChild(c);
  drag.cestino = c;
  if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* niente vibrazione */ } }
  dragMuovi(drag.x, drag.y);
  /* vicino ai bordi la giornata scorre da sola */
  const giro = () => {
    if (!drag || !drag.attivo) return;
    const h = window.innerHeight;
    if (drag.y < 170) window.scrollBy(0, -9);
    else if (drag.y > h - 160 && drag.y <= h - CESTINO_PX) window.scrollBy(0, 9);
    dragMuovi(drag.x, drag.y);
    drag.raf = requestAnimationFrame(giro);
  };
  drag.raf = requestAnimationFrame(giro);
}

function dragMuovi(x, y) {
  if (!drag) return;
  drag.x = x; drag.y = y;
  if (!drag.attivo) return;
  drag.ghost.style.transform = 'translate(' + Math.round(x + 10) + 'px,' + Math.round(y - 44) + 'px)';
  const giu = y > window.innerHeight - CESTINO_PX;
  if (drag.cestino) drag.cestino.classList.toggle('qui', giu);
  drag.ghost.classList.toggle('via', giu);
  const b = giu ? null : dragSotto(x, y);
  for (const r of rows) r.el.classList.toggle('posa-qui', r.el === b);
}

function dragFine(annulla) {
  if (!drag) return;
  const d = drag;
  drag = null;
  clearTimeout(d.timer);
  if (!d.attivo) return;
  dragFinitoAlle = Date.now();
  if (d.raf) cancelAnimationFrame(d.raf);
  const giu = !annulla && d.y > window.innerHeight - CESTINO_PX;
  const b = annulla || giu ? null : dragSotto(d.x, d.y);
  if (d.ghost) d.ghost.remove();
  if (d.cestino) d.cestino.remove();
  for (const r of rows) r.el.classList.remove('posa', 'posa-qui');
  document.body.classList.remove('trascina');
  if (giu) { eliminaTask(d.id); return; }
  if (!b) return;
  const t = routineFor(viewKey).find(v => v.id === b.dataset.tappa);
  const x = findTask(d.id);
  if (!t || t.gws == null || !x || x.evento || !canSchedule(viewKey)) return;
  /* come pescarla dal +: la task va su questo giorno, in questa sessione */
  if (x.giorno && x.giorno !== viewKey) togliSpunte(x);
  x.giorno = viewKey;
  delete x.fatta;
  x.gws = [t.gws];
  riapriSessione(x);
  touch(); render(); paintDrawer();
}

/* col dito: tenere premuto. Chi muove subito sta scorrendo l'elenco. */
$('drawerList').addEventListener('touchstart', ev => {
  if (ev.touches.length !== 1) { dragFine(true); return; }
  const li = dragRiga(ev.target);
  if (!li) return;
  const p = ev.touches[0];
  const mio = { id: li.dataset.task, x: p.clientX, y: p.clientY, x0: p.clientX, y0: p.clientY, attivo: false };
  drag = mio;
  mio.timer = setTimeout(() => { if (drag === mio) dragInizia(); }, 380);
  /* gli ascolti stanno sulla riga toccata: continuano ad arrivare anche se
     nel frattempo il menu' si e' spostato */
  const muovi = e => {
    if (drag !== mio) return;
    const q = e.touches[0];
    if (!mio.attivo) {
      if (Math.abs(q.clientX - mio.x0) > 10 || Math.abs(q.clientY - mio.y0) > 10) { clearTimeout(mio.timer); drag = null; }
      return;
    }
    e.preventDefault();            /* si trascina: la pagina non scorre col dito */
    dragMuovi(q.clientX, q.clientY);
  };
  const fine = e => {
    li.removeEventListener('touchmove', muovi);
    li.removeEventListener('touchend', fine);
    li.removeEventListener('touchcancel', fine);
    if (drag !== mio) return;
    if (mio.attivo && e.cancelable) e.preventDefault();
    dragFine(e.type === 'touchcancel');
  };
  li.addEventListener('touchmove', muovi, { passive: false });
  li.addEventListener('touchend', fine);
  li.addEventListener('touchcancel', fine);
}, { passive: true });

/* tenendo premuto il telefono aprirebbe il suo menu': qui serve a trascinare */
$('drawerList').addEventListener('contextmenu', ev => {
  if (dragRiga(ev.target)) ev.preventDefault();
});

/* col mouse: premere e trascinare */
$('drawerList').addEventListener('mousedown', ev => {
  if (ev.button !== 0) return;
  const li = dragRiga(ev.target);
  if (!li) return;
  const mio = { id: li.dataset.task, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, attivo: false };
  drag = mio;
  const muovi = e => {
    if (drag !== mio) return;
    if (!mio.attivo) {
      if (Math.abs(e.clientX - mio.x0) < 6 && Math.abs(e.clientY - mio.y0) < 6) return;
      mio.x = e.clientX; mio.y = e.clientY;
      dragInizia();
      if (drag !== mio) return;
    }
    e.preventDefault();
    dragMuovi(e.clientX, e.clientY);
  };
  const fine = () => {
    document.removeEventListener('mousemove', muovi);
    document.removeEventListener('mouseup', fine);
    if (drag === mio) dragFine(false);
  };
  document.addEventListener('mousemove', muovi);
  document.addEventListener('mouseup', fine);
});


/* la riga dell'ora cammina da sola */
setInterval(paintAdesso, 60000);

/* ---------------------------------------------------------- avviamento --- */

try {
  localStorage.removeItem(LEGACY_KEY);   /* lo storico precedente va eliminato, non migrato */
} catch (e) {
  /* niente da rimuovere */
}

async function loadCalendar() {
  const before = cal ? cal.generatedAt : null;
  try {
    const r = await fetch(CAL_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    /* il file puo' essere cifrato: si legge come testo e si apre con la chiave */
    const j = JSON.parse(await decifra(await r.text()));
    if (!(j && typeof j === 'object' && j.days && typeof j.days === 'object')) throw new Error('forma');
    cal = j; calAt = Date.now(); calErr = false;
    chiaveKo = false;
  } catch (e) {
    /* Una lettura fallita non cancella il calendario: si tiene l'ultima copia
       buona e la riga in alto dice da quanto e' vecchia. Meglio un calendario
       di due ore fa che una giornata vuota. */
    calErr = true;
    /* la chiave sbagliata o assente si distingue da una rete che non va: sono
       due guasti diversi e si sistemano in due posti diversi */
    chiaveKo = /chiave|decrypt|operation-specific/i.test(String(e && e.message)) || e instanceof DOMException;
    if (chiaveKo) { cal = null; paintSync('calendario cifrato: chiave mancante o sbagliata', true); }
  }
  const first = !loaded;
  loaded = true;
  refreshRecords();
  paintFresh();
  /* stesso file: non si ridisegna, cosi' le descrizioni aperte restano aperte */
  if (first || !cal || cal.generatedAt !== before) render();
}

/* ---- Rilascio A: i file nuovi, il salvataggio automatico, la migrazione ---- */
GWFile.configura({ intestazioni: ghHeaders, chiave: () => chiave });

/* un salvatore per ogni file: le task, i cambi di una data, il registro */
const mensileSalvatore = m => ({
  salva: () => { if (!token) { m.ultimoErrore = 'token mancante'; return Promise.resolve(); } return m.salva(); },
  inCoda: () => m.inCoda(),
  giri: () => m.giri(),
  errore: () => m.errore()
});
salvaAuto = new GWSalva.Salva({
  salvatori: [
    { salva: () => pushTasks({ keepalive: document.visibilityState === 'hidden' }),
      inCoda: () => tstore.dirty ? 1 : 0, giri: () => giriTasks, errore: () => salvaErr },
    mensileSalvatore(ovMensile),
    mensileSalvatore(logMensile)
  ],
  onStato: st => paintStato(st)
});
salvaAuto.aggancia(window, document);

/* I mesi: questo, quello prima e, se domani cambia mese, quello dopo (3.2) */
const mesiLetti = {};
function caricaMese(m) {
  if (mesiLetti[m]) return mesiLetti[m];
  const p = Promise.all([logMensile.carica(m), ovMensile.carica(m)]).then(r => {
    if (r.some(x => x === 'rete' || x === 'errore')) delete mesiLetti[m];
    if (daRidisegnare) { daRidisegnare = false; refreshRecords(); render(); }
    return r;
  });
  mesiLetti[m] = p;
  return p;
}
function caricaMesi() {
  for (const k of Object.keys(mesiLetti)) delete mesiLetti[k];   /* si rileggono */
  const l = GWDate.mesiAvvio(dayKey(today()));
  if (l.indexOf(monthKey(viewKey)) < 0) l.push(monthKey(viewKey));
  return Promise.all(l.map(caricaMese));
}

deposito.apri().then(() => {
  /* la migrazione del registro, una volta sola (piano 3.4) */
  const s = regStore();
  const prima = GWRegistro.conta(s);
  const giorni = GWRegistro.migra(localStorage, s, new Date().toISOString());
  if (giorni) {
    writeStore(LOGAGG_KEY, logAgg);
    giorni.forEach(k => logMensile.segna(k));
    try {
      localStorage.setItem('gwork-migrazione-v1', JSON.stringify({ quando: new Date().toISOString(),
        prima: prima, dopo: GWRegistro.conta(regStore()), giorni: giorni.length }));
    } catch (e) { /* solo un promemoria */ }
  }
  caricaMesi().then(() => { if (salvaAuto.inCoda()) salvaAuto.cambio(); });
  salvaAuto.dipingi();
});

/* ===================================================== Rilascio A: schermo ===
   La testata su 2 righe con il pallino dello stato, la barra in basso, il
   menu' ⋯, il pannello a destra sul telefono aperto, lo Storico, il banner
   per annullare sopra le finestre (piano 5.1-5.13). */

/* Ogni finestra si apre da qui: dopo, il banner per annullare torna in cima. */
function apri(d) {
  if (!d.open) d.showModal();
  inCima();
}
/* Il microfono e il banner stanno sopra tutto. Una finestra modale rende
   inerte il resto della pagina: per restare toccabili si spostano dentro la
   finestra in cima, e tornano nel body quando si chiude. */
function inCima() {
  const modali = document.querySelectorAll('dialog:modal');
  const dove = modali.length ? modali[modali.length - 1] : document.body;
  for (const id of ['mic', 'undo']) {
    const x = $(id);
    if (!x || x.hidden || typeof x.showPopover !== 'function') continue;
    try { x.hidePopover(); } catch (e) { /* non era aperto */ }
    if (x.parentNode !== dove) dove.appendChild(x);
    try { x.showPopover(); } catch (e) { /* niente */ }
  }
}
document.addEventListener('close', ev => { if (ev.target && ev.target.tagName === 'DIALOG') inCima(); }, true);

/* Le Red lines: nella giornata una riga sola; intere nella Evening routine. */
const RED_LINES = ['No porn', 'No masturbation', 'No alcohol or drugs', 'No scrolling',
                   'No binge entertainment', 'No junk food'];

/* --- riga 1: l'ora e la tappa di adesso --- */
function paintRiga1() {
  const p = $('riga1');
  if (!p) return;
  const k = dayKey(today()), m = minutiAdesso();
  const r = routineFor(k);
  let qui = null;
  r.forEach((t, i) => { if (!t.linea && m >= t.da && m < fineTappa(r, i)) qui = t; });
  const dopo = qui ? null : r.find(t => !t.linea && t.da > m);
  p.textContent = fmtTime.format(new Date()) + (qui ? ' · ' + nomeVisto(qui, k)
                  : dopo ? ' · poi ' + nomeVisto(dopo, k) + ' alle ' + oraDa(dopo.da) : '');
}

/* --- il pallino dello stato: verde, giallo, rosso; un tocco mostra il testo --- */
function statoVoci() {
  const voci = [];
  if (chiaveKo) voci.push({ liv: 'rosso', t: 'Chiave dei dati mancante · tocca per scriverla', az: 'chiave' });
  const f = $('fresh');
  const lf = f.classList.contains('down') ? 'rosso' : f.classList.contains('stale') ? 'giallo' : 'verde';
  if (!(chiaveKo && lf === 'rosso')) voci.push({ liv: lf, t: f.textContent });
  if (statoSalva.livello !== 'verde' || statoSalva.testo) {
    voci.push({ liv: statoSalva.livello, t: statoSalva.testo || (statoSalva.livello === 'giallo' ? 'salvo…' : '') });
  }
  if (typeof statoVoce === 'function') for (const v of statoVoce()) voci.push(v);
  return voci.filter(v => v.t);
}
function paintPallino() {
  const b = $('pallino');
  if (!b) return;
  const voci = statoVoci();
  const liv = voci.some(v => v.liv === 'rosso') ? 'rosso' : voci.some(v => v.liv === 'giallo') ? 'giallo' : 'verde';
  b.dataset.liv = liv;
  b.setAttribute('aria-label', 'Stato: ' + voci.map(v => v.t).join('; '));
  const box = $('statoBox');
  if (box && !box.hidden) paintStatoBox();
}
function paintStatoBox() {
  const box = $('statoBox');
  box.textContent = '';
  for (const v of statoVoci()) {
    const r = el(v.az ? 'button' : 'p', 'statov ' + v.liv, v.t);
    if (v.az) { r.type = 'button'; r.addEventListener('click', () => { box.hidden = true; openImpostazioni(); }); }
    box.appendChild(r);
  }
}
$('pallino').addEventListener('click', ev => {
  ev.stopPropagation();
  const box = $('statoBox');
  box.hidden = !box.hidden;
  if (!box.hidden) paintStatoBox();
});
document.addEventListener('click', ev => {
  const box = $('statoBox');
  if (box && !box.hidden && !ev.target.closest('#statoBox')) box.hidden = true;
});

/* --- il menu' ⋯: Routine, Clienti, Impostazioni --- */
$('altroBtn').addEventListener('click', () => {
  const voci = [];
  if (!$('routineBtn').hidden) voci.push({ k: 'routine', lab: 'Routine' });
  if (!$('clientiBtn').hidden) voci.push({ k: 'clienti', lab: 'Clienti' });
  voci.push({ k: 'imp', lab: 'Impostazioni' });
  apriTendina($('altroBtn'), voci, v => {
    if (v === 'routine') $('routineBtn').click();
    else if (v === 'clienti') $('clientiBtn').click();
    else openImpostazioni();
  });
});

/* --- la barra in basso --- */
$('bOggi').addEventListener('click', () => {
  chiudiViste();
  if (vista !== 'day') { vista = 'day'; try { localStorage.setItem(VISTA_KEY, 'day'); } catch (e) { /* niente */ } paintVista(); }
  goTo(today());
  requestAnimationFrame(() => vaiAdesso(true));
});
$('bStorico').addEventListener('click', () => apriStorico());

/* --- il pannello a destra (telefono aperto, da 680 px) --- */
const PANNELLO_KEY = 'gwork-pannello-v1';
let panTab = (() => { try { const v = localStorage.getItem(PANNELLO_KEY); return v === 'r' || v === 'd' ? v : 's'; } catch (e) { return 's'; } })();
let panWk = false;                /* il pannello mostra la scheda del workout */
const mqLargo = window.matchMedia('(min-width: 680px)');

/* La sessione da mostrare nel pannello: quella in corso, o la prossima. */
function sessioneDiAdesso() {
  const k = viewKey;
  const r = routineFor(k);
  if (k !== dayKey(today())) { const t = r.find(x => !x.linea); return t ? t.id : null; }
  const m = minutiAdesso();
  let t = null;
  r.forEach((x, i) => { if (!x.linea && m >= x.da && m < fineTappa(r, i)) t = x; });
  t = t || r.find(x => !x.linea && x.da > m) || r.filter(x => !x.linea).pop();
  return t ? t.id : null;
}

function mostraPannello(tab, wk) {
  if (!nelPannello()) return;
  panTab = tab;
  panWk = !!wk;
  try { localStorage.setItem(PANNELLO_KEY, tab); } catch (e) { /* niente */ }
  for (const b of document.querySelectorAll('#pannello [data-pan]')) {
    const on = b.dataset.pan === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  /* Sessione: la finestra, aperta senza bloccare la pagina */
  if (tab === 's' && !panWk) {
    if (!sesId || !routineFor(viewKey).some(t => t.id === sesId)) { sesId = sessioneDiAdesso(); sesScelta = false; }
    dlgSes.classList.add('dock');
    if (dlgSes.open && dlgSes.matches(':modal')) dlgSes.close();
    if (sesId) { paintSessione(); if (!dlgSes.open) dlgSes.show(); }
  } else if (dlgSes.open) dlgSes.close();
  /* Raccolta: la tendina del Task Menu, ferma a destra */
  const dr = $('drawer');
  dr.classList.toggle('dock', tab === 'r');
  dr.classList.toggle('open', tab === 'r');
  if (tab === 'r') paintDrawer();
  /* Dieta (o la scheda del workout): la tendina di sinistra, ferma a destra */
  const wd = $('wdrawer');
  const wOn = tab === 'd' || panWk;
  wd.classList.toggle('dock', wOn);
  wd.classList.toggle('open', wOn);
  if (wOn) { setTab(panWk ? 'w' : 'd'); }
  /* la chiusura (#chiudiW) nel pannello non si vede: si torna dalla linguetta «Sessione» qui sopra */
  $('velo').hidden = true;
  document.body.classList.remove('menu-open');
  for (const r of rows) r.el.classList.toggle('scelto', tab === 's' && sesScelta && r.t.id === sesId);
}
document.querySelectorAll('#pannello [data-pan]').forEach(b =>
  b.addEventListener('click', () => { panWk = false; mostraPannello(b.dataset.pan); }));

/* Aprire o chiudere il telefono: si resta dove si era. La sessione scelta nel
   pannello diventa la finestra, e viceversa; mai uno sfondo scuro vuoto. */
function aggiornaLargo() {
  const prima = nelPannello();
  document.body.classList.toggle('largo', mqLargo.matches);
  const ora = nelPannello();
  if (prima === ora) { riponiPannello(); render(); return; }
  if (ora) {
    let tab = panTab;
    if (dlgSes.open) { tab = 's'; sesScelta = true; }
    else if ($('drawer').classList.contains('open')) tab = 'r';
    else if ($('wdrawer').classList.contains('open')) tab = 'd';
    if (dlgSes.open) dlgSes.close();
    document.body.classList.add('conpannello');
    mostraPannello(tab, tab === 'd' && wTab === 'w');
    render();
    return;
  }
  /* dal pannello alla finestra */
  const scelta = panTab === 's' && sesScelta && sesId;
  riponiPannello();
  if (scelta) { sesId = scelta; sesScelta = true; paintSessione(); apri(dlgSes); }
  render();
}
/* Il pannello si mostra o si mette via (telefono chiuso, Settimana, Storico). */
function riponiPannello() {
  const on = nelPannello();
  document.body.classList.toggle('conpannello', on);
  if (on) { mostraPannello(panTab, panWk); return; }
  dlgSes.classList.remove('dock');
  if (dlgSes.open && !dlgSes.matches(':modal')) dlgSes.close();
  for (const id of ['drawer', 'wdrawer']) {
    const d = $(id);
    if (d.classList.contains('dock')) d.classList.remove('dock', 'open');
  }
}
mqLargo.addEventListener('change', aggiornaLargo);

/* Le tendine sul telefono aperto non si chiudono: tornano alla Sessione. */
const openMenuVecchio = openMenu;
openMenu = function (on) {
  if (nelPannello()) { if (on) { panWk = false; mostraPannello('r'); } return; }
  openMenuVecchio(on);
};
const openWVecchio = openW;
openW = function (on) {
  if (nelPannello()) {
    if (on) mostraPannello(wTab === 'w' ? 's' : 'd', wTab === 'w');
    else mostraPannello('s');
    return;
  }
  openWVecchio(on);
};

/* --- la Dieta su un pasto --- */
function apriDietaSu(idTappa) {
  const t = routineFor(viewKey).find(x => x.id === idTappa);
  setTab('d');
  if (nelPannello()) { panWk = false; mostraPannello('d'); } else openW(true);
  const p = t && PASTI.find(v => v.pasto === t.pasto);
  if (p) setTimeout(() => { const r = document.querySelector('#wlist [data-pasto-riga="' + p.id + '"]'); if (r) r.scrollIntoView({ block: 'center' }); }, 60);
}

/* --- lo Storico: una vista dentro l'app (piano 5.9) --- */
let stMese = null;
let stGiorni = new Set();   /* i giorni allargati nello Storico */
let stTorna = null;         /* da «Apri la giornata»: dove tornare nello Storico { y, k } */
let stTrovato = null;       /* il punto toccato fra i risultati della ricerca { k, chi, t }: resta segnato nel giorno */
const MESI_IT = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto',
                 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const GIORNI_IT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
/* Una vista della barra (Storico, Idee, Storie) al posto della giornata */
function apriVista(cls, btn) {
  for (const v of VISTE_B) document.body.classList.toggle(v, v === cls);
  riponiPannello();
  for (const b of ['bOggi', 'bIdee', 'bStorie', 'bStorico']) if ($(b)) $(b).classList.toggle('on', b === btn);
  window.scrollTo(0, 0);
}
function chiudiViste() {
  for (const v of VISTE_B) document.body.classList.remove(v);
  riponiPannello();
  for (const b of ['bIdee', 'bStorie', 'bStorico']) if ($(b)) $(b).classList.remove('on');
  $('bOggi').classList.add('on');
}
function apriStorico() {
  /* di ritorno da «Apri la giornata», con quella giornata ancora davanti: lo
     Storico e' dov'era (stesse settimane, stessi giorni allargati, stesso
     punto della pagina) */
  const torna = stTorna && stTorna.k === viewKey ? stTorna : null;
  stTorna = null;
  apriVista('vistastorico', 'bStorico');
  if (!stMese) stMese = monthKey(dayKey(today()));
  /* altrimenti si riparte puliti: la settimana piu' recente aperta, nessun giorno allargato */
  if (!torna) { stGiorni = new Set(); stAperte = null; stTrovato = null; }
  leggiPaginaStorico();
  paintStorico();
  if (torna) window.scrollTo(0, torna.y);
}
const chiudiStorico = chiudiViste;

/* I giorni che lo Storico mostra: quelli con almeno un rapporto, con l'ora
   vera della sveglia o con un workout segnato fatto, dal piu' recente. La
   pagina di un mese va a settimane intere: la settimana a cavallo di due
   mesi sta intera in tutte e due le pagine (GWStorico.inPagina), cosi' non
   si spezza e il mese di oggi ha sempre la settimana di adesso. */
function nellaPaginaStorico(m) { return k => GWStorico.inPagina(k, m); }
function giorniStorico(m) {
  const set = {};
  const mio = nellaPaginaStorico(m);
  for (const k of Object.keys(rapporti)) if (mio(k) && (rapporti[k] || []).length) set[k] = 1;
  for (const k of Object.keys(sveglie))  if (mio(k) && oraSveglia(sveglie[k])) set[k] = 1;
  for (const k of Object.keys(checks))   if (!set[k] && mio(k) && workoutFatti(k).length) set[k] = 1;
  return Object.keys(set).sort().reverse();
}

/* Legge i mesi della pagina aperta (il mese e, se la prima settimana parte nel
   mese prima o l'ultima finisce in quello dopo, anche quelli; mai un mese che
   deve ancora cominciare). All'avvio si leggono solo questo mese e quello
   prima: per un mese lontano i giorni arrivano dopo, e la lista si ridisegna
   da sola. Finche' non sono arrivati non si scrive «Nessun rapporto». */
let stInArrivo = null;
const firmaStorico = m => giorniStorico(m).map(k =>
  k + ':' + (rapporti[k] || []).map(r => r.agg || r.ora || '').join(',') + ':' + (sveglie[k] || '') +
  ':' + workoutFatti(k).map(w => w.id).join(',')).join('|');
function leggiPaginaStorico() {
  const m = stMese, prima = firmaStorico(m);
  stInArrivo = m;
  const fine = () => {
    if (stInArrivo === m) stInArrivo = null;
    if (stMese !== m || !document.body.classList.contains('vistastorico')) return;
    const ul = document.querySelector('#storicoVista .stsettimane');
    if (!ul) return;
    const dopo = firmaStorico(m);
    if (dopo === prima && dopo) return;       /* niente di nuovo: la lista resta ferma sotto il dito */
    if (!prima) stAperte = null;              /* era vuota: si apre la settimana piu' recente */
    riempiSettimane(ul);
  };
  const adesso = monthKey(dayKey(today()));
  Promise.all(GWStorico.mesiPagina(m).filter(x => x <= adesso).map(caricaMese)).then(fine, fine);
}

/* Un giorno dello Storico: a sinistra «mer 16» e sotto la sveglia, a destra i
   rapporti a punti (il workout solo segnato fatto: «Gambe · fatto», una riga).
   Allargato: anche la scheda del workout e, in una striscia in fondo, «Apri
   la giornata». */
function nodoGiornoStorico(k) {
  const aperto = stGiorni.has(k);
  const d = new Date(k + 'T00:00:00');
  const li = el('li', 'stg' + (aperto ? ' on' : ''));
  li.dataset.k = k;
  li.tabIndex = 0;
  li.setAttribute('role', 'button');
  li.setAttribute('aria-expanded', aperto ? 'true' : 'false');
  const data = el('div', 'stdata', GIORNI_IT[d.getDay()] + ' ' + d.getDate());
  const sv = oraSveglia(sveglie[k]);
  if (sv) { const s2 = el('span', 'stsv', sv); s2.title = 'Sveglia'; data.appendChild(s2); }
  li.appendChild(data);
  const rr = el('div', 'strapp');
  for (const g of rapportiDelGiorno(k)) {
    const blocco = el('div', 'strapp1');
    const nome = el('b', 'strappn', g.nome);
    if (g.fatto) nome.appendChild(el('span', 'strappf', ' · fatto'));
    blocco.appendChild(nome);
    if (g.punti.length) {
      const pu = el('ul', 'rappunti');
      /* arrivati da un risultato della ricerca: la riga trovata resta segnata */
      for (const p of g.punti) pu.appendChild(el('li', stTrovato && stTrovato.k === k && stTrovato.chi === g.chi && stTrovato.t === p ? 'trovato' : null, p));
      blocco.appendChild(pu);
    }
    if (aperto && g.scheda) { const sc = el('ul', 'rapscheda'); if (paintScheda(sc, g.scheda)) blocco.appendChild(sc); }
    rr.appendChild(blocco);
  }
  if (aperto) {
    /* il bottone sta in una striscia piena, larga quanto i rapporti: in un
       giorno lungo resta a vista sopra la barra in basso senza galleggiare
       sul testo dei punti */
    const piede = el('div', 'stpiede');
    const vai = el('button', 'btn piccolo stvai', 'Apri la giornata');
    vai.type = 'button';
    piede.appendChild(vai);
    rr.appendChild(piede);
  }
  li.appendChild(rr);
  return li;
}

function paintStorico() {
  const box = $('storicoVista');
  if (!box || !document.body.classList.contains('vistastorico')) return;
  box.textContent = '';
  /* la testata: una riga sola, ‹ mese › e la ricerca */
  const testa = el('div', 'sttesta stcima');
  const prec = el('button', 'nav', '‹'); prec.type = 'button'; prec.setAttribute('aria-label', 'Mese prima');
  const succ = el('button', 'nav', '›'); succ.type = 'button'; succ.setAttribute('aria-label', 'Mese dopo');
  const sposta = n => {
    const d = new Date(stMese + '-01T00:00:00');
    d.setMonth(d.getMonth() + n);
    stMese = monthKey(dayKey(d));
    stGiorni = new Set(); stAperte = null; stTrovato = null;
    leggiPaginaStorico(); paintStorico();
  };
  prec.addEventListener('click', () => sposta(-1));
  succ.addEventListener('click', () => sposta(1));
  testa.appendChild(prec);
  testa.appendChild(el('h2', 'sttit', MESI_IT[+stMese.slice(5, 7) - 1] + ' ' + stMese.slice(0, 4)));
  testa.appendChild(succ);
  /* la ricerca nei rapporti degli ultimi 12 mesi */
  const cerca = el('input', 'campo cercaidee');
  cerca.type = 'search';
  cerca.placeholder = 'Cerca nei rapporti';
  cerca.value = stCerca;
  cerca.setAttribute('aria-label', 'Cerca nei rapporti degli ultimi 12 mesi');
  cerca.addEventListener('input', () => {
    stCerca = cerca.value;
    /* una ricerca nuova: la riga segnata da quella di prima non vale piu' */
    if (stTrovato) { stTrovato = null; for (const li of box.querySelectorAll('.rappunti li.trovato')) li.classList.remove('trovato'); }
    caricaDodiciMesi();
    paintRisultati(box.querySelector('.stris'));
    box.querySelector('.stcorpo').hidden = !!stCerca.trim();
  });
  testa.appendChild(cerca);
  box.appendChild(testa);
  const ris = el('div', 'stris');
  box.appendChild(ris);
  paintRisultati(ris);

  const corpo = el('div', 'stcorpo');
  corpo.hidden = !!stCerca.trim();
  /* le settimane a tendina; dentro, i giorni con la sveglia e i rapporti a punti */
  const ul = el('div', 'stsettimane');
  corpo.appendChild(ul);
  const sc = el('button', 'btn piccolo stscarica', 'Scarica .md'); sc.type = 'button';
  /* il file ha gli stessi giorni della pagina: le settimane intere */
  sc.addEventListener('click', () => download('G Work ' + stMese + '.md', monthMarkdown(stMese, nellaPaginaStorico(stMese)), 'text/markdown'));
  corpo.appendChild(sc);
  box.appendChild(corpo);
  riempiSettimane(ul);
  /* un tocco allarga il giorno sul posto, un secondo lo richiude; piu' giorni
     possono restare aperti; la pagina non si sposta (overflow-anchor:none su
     #storicoVista: se no Chrome la sposta quando la cima del giorno e' sopra
     lo schermo) */
  const tocca = ev => {
    const li = ev.target.closest('li.stg[data-k]');
    if (!li) return;
    const k = li.dataset.k;
    if (ev.target.closest('.stvai')) { stTorna = { y: window.scrollY, k: k }; chiudiStorico(); goTo(new Date(k + 'T00:00:00')); vaiAlRapporto(); return; }
    if (stGiorni.has(k)) stGiorni.delete(k); else stGiorni.add(k);
    const nuovo = nodoGiornoStorico(k);
    li.replaceWith(nuovo);
    if (ev.type === 'keydown') nuovo.focus();
  };
  ul.addEventListener('click', tocca);
  ul.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    if (ev.target.closest('.stvai') || !ev.target.matches('li.stg')) return;
    ev.preventDefault();
    tocca(ev);
  });
}
/* Quanto e' alto, piu' o meno, un giorno chiuso dello Storico (px): il nome di
   ogni rapporto 18 + 6 di stacco, ogni punto 19, 12 di margine; almeno 48
   (il workout solo segnato fatto e' una riga: 24).
   Serve solo a dividere la settimana in due pile alte uguali. */
function stimaGiornoStorico(k) {
  return Math.max(48, rapportiDelGiorno(k).reduce((s, g) => s + 24 + 19 * g.punti.length, 12));
}
/* Le settimane della pagina, dentro .stsettimane: si rifanno da sole quando
   arriva un mese letto dopo, senza toccare la testata e la ricerca. */
function riempiSettimane(ul) {
  ul.textContent = '';
  const giorni = giorniStorico(stMese);
  if (!giorni.length && stInArrivo !== stMese) ul.appendChild(el('p', 'nota', 'Nessun rapporto in questo mese.'));
  if (!stAperte) stAperte = new Set(giorni.length ? [GWStorico.lunedi(giorni[0])] : []);
  /* i giorni di una settimana stanno in due pile: i piu' recenti e gli altri,
     divisi dove le due pile vengono alte piu' o meno uguali. Sul telefono
     chiuso le pile sono una sotto l'altra; aperto (da 680 px) una accanto
     all'altra: aprire un giorno sposta solo quelli sotto di lui, e sotto un
     giorno corto non resta un vuoto */
  let sett = null, settPrima = null;
  const chiudi = () => {
    if (!sett) return;
    const alti = sett.giorni.map(stimaGiornoStorico);
    const tutto = alti.reduce((s, v) => s + v, 0);
    let meta = sett.giorni.length, meglio = tutto, sopra = 0;
    for (let i = 1; i < sett.giorni.length; i++) {
      sopra += alti[i - 1];
      const alta = Math.max(sopra, tutto - sopra);
      if (alta <= meglio) { meglio = alta; meta = i; }
    }
    for (const pila of [sett.giorni.slice(0, meta), sett.giorni.slice(meta)]) {
      if (!pila.length) continue;
      const lista = el('ul', 'stlista');
      for (const k of pila) lista.appendChild(nodoGiornoStorico(k));
      sett.col.appendChild(lista);
    }
  };
  for (const k of giorni) {
    const lun = GWStorico.lunedi(k);
    if (lun !== settPrima) {
      chiudi();
      settPrima = lun;
      const sd = el('details', 'stsettd');
      sd.open = stAperte.has(lun);
      sd.addEventListener('toggle', () => { if (sd.open) stAperte.add(lun); else stAperte.delete(lun); });
      sd.appendChild(el('summary', 'stsettt', GWStorico.titolo(lun)));
      sett = { col: el('div', 'stcol'), giorni: [] };
      sd.appendChild(sett.col);
      ul.appendChild(sd);
    }
    sett.giorni.push(k);
  }
  chiudi();
  const sc = ul.parentNode && ul.parentNode.querySelector('.stscarica');
  if (sc) sc.hidden = !(giorni.length || storicoDays(stMese, nellaPaginaStorico(stMese)).length);
}
/* Da «Apri la giornata»: un giorno che non e' oggi si apre sul primo blocco
   con un rapporto (o in cima), non all'ora di adesso. Sul telefono aperto il
   pannello a destra mostra subito quel rapporto, non la sessione di adesso. */
function vaiAlRapporto() {
  if (viewKey === dayKey(today())) return;
  const b = document.querySelector('#list .blk .blog');
  if (!b) { window.scrollTo(0, 0); return; }
  const blk = b.closest('.blk');
  const testa = document.querySelector('.top');
  const y = blk.getBoundingClientRect().top + window.scrollY - (testa ? testa.getBoundingClientRect().height : 0) - 8;
  if (nelPannello() && blk.dataset.tappa) openSessione(blk.dataset.tappa, 'rapporto');
  window.scrollTo(0, Math.max(0, y));
}
let stCerca = '';
let stAperte = null;   /* le settimane aperte nello Storico */
let dodiciMesi = null;
/* i rapporti di 12 mesi: si leggono i file dei mesi che mancano */
function caricaDodiciMesi() {
  if (dodiciMesi) return dodiciMesi;
  const l = [];
  const d = new Date(today().getTime());
  d.setDate(1);
  for (let i = 0; i < 12; i++) { l.push(monthKey(dayKey(d))); d.setMonth(d.getMonth() - 1); }
  dodiciMesi = Promise.all(l.map(caricaMese)).then(() => {
    dodiciMesi = null;
    const r = document.querySelector('#storicoVista .stris');
    if (r) paintRisultati(r);
  });
  return dodiciMesi;
}
/* I risultati della ricerca: sopra «mer 16 dic · Outreach / Loom», sotto la
   riga trovata con la parola segnata. Un tocco porta a quel giorno, allargato. */
function paintRisultati(box) {
  if (!box) return;
  box.textContent = '';
  const q = stCerca.trim();
  if (!q) return;
  const da = dayKey(shift(today(), -365));
  const l = GWStorico.cerca(rapporti, q, da, nomeRapporto);
  box.appendChild(el('p', 'nota', l.length ? (l.length === 1 ? '1 rapporto trovato' : l.length + ' rapporti trovati') : 'Nessun rapporto con «' + q + '».'));
  const ul = el('ul', 'stlista');
  for (const h of l.slice(0, 200)) {
    const li = el('li', 'strisrow');
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    /* trovato nel nome della sessione o della scheda: la parola e' segnata li' */
    const meta = el('small', 'ideameta', GWStorico.giornoBreve(h.k) + ' · ' + (h.nome ? '' : nomeRapporto(h.r, h.k)));
    for (const p of h.nome || []) meta.appendChild(p.si ? el('mark', '', p.t) : document.createTextNode(p.t));
    li.appendChild(meta);
    const fr = el('span', 'ideariga');
    for (const p of h.pezzi) fr.appendChild(p.si ? el('mark', '', p.t) : document.createTextNode(p.t));
    li.appendChild(fr);
    const vai = () => {
      stCerca = '';
      stMese = monthKey(h.k);
      stAperte = new Set([GWStorico.lunedi(h.k)]);
      stGiorni.add(h.k);
      /* il punto trovato: nel giorno resta segnato, e a vista va lui (in un
         giorno lungo il centro del giorno puo' essere lontano dalla riga).
         Trovato altrove (nel nome della sessione, nel testo): si va al giorno */
      stTrovato = h.dove === 'punto' ? { k: h.k, chi: (h.r.tappe || []).join('+') || nomeRapporto(h.r, h.k), t: h.pezzi.map(p => p.t).join('') } : null;
      leggiPaginaStorico();
      paintStorico();
      const g = Array.from(document.querySelectorAll('#storicoVista li.stg')).find(x => x.dataset.k === h.k);
      if (g) (g.querySelector('.rappunti li.trovato') || g).scrollIntoView({ block: 'center' });
    };
    li.addEventListener('click', vai);
    li.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); vai(); } });
    ul.appendChild(li);
  }
  box.appendChild(ul);
}

/* --- chiudere la giornata: −0,1 e +0,1 accanto al numero --- */
function passoVoto(n) {
  const v = Math.max(1, Math.min(10, Math.round((+$('voto').value + n) * 10) / 10));
  $('voto').value = v;
  paintVoto(v);
}
$('votoMeno').addEventListener('click', () => passoVoto(-0.1));
$('votoPiu').addEventListener('click', () => passoVoto(0.1));

/* --- la Raccolta: «Nuova task…» in cima --- */
$('nuovaRapida').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  const x = nuovaTask(ev.target.value, null, null);
  if (!x) return;
  ev.target.value = '';
  render(); paintDrawer();
  mostraUndo('Nella Raccolta: ' + x.nome, () => { tstore.tasks = tstore.tasks.filter(t => t.id !== x.id); touch(); render(); paintDrawer(); });
});
$('nuovaRapida').addEventListener('focus', ev => centraCampo(ev.target));
$('sesRapTesto').addEventListener('focus', ev => centraCampo(ev.target));

/* Il campo «+ scrivi una task» nella sessione, e la tastiera che lo copre */
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    const a = document.activeElement;
    if (a && a.matches && a.matches('.tcampo, #nuovaRapida, .rapcampo')) a.scrollIntoView({ block: 'center' });
  });
}

/* --- all'avvio --- */
document.body.classList.toggle('largo', mqLargo.matches);
window.gwPronto = true;
$('bOggi').classList.add('on');
setInterval(() => { paintRiga1(); paintAdesso(); }, 60000);

render();
riponiPannello();
vaiAdesso(true);                  /* la giornata si apre sull'ora di adesso */
/* L'app dei workout parte con la Routine, nascosta nella tendina: cosi' i
   video scendono subito, appena c'e' la rete, senza aspettare di aprirla. */
$('wframe').src = 'workout/index.html';
paintDrawer();
paintSalva();
loadCalendar();
loadBeat();                       /* subito, all'apertura */
pullTasks();                      /* il serbatoio, subito */

setInterval(() => {
  checkDay(); paintFresh();       /* invecchia la riga, e vede la mezzanotte */
  /* passata l'ora, la task spuntata dal menu' se ne va in archivio */
  if (tstore.tasks.some(x => fattaMenu(x) && !fattaDaPoco(x))) { tidyTasks(); render(); paintDrawer(); }
}, 30000);
setInterval(loadCalendar, 30000);
setInterval(() => { loadBeat(); riprovaSalva(); }, BEAT_MS);   /* solo mentre l'app resta aperta */

/* Riaprendola si ricontrolla tutto: e' il momento in cui la barra serve.
   Chiudendola parte il salvagente: un tentativo di salvare quello che e'
   rimasto in sospeso, nei pochi istanti che il browser concede. */
document.addEventListener('visibilitychange', () => {
  /* in tutti e due i versi si guarda prima cosa c'e' scritto nel telefono:
     tornando, per rimettersi in pari; andando via, per non salvare il vecchio */
  if (document.hidden) { sincronizzaLocale(); salvagente(); }
  else {
    sincronizzaLocale();
    checkDay(); loadCalendar(); loadBeat(); pullTasks(); riprovaSalva(); caricaMesi();
  }
});
window.addEventListener('pagehide', () => { sincronizzaLocale(); salvagente(); });

/* Un'altra copia dell'app ha appena scritto nel telefono: questa se ne accorge
   subito, senza aspettare di tornare in primo piano. */
window.addEventListener('storage', ev => {
  if (!ev || ev.key === TASKS_KEY) sincronizzaLocale();
});

/* La rete che va e viene: appena torna si rilegge tutto e si riprova il
   salvataggio rimasto in sospeso; appena manca la riga in alto lo dice. */
window.addEventListener('online', () => { loadCalendar(); loadBeat(); pullTasks(); riprovaSalva(); caricaMesi(); });
window.addEventListener('offline', paintFresh);

if ('serviceWorker' in navigator) {
  /* C'era gia' un service worker al comando? Allora, quando ne arriva uno
     nuovo, questa pagina sta girando col codice vecchio: si ricarica da sola,
     una volta, appena non c'e' una finestra aperta. Quello che si e' scritto
     sta gia' nel telefono, non si perde niente. */
  const cEra = !!navigator.serviceWorker.controller;
  let ricarica = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!cEra || ricarica) return;
    ricarica = true;
    const vai = () => {
      if (document.querySelector('dialog:modal')) { setTimeout(vai, 1500); return; }
      location.reload();
    };
    vai();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(r => {
      /* riaprendola dallo sfondo si chiede subito se c'e' una versione nuova */
      document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
    }).catch(() => {});
  });
}
