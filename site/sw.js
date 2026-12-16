const V = 'finanze-v2', CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const VELOCI = ['prezzi.json', 'mercati.json', 'analisi.json'];          // piccoli e che cambiano spesso: prima la rete (massimo 4 secondi), poi l'ultima copia
const LENTI = ['storico-prezzi.csv', 'aziende.json', 'catalogo.json', 'grandi-soldi.json', 'classifiche.json', 'storico-mercato.json', 'arena.json'];          // grandi: si aprono subito dalla copia e si aggiornano in sottofondo
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE).then(() => Promise.all(VELOCI.concat(LENTI).map(f => c.add(f).catch(() => {}))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('push', e => {          // notifica vera dal server (DOGsitterini): titolo, testo e link; nessun importo viaggia mai qui
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = {}; }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Finanze').slice(0, 100), { body: String(d.body || '').slice(0, 400), icon: 'icon-192.png', badge: 'icon-192.png', data: { url: String(d.url || '') } }));
});
self.addEventListener('notificationclick', e => {          // al tocco apre l'app sulla scheda giusta, ma SOLO indirizzi di questo sito
  e.notification.close();
  let dest = self.registration.scope; try { const u = new URL((e.notification.data && e.notification.data.url) || '', self.registration.scope); if (u.origin === location.origin && u.href.indexOf(self.registration.scope) === 0) dest = u.href; } catch (_) { /* resta la pagina iniziale */ }
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws.find(c => c.url.indexOf(self.registration.scope) === 0); return w ? w.focus().then(c => (c && c.navigate ? c.navigate(dest) : null)) : clients.openWindow(dest); }));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('nc') || u.pathname.indexOf('/anteprima/') >= 0) return;          // l'anteprima passa sempre dalla rete e non finisce mai nella copia        // solo file di questo sito; con ?nc= (controllo versione) sempre dalla rete
  const nome = u.pathname.split('/').pop(), pagina = e.request.mode === 'navigate' || nome === '' || nome === 'index.html', chiave = pagina ? 'index.html' : e.request;
  const rete = () => fetch(e.request, { cache: 'no-store' }).then(r => { if (!r.ok) return r; const cp = r.clone(); return caches.open(V).then(c => c.put(chiave, cp)).then(() => r, () => r); });          // la copia si scrive PRIMA di chiudere il lavoro in sottofondo
  const copia = () => caches.match(chiave).then(m => m || (pagina ? caches.match('index.html') : null));
  if (VELOCI.includes(nome)) { e.respondWith(Promise.race([rete(), new Promise((_, no) => setTimeout(no, 4000))]).catch(() => copia().then(m => m || rete().catch(() => Response.error())))); return; }
  e.respondWith(copia().then(m => { if (m) { e.waitUntil(rete().catch(() => {})); return m; } return rete().catch(() => Response.error()); }));        // pagina e dati grandi: subito dalla copia, aggiornata in sottofondo (la versione nuova si vede alla riapertura, o con "Aggiorna adesso")
});