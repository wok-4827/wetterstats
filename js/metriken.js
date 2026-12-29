// Messgroessen wie in weather/metrics.py: Spalte -> Name, Einheit, Verdichtung auf Monat und Jahr.
export const METRIKEN = {
  temp_max: { name: "Höchsttemperatur", einheit: "°C", art: "mean" },
  temp_min: { name: "Tiefsttemperatur", einheit: "°C", art: "mean" },
  temp_mean: { name: "Mitteltemperatur", einheit: "°C", art: "mean" },
  sunshine: { name: "Sonnenschein", einheit: "h", art: "sum" },
  precipitation: { name: "Niederschlag", einheit: "mm", art: "sum" },
  rain: { name: "Regen", einheit: "mm", art: "sum" },
  snowfall: { name: "Schneefall", einheit: "cm", art: "sum" },
  snow_depth: { name: "Schneehöhe", einheit: "cm", art: "mean" },
  precip_hours: { name: "Niederschlagsdauer", einheit: "h", art: "sum" },
  wind_mean: { name: "Windgeschwindigkeit (Mittel)", einheit: "km/h", art: "mean" },
  wind_max: { name: "Windgeschwindigkeit (max.)", einheit: "km/h", art: "mean" },
  gust_max: { name: "Windböen (max.)", einheit: "km/h", art: "mean" },
  radiation: { name: "Globalstrahlung", einheit: "MJ/m²", art: "sum" },
};
