// Shows a "No internet" page when the app is opened offline. It keeps no other page, file or data,
// so everyone always gets the newest version after a deployment.
const store = 'edu-offline-1'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(store).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((all) => Promise.all(all.filter((k) => k !== store).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate' || new URL(e.request.url).pathname.startsWith('/api')) return
  e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')))
})
