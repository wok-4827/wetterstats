// Statistik auf Tageswerten, Gegenstueck zu weather/stats.py: beide zusammen aendern,
// tests/test_webseite.py im Projekt weather-app vergleicht sie.
//
// Ein "rahmen" haelt die Tage eines Ortes lueckenlos: {von, jahr[], monat[], tag[], werte: {spalte: []}}.
// Tage sind ganze Zahlen seit 1970-01-01, fehlende Werte NaN. Eine "reihe" ist {von, werte}: von ist
// der erste Tag, Monat (Jahr * 12 + Monat - 1) oder das erste Jahr.

export const ABDECKUNG = 0.95;           // Mindestanteil vorhandener Tage je Monat und Jahr
export const TRENDJAHRE = 10;
export const REFERENZJAHRE = 10;

export const KENNTAGE = {
  "Eistage (Max. < 0 °C)": ["temp_max", w => w < 0],
  "Frosttage (Min. < 0 °C)": ["temp_min", w => w < 0],
  "Sommertage (Max. ≥ 25 °C)": ["temp_max", w => w >= 25],
  "Heiße Tage (Max. ≥ 30 °C)": ["temp_max", w => w >= 30],
  "Tropennächte (Min. ≥ 20 °C)": ["temp_min", w => w >= 20],
  "Niederschlagstage (≥ 1 mm)": ["precipitation", w => w >= 1],
  "Starkniederschlag (≥ 20 mm)": ["precipitation", w => w >= 20],
  "Sturmtage (Böen ≥ 75 km/h)": ["gust_max", w => w >= 75],
};
export const SERIEN = {
  "Hitzewelle (Max. ≥ 30 °C)": ["temp_max", w => w >= 30],
  "Sommertage in Folge (Max. ≥ 25 °C)": ["temp_max", w => w >= 25],
  "Frostperiode (Min. < 0 °C)": ["temp_min", w => w < 0],
  "Dauerfrost (Max. < 0 °C)": ["temp_max", w => w < 0],
  "Trockenphase (Niederschlag < 1 mm)": ["precipitation", w => w < 1],
  "Regenphase (Niederschlag ≥ 1 mm)": ["precipitation", w => w >= 1],
};
/** Name: [Spalte, ab (sonst bis) zum Grenzwert, voreingestellter Grenzwert, Schrittweite] */
export const EXTREME = {
  "Hitze (Höchsttemperatur ab)": ["temp_max", true, 35, 1],
  "Kälte (Tiefsttemperatur bis)": ["temp_min", false, -10, 1],
  "Starkregen (Niederschlag ab)": ["precipitation", true, 30, 5],
  "Sturm (Böen ab)": ["gust_max", true, 90, 5],
};
export const EREIGNISSE = ["Letzter Frost im Frühjahr", "Erster Frost im Herbst", "Frostfreie Zeit",
  "Erster Sommertag"];
export const JAHRESZEITEN = {
  "Ganzes Jahr": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "Frühling (Mär–Mai)": [3, 4, 5],
  "Sommer (Jun–Aug)": [6, 7, 8], "Herbst (Sep–Nov)": [9, 10, 11], "Winter (Dez–Feb)": [12, 1, 2],
};

// --- Kalender ---------------------------------------------------------------

export const tagAus = text =>
  Date.UTC(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8, 10)) / 86400000;
export const tagVon = (jahr, monat, tag) => Date.UTC(jahr, monat - 1, tag) / 86400000;
export const alsDatum = tag => new Date(tag * 86400000);
export const schaltjahr = j => j % 4 === 0 && (j % 100 !== 0 || j % 400 === 0);
const MONATSTAGE = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const monatstage = (jahr, monat) => monat === 2 && schaltjahr(jahr) ? 29 : MONATSTAGE[monat - 1];
const MONATSBEGINN = MONATSTAGE.map((_, i) => MONATSTAGE.slice(0, i).reduce((a, b) => a + b, 0));
/** 0 bis 364, wie in einem Jahr ohne Schalttag */
const jahrestag = (monat, tag) => MONATSBEGINN[monat - 1] + tag - 1;

/** tage aufsteigend; spalten: {name: Werte zu diesen Tagen} */
export function rahmenAus(tage, spalten) {
  const von = tage[0], n = tage.length ? tage[tage.length - 1] - von + 1 : 0;
  const r = { von, jahr: new Int16Array(n), monat: new Int8Array(n), tag: new Int8Array(n), werte: {} };
  for (let i = 0; i < n; i++) {
    const d = alsDatum(von + i);
    r.jahr[i] = d.getUTCFullYear(); r.monat[i] = d.getUTCMonth() + 1; r.tag[i] = d.getUTCDate();
  }
  for (const [name, werte] of Object.entries(spalten)) {
    const dicht = r.werte[name] = new Float64Array(n).fill(NaN);
    tage.forEach((t, k) => { dicht[t - von] = werte[k] ?? NaN; });
  }
  return r;
}

/** Ausschnitt von Jahr a bis Jahr b (je einschliesslich); null, wenn dort nichts liegt */
export function ausschnitt(r, a, b) {
  let i = 0, j = r.jahr.length;
  while (i < j && r.jahr[i] < a) i++;
  while (j > i && r.jahr[j - 1] > b) j--;
  if (i === j) return null;
  const teil = feld => feld.subarray(i, j);
  return { von: r.von + i, jahr: teil(r.jahr), monat: teil(r.monat), tag: teil(r.tag),
    werte: Object.fromEntries(Object.entries(r.werte).map(([k, w]) => [k, teil(w)])) };
}

// --- Grundlagen -------------------------------------------------------------------

export const gueltige = werte => Array.from(werte).filter(w => !Number.isNaN(w));
export const hatWerte = werte => werte.some(w => !Number.isNaN(w));
export const mittel = werte => werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : NaN;

/** Quantil mit linearer Interpolation; sortiert: aufsteigend, ohne NaN */
export function quantil(sortiert, p) {
  if (!sortiert.length) return NaN;
  const stelle = (sortiert.length - 1) * p, i = Math.floor(stelle);
  return i + 1 < sortiert.length ? sortiert[i] + (sortiert[i + 1] - sortiert[i]) * (stelle - i) : sortiert[i];
}

function gammaLn(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
    0.1208650973866179e-2, -0.5395239384953e-5];
  const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  return -t + Math.log(2.5066282746310005 * c.reduce((s, k, i) => s + k / (x + 1 + i), 1.000000000190015) / x);
}

/** Regularisierte unvollstaendige Betafunktion (Kettenbruch nach Lentz) */
function beta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(b, a, 1 - x);
  const klein = 1e-300, sicher = w => Math.abs(w) < klein ? klein : w;
  let c = 1, d = 1 / sicher(1 - (a + b) * x / (a + 1)), h = d;
  for (let m = 1; m < 500; m++) {
    for (const k of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)),
      -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 / sicher(1 + k * d);
      c = sicher(1 + k / c);
      h *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-14) break;
  }
  return Math.exp(gammaLn(a + b) - gammaLn(a) - gammaLn(b) + a * Math.log(x) + b * Math.log(1 - x)) * h / a;
}

/** Lineare Regression: {steigung, abschnitt, r, p}; p zweiseitig (t-Verteilung) */
function regression(x, y) {
  const n = x.length, mx = mittel(x), my = mittel(y);
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n; i++) {
    xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; xy += (x[i] - mx) * (y[i] - my);
  }
  const steigung = xy / xx, r = yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : 0;
  const frei = n - 2, t2 = frei * r * r / ((1 - r) * (1 + r));
  return { steigung, abschnitt: my - steigung * mx, r, p: beta(frei / 2, 0.5, frei / (frei + t2)) };
}

/** Pearson-Korrelation; NaN, wenn eine Reihe konstant ist */
export function korrelation(x, y) {
  const konstant = w => w.every(v => v === w[0]);
  return x.length < 2 || konstant(x) || konstant(y) ? NaN : regression(x, y).r;
}

// --- Auswertungen -------------------------------------------------------------------

export function zusammenfassung(r, werte) {
  const liste = gueltige(werte);
  if (!liste.length) return null;
  const m = mittel(liste), sortiert = liste.slice().sort((a, b) => a - b);
  const min = sortiert[0], max = sortiert[sortiert.length - 1];
  return { tage: liste.length, mittel: m, median: quantil(sortiert, 0.5),
    streuung: Math.sqrt(liste.reduce((s, w) => s + (w - m) ** 2, 0) / (liste.length - 1)),
    q5: quantil(sortiert, 0.05), q95: quantil(sortiert, 0.95),
    min, minTag: r.von + werte.indexOf(min), max, maxTag: r.von + werte.indexOf(max) };
}

/** Monats- oder Jahreswerte (je "monat" oder "jahr"); unvollstaendige Zeitraeume werden NaN. */
export function verdichte(r, werte, je, art) {
  const n = werte.length, schluessel = i => je === "jahr" ? r.jahr[i] : r.jahr[i] * 12 + r.monat[i] - 1;
  if (!n) return { von: 0, werte: [] };
  const von = schluessel(0), anzahl = schluessel(n - 1) - von + 1;
  const summe = new Array(anzahl).fill(0), tage = new Array(anzahl).fill(0);
  for (let i = 0; i < n; i++) if (!Number.isNaN(werte[i])) {
    const k = schluessel(i) - von;
    summe[k] += werte[i]; tage[k]++;
  }
  return { von, werte: summe.map((s, k) => {
    const hier = von + k;
    const soll = je === "jahr" ? (schaltjahr(hier) ? 366 : 365) : monatstage(Math.floor(hier / 12), hier % 12 + 1);
    return tage[k] / soll < ABDECKUNG ? NaN : art === "sum" ? s : s / tage[k];
  }) };
}

/** Mittlerer Jahresgang: zwoelf Durchschnitte der vollstaendigen Monate */
export function klima(r, werte, art) {
  const m = verdichte(r, werte, "monat", art), je = Array.from({ length: 12 }, () => []);
  m.werte.forEach((w, k) => { if (!Number.isNaN(w)) je[(m.von + k) % 12].push(w); });
  return je.map(mittel);
}

/** jahre: Reihe mit Jahreswerten; null bei zu wenigen Jahren */
export function trend(jahre) {
  const x = [], y = [];
  jahre.werte.forEach((w, k) => { if (!Number.isNaN(w)) { x.push(jahre.von + k); y.push(w); } });
  if (x.length < TRENDJAHRE) return null;
  const f = regression(x, y);
  return { jeJahrzehnt: f.steigung * 10, p: f.p, r2: f.r ** 2, jahre: x.length,
    linie: jahre.werte.map((w, k) => Number.isNaN(w) ? NaN : f.abschnitt + f.steigung * (jahre.von + k)) };
}

export function kenntage(r) {
  return Object.entries(KENNTAGE).map(([name, [spalte, passt]]) => {
    const liste = gueltige(r.werte[spalte] ?? []), anzahl = liste.filter(passt).length;
    return { name, anzahl, anteil: liste.length ? 100 * anzahl / liste.length : NaN };
  });
}

/** Kenntage je vollstaendigem Jahr als Reihe */
export function kenntageJeJahr(r, name) {
  const [spalte, passt] = KENNTAGE[name];
  return verdichte(r, Array.from(r.werte[spalte], w => Number.isNaN(w) ? NaN : Number(passt(w))), "jahr", "sum");
}

/** Tage je vollstaendigem Jahr mit einem Wert ab (sonst bis) grenze, als Reihe */
export const extremtage = (r, spalte, grenze, ab) => verdichte(r, Array.from(r.werte[spalte],
  w => Number.isNaN(w) ? NaN : Number(ab ? w >= grenze : w <= grenze)), "jahr", "sum");

/** Hoechster (sonst niedrigster) Tageswert je vollstaendigem Jahr, als Reihe */
export function jahresextrem(r, spalte, hoechster) {
  const w = r.werte[spalte], { von, werte } = verdichte(r, w, "jahr", "mean");
  const beste = werte.map(() => NaN);
  for (let i = 0; i < w.length; i++) {
    const k = r.jahr[i] - von;
    if (!Number.isNaN(w[i]) && !(hoechster ? beste[k] >= w[i] : beste[k] <= w[i])) beste[k] = w[i];
  }
  return { von, werte: beste.map((b, k) => Number.isNaN(werte[k]) ? NaN : b) };
}

/** Wie oft ein Ereignis in den Jahren a bis b vorkam; null bei zu wenigen vollstaendigen Jahren */
export function haeufigkeit(reihe, [a, b]) {
  const w = reihe.werte.filter((x, k) => !Number.isNaN(x) && reihe.von + k >= a && reihe.von + k <= b);
  return w.length < REFERENZJAHRE ? null
    : { jahre: w.length, treffer: w.filter(x => x > 0).length, proJahr: mittel(w) };
}

/** Datum eines Ereignisses je Jahr (NaN, wenn es ausblieb) und ob die Messwerte dafuer reichen */
function saisontage(r, werte, sued, art) {
  const erster = sued ? 7 : 1, jahrVon = i => r.jahr[i] - (r.monat[i] < erster);
  const von = jahrVon(0), n = jahrVon(werte.length - 1) - von + 1;
  const leer = () => new Array(n).fill(0), anzahl = leer(), dabei = leer(), tage = leer().fill(NaN);
  for (let i = 0; i < werte.length; i++) {
    const w = werte[i], spaet = (r.monat[i] - erster + 12) % 12 >= 6, k = jahrVon(i) - von;
    if (Number.isNaN(w) || art !== "sommer" && spaet !== (art === "erster")) continue;
    anzahl[k]++;
    if ((art === "sommer" ? w >= 25 : w < 0) && (art === "letzter" || Number.isNaN(tage[k]))) {
      tage[k] = r.von + i; dabei[k] = anzahl[k];
    }
  }
  const bekannt = anzahl.map((a, k) => {
    const beginn = tagVon(von + k, erster, 1), ende = tagVon(von + k + 1, erster, 1);
    const mitte = sued ? tagVon(von + k + 1, 1, 1) : tagVon(von + k, 7, 1);
    const soll = art === "sommer" ? ende - beginn : art === "letzter" ? mitte - beginn : ende - mitte;
    // Im laufenden Jahr genuegt es fuer den Sommertag, dass die Tage bis dahin vorliegen
    return a / soll >= ABDECKUNG || art === "sommer" && dabei[k] / (tage[k] - beginn + 1) >= ABDECKUNG;
  });
  return { von, tage: tage.map((t, k) => bekannt[k] ? t : NaN), bekannt };
}

/** Eines der EREIGNISSE je Jahr: {von, werte, bekannt}. werte: Tage seit dem 1. Januar (Suedhalbkugel:
    1. Juli, das Jahr laeuft dort bis Juni) ohne Schalttag; bei der frostfreien Zeit ihre Laenge */
export function saisonereignis(r, name, sued = false) {
  if (name === "Frostfreie Zeit") {
    const [a, b] = ["letzter", "erster"].map(art => saisontage(r, r.werte.temp_min, sued, art));
    return { von: a.von, werte: a.tage.map((t, k) => b.tage[k] - t - 1), bekannt: a.bekannt.map((x, k) => x && b.bekannt[k]) };
  }
  const art = { "Letzter Frost im Frühjahr": "letzter", "Erster Frost im Herbst": "erster", "Erster Sommertag": "sommer" }[name];
  const { von, tage, bekannt } = saisontage(r, r.werte[art === "sommer" ? "temp_max" : "temp_min"], sued, art);
  return { von, bekannt, werte: tage.map(t => {
    if (Number.isNaN(t)) return NaN;
    const d = alsDatum(t), monat = d.getUTCMonth() + 1, tag = d.getUTCDate();
    const stelle = jahrestag(monat, monat === 2 && tag === 29 ? 28 : tag);
    return sued ? (stelle - jahrestag(7, 1) + 365) % 365 : stelle;
  }) };
}

/** Laengste Folgen passender Tage: [{von, bis, tage}]; Messluecken beenden eine Folge. */
export function laengsteSerien(r, name, anzahl = 5) {
  const [spalte, passt] = SERIEN[name], werte = r.werte[spalte] ?? [], folgen = [];
  for (let i = 0; i < werte.length; i++) {
    if (!passt(werte[i])) continue;
    const beginn = i;
    while (i + 1 < werte.length && passt(werte[i + 1])) i++;
    folgen.push({ von: r.von + beginn, bis: r.von + i, tage: i - beginn + 1 });
  }
  return folgen.sort((a, b) => b.tage - a.tage || a.von - b.von).slice(0, anzahl);
}

/** Rangliste einer Reihe: [{stelle, wert}], bei Gleichstand die fruehesten zuerst */
export function rangliste(reihe, hoechste, anzahl = 10) {
  return Array.from(reihe.werte, (wert, k) => ({ stelle: reihe.von + k, wert }))
    .filter(z => !Number.isNaN(z.wert))
    .sort((a, b) => (hoechste ? b.wert - a.wert : a.wert - b.wert) || a.stelle - b.stelle).slice(0, anzahl);
}

/** Jahr (Zeile 0) und seine Monate (1 bis 12) gegen das Mittel der Referenz [a, b].
    rang zaehlt ab dem hoechsten Wert unter allen n vollstaendigen gleichen Zeitraeumen. */
export function einordnung(r, werte, art, jahr, [a, b]) {
  const jahre = verdichte(r, werte, "jahr", art), monate = verdichte(r, werte, "monat", art);
  return Array.from({ length: 13 }, (_, teil) => {
    const je = new Map();
    (teil ? monate : jahre).werte.forEach((w, k) => {
      const hier = (teil ? monate : jahre).von + k;
      if (!Number.isNaN(w) && (!teil || hier % 12 === teil - 1)) je.set(teil ? Math.floor(hier / 12) : hier, w);
    });
    const basis = [...je].filter(([j]) => j >= a && j <= b).map(z => z[1]);
    const wert = je.get(jahr) ?? NaN, normal = basis.length >= REFERENZJAHRE ? mittel(basis) : NaN;
    return { wert, normal, abweichung: wert - normal, n: je.size,
      rang: Number.isNaN(wert) ? NaN : [...je.values()].filter(w => w > wert).length + 1 };
  });
}

/** Verlauf eines Jahres mit ueblichem Bereich, je 365 Werte (ohne 29. Februar): {wert, mittel, tief,
    hoch}. Mittelwertgroessen: Referenz aus einem Fenster von 15 Tagen; Summen seit Jahresbeginn.
    null, wenn die Referenz zu wenige vollstaendige Jahre hat */
export function jahreskurve(r, werte, art, jahr, [a, b]) {
  const j = verdichte(r, werte, "jahr", art);
  const referenz = j.werte.map((w, k) => Number.isNaN(w) ? null : j.von + k).filter(x => x !== null && x >= a && x <= b);
  if (referenz.length < REFERENZJAHRE) return null;
  const tafel = new Map();
  let summe = 0;
  for (let i = 0; i < werte.length; i++) {
    if (i === 0 || r.jahr[i] !== r.jahr[i - 1]) {
      summe = 0;
      tafel.set(r.jahr[i], new Array(365).fill(NaN));
    }
    if (art === "sum" && !Number.isNaN(werte[i])) summe += werte[i];
    if (r.monat[i] === 2 && r.tag[i] === 29) continue;
    tafel.get(r.jahr[i])[jahrestag(r.monat[i], r.tag[i])] =
      art === "sum" && !Number.isNaN(werte[i]) ? summe : werte[i];
  }
  const basis = referenz.map(x => tafel.get(x)), aus = { mittel: [], tief: [], hoch: [] };
  const breite = art === "sum" ? 0 : 7;
  for (let t = 0; t < 365; t++) {
    const liste = [];
    for (const zeile of basis) for (let k = -breite; k <= breite; k++) {
      const w = zeile[(t + k + 365) % 365];
      if (!Number.isNaN(w)) liste.push(w);
    }
    liste.sort((x, y) => x - y);
    aus.mittel.push(mittel(liste)); aus.tief.push(quantil(liste, 0.1)); aus.hoch.push(quantil(liste, 0.9));
  }
  return { ...aus, wert: tafel.get(jahr) ?? new Array(365).fill(NaN) };
}

/** Werte eines Kalendertags in allen Jahren: [{jahr, wert, stelle}] */
export function anTag(r, werte, monat, tag) {
  const liste = [];
  for (let i = 0; i < werte.length; i++)
    if (r.tag[i] === tag && r.monat[i] === monat && !Number.isNaN(werte[i]))
      liste.push({ jahr: r.jahr[i], wert: werte[i], stelle: i });
  return liste;
}

/** Je Woche des Jahres (0 bis 51, die letzte hat 8 Tage) der Anteil der Tage, an denen Temperatur,
    Niederschlag und Sonnenschein zugleich passen. Tage mit fehlenden Werten zaehlen nicht mit. */
export function reisewochen(r, [von, bis], regen, sonne) {
  const { temp_max: t, precipitation: n, sunshine: s } = r.werte;
  const wochen = Array.from({ length: 52 }, () => ({ tage: 0, passt: 0, warm: 0, nass: 0, sonne: 0 }));
  if (t && n && s) for (let i = 0; i < t.length; i++) {
    if (Number.isNaN(t[i] + n[i] + s[i])) continue;
    const tag = r.monat[i] === 2 && r.tag[i] === 29 ? 59 : jahrestag(r.monat[i], r.tag[i]);
    const w = wochen[Math.min(Math.floor(tag / 7), 51)];
    w.tage++; w.warm += t[i]; w.sonne += s[i]; w.nass += n[i] >= 1;
    w.passt += t[i] >= von && t[i] <= bis && n[i] <= regen && s[i] >= sonne;
  }
  return wochen.map(w => ({ anteil: 100 * w.passt / w.tage, temperatur: w.warm / w.tage,
    regentage: 100 * w.nass / w.tage, sonne: w.sonne / w.tage }));
}

/** x, y: gleich lange Listen; null, wenn sich nichts berechnen laesst */
export function zusammenhang(x, y) {
  const punkte = [];
  for (let i = 0; i < x.length; i++) if (!Number.isNaN(x[i] + y[i])) punkte.push({ x: x[i], y: y[i], i });
  if (punkte.length < 10 || new Set(punkte.map(p => p.x)).size < 2 || new Set(punkte.map(p => p.y)).size < 2)
    return null;
  const f = regression(punkte.map(p => p.x), punkte.map(p => p.y));
  return { punkte, r: f.r, steigung: f.steigung, abschnitt: f.abschnitt };
}
