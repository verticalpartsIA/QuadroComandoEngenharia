// Retira o service worker da aplicação anterior para liberar a nova página.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.registration.unregister()
    const windows = await self.clients.matchAll({ type: 'window' })
    await Promise.allSettled(windows.map(client => client.navigate(client.url)))
  })())
})
