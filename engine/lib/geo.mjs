import { createRequire } from 'module';
import { feature, mesh } from 'topojson-client';
const require = createRequire(import.meta.url);
const cache = {};

export function loadPlate(res = '50m') {
  if (cache[res]) return cache[res];
  const topo = require(`world-atlas/countries-${res}.json`);
  const countries = feature(topo, topo.objects.countries).features;
  const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b);
  const land = feature(topo, topo.objects.land);
  const byName = new Map(countries.map((c) => [c.properties.name, c]));
  return (cache[res] = { countries, borders, land, byName });
}

// Common names -> the names used by the Natural Earth based dataset.
export const aliases = {
  'USA': 'United States of America', 'United States': 'United States of America', 'US': 'United States of America',
  'UK': 'United Kingdom', 'DR Congo': 'Dem. Rep. Congo', 'DRC': 'Dem. Rep. Congo',
  'Democratic Republic of the Congo': 'Dem. Rep. Congo', 'Ivory Coast': "Côte d'Ivoire",
  'Czech Republic': 'Czechia', 'South Sudan': 'S. Sudan', 'Central African Republic': 'Central African Rep.',
  'Bosnia and Herzegovina': 'Bosnia and Herz.', 'Dominican Republic': 'Dominican Rep.',
  'Eswatini': 'eSwatini', 'Swaziland': 'eSwatini', 'Equatorial Guinea': 'Eq. Guinea',
  'North Macedonia': 'Macedonia', 'Western Sahara': 'W. Sahara', 'Russia': 'Russia'
};

export function resolveCountry(plate, name) {
  const n = aliases[name] || name;
  return plate.byName.get(n) || null;
}
