// Client for the travel-app Worker (GitHub repo for data, R2 for photos).
// The owner's data lives in one db.json: { trips, stops, diary_entries, diary_photos }.
// Every change is a read-modify-write of that file (one git commit per save).

import { toSlug } from './slug'

const API = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
const TOKEN_KEY = 'travel_session'

// ── session ─────────────────────────────────────────────────

const listeners = new Set()
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const isLoggedIn = () => !!getToken()
export function onAuthChange(fn) { listeners.add(fn); return () => listeners.delete(fn) }
function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
  cache = null
  listeners.forEach(fn => fn(!!t))
}

async function request(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const token = getToken()
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && token && path !== '/api/login') setToken(null) // session expired
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

export async function login(password) {
  const { token } = await request('/api/login', { method: 'POST', body: { password } })
  setToken(token)
}

export function logout() { setToken(null) }

// Called on app start: drops a stored token the Worker no longer accepts.
export async function verifySession() {
  if (!getToken()) return false
  try { await request('/api/session'); return true } catch { return isLoggedIn() }
}

// ── owner database ─────────────────────────────────────────

let cache = null // { db, sha }

async function loadDb(force = false) {
  if (!cache || force) cache = await request('/api/db')
  return cache.db
}

// Apply `fn` to a copy of the db and save it. If the file changed elsewhere (409),
// reload and re-apply once, so edits from another device aren't overwritten.
async function mutate(message, fn) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await loadDb(attempt > 0)
    const draft = structuredClone(cache.db)
    const result = fn(draft)
    try {
      cache = await request('/api/db', { method: 'PUT', body: { db: draft, sha: cache.sha, message } })
      return result
    } catch (e) {
      if (e.status !== 409 || attempt > 0) throw e
    }
  }
}

const now = () => new Date().toISOString()
const newId = () => crypto.randomUUID()
const byKey = (k, desc = false) => (a, b) => {
  const x = a[k] || '', y = b[k] || ''
  return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1)
}

function uniqueSlug(db, title, exceptId) {
  const base = toSlug(title) || 'trip'
  const taken = new Set(db.trips.filter(t => t.id !== exceptId).map(t => t.slug))
  return taken.has(base) ? `${base}-${Date.now().toString(36)}` : base
}

function withPhotos(db, entries) {
  return entries.map(e => ({
    ...e,
    diary_photos: db.diary_photos.filter(p => p.entry_id === e.id).sort(byKey('created_at')),
  }))
}

// trips
export async function listTrips() {
  const db = await loadDb(true)
  return [...db.trips].sort(byKey('start_date', true))
}

export async function getTripBySlug(slug) {
  const db = await loadDb()
  return db.trips.find(t => t.slug === slug) || (await loadDb(true)).trips.find(t => t.slug === slug) || null
}

export function createTrip(fields) {
  return mutate(`Add trip ${fields.title}`, db => {
    const trip = { ...fields, id: newId(), slug: uniqueSlug(db, fields.title), is_public: false, created_at: now() }
    db.trips.push(trip)
    return trip
  })
}

export function updateTrip(id, fields) {
  return mutate(`Update trip`, db => {
    const trip = db.trips.find(t => t.id === id)
    if (!trip) throw new Error('Trip not found')
    if (fields.title !== undefined) fields = { ...fields, slug: uniqueSlug(db, fields.title, id) }
    Object.assign(trip, fields)
    return trip
  })
}

export async function deleteTrip(id) {
  const db = await loadDb(true)
  const entryIds = new Set(db.diary_entries.filter(e => e.trip_id === id).map(e => e.id))
  await deletePhotoFiles(db.diary_photos.filter(p => entryIds.has(p.entry_id)))
  await mutate('Delete trip', d => {
    d.trips = d.trips.filter(t => t.id !== id)
    d.stops = d.stops.filter(s => s.trip_id !== id)
    d.diary_entries = d.diary_entries.filter(e => e.trip_id !== id)
    d.diary_photos = d.diary_photos.filter(p => !entryIds.has(p.entry_id))
  })
}

// A trip's home-map pins: `pins` [{ name, lat, lng }], or the single lat/lng older trips have.
export function tripPins(t) {
  if (Array.isArray(t.pins) && t.pins.length) return t.pins
  return t.lat != null && t.lng != null ? [{ name: '', lat: t.lat, lng: t.lng }] : []
}

// All trips' pins for the home-page world map.
export async function listMappedTrips() {
  const db = await loadDb()
  return db.trips.flatMap(t => tripPins(t).map(p => ({
    slug: t.slug, destination: p.name || t.destination || t.title,
    lat: Number(p.lat), lng: Number(p.lng), trips: { title: t.title, cover_emoji: t.cover_emoji },
  })))
}

// One-time: give trips without coordinates the average of their stop/visit coordinates.
// Trips with nothing to average are set to null so they aren't recomputed.
export async function fillTripCoordinates() {
  const db = await loadDb()
  const missing = db.trips.filter(t => !('lat' in t))
  if (!missing.length) return false
  const points = await tripPoints()
  await mutate('Add trip coordinates', d => {
    for (const t of d.trips) {
      if ('lat' in t) continue
      const pts = (points[t.id] || []).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
      t.lat = pts.length ? +(pts.reduce((s, p) => s + p[0], 0) / pts.length).toFixed(5) : null
      t.lng = pts.length ? +(pts.reduce((s, p) => s + p[1], 0) / pts.length).toFixed(5) : null
    }
  })
  return true
}

// Coordinates per trip (stop pins + per-day locations), for guessing watermark regions.
export async function tripPoints() {
  const db = await loadDb()
  const byTrip = {}
  for (const s of db.stops) {
    const pts = (byTrip[s.trip_id] ||= [])
    if (s.lat != null && s.lng != null) pts.push([Number(s.lat), Number(s.lng)])
    for (const locs of Object.values(s.day_locations || {})) for (const l of locs) pts.push([Number(l.lat), Number(l.lng)])
  }
  return byTrip
}

// Set watermarks for several trips in one commit: { [tripId]: watermark | null }
export function saveWatermarks(byTripId) {
  return mutate('Add trip watermarks', db => {
    for (const t of db.trips) if (t.id in byTripId) t.watermark = byTripId[t.id]
  })
}

// stops
export async function listStops(tripId) {
  const db = await loadDb()
  return db.stops.filter(s => s.trip_id === tripId).sort(byKey('start_date'))
}

export function saveStop(id, fields) {
  return mutate(id ? 'Update stop' : `Add stop ${fields.destination || ''}`.trim(), db => {
    if (id) {
      const stop = db.stops.find(s => s.id === id)
      if (!stop) throw new Error('Stop not found')
      Object.assign(stop, fields)
      return stop
    }
    const stop = { ...fields, id: newId(), created_at: now() }
    db.stops.push(stop)
    return stop
  })
}

export function deleteStop(id) {
  return mutate('Delete stop', db => { db.stops = db.stops.filter(s => s.id !== id) })
}

// diary
export async function listEntries(tripId) {
  const db = await loadDb()
  return withPhotos(db, db.diary_entries.filter(e => e.trip_id === tripId).sort(byKey('date')))
}

export async function getEntry(entryId) {
  let db = await loadDb()
  if (!db.diary_entries.some(e => e.id === entryId)) db = await loadDb(true)
  const entry = db.diary_entries.find(e => e.id === entryId)
  return entry ? withPhotos(db, [entry])[0] : null
}

export function saveEntry(id, fields) {
  return mutate(id ? 'Update diary entry' : 'Add diary entry', db => {
    if (id) {
      const entry = db.diary_entries.find(e => e.id === id)
      if (!entry) throw new Error('Entry not found')
      Object.assign(entry, fields)
      return entry
    }
    const entry = { ...fields, id: newId(), created_at: now() }
    db.diary_entries.push(entry)
    return entry
  })
}

export async function deleteEntry(entry) {
  await deletePhotoFiles(entry.diary_photos || [])
  const photoIds = new Set((entry.diary_photos || []).map(p => p.id))
  await mutate('Delete diary entry', db => {
    db.diary_entries = db.diary_entries.filter(e => e.id !== entry.id)
    db.diary_photos = db.diary_photos.filter(p => p.entry_id !== entry.id && !photoIds.has(p.id))
  })
}

// photos
async function deletePhotoFiles(photos) {
  await Promise.all(photos.map(p => request(`/api/photos/${encodeURIComponent(p.path)}`, { method: 'DELETE' }).catch(() => {})))
}

// Shrink to ~2000px JPEG before upload; falls back to the original if the browser can't decode it (e.g. HEIC).
export async function compressImage(file, maxSide = 2000, quality = 0.82) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close?.()
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

async function uploadPhotoFile(entryId, file, folder) {
  const small = await compressImage(file)
  return request(`/api/photos?entry=${encodeURIComponent(entryId)}&folder=${encodeURIComponent(folder || '')}`, {
    method: 'POST',
    raw: true,
    body: small,
    headers: { 'Content-Type': small.type || 'image/jpeg', 'X-File-Name': encodeURIComponent(small.name) },
  })
}

// Uploads files to R2, then records them all in one commit. Returns per-file error messages.
export async function addPhotos(entryId, files) {
  // Store the photos in a folder named after the entry's trip.
  const db = await loadDb()
  const tripId = db.diary_entries.find(e => e.id === entryId)?.trip_id
  const folder = db.trips.find(t => t.id === tripId)?.slug
  const uploaded = [], errors = []
  for (const file of files) {
    try { uploaded.push(await uploadPhotoFile(entryId, file, folder)) } catch (e) { errors.push(`${file.name}: ${e.message}`) }
  }
  if (uploaded.length) {
    await mutate(`Add ${uploaded.length} photo(s)`, db => {
      for (const u of uploaded) db.diary_photos.push({ id: newId(), entry_id: entryId, path: u.path, created_at: now() })
    })
  }
  return errors
}

export async function deletePhoto(photo) {
  await deletePhotoFiles([photo])
  await mutate('Delete photo', db => { db.diary_photos = db.diary_photos.filter(p => p.id !== photo.id) })
}

// ── public share ───────────────────────────────────────────

// Returns { trip, stops, entries (with diary_photos), is_owner } or null if not shared.
export async function getShare(slug) {
  try {
    const d = await request(`/api/share/${encodeURIComponent(slug)}`)
    const entries = d.diary_entries.sort(byKey('date')).map(e => ({
      ...e,
      diary_photos: d.diary_photos.filter(p => p.entry_id === e.id).sort(byKey('created_at')),
    }))
    return { trip: d.trip, stops: d.stops.sort(byKey('start_date')), entries, is_owner: d.is_owner }
  } catch (e) {
    if (e.status === 404) return null
    throw e
  }
}

export async function listComments(slug) {
  return (await request(`/api/share/${encodeURIComponent(slug)}/comments`)).comments
}

export async function addComment(slug, form) {
  return (await request(`/api/share/${encodeURIComponent(slug)}/comments`, { method: 'POST', body: form })).comment
}

export async function deleteComment(id) {
  await request(`/api/comments/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
