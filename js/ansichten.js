// Auswertungen. Jede bekommt k = {orte, metrik, m, neu} und gibt Elemente zurueck. orte: [{ort, name,
// farbe, r, w}] mit Rahmen r und den Werten w der Messgroesse (null, wenn nicht vorhanden).
import { el, fussnote, hinweis, knopfreihe, legende, tabelle, wahl } from "./bausteine.js";
import { Linien, Monatsbalken, Punktwolke, Streifen } from "./charts.js";
import { METRIKEN } from "./metriken.js";
import * as R from "./rechnen.js";
import { datum, koordinaten, kurzdatum, mitEinheit, mitVorzeichen, MONATE, rangtext, zahl, zeittext } from "./zahlen.js";

const JE = [["tag", "Tag"], ["monat", "Monat"], ["jahr", "Jahr"]];
const jetzt = new Date();
/** Einstellungen der einzelnen Ansichten, gelten bis zum Schliessen der Seite */
const s = { je: "jahr", jahr: null, ref: [1991, 2020], a: null, b: null, rekordJe: "tag", hoechste: true,
  serie: "Hitzewelle (Max. ≥ 30 °C)", kenntag: "Heiße Tage (Max. ≥ 30 °C)",
  tag: jetzt.getDate(), monat: jetzt.getMonth() + 1, tagOrt: null,
  extrem: "Hitze (Höchsttemperatur ab)", grenzen: {}, frueher: null, heute: null,
  ereignis: "Letzter Frost im Frühjahr",
  temp: [22, 28], regen: 1, sonne: 5, x: "sunshine", y: "temp_max", punktJe: "tag", zeit: "Ganzes Jahr" };

const h2 = text => el("h2", {}, text);
const filter = (...felder) => el("div", { className: "filter" }, ...felder);
const artName = m => m.art === "sum" ? "Summe" : "Mittel";
const jeZeitraum = (o, je, m) => je === "tag" ? { von: o.r.von, werte: o.w } : R.verdichte(o.r, o.w, je, m.art);
const spanne = (a, b, schritt = 1) => {
  const liste = [];
  for (let w = a; w <= b + 1e-9; w += schritt) liste.push(w);
  return liste;
};
const stelle = (k, feld, wert) => { s[feld] = wert; k.neu(); };

/** Reihen mit verschiedenem Beginn auf eine gemeinsame, lueckenlose Achse legen */
function raster(reihen) {
  const von = Math.min(...reihen.map(r => r.von)), bis = Math.max(...reihen.map(r => r.von + r.werte.length));
  return { stellen: spanne(von, bis - 1), werte: reihen.map(r => {
    const w = new Array(bis - von).fill(NaN);
    r.werte.forEach((v, i) => { w[r.von - von + i] = v; });
    return w;
  }) };
}

/** Zeitreihen mehrerer Orte mit Legende. trends: gestrichelte Linien dazu; grenze: gestrichelte Hilfslinie;
    werttext: Schreibweise der Werte, wenn es keine Zahlen mit Einheit sind */
function zeitchart(titel, orte, reihen, je, einheit, trends = [], { grenze = null, werttext = null } = {}) {
  const { stellen, werte } = raster(reihen);
  const mitTrend = trends.map((t, k) => t && { farbe: orte[k].farbe, strich: true,
    werte: raster([{ von: stellen[0], werte: [NaN] }, { von: reihen[k].von, werte: t.linie },
      { von: stellen[stellen.length - 1], werte: [NaN] }]).werte[1] }).filter(Boolean);
  const l = legende(orte, i => {
    const hier = i ?? stellen.length - 1 - Math.min(...werte.map(w => {
      let n = 0;
      while (n < w.length && Number.isNaN(w[w.length - 1 - n])) n++;
      return n;
    }));
    return { titel: zeittext(stellen[hier] ?? stellen[stellen.length - 1], je),
      werte: werte.map(w => werttext
      ? Number.isNaN(w[hier] ?? NaN) ? "–" : werttext(w[hier]) : mitEinheit(w[hier], einheit)) };
  });
  const x = je === "monat" ? stellen.map(m => R.tagVon(Math.floor(m / 12), m % 12 + 1, 1)) : stellen;
  const c = new Linien(titel, x, [...werte.map((w, k) => ({ werte: w, farbe: orte[k].farbe })), ...mitTrend,
    ...grenze === null ? [] : [{ werte: stellen.map(() => grenze), farbe: "--text-leise", strich: true }]],
  je === "jahr" ? "jahr" : "tag", l.zeige, null, werttext);
  return [l.element, c.flaeche];
}

function trendteil(titel, orte, reihen, einheit) {
  const trends = reihen.map(R.trend), mit = orte.filter((_, k) => trends[k]), t = trends.filter(Boolean);
  const aus = zeitchart(titel, orte, reihen, "jahr", einheit, trends);
  if (t.length) aus.push(tabelle(mit.map(o => o.name), [
    [`Änderung je Jahrzehnt (${einheit})`, ...t.map(f => mitVorzeichen(f.jeJahrzehnt, 2))],
    ["p-Wert", ...t.map(f => f.p < 0.001 ? "< 0,001" : zahl(f.p, 3))],
    ["Signifikant (p < 0,05)", ...t.map(f => f.p < 0.05 ? "ja" : "nein")],
    ["R²", ...t.map(f => zahl(f.r2, 2))], ["Jahre", ...t.map(f => String(f.jahre))]]));
  if (t.length < orte.length) aus.push(hinweis(`Für einen Trend sind mindestens ${R.TRENDJAHRE} vollständige `
    + "Jahre nötig. Aussagekräftig wird er ab etwa 30 Jahren."));
  return aus;
}

// --- Ansichten ------------------------------------------------------------------

function ueberblick({ orte, m }) {
  const z = orte.map(o => R.zusammenfassung(o.r, o.w)), namen = orte.map(o => o.name);
  const zeile = (name, feld, text = zahl) => [name, ...z.map(w => text(w[feld]))];
  const aus = [h2(`Tageswerte in ${m.einheit}`), tabelle(namen, [
    zeile("Mittelwert", "mittel"), zeile("Median", "median"), zeile("Standardabweichung", "streuung"),
    zeile("5-%-Quantil", "q5"), zeile("95-%-Quantil", "q95"),
    zeile("Höchster Wert", "max"), zeile("am", "maxTag", datum),
    zeile("Niedrigster Wert", "min"), zeile("am", "minTag", datum),
    zeile("Tage mit Wert", "tage", w => zahl(w, 0))])];
  if (orte.length > 1) {
    // Nur Tage, an denen alle Orte Werte haben
    const { werte } = raster(orte.map(o => ({ von: o.r.von, werte: o.w })));
    const gut = werte[0].map((_, i) => i).filter(i => werte.every(w => !Number.isNaN(w[i])));
    const g = werte.map(w => gut.map(i => w[i]));
    aus.push(h2("Direkter Vergleich"));
    if (!gut.length) aus.push(hinweis("Keine gemeinsamen Tage vorhanden."));
    else aus.push(tabelle(namen, [
      [`Mittelwert (${m.einheit})`, ...g.map(w => zahl(R.mittel(w)))],
      [`Differenz zu ${namen[0]}`, ...g.map((w, k) => k ? mitVorzeichen(R.mittel(w) - R.mittel(g[0])) : "–")],
      [`Korrelation mit ${namen[0]}`, ...g.map((w, k) => k ? zahl(R.korrelation(w, g[0]), 2) : "–")]]),
    fussnote(`Nur die ${zahl(gut.length, 0)} Tage, an denen alle gewählten Orte Werte haben. Die Korrelation `
      + "enthält auch den gemeinsamen Jahresgang."));
  }
  aus.push(h2("Lage"), tabelle(namen, [
    ["Breite", ...orte.map(o => koordinaten(o.ort).split(", ")[0])],
    ["Länge", ...orte.map(o => koordinaten(o.ort).split(", ")[1])],
    ["Höhe", ...orte.map(o => o.ort.elevation === null ? "–" : `${zahl(o.ort.elevation, 0)} m`)],
    ["Quelle", ...orte.map(o => o.ort.dwd ? "DWD, Messstation" : "Open-Meteo, Modell")]]));
  return aus;
}

function einordnung(k) {
  const { orte: [o], m } = k, jahre = [...new Set(o.r.jahr)], von = jahre[0], bis = jahre[jahre.length - 1];
  const jahr = jahre.includes(s.jahr) ? s.jahr : bis;
  let [a, b] = [Math.max(von, s.ref[0]), Math.min(bis, s.ref[1])];
  if (b - a + 1 < R.REFERENZJAHRE) [a, b] = [von, bis];
  const aus = [filter(wahl("Jahr", jahre.slice().reverse(), jahr, w => stelle(k, "jahr", Number(w))),
    wahl("Vergleich ab", jahre, a, w => stelle(k, "ref", [Number(w), Math.max(Number(w), b)])),
    wahl("Vergleich bis", jahre, b, w => stelle(k, "ref", [Math.min(a, Number(w)), Number(w)]))),
  h2(`${m.name} ${jahr}: War das normal?`)];
  const kurve = R.jahreskurve(o.r, o.w, m.art, jahr, [a, b]);
  if (!kurve) return [...aus, hinweis(`Als Vergleich sind mindestens ${R.REFERENZJAHRE} vollständige Jahre nötig, `
    + "üblich ist 1991–2020. Ältere Daten lassen sich in der Mac-App nachladen.")];
  const letzter = kurve.wert.reduce((x, w, i) => Number.isNaN(w) ? x : i, 0), start = R.tagVon(2001, 1, 1);
  const l = legende([{ name: String(jahr), farbe: "--f1" }, { name: `Mittel ${a}–${b}`, farbe: "--text-leise" },
    { name: "Üblicher Bereich (80 %)", farbe: "--gitter" }], i => {
    const t = i ?? letzter;
    return { titel: kurzdatum(start + t) + (m.art === "sum" ? " (seit Jahresbeginn)" : ""), werte: [
      mitEinheit(kurve.wert[t], m.einheit), mitEinheit(kurve.mittel[t], m.einheit),
      `${zahl(kurve.tief[t])} bis ${zahl(kurve.hoch[t])}`] };
  });
  const c = new Linien(`${m.name} ${jahr} im Vergleich`, spanne(0, 364),
    [{ werte: kurve.mittel, farbe: "--text-leise" }, { werte: kurve.wert, farbe: "--f1" }], "verlauf", l.zeige, kurve);
  const zeilen = R.einordnung(o.r, o.w, m.art, jahr, [a, b]).map((z, i) => [i ? MONATE[i - 1] : `Jahr ${jahr}`,
    zahl(z.wert), zahl(z.normal), mitVorzeichen(z.abweichung), rangtext(z.rang, z.n)]);
  return [...aus, l.element, c.flaeche,
    tabelle([`${artName(m)} (${m.einheit})`, `${a}–${b}`, "Abweichung", "Einordnung"], zeilen),
    fussnote("Rang unter allen vollständigen gleichen Zeiträumen im oben gewählten Zeitraum. Monate und Jahre "
      + "mit unter 95 % der Tage werden nicht bewertet.")];
}

function verlauf(k) {
  const { orte, m } = k;
  return [knopfreihe("Auflösung", JE, s.je, w => stelle(k, "je", w)),
    ...zeitchart(`${m.name} im Zeitverlauf`, orte, orte.map(o => jeZeitraum(o, s.je, m)), s.je, m.einheit),
    ...s.je === "tag" ? [] : [fussnote(`${artName(m)} je ${s.je === "jahr" ? "Jahr" : "Monat"}. Unvollständige `
      + "Zeiträume (unter 95 % der Tage) sind ausgelassen.")]];
}

function jahresgang({ orte, m }) {
  const werte = orte.map(o => R.klima(o.r, o.w, m.art));
  const l = legende(orte, i => ({ titel: i === null ? "Zum Ablesen berühren" : MONATE[i],
    werte: i === null ? [] : werte.map(w => mitEinheit(w[i], m.einheit)) }));
  const reihen = werte.map((w, k) => ({ werte: w, farbe: orte[k].farbe }));
  const c = m.art === "sum" ? new Monatsbalken("Mittlerer Jahresgang", reihen, l.zeige)
    : new Linien("Mittlerer Jahresgang", spanne(0, 11), reihen, "monate", l.zeige);
  return [h2(m.art === "sum" ? "Durchschnittliche Monatssumme" : "Durchschnitt je Monat"), l.element, c.flaeche,
    tabelle(orte.map(o => o.name), MONATE.map((n, i) => [n, ...werte.map(w => mitEinheit(w[i], m.einheit))]))];
}

function trend({ orte, alle, m }) {
  const aus = [h2(m.art === "sum" ? "Jahressumme" : "Jahresmittel"),
    ...trendteil(`${m.name}: Trend`, orte, orte.map(o => R.verdichte(o.r, o.w, "jahr", m.art)), m.einheit)];
  const streifen = alle.filter(o => o.r.werte.temp_mean).map(o => ({ name: o.name,
    ...R.verdichte(o.r, o.r.werte.temp_mean, "jahr", "mean") }))
    .filter(z => R.gueltige(z.werte).length >= R.TRENDJAHRE);
  aus.push(h2("Warming Stripes"));
  if (!streifen.length) return [...aus, hinweis(`Dafür sind mindestens ${R.TRENDJAHRE} vollständige Jahre `
    + "Mitteltemperatur nötig.")];
  const { stellen, werte } = raster(streifen), schnitt = werte.map(w => R.mittel(R.gueltige(w)));
  const { text, zeige } = ableser(i => {
    const z = Math.floor(i / stellen.length), j = i % stellen.length;
    return `${streifen[z].name} ${stellen[j]}: ${zahl(werte[z][j])} °C (${mitVorzeichen(werte[z][j] - schnitt[z])} °C)`;
  });
  const schritt = Math.max(1, Math.ceil(stellen.length / 5 / 5) * 5);
  return [...aus, text, new Streifen("Warming Stripes",
    werte.map((w, z) => ({ name: streifen[z].name, werte: w.map(x => x - schnitt[z]) })),
    stellen.map((j, i) => [i, String(j)]).filter(([, j]) => j % schritt === 0), "abweichung", zeige).flaeche,
  fussnote("Jahresmittel der Temperatur als Abweichung vom Durchschnitt aller gezeigten Jahre des Ortes: blau "
    + "kälter, rot wärmer. Unabhängig von der gewählten Messgröße.")];
}

function ableser(lies) {
  const text = el("p", { className: "ablesen" }, "Zum Ablesen berühren");
  return { text, zeige: i => { text.textContent = i === null ? "Zum Ablesen berühren" : lies(i); } };
}

function perioden(k) {
  const { orte: [o], m } = k, jahre = [...new Set(o.r.jahr)], von = jahre[0], bis = jahre[jahre.length - 1];
  if (von === bis) return [hinweis("Für diesen Vergleich werden Daten aus mindestens zwei Jahren benötigt.")];
  const mitte = Math.floor((von + bis) / 2), passt = p => p && p[0] >= von && p[1] <= bis;
  const a = passt(s.a) ? s.a : [von, mitte], b = passt(s.b) ? s.b : [mitte + 1, bis];
  const felder = (name, p, feld) => [
    wahl(`${name} von`, jahre, p[0], w => stelle(k, feld, [Number(w), Math.max(Number(w), p[1])])),
    wahl(`${name} bis`, jahre, p[1], w => stelle(k, feld, [Math.min(Number(w), p[0]), Number(w)]))];
  const mittel = ([x, y]) => {
    const t = R.ausschnitt(o.r, x, y);
    return t ? R.klima(t, t.werte[k.metrik], m.art) : new Array(12).fill(NaN);
  };
  const wa = mittel(a), wb = mittel(b), d = wb.map((w, i) => w - wa[i]);
  const { text, zeige } = ableser(i => `${MONATE[i]}: ${mitVorzeichen(d[i])} ${m.einheit}`);
  return [filter(...felder("A", a, "a"), ...felder("B", b, "b")),
    h2(`Änderung von ${a.join("–")} auf ${b.join("–")}`), text,
    new Monatsbalken("Abweichung je Monat", [{ werte: d }], zeige).flaeche,
    tabelle([`A ${a.join("–")}`, `B ${b.join("–")}`, "B − A"],
      MONATE.map((n, i) => [n, zahl(wa[i]), zahl(wb[i]), mitVorzeichen(d[i])])),
    fussnote(`${m.art === "sum" ? "Monatssumme" : "Monatsmittel"} in ${m.einheit}, nur vollständige Monate.`)];
}

function rekorde(k) {
  const { orte, alle, m } = k;
  const listen = orte.map(o => R.rangliste(jeZeitraum(o, s.rekordJe, m), s.hoechste));
  const aus = [knopfreihe("Zeitraum", JE, s.rekordJe, w => stelle(k, "rekordJe", w)),
    knopfreihe("Sortierung", [[true, "Höchste"], [false, "Niedrigste"]], s.hoechste, w => stelle(k, "hoechste", w))];
  const rang = i => `${i + 1}.`;
  if (orte.length === 1) aus.push(tabelle(["Wert", "Zeitraum"],
    listen[0].map((z, i) => [rang(i), mitEinheit(z.wert, m.einheit), zeittext(z.stelle, s.rekordJe)])));
  else aus.push(tabelle(orte.map(o => o.name), spanne(0, 9).map(i => [rang(i), ...listen.map(l => l[i]
    ? el("span", {}, mitEinheit(l[i].wert, m.einheit), el("small", {}, zeittext(l[i].stelle, s.rekordJe))) : "–")])));
  aus.push(fussnote("Bei gleichen Werten stehen die frühesten zuerst."
    + (s.rekordJe === "tag" ? "" : " Nur vollständige Zeiträume.")));
  const serien = alle.map(o => R.laengsteSerien(o.r, s.serie));
  aus.push(h2("Längste Serien"), wahl("Art der Serie", Object.keys(R.SERIEN), s.serie, w => stelle(k, "serie", w)),
    tabelle(alle.map(o => o.name),
      spanne(0, 4).map(i => [rang(i), ...serien.map(l => l[i] ? el("span", {}, `${l[i].tage} ${l[i].tage === 1 ? "Tag" : "Tage"}`,
        el("small", {}, `${datum(l[i].von)} – ${datum(l[i].bis)}`)) : "–")])),
    fussnote("Unabhängig von der Messgröße oben. Messlücken beenden eine Serie."));
  return aus;
}

function kenntage(k) {
  const { alle } = k, tage = alle.map(o => R.kenntage(o.r)), [spalte] = R.KENNTAGE[s.kenntag];
  const mit = alle.filter(o => o.r.werte[spalte] && R.hatWerte(o.r.werte[spalte]));
  return [h2("Kenntage im gewählten Zeitraum"),
    tabelle(alle.map(o => o.name), Object.keys(R.KENNTAGE).map((n, i) => [n, ...tage.map(t =>
      Number.isNaN(t[i].anteil) ? "–" : el("span", {}, zahl(t[i].anzahl, 0), el("small", {}, `${zahl(t[i].anteil)} %`)))])),
    fussnote("Darunter der Anteil an allen Tagen mit Messwert."),
    h2("Entwicklung über die Jahre"),
    wahl("Kenntag", Object.keys(R.KENNTAGE), s.kenntag, w => stelle(k, "kenntag", w)),
    ...mit.length ? [...trendteil(s.kenntag, mit, mit.map(o => R.kenntageJeJahr(o.r, s.kenntag)), "Tage"),
      fussnote("Tage je Kalenderjahr, nur vollständige Jahre.")]
      : [hinweis("Die dafür nötige Messgröße ist hier nicht verfügbar.")]];
}

/** Orte, die eine Messgroesse haben, und ein Hinweis auf die uebrigen */
function mitSpalte(alle, spalte) {
  const hat = o => o.r.werte[spalte] && R.hatWerte(o.r.werte[spalte]), ohne = alle.filter(o => !hat(o));
  return [alle.filter(hat), ohne.length
    ? [hinweis(`${METRIKEN[spalte].name} ist nicht verfügbar für: ${ohne.map(o => o.name).join(", ")}`)] : []];
}

const oft = f => !f.treffer ? "nie" : f.treffer === f.jahre ? "jedes Jahr"
  : f.jahre / f.treffer < 1.5 ? "in den meisten Jahren" : `etwa alle ${zahl(f.jahre / f.treffer, 0)} Jahre`;

function extreme(k) {
  const [spalte, ab, vorgabe, schritt] = R.EXTREME[s.extrem], einheit = METRIKEN[spalte].einheit;
  const grenze = s.grenzen[spalte] ?? vorgabe;
  const [a, b] = { temp_max: [15, 50], temp_min: [-40, 10], precipitation: [5, 200], gust_max: [40, 200] }[spalte];
  const [mit, ohne] = mitSpalte(k.alle, spalte);
  const aus = [h2("Wie oft früher, wie oft heute?"), filter(
    wahl("Ereignis", Object.keys(R.EXTREME), s.extrem, w => stelle(k, "extrem", w)),
    wahl("Grenzwert", spanne(a, b, schritt).map(g => [g, `${g} ${einheit}`]), grenze,
      w => stelle(k, "grenzen", { ...s.grenzen, [spalte]: Number(w) }))), ...ohne];
  const tage = mit.map(o => R.extremtage(o.r, spalte, grenze, ab));
  const voll = tage.map(t => t.werte.map((w, i) => Number.isNaN(w) ? null : t.von + i).filter(j => j !== null))
    .filter(j => j.length);
  const y0 = Math.min(...voll.map(j => j[0])), y1 = Math.max(...voll.map(j => j[j.length - 1]));
  if (!voll.length || y1 - y0 + 1 < 2 * R.REFERENZJAHRE) return [...aus, hinweis(`Dafür sind mindestens `
    + `${2 * R.REFERENZJAHRE} vollständige Jahre nötig.`)];
  // Voreinstellung: Anfang und Ende der Zeit, fuer die alle Orte Daten haben, je hoechstens 30 Jahre
  let s0 = Math.max(...voll.map(j => j[0])), s1 = Math.min(...voll.map(j => j[j.length - 1]));
  if (s1 - s0 + 1 < 2 * R.REFERENZJAHRE) [s0, s1] = [y0, y1];
  const n = Math.min(30, Math.floor((s1 - s0 + 1) / 2)), jahre = spanne(y0, y1);
  const gilt = (p, sonst) => p && p[0] >= y0 && p[1] <= y1 ? p : sonst;
  const zeiten = [["Früher", "frueher", gilt(s.frueher, [s0, s0 + n - 1])], ["Heute", "heute", gilt(s.heute, [s1 - n + 1, s1])]];
  aus.push(filter(...zeiten.flatMap(([name, feld, [von, bis]]) => [
    wahl(`${name} von`, jahre, von, w => stelle(k, feld, [Number(w), Math.max(Number(w), bis)])),
    wahl(`${name} bis`, jahre, bis, w => stelle(k, feld, [Math.min(von, Number(w)), Number(w)]))])));
  const [frueher, heute] = zeiten.map(z => tage.map(t => R.haeufigkeit(t, z[2])));
  aus.push(tabelle(mit.map(o => o.name), [
    ...zeiten.flatMap(([name, , [von, bis]], i) => {
      const f = i ? heute : frueher;
      return [[`${name} ${von}–${bis}`, ...f.map(x => x ? el("span", {}, oft(x), el("small", {},
        `in ${x.treffer} von ${x.jahre} Jahren`)) : "zu wenige Jahre")],
      ["Tage pro Jahr", ...f.map(x => x ? zahl(x.proJahr) : "–")]];
    }),
    ["Änderung (Tage pro Jahr)", ...frueher.map((f, i) => f && heute[i] ? mitVorzeichen(heute[i].proJahr - f.proJahr) : "–")]]),
  h2(`${ab ? "Höchster" : "Niedrigster"} Tageswert jedes Jahres`),
  ...zeitchart("Extremwert je Jahr", mit, mit.map(o => R.jahresextrem(o.r, spalte, ab)), "jahr", einheit, [], { grenze }),
  fussnote("Gestrichelt: Grenzwert. Nur vollständige Kalenderjahre. Seltene Ereignisse schwanken stark durch Zufall; "
    + "wenige Treffer belegen noch keinen Wandel. Open-Meteo glättet örtliche Extreme und nutzt ab 2017 ein feineres "
    + "Modell. Das kann Änderungen vortäuschen. Verlässlicher sind DWD-Stationen."));
  return aus;
}

function jahreszeiten(k) {
  const dauer = s.ereignis === "Frostfreie Zeit";
  const [mit, ohne] = mitSpalte(k.alle, s.ereignis === "Erster Sommertag" ? "temp_max" : "temp_min");
  const aus = [h2("Jahreszeiten im Wandel"), wahl("Was?", R.EREIGNISSE, s.ereignis, w => stelle(k, "ereignis", w)), ...ohne];
  if (!mit.length) return aus;
  const start = R.tagVon(2001, 1, 1), halbjahr = R.tagVon(2001, 7, 1) - start, sued = o => o.ort.latitude < 0;
  const reihen = mit.map(o => {
    const e = R.saisonereignis(o.r, s.ereignis, sued(o));
    return dauer || !sued(o) ? e : { ...e, werte: e.werte.map(w => w + halbjahr) };
  });
  const text = w => {
    if (dauer) return `${zahl(w, 0)} Tage`;
    const d = R.alsDatum(start + Math.round(w));
    return `${d.getUTCDate()}. ${MONATE[d.getUTCMonth()]}`;
  };
  const trends = reihen.map(R.trend);
  if (reihen.some(r => R.hatWerte(r.werte))) aus.push(...zeitchart(s.ereignis, mit, reihen, "jahr", "Tage", trends,
    dauer ? {} : { werttext: text }));
  const spalten = reihen.map((r, i) => {
    const liste = r.werte.map((wert, j) => ({ wert, jahr: r.von + j })).filter(z => !Number.isNaN(z.wert)), t = trends[i];
    const zelle = (wert, klein) => el("span", {}, text(wert), el("small", {}, klein));
    const teil = l => zelle(R.mittel(l.map(z => z.wert)), `${l[0].jahr}–${l[l.length - 1].jahr}`);
    const extrem = gut => {
      const z = liste.reduce((x, y) => gut(y.wert, x.wert) ? y : x);
      return zelle(z.wert, String(z.jahr));
    };
    const mitte = Math.floor(liste.length / 2);
    const schritt = t && zahl(Math.abs(t.jeJahrzehnt)), wort = t && (t.jeJahrzehnt > 0
      ? dauer ? "länger" : "später" : dauer ? "kürzer" : "früher");
    return [`${liste.length} von ${r.bekannt.filter(Boolean).length}`,
      ...liste.length ? [text(R.mittel(liste.map(z => z.wert))), extrem((x, y) => x < y), extrem((x, y) => x > y)] : ["–", "–", "–"],
      ...t ? [teil(liste.slice(0, mitte)), teil(liste.slice(mitte)),
        schritt === "0,0" ? "0,0 Tage" : `${schritt} Tage ${wort}`, t.p < 0.05 ? "ja" : "nein"] : ["–", "–", "–", "–"]];
  });
  aus.push(tabelle(mit.map(o => o.name), ["Jahre mit Ereignis", "Durchschnitt", dauer ? "Kürzeste" : "Frühestes Datum",
    dauer ? "Längste" : "Spätestes Datum", "Erste Hälfte", "Zweite Hälfte", "Trend je Jahrzehnt", "Signifikant (p < 0,05)"]
    .map((name, i) => [name, ...spalten.map(z => z[i])])),
  fussnote("Gestrichelt: linearer Trend. Frost: Tiefsttemperatur unter 0 °C. Sommertag: Höchsttemperatur ab 25 °C. "
    + "Jahre ohne das Ereignis oder mit zu wenigen Messwerten fehlen. Wo Frost oft ausbleibt, sagt der Trend deshalb "
    + "wenig aus. Open-Meteo nutzt ab 2017 ein feineres Modell, das kann Trends verfälschen."
    + (mit.some(sued) ? " Auf der Südhalbkugel läuft das Jahr hier von Juli bis Juni." : "")));
  return aus;
}

function dieserTag(k) {
  const { orte, alle, m } = k, letzter = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][s.monat - 1];
  const tag = Math.min(s.tag, letzter);
  const aus = [filter(wahl("Tag", spanne(1, letzter), tag, w => stelle(k, "tag", Number(w))),
    wahl("Monat", MONATE.map((n, i) => [i + 1, n]), s.monat, w => stelle(k, "monat", Number(w)))),
  h2(`${m.name} am ${tag}. ${MONATE[s.monat - 1]}`)];
  const mit = orte.map(o => ({ ...o, tage: R.anTag(o.r, o.w, s.monat, tag) })).filter(o => o.tage.length);
  if (!mit.length) return [...aus, hinweis("Für diesen Tag gibt es keine Werte.")];
  const reihen = mit.map(o => {
    const von = o.tage[0].jahr, werte = new Array(o.tage[o.tage.length - 1].jahr - von + 1).fill(NaN);
    for (const z of o.tage) werte[z.jahr - von] = z.wert;
    return { von, werte };
  });
  const extrem = (o, gut) => {
    const z = o.tage.reduce((a, b) => gut(b.wert, a.wert) ? b : a);
    return `${zahl(z.wert)} (${z.jahr})`;
  };
  aus.push(...zeitchart(`${m.name} an diesem Tag`, mit, reihen, "jahr", m.einheit),
    tabelle(mit.map(o => o.name), [
      [`Durchschnitt (${m.einheit})`, ...mit.map(o => zahl(R.mittel(o.tage.map(z => z.wert))))],
      ["Höchster Wert", ...mit.map(o => extrem(o, (a, b) => a > b))],
      ["Niedrigster Wert", ...mit.map(o => extrem(o, (a, b) => a < b))],
      ["Jahre mit Niederschlag ≥ 1 mm", ...mit.map(o => {
        const nass = R.anTag(o.r, o.r.werte.precipitation ?? [], s.monat, tag);
        return nass.length ? `${nass.filter(z => z.wert >= 1).length} von ${nass.length}` : "–";
      })], ["Jahre", ...mit.map(o => String(o.tage.length))]]));
  const o = alle.find(x => x.ort.id === s.tagOrt) ?? alle[0], w = o.r.werte;
  const spalten = ["temp_max", "temp_min", "sunshine", "precipitation", "gust_max"].filter(c => w[c] && R.hatWerte(w[c]));
  const jahre = [];
  o.r.tag.forEach((t, i) => { if (t === tag && o.r.monat[i] === s.monat) jahre.unshift(i); });
  aus.push(h2("Alle Jahre"));
  if (alle.length > 1) aus.push(wahl("Ort", alle.map(x => [x.ort.id, x.name]), o.ort.id, id => stelle(k, "tagOrt", Number(id))));
  aus.push(tabelle(spalten.map(c => `${{ temp_max: "Max.", temp_min: "Min.", sunshine: "Sonne",
    precipitation: "Regen/Schnee", gust_max: "Böen" }[c]} (${METRIKEN[c].einheit})`),
  jahre.map(i => [String(o.r.jahr[i]), ...spalten.map(c => zahl(w[c][i]))])));
  return aus;
}

function reisezeit(k) {
  const grade = spanne(-14, 44, 2);
  const aus = [filter(
    wahl("Höchsttemperatur ab", grade.map(g => [g, `${g} °C`]), s.temp[0], w => stelle(k, "temp", [Number(w), Math.max(Number(w), s.temp[1])])),
    wahl("bis", grade.map(g => [g, `${g} °C`]), s.temp[1], w => stelle(k, "temp", [Math.min(Number(w), s.temp[0]), Number(w)])),
    wahl("Niederschlag höchstens", [0, 0.5, 1, 2, 5, 10].map(n => [n, `${zahl(n, n % 1 ? 1 : 0)} mm am Tag`]), s.regen, w => stelle(k, "regen", Number(w))),
    wahl("Sonne mindestens", spanne(0, 14).map(n => [n, `${n} h am Tag`]), s.sonne, w => stelle(k, "sonne", Number(w))))];
  const alle = k.alle.map(o => ({ ...o, wochen: R.reisewochen(o.r, s.temp, s.regen, s.sonne) }));
  const gut = alle.filter(o => R.hatWerte(o.wochen.map(w => w.anteil))), ohne = alle.filter(o => !gut.includes(o));
  if (ohne.length) aus.push(hinweis("Temperatur, Niederschlag und Sonnenschein liegen nicht gemeinsam vor für: "
    + ohne.map(o => o.name).join(", ")));
  if (!gut.length) return aus;
  const start = R.tagVon(2001, 1, 1);
  const woche = i => `${kurzdatum(start + 7 * i)}–${kurzdatum(i === 51 ? start + 364 : start + 7 * i + 6)}`;
  const { text, zeige } = ableser(i => `${gut[Math.floor(i / 52)].name}, ${woche(i % 52)}: `
    + `${zahl(gut[Math.floor(i / 52)].wochen[i % 52].anteil, 0)} % passende Tage`);
  aus.push(h2("Wann passt das Wetter?"), text, new Streifen("Passende Tage je Woche",
    gut.map(o => ({ name: o.name, werte: o.wochen.map(w => w.anteil) })),
    MONATE.map((n, i) => [(i + 0.5) * 52 / 12 - 0.5, n]), "menge", zeige).flaeche);
  for (const o of gut) {
    const beste = o.wochen.map((w, i) => ({ ...w, i })).filter(w => w.anteil > 0)
      .sort((a, b) => b.anteil - a.anteil || a.i - b.i).slice(0, 5);
    aus.push(h2(`Beste Wochen: ${o.name}`), beste.length ? tabelle(["Passend", "Max.", "Regentage", "Sonne"],
      beste.map(w => [woche(w.i), `${zahl(w.anteil, 0)} %`, `${zahl(w.temperatur)} °C`, `${zahl(w.regentage, 0)} %`,
        `${zahl(w.sonne)} h`])) : hinweis("Kein Tag im gewählten Zeitraum erfüllt alle Wünsche."));
  }
  aus.push(fussnote("Anteil der Tage, an denen alle Wünsche zugleich erfüllt waren. Das ist ein Rückblick, keine "
    + "Vorhersage. Open-Meteo gibt eher zu viel Sonnenschein an; Orte aus verschiedenen Quellen sind hier nur "
    + "bedingt vergleichbar."));
  return aus;
}

function zusammenhaenge(k) {
  const { alle: [o] } = k;
  const da = Object.entries(METRIKEN).filter(([c]) => o.r.werte[c] && R.hatWerte(o.r.werte[c])).map(([c, m]) => [c, m.name]);
  const waehle = c => da.some(d => d[0] === c) ? c : da[0][0], x = waehle(s.x), y = waehle(s.y);
  const mx = METRIKEN[x], my = METRIKEN[y];
  const aus = [filter(wahl("Waagerecht", da, x, w => stelle(k, "x", w)), wahl("Senkrecht", da, y, w => stelle(k, "y", w)),
    wahl("Ein Punkt je", JE, s.punktJe, w => stelle(k, "punktJe", w)),
    ...s.punktJe === "jahr" ? [] : [wahl("Jahreszeit", Object.keys(R.JAHRESZEITEN), s.zeit, w => stelle(k, "zeit", w))])];
  if (x === y) return [...aus, hinweis("Bitte zwei verschiedene Messgrößen wählen.")];
  const [a, b] = [[x, mx], [y, my]].map(([c, m]) => jeZeitraum({ r: o.r, w: o.r.werte[c] }, s.punktJe, m));
  const monate = R.JAHRESZEITEN[s.zeit];
  const passt = i => s.punktJe === "jahr" || monate.includes(s.punktJe === "tag" ? o.r.monat[i] : (a.von + i) % 12 + 1);
  const z = R.zusammenhang(Array.from(a.werte, (w, i) => passt(i) ? w : NaN), b.werte);
  if (!z) return [...aus, hinweis("Zu wenige gemeinsame Werte für eine Auswertung.")];
  const { text, zeige } = ableser(i => {
    const p = z.punkte[i];
    return `${zeittext(a.von + p.i, s.punktJe)}: ${zahl(p.x)} ${mx.einheit}, ${zahl(p.y)} ${my.einheit}`;
  });
  const r = Math.abs(z.r), staerke = r < 0.1 ? "kaum ein" : r < 0.3 ? "ein schwacher" : r < 0.5 ? "ein mittlerer" : "ein starker";
  const richtung = r < 0.1 ? "" : z.r > 0 ? " gleichläufiger" : " gegenläufiger";
  return [...aus, text, new Punktwolke(`${mx.name} und ${my.name}`, z.punkte, z, zeige).flaeche,
    fussnote(`Waagerecht ${mx.name} (${mx.einheit}), senkrecht ${my.name} (${my.einheit})`),
    el("p", {}, "Es besteht ", el("b", {}, `${staerke}${richtung} linearer Zusammenhang`), "."),
    tabelle([""], [["Korrelation r", zahl(z.r, 2)], ["R²", zahl(z.r ** 2, 2)], ["Punkte", zahl(z.punkte.length, 0)],
      [`Je 1 ${mx.einheit} mehr ${mx.name}`, `${mitVorzeichen(z.steigung, 2)} ${my.einheit}`]]),
    fussnote("Über das ganze Jahr treibt oft nur die Jahreszeit beide Größen; eine einzelne Jahreszeit ist "
      + "aussagekräftiger. Ein Zusammenhang ist noch keine Ursache.")];
}

/** kennung: [Name, Ansicht, braucht die Messgroesse, nur fuer einen einzelnen Ort] */
export const ANSICHTEN = {
  ueberblick: ["Überblick", ueberblick, true], einordnung: ["Einordnung", einordnung, true, true],
  verlauf: ["Verlauf", verlauf, true], jahresgang: ["Jahresgang", jahresgang, true], trend: ["Trend", trend, true],
  perioden: ["Perioden", perioden, true, true], rekorde: ["Rekorde", rekorde, true],
  kenntage: ["Kenntage", kenntage, false],
  extreme: ["Extreme", extreme, false], jahreszeiten: ["Jahreszeiten", jahreszeiten, false], tag: ["Dieser Tag", dieserTag, true],
  reise: ["Reisezeit", reisezeit, false], zusammenhang: ["Zusammenhänge", zusammenhaenge, false, true],
};
