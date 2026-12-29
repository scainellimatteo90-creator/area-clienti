// Area Clienti Wave Strength.
// 1) Il cliente entra con la sua email (link o codice via mail), senza account Claude.
// 2) Legge da Supabase i dati che Matteo pubblica dal MS - GESTIONALE.
// 3) Carica il codice dell'area cliente copiato dal gestionale (cartella gest/) e lo fa girare
//    con un "ponte" che gli passa i dati di Supabase: stessa grafica e stessi contenuti del gestionale.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

// Link unico dal questionario di benvenuto: la pagina del sito apre l'app con #nuovo=EMAIL.
// L'email sta dopo il # (non arriva a nessun server); la leggo e la tolgo subito dall'indirizzo.
let NUOVO = '', DAL_Q = false;
try {
  const m = location.hash.match(/^#nuovo(?:=([^&]*))?/);
  if (m) {
    DAL_Q = true; NUOVO = decodeURIComponent(m[1] || '').trim().toLowerCase().slice(0, 200);
    history.replaceState(null, '', location.pathname + location.search);
    sessionStorage.setItem('mi-nuovo', '1');
  }
} catch (_) { /* ok */ }
const isNuovo = () => { try { return DAL_Q || sessionStorage.getItem('mi-nuovo') === '1'; } catch (_) { return DAL_Q; } };

// Dove si salva l'accesso: localStorage + una copia di riserva in IndexedDB.
// Se il telefono svuota solo una delle due, la sessione si recupera dall'altra e il cliente resta dentro.
const idb = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, ko) => {
    const r = indexedDB.open('mi-accesso', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }));
  const tx = (modo, f) => open().then(db => new Promise((ok, ko) => {
    const t = db.transaction('kv', modo); const q = f(t.objectStore('kv'));
    t.oncomplete = () => ok(q && q.result); t.onerror = () => ko(t.error);
  }));
  return {
    get: k => tx('readonly', s => s.get(k)).catch(() => null),
    set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => {}),
    del: k => tx('readwrite', s => s.delete(k)).catch(() => {}),
  };
})();
const memoria = {
  async getItem(k) {
    let v = null;
    try { v = localStorage.getItem(k); } catch (_) { /* ok */ }
    if (v == null) { v = await idb.get(k); if (v != null) { try { localStorage.setItem(k, v); } catch (_) { /* ok */ } } }
    return v ?? null;
  },
  async setItem(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ok */ } await idb.set(k, v); },
  async removeItem(k) { try { localStorage.removeItem(k); } catch (_) { /* ok */ } await idb.del(k); },
};
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: memoria },
});

/* ---------------- dove è aperta l'app ----------------
   Su iPhone Safari, l'icona sulla schermata Home e i browser dentro WhatsApp/Gmail/Instagram hanno
   ciascuno la propria memoria: un accesso fatto in uno non vale negli altri, e Safari la cancella da solo
   dopo qualche giorno. Per restare sempre connessi bisogna usare l'icona sulla schermata Home. */
const UA = navigator.userAgent || '';
const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const INSTALLATA = (() => { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (_) { return false; } })();
const IN_ALTRA_APP = IOS && !INSTALLATA && (!/Safari\//.test(UA) || /FBAN|FBAV|Instagram|GSA\/|Line\/|LinkedInApp|Snapchat|TikTok/.test(UA));
const CONSIGLIO_IOS = IOS && !INSTALLATA;
const passiIos = '<ol class="small" style="margin:0;padding-left:20px;line-height:1.6"><li>Tocca <b>Condividi</b> <span aria-hidden="true">⬆︎</span> in basso (o <b>···</b> e poi Condividi)</li><li>Scegli <b>«Aggiungi alla schermata Home»</b> e poi <b>Aggiungi</b></li><li>Apri l\'app <b>dall\'icona</b> ed entra lì con il codice: <b>una volta sola</b>, poi resti sempre connesso</li></ol>';
function boxIos() {
  if (IN_ALTRA_APP) return `<div class="card stack" style="border-left:4px solid var(--accent)"><p><b>Sei dentro un'altra app</b> (WhatsApp, Gmail, Instagram…): da qui l'accesso non resta salvato.</p><p class="small">Tocca <b>···</b> o l'icona della bussola e scegli <b>«Apri in Safari»</b>. Se hai già l'icona Wave Strength sulla schermata Home, apri direttamente quella.</p></div>`;
  return `<div class="card stack" style="border-left:4px solid var(--accent)"><p><b>📲 Hai già l'app sulla schermata Home?</b> Aprila da lì: è lì che resti connesso per sempre, senza rientrare.</p><p class="small muted">Se non l'hai ancora aggiunta, fallo adesso da Safari:</p>${passiIos}<p class="small muted">Qui nel browser puoi entrare lo stesso, ma Safari dopo qualche giorno ti chiede di nuovo il codice.</p></div>`;
}
// Dopo l'accesso, se il cliente usa ancora Safari su iPhone: avviso in alto (chiudibile, torna dopo 3 giorni).
function avvisoInstalla() {
  if (!CONSIGLIO_IOS) return;
  try { if (Date.now() - Number(localStorage.getItem('mi-avviso-home') || 0) < 3 * 864e5) return; } catch (_) { /* ok */ }
  if (document.getElementById('mi-avviso')) return;
  const d = document.createElement('div'); d.id = 'mi-avviso';
  d.style.cssText = 'background:var(--accent,#f5c400);color:var(--on-accent,#161614);padding:12px 16px;font-size:.88rem;line-height:1.4;display:flex;gap:12px;align-items:flex-start';
  d.innerHTML = IN_ALTRA_APP
    ? '<div style="flex:1"><b>Apri in Safari</b> (tocca ··· → «Apri in Safari») e aggiungi l\'app alla schermata Home: qui dentro l\'accesso non resta salvato.</div>'
    : '<div style="flex:1"><b>Per non rientrare ogni volta</b> aggiungi l\'app alla schermata Home: Condividi ⬆︎ → «Aggiungi alla schermata Home», poi aprila dall\'icona ed entra una volta.</div>';
  const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Chiudi');
  x.style.cssText = 'border:0;background:transparent;color:inherit;font-size:1.1rem;cursor:pointer;padding:0 4px';
  x.onclick = () => { try { localStorage.setItem('mi-avviso-home', String(Date.now())); } catch (_) { /* ok */ } d.remove(); };
  d.appendChild(x);
  document.body.insertBefore(d, document.body.firstChild);
}
const $app = document.getElementById('app');
const $bar = document.getElementById('mi-bar');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const head = (t, sub = 'Area cliente') => `<header class="p-head"><div class="p-head-in"><div class="brand" style="padding:0;display:flex;align-items:center;gap:10px"><img src="brand/fs-logo-oro-s.svg" alt="" width="40" height="40" style="width:40px;height:40px;flex:none"><b style="font-family:var(--f-display);font-size:1.3rem;letter-spacing:.04em;text-transform:uppercase">Wave Strength</b></div><div><div class="eyebrow" style="color:var(--rail-muted)">${esc(sub)}</div><h1>${esc(t)}</h1></div></div></header>`;
const page = (t, body, sub) => { $app.innerHTML = head(t, sub) + `<div class="p-wrap stack-lg">${body}</div>`; };
const errBox = m => `<p class="small" style="color:var(--bad)">${esc(m)}</p>`;

/* ---------------- accesso ---------------- */
let emailInviata = NUOVO;
const AVVISO_NUOVO = '<p class="small muted">Usa la <b>stessa email che hai scritto nel questionario</b>: così l\'app si collega da sola alla tua scheda. Se è un\'email di lavoro e il codice non arriva, scrivi a Matteo.</p>';
const AVVISO_MAIL = '<p class="small muted">Meglio un\'email <b>personale</b> (Gmail, iCloud, Libero…): quelle di lavoro spesso bloccano il codice prima che arrivi a te.</p>';
function viewLogin(msg = '') {
  const nuovo = isNuovo();
  page(nuovo ? 'Ultimo passo' : 'Benvenuto', `${CONSIGLIO_IOS ? `<div style="max-width:440px">${boxIos()}</div>` : ''}<form class="card stack" id="f-mail" style="max-width:440px">
    ${nuovo
      ? '<p><b>Questionario ricevuto ✓</b> Ora attiva la tua app: qui trovi il programma, l\'alimentazione e i progressi appena sono pronti.</p><p>Controlla l\'email qui sotto e tocca il pulsante: ti mandiamo un codice per entrare. Niente password da ricordare.</p>'
      : '<p>Scrivi l\'email che hai dato a Matteo: ti mandiamo un codice per entrare. Niente password da ricordare.</p>'}
    <label class="fld"><span>La tua email</span><input id="mail" type="email" autocomplete="email" inputmode="email" required value="${esc(emailInviata)}"></label>
    ${nuovo ? AVVISO_NUOVO : AVVISO_MAIL}
    <button class="btn pri" type="submit">Inviami il codice</button>${msg}
  </form>`);
  document.getElementById('f-mail').onsubmit = async e => {
    e.preventDefault();
    const email = document.getElementById('mail').value.trim().toLowerCase();
    const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Invio…';
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/accesso`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY }, body: JSON.stringify(nuovo ? { email, nuovo: true } : { email }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error === 'email' ? 'Controlla l\'email: sembra scritta male.' : 'Invio non riuscito, riprova tra qualche minuto.');
      emailInviata = email; viewCode(j.limite);
    } catch (err) { viewLogin(errBox(err.message)); }
  };
}
function viewCode(limite, msg = '') {
  page('Controlla la posta', `<form class="card stack" id="f-code" style="max-width:440px">
    <p>${isNuovo() ? 'A' : 'Se'} <b>${esc(emailInviata)}</b>${isNuovo() ? '' : ' è registrata da Matteo,'} ti è appena arrivata una mail con un <b>codice</b>: <b>scrivilo qui sotto</b> e resti connesso su questo telefono.</p>
    <p class="small muted">Meglio il codice che il link: il link si apre nel browser e, se usi l'app dalla schermata Home (soprattutto su iPhone), l'app resterebbe fuori.</p>
    ${limite ? '<p class="small muted">Hai già chiesto diverse mail: usa l\'ultima che ti è arrivata o riprova tra 15 minuti.</p>' : ''}
    <label class="fld"><span>Codice della mail</span><input id="code" class="mi-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></label>
    <button class="btn pri" type="submit">Entra</button>${msg}
    <p class="small muted">Non arriva nulla? Guarda nello spam e nella cartella Promozioni. Se usi un'email di lavoro, prova con una personale. Se ancora niente, scrivi a Matteo.</p>
    <button class="btn sm" type="button" id="b-back">Cambia email</button>
  </form>`);
  document.getElementById('b-back').onclick = () => viewLogin();
  document.getElementById('f-code').onsubmit = async e => {
    e.preventDefault();
    const token = document.getElementById('code').value.replace(/\D/g, '');
    const { error } = await sb.auth.verifyOtp({ email: emailInviata, token, type: 'email' });
    if (error) viewCode(false, errBox('Codice non valido o scaduto. Controlla l\'ultima mail ricevuta.'));
  };
}

/* ---------------- dopo l'accesso ---------------- */
let avviato = false, sessioneUtente = null;
sb.auth.onAuthStateChange((ev, session) => {
  if (session && !avviato) { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) { /* ok */ } avviato = true; sessioneUtente = session.user; setTimeout(entra, 0); }
  if (!session && ev === 'SIGNED_OUT') { location.replace(location.pathname); }
});
// Avvio. Se il token è scaduto (app chiusa da più di un'ora) supabase lo rinnova; se in quel momento la rete
// è debole (palestra, app appena riaperta su iPhone) il rinnovo fallisce e getSession restituisce "nessuna sessione"
// anche se l'accesso è ancora salvato sul telefono. Prima qui compariva la schermata di accesso e il cliente
// rifaceva il codice. Ora, se l'accesso salvato c'è, si riprova finché la rete torna; la schermata di accesso
// compare solo se il server dice che l'accesso non è più valido.
const CHIAVE_SESSIONE = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const definitivo = e => !!e && e.name !== 'AuthRetryableFetchError' && e.status >= 400 && e.status < 500;
let tentativi = 0, timerRiprova = 0;
function viewRiconnessione() {
  page('Un attimo…', `<div class="card stack" style="max-width:440px"><p><b>Sei ancora dentro ✓</b> Sto aspettando la connessione per aggiornare i tuoi dati.</p><p class="small muted">Se sei in palestra o con poco segnale può volerci qualche secondo. Non serve rifare l'accesso.</p><button class="btn pri" type="button" id="b-riprova">Riprova ora</button></div>`);
  document.getElementById('b-riprova').onclick = () => { clearTimeout(timerRiprova); avvio(); };
}
async function avvio() {
  if (avviato) return;
  // Se il rinnovo resta appeso (rete lentissima), dopo 4 secondi mostro comunque che l'accesso c'è.
  const attesa = setTimeout(async () => { try { if (!avviato && !$app.querySelector('#f-mail') && JSON.parse((await memoria.getItem(CHIAVE_SESSIONE)) || 'null')) viewRiconnessione(); } catch (_) { /* ok */ } }, 4000);
  try { await avvio2(); } finally { clearTimeout(attesa); }
}
async function avvio2() {
  let session = null, error = null;
  try { ({ data: { session }, error } = await sb.auth.getSession()); } catch (e) { error = e; }
  if (session || avviato) return; // entra() parte da onAuthStateChange
  let salvato = null;
  try { salvato = JSON.parse((await memoria.getItem(CHIAVE_SESSIONE)) || 'null'); } catch (_) { /* ok */ }
  if (!salvato || !salvato.refresh_token) return viewLogin();
  if (!error) { try { ({ data: { session }, error } = await sb.auth.refreshSession({ refresh_token: salvato.refresh_token })); } catch (e) { error = e; } }
  if (session || avviato) return;
  if (definitivo(error)) return viewLogin();
  viewRiconnessione();
  tentativi++;
  timerRiprova = setTimeout(avvio, Math.min(30000, 2000 * tentativi));
}
addEventListener('online', () => { if (!avviato) { clearTimeout(timerRiprova); avvio(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !avviato && tentativi) { clearTimeout(timerRiprova); avvio(); } });
avvio();

// Promemoria una tantum (1 dic 2026, chiesto da Matteo): alla prossima apertura ogni cliente vede una volta
// come restare sempre connesso. Il testo cambia se è su iPhone (Safari / dentro un'altra app / icona) o Android.
const PROMEMORIA = 'mi-promemoria-home-1';
function promemoriaUnaVolta() {
  try { if (localStorage.getItem(PROMEMORIA)) return false; } catch (_) { return false; }
  const ANDROID = /Android/.test(UA);
  let titolo, corpo;
  if (IOS && INSTALLATA) {
    titolo = 'Perfetto, sei nell\'app giusta ✓';
    corpo = '<p>Stai usando l\'app dall\'<b>icona sulla schermata Home</b>: qui resti <b>sempre connesso</b>, senza rifare l\'accesso.</p><p class="small muted">D\'ora in poi aprila <b>sempre da questa icona</b>, non dal link di WhatsApp o della mail: quelli aprono Safari, che ha una memoria separata e ti chiederebbe di nuovo il codice.</p>';
  } else if (IN_ALTRA_APP) {
    titolo = 'Per restare sempre connesso';
    corpo = '<p>Ora sei dentro un\'altra app (WhatsApp, Gmail, Instagram…): da qui l\'accesso <b>non resta salvato</b>.</p><ol class="small" style="margin:0;padding-left:20px;line-height:1.6"><li>Tocca <b>···</b> o la bussola e scegli <b>«Apri in Safari»</b></li><li>In Safari tocca <b>Condividi</b> ⬆︎ → <b>«Aggiungi alla schermata Home»</b></li><li>Apri l\'app <b>dall\'icona</b> ed entra lì con il codice: <b>una volta sola</b></li></ol><p class="small muted">Poi usa sempre l\'icona, non il link di WhatsApp.</p>';
  } else if (IOS) {
    titolo = 'Per restare sempre connesso';
    corpo = '<p>Su iPhone, Safari dopo qualche giorno ti chiede di nuovo il codice. Con l\'app sulla schermata Home invece <b>resti dentro per sempre</b>.</p>' + passiIos + '<p class="small muted">Poi apri sempre dall\'icona, non dal link di WhatsApp o della mail.</p>';
  } else if (ANDROID) {
    titolo = 'Ritrovala con un tocco';
    corpo = '<p>Aggiungi l\'app alla schermata Home così la apri come le altre app e <b>resti sempre connesso</b>.</p><ol class="small" style="margin:0;padding-left:20px;line-height:1.6"><li>Tocca il menu <b>⋮</b> in alto a destra</li><li>Scegli <b>«Installa app»</b> o <b>«Aggiungi a schermata Home»</b></li><li>Da ora aprila <b>dall\'icona</b>, non dal link di WhatsApp</li></ol>';
  } else return false; // computer: nessun promemoria
  const fatto = () => { try { localStorage.setItem(PROMEMORIA, String(Date.now())); localStorage.setItem('mi-avviso-home', String(Date.now())); } catch (_) { /* ok */ } };
  const v = document.createElement('div'); v.id = 'mi-promemoria';
  v.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(22,22,20,.55);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))';
  v.innerHTML = `<div class="card stack" role="dialog" aria-modal="true" aria-labelledby="mi-pr-t" style="max-width:440px;width:100%;max-height:85vh;overflow:auto;border-top:4px solid var(--accent);box-shadow:0 10px 40px rgba(0,0,0,.3)">
    <div class="eyebrow">Promemoria da Matteo</div>
    <b id="mi-pr-t" style="font-family:var(--f-display);font-size:1.5rem;text-transform:uppercase;line-height:1.1">${titolo}</b>
    ${corpo}
    <button class="btn pri" type="button" id="mi-pr-ok" style="justify-content:center;padding:12px">Ho capito</button>
  </div>`;
  document.body.appendChild(v);
  fatto();
  v.querySelector('#mi-pr-ok').onclick = () => v.remove();
  v.onclick = e => { if (e.target === v) v.remove(); };
  return true;
}

async function entra() {
  if (!promemoriaUnaVolta()) avvisoInstalla();
  page('Un attimo…', '<div class="empty">Carico la tua area…</div>');
  const [{ data: righe, error }, { data: prof }] = await Promise.all([
    sb.from('portali').select('gest_id,nome,email,aggiornato_at').order('nome'),
    sb.from('profili').select('ruolo').eq('id', sessioneUtente.id).maybeSingle(),
  ]);
  if (error) return page('Errore', `<div class="card">Non riesco a leggere i tuoi dati. Controlla la connessione e riapri l'app.</div>`);
  const coach = prof?.ruolo === 'coach';
  // 29/12/2026 nuova grafica: i coach la vedono subito (prova di Matteo), i clienti quando in app_config grafica_nuova = 'tutti'
  E_COACH = coach;
  try { GRAFICA = coach || (await config('grafica_nuova')) === 'tutti' ? 'nuova' : 'vecchia'; } catch (_) { GRAFICA = 'vecchia'; }
  const mie = righe;
  barra(coach);
  if (coach) return homeCoach(righe);
  if (!mie.length) return page('Quasi pronto', `<div class="card stack"><p><b>Sei dentro ✓</b> Hai fatto l'accesso con <b>${esc(sessioneUtente.email)}</b> e resti connesso su questo telefono.</p><p>Matteo sta preparando la tua area: quando è pronta ti avvisa e qui trovi programma, alimentazione e progressi.</p><p class="small muted">Consiglio: aggiungi l'app alla schermata Home (menu del browser → «Aggiungi a schermata Home»), così la ritrovi con un tocco.</p></div>`);
  if (mie.length === 1) return apri(mie[0].gest_id, false);
  page('Chi sei?', `<div class="list">${mie.map(r => `<button class="li" style="width:100%;text-align:left;cursor:pointer" data-g="${esc(r.gest_id)}"><span class="main-t">${esc(r.nome)}</span></button>`).join('')}</div>`, 'Scegli il profilo');
  $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => apri(b.dataset.g, false));
}

// coach: all'apertura due ingressi. 1) il proprio profilo da cliente (si segna davvero: il database lo permette
// solo sul profilo con la sua stessa email, alias +… compresi); 2) l'area coach con i clienti, in sola lettura.
const baseMail = e => String(e || '').toLowerCase().trim().replace(/\+[^@]*@/, '@');
function homeCoach(righe) {
  const mia = baseMail(sessioneUtente?.email);
  const mio = righe.find(r => baseMail(r.email) === mia);
  const btn = 'style="box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:6px;width:100%;padding:22px 20px;border-radius:var(--r);min-height:110px;justify-content:center;background:var(--surface);border:1px solid var(--line);box-shadow:inset 4px 0 0 var(--accent);color:var(--ink);font:inherit"';
  page('Ciao Matteo', `<div class="stack" style="max-width:520px">
    ${mio ? `<button id="b-mio" ${btn} class="card" ><span class="eyebrow">Ingresso 1</span><b style="font-family:var(--f-display);font-size:1.6rem;text-transform:uppercase">Il mio profilo</b><span class="small muted">La tua app da cliente: programma, alimentazione, carichi e diario.</span></button>`
      : `<div class="card small muted">Il tuo profilo da cliente non è ancora pubblicato nell'app: attivalo dal gestionale.</div>`}
    <button id="b-coach" ${btn} class="card"><span class="eyebrow">Ingresso 2</span><b style="font-family:var(--f-display);font-size:1.6rem;text-transform:uppercase">Area coach · clienti</b><span class="small muted">Apri l'area di ogni cliente e la vedi esattamente come la vede lui, in sola lettura.</span></button>
  </div>`, 'Scegli dove entrare');
  if (mio) document.getElementById('b-mio').onclick = () => apri(mio.gest_id, false);
  document.getElementById('b-coach').onclick = () => listaCoach(righe);
}

function listaCoach(righe) {
  const fmt = d => new Date(d).toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
  page('Clienti nell\'app', `<button class="btn sm" id="b-home" style="align-self:flex-start">← Indietro</button><p class="muted">Tocca un cliente per vedere la sua area esattamente come la vede lui. <b>Sola lettura</b>: niente carichi, check-in, diario o alimenti salvati a suo nome.</p>
    <label class="fld"><span>Cerca</span><input id="q" placeholder="Nome…"></label>
    <div class="list" id="lst">${righe.map(r => `<button class="li" style="width:100%;text-align:left;cursor:pointer" data-g="${esc(r.gest_id)}" data-n="${esc(r.nome.toLowerCase())}"><span class="main-t">${esc(r.nome)}</span><span class="sub">aggiornato ${fmt(r.aggiornato_at)}</span></button>`).join('') || '<div class="empty">Nessun cliente pubblicato dal gestionale.</div>'}</div>`, 'Vista coach');
  document.getElementById('b-home').onclick = () => homeCoach(righe);
  document.getElementById('q').oninput = e => { const q = e.target.value.toLowerCase(); $app.querySelectorAll('[data-n]').forEach(b => b.hidden = !b.dataset.n.includes(q)); };
  const mia = String(sessioneUtente?.email || '').toLowerCase();
  // il coach può segnare davvero solo sul proprio profilo (le regole del database lo permettono solo lì)
  $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const r = righe.find(x => x.gest_id === b.dataset.g); apri(b.dataset.g, baseMail(r?.email) !== baseMail(mia)); });
}

function barra(coach) {
  $bar.innerHTML = `${coach ? '<button id="b-clienti">← Home coach</button>' : ''}<button id="b-esci">Esci</button>`;
  $bar.hidden = false;
  document.getElementById('b-esci').onclick = async () => { await sb.auth.signOut(); location.replace(location.pathname); };
  const bc = document.getElementById('b-clienti');
  if (bc) bc.onclick = () => { sessionStorage.removeItem('mi-g'); location.reload(); };
}

/* ---------------- ponte verso il codice del gestionale ---------------- */
let G = null, sola_lettura = false;
let E_COACH = false, GRAFICA = 'vecchia';
const ascoltatori = new Map(); // path -> [callback]
let ultimoAgg = 0;

async function leggi(path) {
  const p = path.split('/');
  if (p[0] === 'portal') {
    const { data } = await sb.from('portali').select('dati,aggiornato_at').eq('gest_id', G).maybeSingle();
    ultimoAgg = Date.now();
    return data ? { ...data.dati, updatedAt: data.dati.updatedAt || data.aggiornato_at } : null;
  }
  if (p[0] === 'brand' && p[1] === 'logo') return (await config('brand')) || null;
  if (p[0] === 'diario' && p[2] === 'giorni' && p[3]) {
    const { data } = await sb.from('diario').select('dati').eq('gest_id', G).eq('giorno', p[3]).maybeSingle();
    return data ? data.dati : null;
  }
  return null;
}
async function leggiLista(path) {
  if (path === 'bacheca') return (await config('bacheca')) || [];
  return [];
}
const cfgCache = {};
async function config(k) {
  if (!(k in cfgCache)) cfgCache[k] = sb.from('app_config').select('v').eq('k', k).maybeSingle().then(r => r.data?.v ?? null);
  return cfgCache[k];
}
async function scrivi(path, v) {
  const p = path.split('/');
  if (p[0] === 'diario' && p[2] === 'giorni' && p[3]) {
    if (sola_lettura) throw Object.assign(new Error('anteprima'), { code: 'not_granted' });
    const { error } = await sb.from('diario').upsert({ gest_id: G, giorno: p[3], dati: v, aggiornato_at: new Date().toISOString(), importato: false });
    if (error) throw error;
    return;
  }
  throw Object.assign(new Error('Non disponibile nell\'app'), { code: 'not_granted' });
}
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const snap = (id, d) => ({ id, exists: d != null, data: () => clone(d ?? undefined) });
const qsnap = arr => ({ size: arr.length, empty: !arr.length, docs: arr.map((x, i) => snap(String(x.id ?? i), x)) });
function docRef(path) {
  const id = path.split('/').pop();
  return {
    id, path,
    get: async () => snap(id, await leggi(path)),
    onSnapshot(cb, err) {
      const f = async () => { try { cb(snap(id, await leggi(path))); } catch (e) { err && err(e); } };
      (ascoltatori.get(path) || ascoltatori.set(path, []).get(path)).push(f);
      f(); return () => {};
    },
    set: v => scrivi(path, v),
    update: async v => scrivi(path, { ...((await leggi(path)) || {}), ...v }),
    delete: async () => { throw Object.assign(new Error('Non disponibile'), { code: 'not_granted' }); },
  };
}
function colRef(path) {
  const q = {
    doc: id => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    where: () => q, orderBy: () => q, limit: () => q,
    get: async () => qsnap(await leggiLista(path)),
    onSnapshot(cb, err) { leggiLista(path).then(a => cb(qsnap(a)), e => err && err(e)); return () => {}; },
  };
  return q;
}
// quando il cliente riapre l'app dopo un po', ricarico i dati freschi
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && G && Date.now() - ultimoAgg > 120000)
    for (const [p, fs] of ascoltatori) if (p.startsWith('portal/') || p.startsWith('diario/')) fs.forEach(f => f());
});

function scarica({ filename, data }) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  const a = document.createElement('a'); a.href = url; a.download = filename || 'file'; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}

async function apri(gest_id, comeCoach) {
  G = gest_id; sola_lettura = comeCoach;
  const user = {
    id: async () => G, isOwner: async () => false, canEdit: () => false, can: () => false,
    me: async () => ({ id: G, name: '' }), profiles: async () => ({}), search: async () => [],
  };
  const db = { doc: docRef, collection: colRef };
  const caps = { db, user, downloads: { save: async o => scarica(o) } };
  window.claude = { use: async n => caps[n] ?? null };
  // Registro carichi: il cliente segna kg e note sulla programmazione
  // nuova grafica: «Esci» e «Home coach» stanno nel menu Altro, non più nel tasto che galleggia sopra i contenuti
  if (GRAFICA === 'nuova') $bar.hidden = true;
  window.MI_APP = {
    sola: sola_lettura,
    grafica: GRAFICA,
    esci: async () => { await sb.auth.signOut(); location.replace(location.pathname); },
    homeCoach: E_COACH ? () => { sessionStorage.removeItem('mi-g'); location.reload(); } : null,
    regLoad: async prog => {
      const { data, error } = await sb.from('registro').select('seduta,esercizio,settimana,kg,fatto,data').eq('gest_id', G).eq('prog', prog);
      if (error) throw error; return data || [];
    },
    regSave: async (prog, s, e, w, kg, fatto, data) => {
      if (sola_lettura) throw Object.assign(new Error('anteprima'), { code: 'not_granted' });
      const { error } = await sb.from('registro').upsert({ gest_id: G, prog, seduta: s, esercizio: e, settimana: w, kg: kg || '', fatto: fatto || '', data, aggiornato_at: new Date().toISOString(), importato: false });
      if (error) throw error;
    },
  };
  let blocchi;
  try { blocchi = await codice(); } catch (e) {
    console.error(e);
    return page('Errore', '<div class="card">Non riesco a caricare l\'area. Controlla la connessione e riapri l\'app.</div>');
  }
  if (!blocchi.length) return page('Quasi pronto', '<div class="card">L\'area clienti è in preparazione: riprova tra poco.</div>');
  $app.innerHTML = '';
  for (const b of blocchi) {
    const el = document.createElement(b.tipo === 'css' ? 'style' : 'script');
    el.textContent = b.testo;
    document.body.appendChild(el); // gli script inline girano subito, nell'ordine del gestionale
  }
}

// codice e stili dell'area cliente, pubblicati dal gestionale; tenuti in memoria sul telefono finché non cambia versione
async function codice() {
  // 29/12/2026: con il rilascio manuale il codice nuovo va prima in codice_versione_prova; i coach lo provano lì, i clienti restano su codice_versione
  const ver = (E_COACH && await config('codice_versione_prova')) || await config('codice_versione');
  if (!ver) return [];
  const key = new Request(location.origin + location.pathname + '__codice/' + ver);
  try {
    const c = await caches.open('mi-codice'); const hit = await c.match(key);
    if (hit) return await hit.json();
  } catch (_) { /* senza cache si scarica */ }
  const righe = [];
  for (let da = 0; ; da += 20) {
    const { data, error } = await sb.from('app_codice').select('n,tipo,blocco,testo').eq('versione', ver).order('n').range(da, da + 19);
    if (error) throw error;
    righe.push(...data); if (data.length < 20) break;
  }
  const blocchi = [];
  for (const r of righe) {
    const u = blocchi[blocchi.length - 1];
    if (u && u.blocco === r.blocco) u.testo += r.testo; else blocchi.push({ tipo: r.tipo, blocco: r.blocco, testo: r.testo });
  }
  try {
    const c = await caches.open('mi-codice');
    for (const k of await c.keys()) await c.delete(k);
    await c.put(key, new Response(JSON.stringify(blocchi), { headers: { 'Content-Type': 'application/json' } }));
  } catch (_) { /* ok */ }
  return blocchi;
}
