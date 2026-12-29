// Bausteine der Oberflaeche.
/** Element anlegen. Inhalte aus der Datenbank kommen nur als Text hinein, nie als HTML. */
export function el(art, eigenschaften = {}, ...kinder) {
  const e = document.createElement(art);
  for (const [name, wert] of Object.entries(eigenschaften))
    if (name.includes("-")) e.setAttribute(name, wert); else e[name] = wert;
  e.append(...kinder);
  return e;
}

export function kopf(titel, zurueck = null) {
  document.getElementById("titel").textContent = titel;
  const knopf = document.getElementById("zurueck");
  knopf.hidden = !zurueck;
  if (!zurueck) return;
  knopf.textContent = `‹ ${zurueck[0]}`;
  knopf.onclick = () => { location.hash = zurueck[1]; };
}

export const hinweis = (text, klein = false) => el("p", { className: klein ? "hinweis klein" : "hinweis" }, text);
export const fussnote = text => hinweis(text, true);

/** Auswahl mit Beschriftung darueber; eintraege: [[wert, text]] oder [text] */
export function wahl(name, eintraege, gewaehlt, beiWahl) {
  const feld = el("select", { "aria-label": name });
  for (const e of eintraege) {
    const [wert, text] = Array.isArray(e) ? e : [e, e];
    feld.append(el("option", { value: wert }, String(text)));
  }
  feld.value = gewaehlt;
  feld.onchange = () => beiWahl(feld.value);
  return el("label", { className: "feld" }, el("span", {}, name), feld);
}

/** Nebeneinanderliegende Knoepfe, einer ist gedrueckt */
export function knopfreihe(name, eintraege, gewaehlt, beiWahl, klasse = "reiter") {
  return el("div", { className: klasse, role: "group", "aria-label": name }, ...eintraege.map(([wert, text]) => {
    const knopf = el("button", { type: "button", "aria-pressed": String(wert === gewaehlt) }, text);
    knopf.onclick = () => beiWahl(wert);
    return knopf;
  }));
}

/** Tabelle; ab zwei Wertspalten seitlich verschiebbar. koepfe: [text] ohne die erste Spalte;
    zeilen: [[name, wert, ...]] */
export function tabelle(koepfe, zeilen) {
  const rumpf = el("tbody", {}, ...zeilen.map(([name, ...werte]) =>
    el("tr", {}, el("th", { scope: "row" }, name), ...werte.map(w => el("td", {}, w)))));
  if (koepfe.length < 2) return el("table", {}, rumpf);
  return el("div", { className: "breit", tabIndex: 0, role: "region", "aria-label": "Tabelle" }, el("table", {},
    el("thead", {}, el("tr", {}, el("td"), ...koepfe.map(k => el("th", { scope: "col" }, k)))), rumpf));
}

export function farbfeld(farbe) {
  const feld = el("i", { className: "farbe", "aria-hidden": "true" });
  feld.style.background = `var(${farbe})`;
  return feld;
}

/** Legende, die den abgelesenen Wert zeigt. linien: [{name, farbe}]; text(stelle oder null) gibt
    {titel, werte: [text je Linie]} */
export function legende(linien, text) {
  const oben = el("small"), werte = linien.map(() => el("b"));
  const zeige = stelle => {
    const t = text(stelle);
    oben.textContent = t.titel;
    werte.forEach((w, k) => { w.textContent = t.werte[k] ?? ""; });
  };
  zeige(null);
  return { zeige, element: el("div", { className: "legende" }, oben, ...linien.map((l, k) =>
    el("div", {}, farbfeld(l.farbe), el("span", {}, l.name), werte[k]))) };
}
