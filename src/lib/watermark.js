// Trip-card watermarks: the outline of a trip's countries / US states, rendered once to a small
// SVG path and stored on the trip as `watermark: { regions: [...], path, w, h }`.
// The map data (~220 KB gzipped) is only loaded when an outline needs to be generated.

import { geoMercator, geoPath, geoContains, geoArea, geoCentroid, geoDistance, geoBounds } from 'd3-geo'
import { feature } from 'topojson-client'

export const WM_W = 320
export const WM_H = 120

const STATE_ABBR = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia (US state)', HI: 'Hawaii', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}
const ALIASES = { uk: 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', usa: null, 'washington d.c.': 'District of Columbia', 'washington dc': 'District of Columbia' }
const US_NAME = 'United States of America'

// Common trip cities → region (only places whose name doesn't already say the country/state).
const CITIES = {
  boston: 'Massachusetts', cambridge: 'Massachusetts', 'new york city': 'New York', nyc: 'New York', manhattan: 'New York',
  philadelphia: 'Pennsylvania', baltimore: 'Maryland', miami: 'Florida', orlando: 'Florida', chicago: 'Illinois',
  seattle: 'Washington', portland: 'Oregon', 'san francisco': 'California', 'los angeles': 'California',
  pasadena: 'California', 'san diego': 'California', yosemite: 'California', 'las vegas': 'Nevada',
  'grand canyon': 'Arizona', phoenix: 'Arizona', denver: 'Colorado', austin: 'Texas', dallas: 'Texas', houston: 'Texas',
  'new orleans': 'Louisiana', atlanta: 'Georgia (US state)', nashville: 'Tennessee', honolulu: 'Hawaii', maui: 'Hawaii',
  yellowstone: 'Wyoming', 'salt lake city': 'Utah', toronto: 'Canada', montreal: 'Canada', banff: 'Canada',
  london: 'United Kingdom', edinburgh: 'United Kingdom', paris: 'France', nice: 'France', amsterdam: 'Netherlands',
  'the hague': 'Netherlands', utrecht: 'Netherlands', rotterdam: 'Netherlands', brussels: 'Belgium', berlin: 'Germany',
  munich: 'Germany', vienna: 'Austria', prague: 'Czechia', zurich: 'Switzerland', geneva: 'Switzerland',
  barcelona: 'Spain', madrid: 'Spain', lisbon: 'Portugal', rome: 'Italy', florence: 'Italy', venice: 'Italy',
  milan: 'Italy', athens: 'Greece', istanbul: 'Turkey', reykjavik: 'Iceland', copenhagen: 'Denmark',
  stockholm: 'Sweden', helsinki: 'Finland', oslo: 'Norway', tokyo: 'Japan', kyoto: 'Japan', osaka: 'Japan',
  seoul: 'South Korea', beijing: 'China', shanghai: 'China', bangkok: 'Thailand', singapore: 'Singapore',
  sydney: 'Australia', melbourne: 'Australia', auckland: 'New Zealand', cancun: 'Mexico', 'mexico city': 'Mexico',
}
// Pieces of a country to leave out of its outline (far-off islands that would shrink the mainland).
const TRIM = { Norway: ([, lat]) => lat < 74 }

let regionsPromise = null

// [{ label, kind: 'country' | 'state', feature }]
export function loadRegions() {
  regionsPromise ||= Promise.all([
    import('world-atlas/countries-50m.json'),
    import('us-atlas/states-10m.json'),
  ]).then(([w, u]) => {
    const countries = feature(w.default, w.default.objects.countries).features.filter(f => f.properties?.name)
    const states = feature(u.default, u.default.objects.states).features
    const countryNames = new Set(countries.map(f => f.properties.name))
    const list = [
      ...countries.map(f => ({ label: f.properties.name, kind: 'country', feature: f })),
      ...states.map(f => ({
        label: countryNames.has(f.properties.name) ? `${f.properties.name} (US state)` : f.properties.name,
        kind: 'state',
        feature: f,
      })),
    ]
    return list.sort((a, b) => a.label.localeCompare(b.label))
  })
  return regionsPromise
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Guess regions from the trip's title/destination text plus any stop coordinates.
export function guessRegions(regions, trip, points = []) {
  const byLabel = new Map(regions.map(r => [r.label, r]))
  const found = new Set()
  let text = `${trip.title || ''}, ${trip.destination || ''}`

  for (const [alias, label] of Object.entries(ALIASES)) {
    const re = new RegExp(`(^|[^a-z])${escapeRe(alias)}($|[^a-z])`, 'i')
    if (re.test(text)) {
      if (label) found.add(label)
      text = text.replace(new RegExp(escapeRe(alias), 'ig'), ' ') // so "Washington D.C." doesn't also match Washington state
    }
  }
  for (const m of text.matchAll(/,\s*([A-Z]{2})\b/g)) if (STATE_ABBR[m[1]]) found.add(STATE_ABBR[m[1]])
  for (const [city, label] of Object.entries(CITIES)) {
    if (new RegExp(`(^|[^a-z])${escapeRe(city)}($|[^a-z])`, 'i').test(text)) found.add(label)
  }
  for (const r of regions) {
    if (r.label === US_NAME) continue // whole-US outline (with Alaska) makes a poor watermark
    const name = r.label.replace(' (US state)', '')
    if (new RegExp(`(^|[^\\p{L}])${escapeRe(name)}($|[^\\p{L}])`, 'iu').test(text)) found.add(r.label)
  }
  // Coordinates: US points → their state; elsewhere → their country.
  for (const [lat, lng] of points) {
    const pt = [lng, lat]
    const state = regions.find(r => r.kind === 'state' && geoContains(r.feature, pt))
    if (state) { found.add(state.label); continue }
    const country = regions.find(r => r.kind === 'country' && r.label !== US_NAME && geoContains(r.feature, pt))
    if (country) found.add(country.label)
  }
  let result = [...found].filter(l => byLabel.has(l))
  // D.C. is too small to see next to other places
  if (result.length > 1) result = result.filter(l => l !== 'District of Columbia')
  return result
}

// For countries, keep the main landmass and nearby islands; drop far-off territories
// (e.g. French Guiana, Caribbean Netherlands, Svalbard) that would shrink the outline.
function mainParts(region) {
  const f = region.feature
  if (region.kind !== 'country' || f.geometry.type !== 'MultiPolygon') return f
  const keep = TRIM[region.label]
  const polys = f.geometry.coordinates
    .map(c => ({ c, g: { type: 'Polygon', coordinates: c } }))
    .filter(p => !keep || keep(geoCentroid(p.g)))
  if (!polys.length) return f
  for (const p of polys) p.area = geoArea(p.g)
  const main = polys.reduce((a, b) => (b.area > a.area ? b : a))
  const [[x0, y0], [x1, y1]] = geoBounds(main.g)
  const reach = Math.max(geoDistance([x0, y0], [x1, y1]) * 1.5, 0.08) // radians; ~500 km minimum
  const center = geoCentroid(main.g)
  const coords = polys.filter(p => p === main || geoDistance(center, geoCentroid(p.g)) <= reach).map(p => p.c)
  return { ...f, geometry: { type: 'MultiPolygon', coordinates: coords } }
}

// Render regions to a compact SVG path fitted into WM_W × WM_H.
export function buildWatermark(regions, labels) {
  const feats = labels.map(l => regions.find(r => r.label === l)).filter(Boolean).map(mainParts)
  if (!feats.length) return null
  const collection = { type: 'FeatureCollection', features: feats }
  const projection = geoMercator().fitExtent([[4, 4], [WM_W - 4, WM_H - 4]], collection)

  // Path recorder that rounds to whole pixels and drops repeated points, keeping the stored string small.
  let d = '', lx = null, ly = null
  const q = v => Math.round(v)
  const ctx = {
    moveTo(x, y) { lx = q(x); ly = q(y); d += `M${lx} ${ly}` },
    lineTo(x, y) { const X = q(x), Y = q(y); if (X !== lx || Y !== ly) { d += `L${X} ${Y}`; lx = X; ly = Y } },
    closePath() { d += 'Z' },
    arc() {}, beginPath() {},
  }
  geoPath(projection, ctx)(collection)
  // Drop rings that collapsed to a dot at this scale.
  d = d.replace(/M[\d.\- ]+(L[\d.\- ]+){0,1}Z/g, '')
  return { regions: labels, path: d, w: WM_W, h: WM_H }
}
