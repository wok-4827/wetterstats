// Zeichenflaechen: Linien, Balken, Streifen, Punktwolke. Der Finger liest Werte ab.
import { alsDatum, tagVon } from "./rechnen.js";
import { MONATE, zahl } from "./zahlen.js";

const LINKS = 8, OBEN = 10, UNTEN = 24;

function schritt(spanne, anzahl) {
  const roh = spanne / anzahl, zehner = 10 ** Math.floor(Math.log10(roh));
  return [1, 2, 5, 10].find(f => f * zehner >= roh * 0.999) * zehner;
}

function marken(von, bis, anzahl = 5) {
  const s = schritt(bis - von, anzahl), stellen = Math.max(0, Math.ceil(-Math.log10(s) - 1e-9)), liste = [];
  for (let k = Math.ceil(von / s - 1e-9); k * s <= bis + s * 1e-9; k++) liste.push([k * s, zahl(k * s, stellen)]);
  return liste;
}

function jahresmarken(von, bis) {
  const s = Math.max(1, schritt(Math.max(bis - von, 1), 5)), liste = [];
  for (let j = Math.ceil(von / s) * s; j <= bis; j += s) liste.push([j, String(j)]);
  return liste;
}

/** Achse fuer Tage: Jahre, Monate oder einzelne Tage */
function tagesmarken(von, bis) {
  const jahre = (bis - von) / 365.25, a = alsDatum(von);
  if (jahre > 3) return jahresmarken(a.getUTCFullYear(), alsDatum(bis).getUTCFullYear())
    .map(([j, text]) => [tagVon(j, 1, 1), text]).filter(([t]) => t >= von);
  const liste = [];
  if (jahre > 0.2) {
    const s = [1, 2, 3, 6].find(n => jahre * 12 / n <= 6) ?? 12;
    for (let m = a.getUTCFullYear() * 12 + Math.ceil(a.getUTCMonth() / s) * s; ; m += s) {
      const tag = tagVon(Math.floor(m / 12), m % 12 + 1, 1);
      if (tag > bis) return liste;
      if (tag >= von) liste.push([tag, `${MONATE[m % 12]} ${String(Math.floor(m / 12)).slice(2)}`]);
    }
  }
  const s = Math.max(1, Math.ceil((bis - von) / 5));
  for (let t = von; t <= bis; t += s) liste.push([t, `${alsDatum(t).getUTCDate()}.${alsDatum(t).getUTCMonth() + 1}.`]);
  return liste;
}

const monatsachse = MONATE.map((m, i) => [i, m]);
/** Monatsnamen auf einer Achse mit 365 Tagen, jeweils in der Monatsmitte */
const jahresverlauf = MONATE.map((m, i) => [tagVon(2001, i + 1, 15) - tagVon(2001, 1, 1), m]);
const ACHSEN = { tag: tagesmarken, jahr: jahresmarken, monate: () => monatsachse, verlauf: () => jahresverlauf };

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  for (const f of document.querySelectorAll("canvas.chart")) f.chart.zeichne();
});

function mische(a, b, anteil) {
  const teile = f => [1, 3, 5].map(i => parseInt(f.slice(i, i + 2), 16));
  const x = teile(a), y = teile(b);
  return `rgb(${x.map((w, i) => Math.round(w + (y[i] - w) * anteil)).join(",")})`;
}

class Flaeche {
  /** ablesen(stelle oder null): der Finger zeigt darauf bzw. ist weg. */
  constructor(beschreibung, ablesen) {
    const f = this.flaeche = document.createElement("canvas");
    f.className = "chart";
    f.chart = this;
    f.setAttribute("role", "img");
    f.setAttribute("aria-label", beschreibung);
    this.ablesen = ablesen;
    this.stelle = null;
    new ResizeObserver(() => this.zeichne()).observe(f);
    const lies = e => {
      const ort = f.getBoundingClientRect();
      if (this.breite > 0) this.zeige(this.finde(e.clientX - ort.left, e.clientY - ort.top));
    };
    f.addEventListener("pointerdown", lies);
    f.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || e.buttons) lies(e); });
    for (const ende of ["pointerup", "pointercancel", "pointerleave"]) f.addEventListener(ende, () => this.zeige(null));
  }

  zeige(stelle) {
    if (stelle === this.stelle) return;
    this.stelle = stelle;
    this.ablesen(stelle);
    this.zeichne();
  }

  zeichne() {
    const f = this.flaeche, b = f.clientWidth, h = f.clientHeight;
    if (!b || !h) return;
    const dichte = window.devicePixelRatio || 1;
    f.width = Math.round(b * dichte);
    f.height = Math.round(h * dichte);
    const z = this.z = f.getContext("2d"), stil = getComputedStyle(f);
    this.farbe = name => stil.getPropertyValue(name).trim();
    z.scale(dichte, dichte);
    z.font = `12px ${stil.fontFamily}`;
    z.textBaseline = "middle";
    z.lineJoin = "round";
    Object.assign(this, { b, h });
    this.male(z);
  }

  /** Werteachse rechts samt Gitter; setzt breite, hoehe und y() */
  werteachse(unten, oben, mitNull = false) {
    const z = this.z;
    if (mitNull) { unten = Math.min(unten, 0); oben = Math.max(oben, 0); }
    const luft = (oben - unten) * 0.05 || Math.abs(oben) * 0.05 || 1;
    if (!mitNull || unten < 0) unten -= luft;
    if (!mitNull || oben > 0 || unten === 0) oben += luft;
    const liste = marken(unten, oben).map(([w, text]) => [w, this.werttext ? this.werttext(w) : text]);
    this.breite = this.b - LINKS - 12 - Math.max(...liste.map(m => z.measureText(m[1]).width), 20);
    this.hoehe = this.h - OBEN - UNTEN;
    this.y = w => OBEN + (oben - w) / (oben - unten) * this.hoehe;
    z.lineWidth = 1;
    z.strokeStyle = this.farbe("--gitter");
    z.fillStyle = this.farbe("--text-leise");
    z.textAlign = "left";
    for (const [w, text] of liste) {
      const hier = Math.round(this.y(w)) + 0.5;
      z.beginPath(); z.moveTo(LINKS, hier); z.lineTo(LINKS + this.breite, hier); z.stroke();
      z.fillText(text, LINKS + this.breite + 8, hier);
    }
  }

  /** Beschriftungen unten; laesst welche weg, wenn sie nicht nebeneinander passen */
  unterachse(liste, x) {
    const z = this.z, platz = liste.reduce((s, m) => s + z.measureText(m[1]).width + 6, 0);
    const jede = Math.max(1, Math.ceil(platz / this.breite));
    z.fillStyle = this.farbe("--text-leise");
    z.textAlign = "center";
    liste.forEach(([w, text], i) => {
      if (i % jede) return;
      const halb = z.measureText(text).width / 2;
      z.fillText(text, Math.min(Math.max(x(w), LINKS + halb), LINKS + this.breite - halb), this.h - UNTEN / 2 + 2);
    });
  }

  senkrecht(x) {
    const z = this.z;
    z.strokeStyle = this.farbe("--text-leise");
    z.lineWidth = 1;
    z.beginPath(); z.moveTo(x, OBEN); z.lineTo(x, OBEN + this.hoehe); z.stroke();
  }

  punkt(x, y, farbe, radius = 4) {
    const z = this.z;
    z.beginPath(); z.arc(x, y, radius, 0, 2 * Math.PI);
    z.fillStyle = farbe; z.fill();
    z.strokeStyle = this.farbe("--grund"); z.lineWidth = 1.5; z.stroke();
  }

  leer() {
    const z = this.z;
    this.breite = 0;
    z.fillStyle = this.farbe("--text-leise");
    z.textAlign = "center";
    z.fillText("Keine Werte", this.b / 2, this.h / 2);
  }
}

/** x: aufsteigende Zahlen; reihen: [{werte, farbe, strich}] dazu; farbe ist eine CSS-Variable.
    achse: tag, jahr, monate, verlauf; bereich: {tief, hoch} grau gefuellt;
    werttext: Beschriftung der Werteachse, sonst Zahlen */
export class Linien extends Flaeche {
  constructor(beschreibung, x, reihen, achse, ablesen, bereich = null, werttext = null) {
    super(beschreibung, ablesen);
    Object.assign(this, { x, reihen, achse, bereich, werttext });
    this.von = x[0]; this.bis = Math.max(x[x.length - 1], x[0] + 1);
  }

  finde(px) {
    const ziel = this.von + Math.min(1, Math.max(0, (px - LINKS) / this.breite)) * (this.bis - this.von);
    let a = 0, b = this.x.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.x[m] <= ziel) a = m; else b = m; }
    return ziel - this.x[a] <= this.x[b] - ziel ? a : b;
  }

  male(z) {
    let unten = Infinity, oben = -Infinity;
    for (const werte of [...this.reihen.map(r => r.werte), ...this.bereich ? [this.bereich.tief, this.bereich.hoch] : []])
      for (const w of werte) { if (w < unten) unten = w; if (w > oben) oben = w; }
    if (unten > oben) return this.leer();
    this.werteachse(unten, oben);
    const x = w => LINKS + (w - this.von) / (this.bis - this.von) * this.breite;
    this.unterachse(ACHSEN[this.achse](this.von, this.bis), x);
    if (this.bereich) {
      const { tief, hoch } = this.bereich;
      z.beginPath();
      hoch.forEach((w, i) => z.lineTo(x(this.x[i]), this.y(w)));
      for (let i = tief.length - 1; i >= 0; i--) z.lineTo(x(this.x[i]), this.y(tief[i]));
      z.fillStyle = "rgba(128,128,128,0.25)";
      z.fill();
    }
    for (const r of this.reihen) {
      z.strokeStyle = this.farbe(r.farbe);
      z.lineWidth = 2;
      z.setLineDash(r.strich ? [6, 5] : []);
      this.linie(z, r.werte, x);
      z.setLineDash([]);
      if (!r.strich && this.x.length <= 80) r.werte.forEach((w, i) => {
        if (!Number.isNaN(w)) this.punkt(x(this.x[i]), this.y(w), this.farbe(r.farbe), 3.5);
      });
    }
    if (this.stelle !== null) {
      const hier = x(this.x[this.stelle]);
      this.senkrecht(hier);
      for (const r of this.reihen)
        if (!r.strich && !Number.isNaN(r.werte[this.stelle]))
          this.punkt(hier, this.y(r.werte[this.stelle]), this.farbe(r.farbe), 5);
    }
  }

  /** Bei mehr Werten als Bildpunkten je Spalte Hoch und Tief, damit keine Spitze fehlt. */
  linie(z, werte, x) {
    const n = werte.length;
    let offen = false;
    const hin = i => {
      const px = x(this.x[i]), py = this.y(werte[i]);
      if (offen) z.lineTo(px, py); else z.moveTo(px, py);
      offen = true;
    };
    z.beginPath();
    for (let i = 0; i < n;) {
      let j = i + 1, tief = i, hoch = i;
      if (n > this.breite * 2) {
        const spalte = Math.floor(x(this.x[i]));
        for (; j < n && Math.floor(x(this.x[j])) === spalte; j++) {
          if (Number.isNaN(werte[tief]) || werte[j] < werte[tief]) tief = j;
          if (Number.isNaN(werte[hoch]) || werte[j] > werte[hoch]) hoch = j;
        }
      }
      if (Number.isNaN(werte[tief])) offen = false;
      else { hin(Math.min(tief, hoch)); if (tief !== hoch) hin(Math.max(tief, hoch)); }
      i = j;
    }
    z.stroke();
  }
}

/** Zwoelf Monate; reihen: [{werte, farbe}]; ohne farbe rot ueber und blau unter null */
export class Monatsbalken extends Flaeche {
  constructor(beschreibung, reihen, ablesen) {
    super(beschreibung, ablesen);
    this.reihen = reihen;
  }

  finde(px) { return Math.min(11, Math.max(0, Math.floor((px - LINKS) / this.breite * 12))); }

  male(z) {
    const alle = this.reihen.flatMap(r => r.werte).filter(w => !Number.isNaN(w));
    if (!alle.length) return this.leer();
    this.werteachse(Math.min(...alle), Math.max(...alle), true);
    const feld = this.breite / 12, dick = Math.min(24, feld * 0.8 / this.reihen.length), n = this.reihen.length;
    this.unterachse(monatsachse, i => LINKS + (i + 0.5) * feld);
    this.reihen.forEach((r, k) => r.werte.forEach((w, i) => {
      if (Number.isNaN(w)) return;
      const links = LINKS + (i + 0.5) * feld + (k - n / 2) * dick, a = this.y(Math.max(w, 0)), b = this.y(Math.min(w, 0));
      z.globalAlpha = this.stelle === null || this.stelle === i ? 1 : 0.45;
      z.fillStyle = this.farbe(r.farbe ?? (w > 0 ? "--rot" : "--blau"));
      z.fillRect(links + 0.5, a, Math.max(dick - 1, 1), b - a);
    }));
    z.globalAlpha = 1;
    z.strokeStyle = this.farbe("--text-leise");
    z.beginPath(); z.moveTo(LINKS, this.y(0)); z.lineTo(LINKS + this.breite, this.y(0)); z.stroke();
  }
}

/** Je Zeile ein Farbstreifen. zeilen: [{name, werte}]; von: Zahl des ersten Feldes;
    farben: "abweichung" (blau, neutral, rot um null) oder "menge" (hell nach kraeftig ab null) */
export class Streifen extends Flaeche {
  constructor(beschreibung, zeilen, achse, farben, ablesen) {
    super(beschreibung, ablesen);
    Object.assign(this, { zeilen, achse, farben });
    this.flaeche.style.height = `${zeilen.length * 72 + UNTEN + 4}px`;
  }

  finde(px, py) {
    const n = this.zeilen[0].werte.length;
    this.zeile = Math.min(this.zeilen.length - 1, Math.max(0, Math.floor(py / 72)));
    const spalte = Math.min(n - 1, Math.max(0, Math.floor((px - LINKS) / this.breite * n)));
    return this.zeile * n + spalte;
  }

  male(z) {
    this.breite = this.b - 2 * LINKS;
    const n = this.zeilen[0].werte.length, feld = this.breite / n;
    const spitze = Math.max(...this.zeilen.flatMap(r => r.werte.map(Math.abs)).filter(w => !Number.isNaN(w)), 1e-9);
    const farbe = w => this.farben === "menge" ? mische(this.farbe("--menge0"), this.farbe("--menge1"), w / spitze)
      : mische(this.farbe("--neutral"), this.farbe(w > 0 ? "--rot" : "--blau"), Math.abs(w) / spitze);
    this.zeilen.forEach((r, k) => {
      z.fillStyle = this.farbe("--text");
      z.textAlign = "left";
      z.fillText(r.name, LINKS, k * 72 + 11);
      r.werte.forEach((w, i) => {
        if (Number.isNaN(w)) return;
        const a = Math.round(LINKS + i * feld), b = Math.round(LINKS + (i + 1) * feld);
        z.fillStyle = farbe(w);
        z.fillRect(a, k * 72 + 22, Math.max(1, b - a), 44);
      });
    });
    if (this.stelle !== null) {
      z.strokeStyle = this.farbe("--text");
      z.lineWidth = 2;
      z.strokeRect(LINKS + (this.stelle % n) * feld, Math.floor(this.stelle / n) * 72 + 21, Math.max(feld, 3), 46);
    }
    this.unterachse(this.achse.map(([i, text]) => [i, text]), i => LINKS + (i + 0.5) * feld);
  }
}

/** punkte: [{x, y}]; gerade: {steigung, abschnitt} */
export class Punktwolke extends Flaeche {
  constructor(beschreibung, punkte, gerade, ablesen) {
    super(beschreibung, ablesen);
    Object.assign(this, { punkte, gerade });
    this.von = Infinity; this.bis = -Infinity; this.unten = Infinity; this.oben = -Infinity;
    for (const p of punkte) {
      this.von = Math.min(this.von, p.x); this.bis = Math.max(this.bis, p.x);
      this.unten = Math.min(this.unten, p.y); this.oben = Math.max(this.oben, p.y);
    }
  }

  px(x) { return LINKS + 4 + (x - this.von) / (this.bis - this.von) * (this.breite - 8); }

  finde(px, py) {
    let beste = 0, weite = Infinity;
    this.punkte.forEach((p, i) => {
      const d = (this.px(p.x) - px) ** 2 + (this.y(p.y) - py) ** 2;
      if (d < weite) { weite = d; beste = i; }
    });
    return beste;
  }

  male(z) {
    this.werteachse(this.unten, this.oben);
    this.unterachse(marken(this.von, this.bis), x => this.px(x));
    const viele = this.punkte.length > 1000, r = viele ? 1.5 : 3;
    z.fillStyle = this.farbe("--f1");
    z.globalAlpha = viele ? 0.25 : 0.8;
    for (const p of this.punkte) z.fillRect(this.px(p.x) - r, this.y(p.y) - r, 2 * r, 2 * r);
    z.globalAlpha = 1;
    z.save();
    z.beginPath(); z.rect(LINKS, OBEN, this.breite, this.hoehe); z.clip();
    z.strokeStyle = this.farbe("--text");
    z.lineWidth = 2;
    z.beginPath();
    for (const x of [this.von, this.bis]) z.lineTo(this.px(x), this.y(this.gerade.abschnitt + this.gerade.steigung * x));
    z.stroke();
    z.restore();
    if (this.stelle !== null) {
      const p = this.punkte[this.stelle];
      this.punkt(this.px(p.x), this.y(p.y), this.farbe("--rot"), 6);
    }
  }
}
