"use strict";
// Offline-Betrieb: haelt die Seite auf dem Geraet bereit. Die Datenbank speichert js/daten.js.
// Die naechsten beiden Zeilen setzt "python -m weather.webseite" im Projekt weather-app. Aendert sich
// VERSION, ersetzt das iPhone beim naechsten Oeffnen alle Dateien gemeinsam.
const VERSION = "0dbbbdbc293d552d";
const DATEIEN = ["icon.png", "./", "js/ansichten.js", "js/app.js", "js/bausteine.js", "js/charts.js", "js/daten.js", "js/metriken.js", "js/rechnen.js", "js/zahlen.js", "sqljs/sql-wasm.js", "sqljs/sql-wasm.wasm", "style.css"];

const SPEICHER = "wetterarchiv-" + VERSION;

self.addEventListener("install", ereignis => ereignis.waitUntil((async () => {
  const speicher = await caches.open(SPEICHER);
  await speicher.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", ereignis => ereignis.waitUntil((async () => {
  // Nur eigene Speicher: andere Seiten desselben GitHub-Kontos teilen sich den Browserspeicher
  for (const name of await caches.keys())
    if (name.startsWith("wetterarchiv-") && name !== SPEICHER) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", ereignis => {
  const adresse = new URL(ereignis.request.url), bereich = new URL(self.registration.scope);
  if (ereignis.request.method !== "GET" || adresse.origin !== bereich.origin
      || !adresse.pathname.startsWith(bereich.pathname)) return;
  const name = adresse.pathname.slice(bereich.pathname.length) || "./";
  if (!DATEIEN.includes(name)) return;
  ereignis.respondWith((async () => {
    const speicher = await caches.open(SPEICHER);
    return await speicher.match(name, { ignoreSearch: true }) || fetch(ereignis.request);
  })());
});
