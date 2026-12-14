// Service worker: shows the push notification. Nothing is sent anywhere from here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'FaceAuth', body: e.data ? e.data.text() : '' }; }
  let body = d.body || '';
  e.waitUntil(self.registration.showNotification(d.title || 'FaceAuth', {
    body: body,
    icon: 'icon-192.png',
    requireInteraction: true
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./'));
});
