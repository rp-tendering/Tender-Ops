/* Copia dell'app sul dispositivo (aggiunta solo in pubblicazione): permette di aprirla o ricaricarla senza internet.
   - La pagina arriva sempre dalla rete, se risponde in tempo: aggiornamenti e ripristini funzionano come prima.
     Senza linea, o con una linea che non risponde, si apre l'ultima copia salvata.
   - Il motore Firebase e i caratteri non cambiano mai a parita' di indirizzo: si usano dalla copia.
   - I dati NON passano da qui: li tiene e li sincronizza Firebase. */
"use strict";
const V = "__VERSIONE__", LIBS = __LIBRERIE__, FONTS = __CARATTERI__;
const NAME = "tom-app-" + V, HOME = new URL("./", self.registration.scope).href;
const WAIT = 4000, WAIT_UPDATE = 15000;   /* quanto si aspetta la rete prima di aprire la copia */
const WAIT_ACCOUNT = 4000;
const EXTRA = ["manifest.webmanifest", "icon.svg"].map(f => HOME + f);

const isApp = text => text.includes("const APP_VERSION = ");
const isLib = url => LIBS.includes(url), isFont = url => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

/* scarica la pagina e la salva; se la risposta non e' l'app (errore, pagina di accesso del Wi-Fi) non tocca la copia */
async function fetchPage(url, cacheMode){
  const r = await fetch(url, {cache: cacheMode, credentials: "same-origin"});
  const text = await r.text();
  if (!r.ok || !isApp(text)) throw new Error("not the app: " + r.status);
  await (await caches.open(NAME)).put(HOME, page(text));
  return text;
}
const page = text => new Response(text, {headers: {"content-type": "text/html; charset=utf-8"}});

async function save(cache, url){
  const r = await fetch(url, {mode: "cors", credentials: "omit"});
  if (!r.ok) throw new Error(url + " " + r.status);
  await cache.put(url, r.clone());
  return r;
}
async function saveFonts(cache){
  for (const url of FONTS){
    const css = await (await save(cache, url)).text();
    /* solo l'alfabeto latino, quello che l'app usa */
    const files = [...css.matchAll(/\/\* latin \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m => m[1]);
    await Promise.all([...new Set(files)].map(f => save(cache, f)));
  }
}

self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(NAME);
  /* pagina e motore: o ci sono tutti, o questa copia non viene usata e resta quella di prima */
  await Promise.all([fetchPage(HOME, "reload"), ...LIBS.map(async u => { const old = await caches.match(u); return old ? cache.put(u, old) : save(cache, u); })]);
  await Promise.all(EXTRA.map(u => save(cache, u).catch(() => {})));
  await Promise.race([saveFonts(cache).catch(() => {}), new Promise(r => setTimeout(r, 20000))]);
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("tom-app-") && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));

async function openApp(e, url){
  const old = await caches.match(HOME), net = fetchPage(url.href, "no-cache");
  e.waitUntil(net.catch(() => {}));       /* se arriva tardi serve per la prossima apertura */
  if (!old) return net.catch(() => fetch(e.request));
  const text = await old.clone().text(), asked = url.searchParams.get("v");
  /* ricaricamento per una versione nuova che la copia non ha ancora: vale la pena aspettare di piu' */
  const ms = asked && !text.includes('"' + asked + '"') ? WAIT_UPDATE : WAIT;
  return Promise.race([net.then(page), new Promise(r => setTimeout(() => r(old), ms))]).catch(() => old);
}

/* All'apertura Firebase chiede al server conferma dell'account gia' collegato. Con il Wi-Fi acceso ma senza internet
   aspetterebbe 30-60 secondi su "Connecting...": dopo 4 secondi la richiesta si chiude come "manca la rete" e l'app si apre
   con l'account che ha gia'. Una volta sola per apertura, e mai durante un accesso con password. */
const ACCOUNT = /\b(identitytoolkit|securetoken)\.googleapis\.com\/v1\/(accounts:lookup|token)\b/, SIGN_IN = /\/v1\/accounts:signInWithPassword\b/;
const patient = new Set();
function account(e){
  const id = e.clientId, stop = new AbortController(), t = setTimeout(() => { patient.add(id); stop.abort(); }, WAIT_ACCOUNT);
  return fetch(e.request, {signal: stop.signal}).finally(() => clearTimeout(t));
}

self.addEventListener("fetch", e => {
  const q = e.request, url = new URL(q.url);
  if (SIGN_IN.test(q.url)){ patient.add(e.clientId); return; }
  if (ACCOUNT.test(q.url) && !patient.has(e.clientId)) return e.respondWith(account(e));
  if (q.method !== "GET") return;
  const bare = url.origin + url.pathname;
  if (q.mode === "navigate"){
    if (bare === HOME || bare === HOME + "index.html") e.respondWith(openApp(e, url));
    return;
  }
  if (isLib(q.url) || isFont(q.url)){
    e.respondWith((async () => {
      const hit = await caches.match(q.url); if (hit) return hit;
      const r = await fetch(q);
      if (r.ok){ const copy = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(q.url, copy)).catch(() => {})); }
      return r;
    })());
    return;
  }
  if (EXTRA.includes(bare)) e.respondWith(fetch(q).catch(async () => (await caches.match(bare)) || Response.error()));
});
