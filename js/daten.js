// Datenbank: auf dem Geraet ablegen (IndexedDB) und lesen (sql.js). Es wird nie etwas in die
// Datenbank geschrieben und nichts verschickt.
import { METRIKEN } from "./metriken.js";
import { rahmenAus, tagAus } from "./rechnen.js";

const ABLAGE = "wetterarchiv";           // eigener Name: Seiten desselben GitHub-Kontos teilen sich
                                         // den Speicher des Browsers

function ablage(modus, arbeit) {
  return new Promise((fertig, fehler) => {
    const anfrage = indexedDB.open(ABLAGE, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore("datei");
    anfrage.onerror = () => fehler(anfrage.error);
    anfrage.onsuccess = () => {
      const db = anfrage.result, vorgang = db.transaction("datei", modus);
      const ergebnis = arbeit(vorgang.objectStore("datei"));
      vorgang.oncomplete = () => { db.close(); fertig(ergebnis.result); };
      vorgang.onabort = vorgang.onerror = () => { db.close(); fehler(vorgang.error); };
    };
  });
}

/** {bytes, name, geladen} oder undefined */
export const gespeicherte = () => ablage("readonly", s => s.get("datenbank"));
export const speichere = eintrag => ablage("readwrite", s => s.put(eintrag, "datenbank"));

class Lesefehler extends Error {}
let sqljs = null;

export class Datenbank {
  /** Prueft die Datei und wirft bei einer unbrauchbaren einen Fehler mit deutschem Text. */
  static async oeffne(bytes) {
    sqljs ??= initSqlJs({ locateFile: name => new URL("../sqljs/" + name, import.meta.url).href });
    let sql;
    try {
      sql = await sqljs;
    } catch (e) {
      sqljs = null;                      // naechster Versuch laedt neu
      throw new Error("Das Leseprogramm für die Datenbank ließ sich nicht laden. Bitte die Seite neu öffnen.");
    }
    if (new TextDecoder().decode(bytes.subarray(0, 15)) !== "SQLite format 3")
      throw new Error("Das ist keine Datenbank des Wetterarchivs.");
    const db = new Datenbank();
    db.sql = new sql.Database(bytes);
    try {
      const vorhanden = tabelle => new Set(db.zeilen(`PRAGMA table_info(${tabelle})`).map(z => z.name));
      const orte = vorhanden("locations"), tage = vorhanden("daily");
      if (!orte.has("latitude") || !tage.has("day"))
        throw new Lesefehler("Das ist keine Datenbank des Wetterarchivs.");
      if (!orte.has("source"))
        throw new Lesefehler("Die Datenbank ist zu alt. Bitte die Mac-App einmal öffnen und neu speichern.");
      db.spalten = Object.keys(METRIKEN).filter(s => tage.has(s));
      db.rahmenliste = new Map();
      db.orte = db.zeilen(`SELECT l.*, MIN(d.day) AS beginn, MAX(d.day) AS ende, COUNT(*) AS tage
        FROM locations l JOIN daily d ON d.location_id = l.id GROUP BY l.id`);
    } catch (e) {
      db.schliesse();
      throw e instanceof Lesefehler ? e
        : new Error("Die Datenbank ist beschädigt oder unvollständig. Bitte neu speichern.");
    }
    if (!db.orte.length) { db.schliesse(); throw new Error("Die Datenbank enthält noch keine Wetterdaten."); }
    for (const o of db.orte) {
      o.dwd = o.source === "dwd";
      o.beginn = tagAus(o.beginn); o.ende = tagAus(o.ende);
      o.titel = o.name + (o.dwd ? " (DWD)" : "");
    }
    for (const o of db.orte)             // gleichnamige Orte unterscheidbar machen
      if (db.orte.some(p => p !== o && p.name === o.name && p.source === o.source))
        o.titel += ` (${o.region || o.country || o.id}, ${o.id})`;
    db.orte.sort((a, b) => a.titel.localeCompare(b.titel, "de"));
    return db;
  }

  schliesse() { this.sql.close(); }

  zeilen(befehl, werte = []) {
    const abfrage = this.sql.prepare(befehl), liste = [];
    try {
      abfrage.bind(werte);
      while (abfrage.step()) liste.push(abfrage.getAsObject());
    } finally {
      abfrage.free();
    }
    return liste;
  }

  /** Alle Tageswerte eines Ortes, einmal gelesen; Aufbau siehe rechnen.js */
  rahmen(id) {
    if (!this.rahmenliste.has(id)) {
      const tage = [], spalten = Object.fromEntries(this.spalten.map(s => [s, []]));
      const abfrage = this.sql.prepare(
        `SELECT day, ${this.spalten.join(", ")} FROM daily WHERE location_id = ? ORDER BY day`);
      try {
        abfrage.bind([id]);
        while (abfrage.step()) {
          const z = abfrage.get();
          tage.push(tagAus(z[0]));
          this.spalten.forEach((s, k) => spalten[s].push(z[k + 1]));
        }
      } finally {
        abfrage.free();
      }
      this.rahmenliste.set(id, rahmenAus(tage, spalten));
    }
    return this.rahmenliste.get(id);
  }
}
