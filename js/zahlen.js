// Deutsche Zahlen und Daten.
import { alsDatum } from "./rechnen.js";

export const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const formate = new Map();

export function zahl(wert, stellen = 1) {
  if (!Number.isFinite(wert)) return "–";
  if (!formate.has(stellen)) formate.set(stellen, new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: stellen, maximumFractionDigits: stellen, useGrouping: true }));
  const text = formate.get(stellen).format(wert);
  return /[1-9]/.test(text) ? text : text.replace("-", "");       // kein "-0,0"
}

/** Wert mit Einheit; Tage sind ganze Zahlen */
export const mitEinheit = (wert, einheit) =>
  Number.isFinite(wert) ? `${zahl(wert, einheit === "Tage" ? 0 : 1)} ${einheit}` : "–";

export function mitVorzeichen(wert, stellen = 1) {
  const text = zahl(wert, stellen);
  return wert > 0 && /[1-9]/.test(text) ? "+" + text : text;
}

const zwei = n => String(n).padStart(2, "0");
export function datum(tag) {
  const d = alsDatum(tag);
  return `${zwei(d.getUTCDate())}.${zwei(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}
export const kurzdatum = tag => datum(tag).slice(0, 6);

/** Beschriftung einer Stelle: je "tag", "monat" (Jahr * 12 + Monat - 1) oder "jahr" */
export const zeittext = (stelle, je) => je === "tag" ? datum(stelle)
  : je === "monat" ? `${MONATE[stelle % 12]} ${Math.floor(stelle / 12)}` : String(stelle);

export const koordinaten = o => `${zahl(Math.abs(o.latitude), 4)}° ${o.latitude >= 0 ? "N" : "S"}, `
  + `${zahl(Math.abs(o.longitude), 4)}° ${o.longitude >= 0 ? "O" : "W"}`;

export function rangtext(rang, n) {
  if (Number.isNaN(rang)) return "–";
  if (rang === 1) return `höchster von ${n}`;
  if (rang === n) return `niedrigster von ${n}`;
  const tief = n - rang + 1;
  return rang <= tief ? `${rang}.-höchster von ${n}` : `${tief}.-niedrigster von ${n}`;
}
