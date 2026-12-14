// Service worker: shows the push notification and keeps a short alert history on this phone only.
// Nothing is sent anywhere from here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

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
  e.waitUntil(Promise.all([
    saveAlert({ t: Date.now(), title: title, body: body }),
    self.registration.showNotification(title, { body: body, icon: 'icon-192.png', requireInteraction: true })
  ]));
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
