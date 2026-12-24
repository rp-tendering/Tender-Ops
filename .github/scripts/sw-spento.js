/* Pubblicato al posto di sw.js quando COPIA_OFFLINE = false in prepara.js: cancella la copia dell'app dai dispositivi
   e si toglie da solo. I dati di Firebase non vengono toccati. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("tom-app-")) await caches.delete(k);
  await self.registration.unregister();
})()));
