// Per-day locations stored on stops.day_locations (jsonb):
// { "YYYY-MM-DD": [{ name, lat, lng }, ...] }

export function parseDayLocations(raw) {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return {} }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

const toNum = v => (v === '' || v == null ? NaN : Number(v))

export function isValidLoc(loc) {
  const lat = toNum(loc.lat), lng = toNum(loc.lng)
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
}

// Keep only days within the stop's range and entries with valid coordinates.
export function serializeDayLocations(dayLocations, days) {
  const out = {}
  for (const d of days) {
    const locs = (dayLocations[d] || [])
      .filter(isValidLoc)
      .map(l => ({ name: (l.name || '').trim(), lat: Number(l.lat), lng: Number(l.lng) }))
    if (locs.length) out[d] = locs
  }
  return Object.keys(out).length ? out : null
}

// Parse a pasted "lat, lng" pair (Google Maps copy format).
export function parseLatLngPair(text) {
  const m = String(text).match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
  return m ? [m[1], m[2]] : null
}
