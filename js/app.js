// Einstieg: Datei laden, Ortsliste, Wechsel zwischen den Seiten. Welche Seite offen ist, steht in
// der Adresse (#ort/123/trend, #vergleich/trend), damit die Wischgeste "zurueck" funktioniert.
import { ANSICHTEN } from "./ansichten.js";
import { el, fussnote, hinweis, knopfreihe, kopf, wahl } from "./bausteine.js";
import { Datenbank, gespeicherte, speichere } from "./daten.js";
import { METRIKEN } from "./metriken.js";
import { alsDatum, ausschnitt, hatWerte } from "./rechnen.js";
import { datum, zahl } from "./zahlen.js";

const FARBEN = ["--f1", "--f2", "--f3", "--f4", "--f5", "--f6"], HOECHSTENS = FARBEN.length;
const $ = id => document.getElementById(id), inhalt = $("inhalt");
let db = null, datei = null, rollen = 0, zuletzt = null;

// --- Einstellungen: bleiben auf dem Geraet, weil iOS die Seite oft im Hintergrund beendet -------

const MERKER = "wetterarchiv-wahl";
/** plaetze: Orte im Vergleich; der Platz bestimmt die Farbe, leere sind null */
const wahlen = { metrik: "temp_max", von: "", bis: "", plaetze: [], reiter: "ueberblick" };
try { Object.assign(wahlen, JSON.parse(localStorage.getItem(MERKER)) ?? {}); } catch (e) { /* neu beginnen */ }
function merke(aenderung) {
  Object.assign(wahlen, aenderung);
  try { localStorage.setItem(MERKER, JSON.stringify(wahlen)); } catch (e) { /* nur bequem, nicht noetig */ }
}

// --- Datei ------------------------------------------------------------------

function dateiknopf(text, wichtig) {
  // Kein "accept": iOS kennt die Endung .db nicht und wuerde die Datei grau zeigen
  const feld = el("input", { type: "file", hidden: true, "aria-label": "Datenbank" });
  const knopf = el("button", { type: "button", className: wichtig ? "knopf wichtig" : "knopf" }, text);
  knopf.onclick = () => feld.click();
  feld.onchange = () => { if (feld.files[0]) ladeDatei(feld.files[0]); };
  return el("div", {}, knopf, feld);
}

function start(meldung) {
  kopf("Wetterarchiv");
  $("leiste").hidden = true;
  inhalt.replaceChildren(
    ...meldung ? [el("p", { className: "fehler", role: "alert" }, meldung)] : [],
    hinweis(db ? "Die bisherige Datenbank bleibt unverändert auf dem Gerät."
      : "Noch keine Datenbank auf diesem Gerät.\n\nSpeichere sie am Mac im Wetterarchiv mit „Für iPhone "
        + "speichern“ in iCloud Drive und wähle sie hier aus. Sie bleibt auf dem iPhone und wird nirgendwohin "
        + "geschickt."),
    dateiknopf("Datenbank laden", true));
  if (db) {
    const knopf = el("button", { type: "button", className: "knopf" }, "Zurück");
    knopf.onclick = zeige;
    inhalt.append(knopf);
  }
}

function uebernehmen(neue, eintrag) {
  db?.schliesse();
  db = neue;
  datei = { name: eintrag.name, geladen: eintrag.geladen };
  // Orte kommen nur von Hand dazu; geloeschte fallen weg
  merke({ plaetze: FARBEN.map((_, k) => db.orte.some(o => o.id === wahlen.plaetze[k]) ? wahlen.plaetze[k] : null) });
}

export async function ladeDatei(auswahl) {
  kopf("Wetterarchiv");
  inhalt.replaceChildren(hinweis("Datenbank wird gelesen …"));
  let neue;
  try {
    const bytes = new Uint8Array(await auswahl.arrayBuffer());
    neue = await Datenbank.oeffne(bytes);
    const eintrag = { bytes, name: auswahl.name, geladen: Date.now() };
    try {
      await speichere(eintrag);
    } catch (e) {
      throw new Error("Die Datenbank passt nicht in den Speicher dieses Geräts.");
    }
    uebernehmen(neue, eintrag);
  } catch (e) {
    if (neue && neue !== db) neue.schliesse();
    return start(e.name === "NotReadableError"
      ? "Die Datei ließ sich nicht lesen. Ist sie in iCloud schon vollständig geladen?" : e.message);
  }
  navigator.storage?.persist?.().catch(() => {});
  if (location.hash) location.hash = ""; else zeige();
}

// --- Seiten -----------------------------------------------------------------------

function zeige() {
  if (!db) return start();
  const [bereich, a, b] = location.hash.slice(1).split("/");
  const ort = bereich === "ort" && db.orte.find(o => o.id === Number(a));
  $("leiste").hidden = false;
  const aktiv = ["vergleich", "info"].includes(bereich) ? bereich : "orte";
  for (const v of $("leiste").children)
    if (v.getAttribute("href") === "#" + aktiv) v.setAttribute("aria-current", "page"); else v.removeAttribute("aria-current");
  const seite = ort ? `ort/${a}` : aktiv;
  if (ort) {
    kopf(ort.titel, ["Orte", "#orte"]);
    auswertung([{ ort, name: ort.titel, farbe: FARBEN[0] }], b, `#ort/${a}/`, true);
  } else if (aktiv === "vergleich") {
    kopf("Vergleich");
    vergleich(a);
  } else if (aktiv === "info") info();
  else liste();
  // Neue Seite: nach oben, zurueck in der Liste an die alte Stelle; beim Wechsel der Ansicht bleibt es ruhig
  if (seite !== zuletzt) window.scrollTo(0, seite === "orte" ? rollen : 0);
  zuletzt = seite;
}

function liste() {
  kopf("Wetterarchiv");
  inhalt.replaceChildren(el("ul", { className: "liste" }, ...db.orte.map(o => {
    const knopf = el("button", { type: "button" }, el("span", { className: "name" }, o.titel),
      el("span", { className: "rechts" }, `${alsDatum(o.beginn).getUTCFullYear()}–${alsDatum(o.ende).getUTCFullYear()}`),
      el("small", {}, [o.region, o.country].filter(Boolean).join(", ")),
      el("small", { className: "rechts" }, `bis ${datum(o.ende)}`));
    knopf.onclick = () => { rollen = window.scrollY; location.hash = `ort/${o.id}/${wahlen.reiter}`; };
    return el("li", {}, knopf);
  })));
}

function vergleich(reiter) {
  const orte = wahlen.plaetze.map((id, k) => ({ ort: db.orte.find(o => o.id === id), farbe: FARBEN[k] }))
    .filter(p => p.ort).map(p => ({ ...p, name: p.ort.titel }));
  const feld = el("details", { className: "wahlliste", open: vergleich.offen ?? !orte.length },
    el("summary", {}, `Orte wählen (${orte.length} von höchstens ${HOECHSTENS})`), ...db.orte.map(o => {
      const an = wahlen.plaetze.includes(o.id);
      const haken = el("input", { type: "checkbox", checked: an, disabled: !an && orte.length === HOECHSTENS });
      haken.onchange = () => {
        const plaetze = wahlen.plaetze.slice();
        plaetze[plaetze.indexOf(an ? o.id : null)] = an ? null : o.id;
        merke({ plaetze });
        zeige();
      };
      return el("label", {}, haken, el("span", {}, o.titel));
    }));
  feld.ontoggle = () => { vergleich.offen = feld.open; };
  if (!orte.length) return inhalt.replaceChildren(feld, hinweis("Bitte mindestens einen Ort wählen."));
  auswertung(orte, reiter, "#vergleich/", false, feld);
}

/** Reiter, Filter und die gewaehlte Ansicht */
function auswertung(orte, reiter, adresse, einzeln, ...davor) {
  const angebot = Object.entries(ANSICHTEN).filter(([, a]) => einzeln || !a[3]);
  if (!angebot.some(([k]) => k === reiter)) reiter = "ueberblick";
  if (einzeln) merke({ reiter });
  const [, ansicht, brauchtMetrik] = ANSICHTEN[reiter], ort = el("div");
  const leiste = knopfreihe("Auswertung", angebot.map(([k, a]) => [k, a[0]]), reiter,
    // Ansichten ersetzen einander, damit "zurueck" zur Liste fuehrt
    k => { history.replaceState(null, "", adresse + k); zeige(); });
  const links = inhalt.querySelector(".hauptreiter")?.scrollLeft ?? 0;
  leiste.classList.add("hauptreiter");
  inhalt.replaceChildren(...davor, leiste, ort);
  leiste.scrollLeft = links;
  const knopf = leiste.querySelector("[aria-pressed=true]");
  if (knopf.offsetLeft < leiste.scrollLeft || knopf.offsetLeft + knopf.offsetWidth > leiste.scrollLeft + leiste.clientWidth)
    leiste.scrollLeft = knopf.offsetLeft - 40;

  const male = () => {
    const fokus = ort.contains(document.activeElement) && document.activeElement.getAttribute("aria-label");
    const rahmen = orte.map(o => db.rahmen(o.ort.id));
    const erstes = Math.min(...rahmen.map(r => r.jahr[0])), letztes = Math.max(...rahmen.map(r => r.jahr[r.jahr.length - 1]));
    const jahre = Array.from({ length: letztes - erstes + 1 }, (_, i) => erstes + i);
    // Ein gemerktes Jahr ausserhalb der Daten gilt hier nicht
    const gilt = j => jahre.includes(Number(j)) ? Number(j) : null;
    const von = gilt(wahlen.von), bis = gilt(wahlen.bis);
    const wahlVon = von === erstes ? "" : von ?? "", wahlBis = bis === letztes ? "" : bis ?? "";
    const filter = el("div", { className: "filter kopffilter" },
      ...brauchtMetrik ? [wahl("Messgröße", Object.entries(METRIKEN).map(([k, m]) => [k, m.name]), wahlen.metrik,
        w => { merke({ metrik: w }); male(); })] : [],
      wahl("Von", [["", erstes], ...jahre.slice(1)], wahlVon, w => {
        merke({ von: w, bis: bis !== null && w !== "" && Number(w) > bis ? w : wahlen.bis }); male(); }),
      wahl("Bis", [["", letztes], ...jahre.slice(0, -1).reverse()], wahlBis, w => {
        merke({ bis: w, von: von !== null && w !== "" && Number(w) < von ? w : wahlen.von }); male(); }));
    const m = METRIKEN[wahlen.metrik] ? wahlen.metrik : "temp_max", teile = [filter];
    const alle = orte.map((o, k) => ({ ...o, r: ausschnitt(rahmen[k], von ?? -Infinity, bis ?? Infinity) }))
      .filter(o => o.r).map(o => ({ ...o, w: o.r.werte[m] && hatWerte(o.r.werte[m]) ? o.r.werte[m] : null }));
    const mit = alle.filter(o => o.w), nenne = l => l.map(o => o.name).join(", ");
    const ausserhalb = orte.filter(o => !alle.some(x => x.ort === o.ort)), ohne = alle.filter(o => !o.w);
    if (ausserhalb.length) teile.push(hinweis(`Keine Daten im gewählten Zeitraum: ${nenne(ausserhalb)}`));
    if (alle.length > 1 && new Set(alle.map(o => `${o.r.von} ${o.r.jahr.length}`)).size > 1) teile.push(fussnote(
      "Die Orte decken unterschiedliche Zeiträume ab. Für einen fairen Vergleich oben die Jahre eingrenzen."));
    if (brauchtMetrik && ohne.length) teile.push(hinweis(`${METRIKEN[m].name} ist nicht verfügbar für: ${nenne(ohne)}`));
    if ((brauchtMetrik ? mit : alle).length) {
      try {
        teile.push(...ansicht({ orte: mit, alle, metrik: m, m: METRIKEN[m], neu: male }));
      } catch (e) {
        console.error(e);
        teile.push(el("p", { className: "fehler", role: "alert" }, `Diese Auswertung ist fehlgeschlagen: ${e.message}`));
      }
    }
    const stelle = window.scrollY;
    ort.replaceChildren(...teile);
    window.scrollTo(0, stelle);
    if (fokus) [...ort.querySelectorAll("[aria-label]")].find(e => e.getAttribute("aria-label") === fokus)
      ?.focus({ preventScroll: true });
  };
  if (orte.every(o => db.rahmenliste.has(o.ort.id))) return male();
  ort.replaceChildren(hinweis("Wird berechnet …"));
  setTimeout(() => { if (ort.isConnected) male(); }, 30);
}

function info() {
  kopf("Info");
  const geladen = new Date(datei.geladen).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
  const verweis = (text, ziel) => el("a", { href: ziel, target: "_blank", rel: "noopener noreferrer" }, text);
  inhalt.replaceChildren(
    el("h2", {}, "Datenbank"),
    hinweis(`„${datei.name}“, geladen am ${geladen}. ${db.orte.length} Orte, `
      + `${zahl(db.orte.reduce((n, o) => n + o.tage, 0), 0)} Tage.`),
    dateiknopf("Neue Datenbank laden"),
    fussnote("Die Datei bleibt auf diesem Gerät. Neue Orte und Tage lädst du in der Mac-App; danach dort „Für "
      + "iPhone speichern“ und die Datei hier neu laden."),
    el("h2", {}, "Zu den Daten"),
    el("p", {}, verweis("Open-Meteo.com", "https://open-meteo.com/"), " (CC BY 4.0): Modellwerte für eine "
      + "Gitterzelle, keine Messwerte. Sonnenschein ist dort oft deutlich zu hoch."),
    el("p", {}, verweis("Deutscher Wetterdienst", "https://opendata.dwd.de/"), " (CC BY 4.0): Messwerte einer "
      + "Station. Die letzten rund 500 Tage sind noch nicht abschließend geprüft."),
    el("p", {}, "Beide Quellen lassen sich nur bedingt miteinander vergleichen. Monate und Jahre mit unter 95 % "
      + "der Tage werden ausgelassen."));
}

// --- Start ----------------------------------------------------------------------

async function beginne() {
  window.addEventListener("hashchange", zeige);
  history.scrollRestoration = "manual";
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try {
    const eintrag = await gespeicherte();
    if (eintrag) uebernehmen(await Datenbank.oeffne(eintrag.bytes), eintrag);
  } catch (e) {
    return start(e.message || "Die gespeicherte Datenbank ließ sich nicht öffnen.");
  }
  zeige();
}

export const bereit = beginne();
