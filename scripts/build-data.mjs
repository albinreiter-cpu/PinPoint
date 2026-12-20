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
  countryInfo.set(id, info);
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
    lat: Math.round(p.LATITUDE * 1e4) / 1e4,
    lon: Math.round(p.LONGITUDE * 1e4) / 1e4,
  });
}
capitals.sort((a, b) => a.country.localeCompare(b.country, 'de'));
await writeFile('src/data/capitals.json', JSON.stringify(capitals, null, 1) + '\n');
console.log(`world.json: ${countries.length} Länder, capitals.json: ${capitals.length} Hauptstädte`);
