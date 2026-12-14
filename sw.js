// Service worker: shows the push notification, keeps a short alert history on this phone only,
// and keeps the page files on the phone so the app opens like a normal app. Nothing is sent anywhere from here.
const CACHE = 'fa-v3';
const ASSETS = ['./', 'index.html', 'status.html', 'manifest.json', 'manifest-android.json', 'icon-192.png', 'icon-512.png', 'icon-180.png', 'favicon-32.png', 'qrcode.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => {})))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) { if (k !== CACHE) await caches.delete(k); }
  await self.clients.claim();
})()));

// pages: network first (always the newest), the stored copy when offline; images/scripts: stored copy first
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const key = new Request(url.origin + url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const isPage = req.mode === 'navigate' || /\.(html|json)$/.test(url.pathname) || url.pathname.endsWith('/');
    if (!isPage) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    try {
      const r = await fetch(req);
      if (r && r.ok) cache.put(key, r.clone());
      return r;
    } catch (_) {
      const hit = await cache.match(key);
      return hit || Response.error();
    }
  })());
});

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('fa', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('alerts', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

// keep the newest 50 alerts
async function saveAlert(a) {
  try {
    const db = await openDb();
    await new Promise(res => {
      const tx = db.transaction('alerts', 'readwrite'), st = tx.objectStore('alerts');
      st.add(a);
      const c = st.count();
      c.onsuccess = () => {
        let extra = c.result - 50;
        if (extra > 0) st.openCursor().onsuccess = ev => {
          const cur = ev.target.result;
          if (cur && extra-- > 0) { cur.delete(); cur.continue(); }
        };
      };
      tx.oncomplete = tx.onerror = tx.onabort = () => res();
    });
  } catch (_) { /* history is optional */ }
}

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'FaceAuth', body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'FaceAuth', body = d.body || '';
  e.waitUntil((async () => {
    let shown = true, err = '';
    try { await self.registration.showNotification(title, { body: body, icon: 'icon-192.png', requireInteraction: true }); }
    catch (x) { shown = false; err = String(x && x.message || x).slice(0, 80); }
    let perm = '';
    try { perm = Notification.permission; } catch (_) {}
    await saveAlert({ t: Date.now(), title: title, body: body, shown: shown, perm: perm, err: err });
  })());
});

// Tapping an alert opens the alert list page (status.html), not the pairing page.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('status.html', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      try {
        await c.focus();
        if (c.url !== url && 'navigate' in c) await c.navigate(url);
        return;
      } catch (_) { /* try the next window, then open a new one */ }
    }
    await self.clients.openWindow(url);
  })());
});
