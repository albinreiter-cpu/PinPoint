// Erzeugt die gebündelten Spieldaten aus Natural Earth (Public Domain).
// Aufruf: npm run data  → schreibt src/data/world.json und src/data/capitals.json
import { writeFile } from 'node:fs/promises';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { quantize } from 'topojson-client';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';

async function load(name) {
  const res = await fetch(`${NE}/${name}.geojson`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

// Bei Ländern mit mehreren Einträgen gilt diese Hauptstadt (englischer NE-Name).
const PRIMARY_CAPITAL = {
  BEN: 'Porto-Novo', BOL: 'Sucre', CHL: 'Santiago', CIV: 'Yamoussoukro', JPN: 'Tokyo',
  MYS: 'Kuala Lumpur', MAR: 'Rabat', MMR: 'Naypyidaw', NLD: 'Amsterdam', NGA: 'Abuja',
  PHL: 'Manila', ZAF: 'Pretoria', LKA: 'Sri Jayawardenepura Kotte', TZA: 'Dodoma',
  ISR: 'Jerusalem', SWZ: 'Mbabane',
};
// Keine international anerkannten Staaten bzw. ohne eigene Hauptstadt im Datensatz.
const SKIP_CAPITAL = new Set(['SAH', 'SOL']);
// Korrekturen veralteter oder unüblicher deutscher Namen.
const CITY_NAME_FIX = {
  KAZ: 'Astana', TKM: 'Aschgabat', KIR: 'South Tarawa', USA: 'Washington, D.C.',
  KWT: 'Kuwait-Stadt', SOM: 'Mogadischu', TON: 'Nukuʻalofa',
};
const COUNTRY_NAME_FIX = { TWN: 'Taiwan', CHN: 'China', CYP: 'Zypern' };
// Kontinent-Korrekturen (NE ordnet Inselstaaten teils „Seven seas“ zu).
const CONTINENT_FIX = { MDV: 'Asia', MUS: 'Africa', SYC: 'Africa', CYP: 'Europe' };
// Abweichende Länder-Codes zwischen Städte- und Länderdatensatz.
const COUNTRY_ALIAS = { SSD: 'SDS' };

const continentOf = (c) => (c === 'Seven seas (open ocean)' ? 'Oceania' : c);

const countriesGeo = await load('ne_50m_admin_0_countries');
const countryInfo = new Map();
for (const f of countriesGeo.features) {
  const p = f.properties;
  const id = p.ADM0_A3;
  const info = {
    id,
    name: COUNTRY_NAME_FIX[id] ?? p.NAME_DE ?? p.NAME,
    continent: CONTINENT_FIX[id] ?? continentOf(p.CONTINENT),
  };
  countryInfo.set(id, {
    ...info,
    pop: p.POP_EST,
    lat: Math.round(p.LABEL_Y * 1e4) / 1e4,
    lon: Math.round(p.LABEL_X * 1e4) / 1e4,
  });
  f.properties = info;
}
const countries = countriesGeo.features;

// Vereinfachen: Anteil der behaltenen Punkte (kleiner = gröbere Grenzen, kleinere Datei).
const KEEP = 0.3;
let topo = presimplify(topology({ countries: { type: 'FeatureCollection', features: countries } }));
topo = simplify(topo, quantile(topo, KEEP));
topo = { ...topo, arcs: topo.arcs.map((arc) => arc.map(([x, y]) => [x, y])) };
topo = quantize(topo, 1e5);
await writeFile('src/data/world.json', JSON.stringify(topo));

const places = await load('ne_10m_populated_places');
const capitals = [];
const seen = new Set();
const candidates = places.features
  .map((f) => f.properties)
  .filter((p) => p.FEATURECLA === 'Admin-0 capital' || p.FEATURECLA === 'Admin-0 capital alt');
for (const p of candidates) {
  const cid = p.ADM0_A3;
  if (SKIP_CAPITAL.has(cid) || seen.has(cid)) continue;
  const primary = PRIMARY_CAPITAL[cid];
  if (primary && p.NAME !== primary) continue;
  const country = countryInfo.get(COUNTRY_ALIAS[cid] ?? cid);
  if (!country) {
    console.warn('Kein Land für', cid, p.NAME);
    continue;
  }
  seen.add(cid);
  capitals.push({
    id: `cap-${cid}`,
    name: CITY_NAME_FIX[cid] ?? p.NAME_DE ?? p.NAME,
    country: country.name,
    countryId: country.id,
    continent: country.continent,
    pop: country.pop,
    lat: Math.round(p.LATITUDE * 1e4) / 1e4,
    lon: Math.round(p.LONGITUDE * 1e4) / 1e4,
  });
}
capitals.sort((a, b) => a.country.localeCompare(b.country, 'de'));
await writeFile('src/data/capitals.json', JSON.stringify(capitals, null, 1) + '\n');
// Länder = alle Staaten mit Hauptstadt im Datensatz (international anerkannte Staaten + wenige Sonderfälle).
const countryList = capitals
  .map((c) => countryInfo.get(c.countryId))
  .map(({ id, name, continent, pop, lat, lon }) => ({ id, name, continent, pop, lat, lon }));
await writeFile('src/data/countries.json', JSON.stringify(countryList, null, 1) + '\n');

// USA: Bundesstaaten (Geometrie) und deren Hauptstädte.
// Reihenfolge nach Einwohnerzahl (US Census 2020) – bestimmt, was „bekannt“ (leicht) ist.
const US_BY_POPULATION = [
  'CA', 'TX', 'FL', 'NY', 'PA', 'IL', 'OH', 'GA', 'NC', 'MI', 'NJ', 'VA', 'WA', 'AZ', 'MA', 'TN', 'IN',
  'MD', 'MO', 'WI', 'CO', 'MN', 'SC', 'AL', 'LA', 'KY', 'OR', 'OK', 'CT', 'UT', 'IA', 'NV', 'AR', 'MS',
  'KS', 'NM', 'NE', 'ID', 'WV', 'HI', 'NH', 'ME', 'RI', 'MT', 'DE', 'SD', 'ND', 'AK', 'VT', 'WY',
];
const admin1 = await load('ne_50m_admin_1_states_provinces');
const stateFeatures = admin1.features
  .filter((f) => f.properties.adm0_a3 === 'USA')
  .map((f) => {
    const p = f.properties;
    return {
      ...f,
      properties: { id: p.postal, name: p.name_de ?? p.name, en: p.name, lat: p.latitude, lon: p.longitude },
    };
  });
const stateByEn = new Map(stateFeatures.map((f) => [f.properties.en, f.properties]));
const states = stateFeatures
  .filter((f) => f.properties.id !== 'DC')
  .map(({ properties: { id, name, lat, lon } }) => ({
    id,
    name,
    rank: US_BY_POPULATION.indexOf(id) + 1,
    lat: Math.round(lat * 1e4) / 1e4,
    lon: Math.round(lon * 1e4) / 1e4,
  }));
let usTopo = presimplify(
  topology({
    states: {
      type: 'FeatureCollection',
      features: stateFeatures.map((f) => ({ ...f, properties: { id: f.properties.id, name: f.properties.name } })),
    },
  }),
);
usTopo = simplify(usTopo, quantile(usTopo, 0.5));
usTopo = { ...usTopo, arcs: usTopo.arcs.map((arc) => arc.map(([x, y]) => [x, y])) };
usTopo = quantize(usTopo, 1e5);
await writeFile('src/data/usa.json', JSON.stringify(usTopo));

const usCapitals = [];
for (const f of places.features) {
  const p = f.properties;
  if (p.ADM0_A3 !== 'USA' || p.FEATURECLA !== 'Admin-1 capital') continue;
  const st = stateByEn.get(p.ADM1NAME);
  if (!st || st.id === 'DC') continue;
  usCapitals.push({
    id: `uscap-${st.id}`,
    name: p.NAME.replace(/\s+/g, ' '),
    state: st.name,
    stateId: st.id,
    lat: Math.round(p.LATITUDE * 1e4) / 1e4,
    lon: Math.round(p.LONGITUDE * 1e4) / 1e4,
  });
}
await writeFile('src/data/states.json', JSON.stringify(states, null, 1) + '\n');
await writeFile('src/data/us-capitals.json', JSON.stringify(usCapitals, null, 1) + '\n');
if (states.some((s) => s.rank === 0) || usCapitals.length !== 50) throw new Error('USA-Daten unvollständig');

console.log(`world.json: ${countries.length} Länder, capitals.json: ${capitals.length} Hauptstädte`);
