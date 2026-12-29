// Travel app backend: GitHub private repo (JSON data) + R2 (photos).
//
// Data files in the repo:
//   db.json        { trips, stops, diary_entries, diary_photos }  — written by the owner
//   comments.json  { comments }                                    — written by visitors (via this Worker)
//
// Secrets: GITHUB_TOKEN, OWNER_PASSWORD, SESSION_SECRET   Vars: GITHUB_REPO, GITHUB_BRANCH, ALLOWED_ORIGINS
// Binding: PHOTOS (R2 bucket)

const DB_PATH = 'db.json'
const COMMENTS_PATH = 'comments.json'
const EMPTY_DB = { trips: [], stops: [], diary_entries: [], diary_photos: [] }
const SESSION_DAYS = 30
const PHOTO_URL_WINDOW = 6 * 3600 // signed photo URLs stay stable within a 6h window
const MAX_PHOTO_BYTES = 15 * 1024 * 1024
const MAX_DB_BYTES = 50 * 1024 * 1024

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || ''
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    // Refuse to run with missing/weak secrets (an empty SESSION_SECRET would make logins forgeable).
    if ((env.SESSION_SECRET || '').length < 32 || (env.OWNER_PASSWORD || '').length < 8 || !env.GITHUB_TOKEN) {
      return new Response(JSON.stringify({ error: 'Server not configured' }), {
        status: 503, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    try {
      const res = await route(request, env, ctx)
      const headers = new Headers(res.headers)
      for (const [k, v] of Object.entries(cors)) headers.set(k, v)
      return new Response(res.body, { status: res.status, headers })
    } catch (err) {
      const status = err.status || 500
      if (status === 500) console.error(err.stack || err)
      return new Response(JSON.stringify({ error: err.expose ? err.message : 'Server error' }), {
        status, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }
  },
}

async function route(request, env, ctx) {
  const url = new URL(request.url)
  const p = url.pathname.replace(/\/+$/, '')
  const m = request.method
  let match

  // ── public ────────────────────────────────────────────────
  if (p === '/api/login' && m === 'POST') return login(request, env)
  if ((match = p.match(/^\/p\/(.+)$/)) && m === 'GET') return servePhoto(decodeURIComponent(match[1]), url, env, request, ctx)
  if ((match = p.match(/^\/api\/share\/([^/]+)$/)) && m === 'GET') return getShare(decodeURIComponent(match[1]), request, env, url)
  if ((match = p.match(/^\/api\/share\/([^/]+)\/comments$/))) {
    const slug = decodeURIComponent(match[1])
    if (m === 'GET') return listComments(slug, request, env)
    if (m === 'POST') return addComment(slug, request, env)
  }

  // ── owner only ────────────────────────────────────────────
  await requireOwner(request, env)
  if (p === '/api/session' && m === 'GET') return json({ ok: true })
  if (p === '/api/db' && m === 'GET') return getDb(env, url)
  if (p === '/api/db' && m === 'PUT') return putDb(request, env, url)
  if (p === '/api/photos' && m === 'POST') return uploadPhoto(request, env, url)
  if ((match = p.match(/^\/api\/photos\/(.+)$/)) && m === 'DELETE') {
    await env.PHOTOS.delete(decodeURIComponent(match[1]))
    return json({ ok: true })
  }
  if ((match = p.match(/^\/api\/comments\/([^/]+)$/)) && m === 'DELETE') return deleteComment(decodeURIComponent(match[1]), env)
  if (p === '/api/comments' && m === 'GET') return json((await readJson(env, COMMENTS_PATH, { comments: [] })).data)
  if (p === '/api/comments' && m === 'PUT') return importComments(request, env) // one-time migration

  throw httpError(404, 'Not found')
}

// ── helpers ─────────────────────────────────────────────────

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extra } })
}

function httpError(status, message) {
  const e = new Error(message)
  e.status = status
  e.expose = true
  return e
}

const enc = new TextEncoder()
const dec = new TextDecoder()

function b64urlEncode(bytes) {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function b64urlDecode(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, c => c.charCodeAt(0))
}

function utf8ToB64(text) {
  const bytes = enc.encode(text)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function b64ToUtf8(b64) {
  return dec.decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)))
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64urlEncode(await crypto.subtle.sign('HMAC', key, enc.encode(message)))
}

function safeEqual(a, b) {
  const x = enc.encode(a), y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0)
  return diff === 0
}

// ── auth ────────────────────────────────────────────────────

async function login(request, env) {
  const { password } = await request.json().catch(() => ({}))
  if (!password || !safeEqual(String(password), env.OWNER_PASSWORD || '')) {
    await new Promise(r => setTimeout(r, 800)) // slow down guessing
    throw httpError(401, 'Wrong password')
  }
  const payload = b64urlEncode(enc.encode(JSON.stringify({ exp: Date.now() + SESSION_DAYS * 86400e3 })))
  return json({ token: `${payload}.${await hmac(env.SESSION_SECRET, 'session:' + payload)}` })
}

async function isOwner(request, env) {
  const auth = request.headers.get('Authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return false
  if (!safeEqual(sig, await hmac(env.SESSION_SECRET, 'session:' + payload))) return false
  try {
    return JSON.parse(dec.decode(b64urlDecode(payload))).exp > Date.now()
  } catch {
    return false
  }
}

async function requireOwner(request, env) {
  if (!(await isOwner(request, env))) throw httpError(401, 'Not signed in')
}

// ── GitHub file storage ────────────────────────────────────

async function gh(env, path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'travel-app-worker',
      ...(init.headers || {}),
    },
  })
  return res
}

// Returns { data, sha } — data is the parsed JSON (or `fallback` if the file doesn't exist yet).
async function readJson(env, path, fallback) {
  const ref = env.GITHUB_BRANCH ? `?ref=${encodeURIComponent(env.GITHUB_BRANCH)}` : ''
  const res = await gh(env, `/contents/${path}${ref}`, { headers: { 'Cache-Control': 'no-cache' } })
  if (res.status === 404) {
    // GitHub also says 404 when the token can't see the repo; only treat it as "no file yet" if the repo is reachable.
    const repo = await gh(env, '')
    if (!repo.ok) throw new Error(`GitHub repo ${env.GITHUB_REPO} not accessible with this token: ${repo.status}`)
    return { data: structuredClone(fallback), sha: null }
  }
  if (!res.ok) throw new Error(`GitHub read ${path} failed: ${res.status} ${await res.text()}`)
  const meta = await res.json()
  let text
  if (meta.content && meta.encoding === 'base64') {
    text = b64ToUtf8(meta.content)
  } else {
    // Files over 1 MB come back without content; fetch the blob instead (up to 100 MB).
    const blob = await gh(env, `/git/blobs/${meta.sha}`)
    if (!blob.ok) throw new Error(`GitHub blob ${path} failed: ${blob.status}`)
    text = b64ToUtf8((await blob.json()).content)
  }
  return { data: JSON.parse(text), sha: meta.sha }
}

// Writes the file as one commit. Throws 409 if `sha` is stale (someone else saved first).
async function writeJson(env, path, data, sha, message) {
  const body = { message, content: utf8ToB64(JSON.stringify(data, null, 1) + '\n') }
  if (sha) body.sha = sha
  if (env.GITHUB_BRANCH) body.branch = env.GITHUB_BRANCH
  const res = await gh(env, `/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) })
  if (res.status === 409 || res.status === 422) {
    throw httpError(409, 'Data changed elsewhere — reload and try again')
  }
  if (!res.ok) throw new Error(`GitHub write ${path} failed: ${res.status} ${await res.text()}`)
  return (await res.json()).content.sha
}

// Read-modify-write with retry, for files only this Worker edits (comments).
async function updateJson(env, path, fallback, message, mutate) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, sha } = await readJson(env, path, fallback)
    const result = mutate(data)
    try {
      await writeJson(env, path, data, sha, message)
      return result
    } catch (e) {
      if (e.status !== 409) throw e
      await new Promise(r => setTimeout(r, 300 * (attempt + 1)))
    }
  }
  throw httpError(503, 'Busy — please try again')
}

// ── photos ─────────────────────────────────────────────────

async function signedPhotoUrl(env, origin, key) {
  const now = Math.floor(Date.now() / 1000)
  const exp = (Math.floor(now / PHOTO_URL_WINDOW) + 2) * PHOTO_URL_WINDOW // valid 6–12h, stable for caching
  const sig = await hmac(env.SESSION_SECRET, `photo:${key}:${exp}`)
  return `${origin}/p/${encodeURIComponent(key)}?e=${exp}&s=${sig}`
}

async function withPhotoUrls(env, origin, photos) {
  return Promise.all(photos.map(async ph => ({ ...ph, url: await signedPhotoUrl(env, origin, ph.path) })))
}

async function servePhoto(key, url, env, request, ctx) {
  const exp = Number(url.searchParams.get('e'))
  const sig = url.searchParams.get('s') || ''
  if (!exp || exp < Date.now() / 1000) throw httpError(403, 'Link expired')
  if (!safeEqual(sig, await hmac(env.SESSION_SECRET, `photo:${key}:${exp}`))) throw httpError(403, 'Bad signature')

  const cache = caches.default
  const cached = await cache.match(request)
  if (cached) return cached

  const obj = await env.PHOTOS.get(key)
  if (!obj) throw httpError(404, 'Photo not found')
  const headers = new Headers()
  obj.writeHttpMetadata(headers)
  headers.set('ETag', obj.httpEtag)
  headers.set('Cache-Control', 'private, max-age=21600')
  const res = new Response(obj.body, { headers })
  ctx.waitUntil(cache.put(request, res.clone()))
  return res
}

async function uploadPhoto(request, env, url) {
  const entryId = (url.searchParams.get('entry') || '').replace(/[^a-zA-Z0-9-]/g, '')
  if (!entryId) throw httpError(400, 'Missing entry id')
  // Photos are grouped in a folder named after the trip (its slug); fall back to the entry id.
  const folder = (url.searchParams.get('folder') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || entryId
  const len = Number(request.headers.get('Content-Length') || 0)
  if (len > MAX_PHOTO_BYTES) throw httpError(413, 'Photo too large (max 15 MB)')
  const rawName = decodeURIComponent(request.headers.get('X-File-Name') || 'photo.jpg')
  const name = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
  const key = `${folder}/${Date.now()}_${name}`
  const contentType = request.headers.get('Content-Type') || 'image/jpeg'
  if (!contentType.startsWith('image/')) throw httpError(400, 'Only images are allowed')
  await env.PHOTOS.put(key, request.body, { httpMetadata: { contentType } })
  return json({ path: key, url: await signedPhotoUrl(env, url.origin, key) })
}

// ── owner data ─────────────────────────────────────────────

async function getDb(env, url) {
  const { data, sha } = await readJson(env, DB_PATH, EMPTY_DB)
  for (const k of Object.keys(EMPTY_DB)) data[k] ||= []
  data.diary_photos = await withPhotoUrls(env, url.origin, data.diary_photos)
  return json({ db: data, sha })
}

async function putDb(request, env, url) {
  const len = Number(request.headers.get('Content-Length') || 0)
  if (len > MAX_DB_BYTES) throw httpError(413, 'Data too large')
  const { db, sha, message } = await request.json()
  if (!db || typeof db !== 'object') throw httpError(400, 'Missing db')
  for (const k of Object.keys(EMPTY_DB)) if (!Array.isArray(db[k])) throw httpError(400, `db.${k} must be an array`)
  // Signed URLs are derived on read; never persist them.
  db.diary_photos = db.diary_photos.map(({ url: _u, ...rest }) => rest)
  const newSha = await writeJson(env, DB_PATH, db, sha, String(message || 'Update data').slice(0, 200))
  db.diary_photos = await withPhotoUrls(env, url.origin, db.diary_photos)
  return json({ db, sha: newSha })
}

// ── public share ───────────────────────────────────────────

async function findPublicTrip(env, slug) {
  const { data } = await readJson(env, DB_PATH, EMPTY_DB)
  const trip = (data.trips || []).find(t => t.slug === slug && t.is_public)
  if (!trip) throw httpError(404, 'Trip not found or not shared')
  return { db: data, trip }
}

async function getShare(slug, request, env, url) {
  const { db, trip } = await findPublicTrip(env, slug)
  const stops = (db.stops || []).filter(s => s.trip_id === trip.id)
  const entries = (db.diary_entries || []).filter(e => e.trip_id === trip.id)
  const entryIds = new Set(entries.map(e => e.id))
  const photos = await withPhotoUrls(env, url.origin, (db.diary_photos || []).filter(ph => entryIds.has(ph.entry_id)))
  return json({ trip, stops, diary_entries: entries, diary_photos: photos, is_owner: await isOwner(request, env) })
}

// ── comments ───────────────────────────────────────────────

async function listComments(slug, request, env) {
  const { trip } = await findPublicTrip(env, slug)
  const owner = await isOwner(request, env)
  const { data } = await readJson(env, COMMENTS_PATH, { comments: [] })
  const comments = (data.comments || [])
    .filter(c => c.trip_id === trip.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(c => (owner ? c : { ...c, author_email: undefined })) // emails are visible to the owner only
  return json({ comments })
}

async function addComment(slug, request, env) {
  const { trip } = await findPublicTrip(env, slug)
  const body = await request.json().catch(() => ({}))
  if (body.website) return json({ ok: true }) // honeypot field: bots fill it, people don't see it
  const author_name = String(body.author_name || '').trim().slice(0, 80)
  const author_email = String(body.author_email || '').trim().slice(0, 120)
  const text = String(body.body || '').trim().slice(0, 4000)
  if (!author_name || !text) throw httpError(400, 'Name and comment are required')

  const comment = { id: crypto.randomUUID(), trip_id: trip.id, author_name, author_email, body: text, created_at: new Date().toISOString() }
  await updateJson(env, COMMENTS_PATH, { comments: [] }, `Comment on ${trip.slug}`, data => {
    data.comments ||= []
    data.comments.push(comment)
  })
  return json({ comment: { ...comment, author_email: undefined } }, 201)
}

async function importComments(request, env) {
  const { comments } = await request.json()
  if (!Array.isArray(comments)) throw httpError(400, 'comments must be an array')
  await updateJson(env, COMMENTS_PATH, { comments: [] }, `Import ${comments.length} comments`, data => {
    const existing = new Set((data.comments || []).map(c => c.id))
    data.comments = [...(data.comments || []), ...comments.filter(c => c.id && !existing.has(c.id))]
  })
  return json({ ok: true })
}

async function deleteComment(id, env) {
  await updateJson(env, COMMENTS_PATH, { comments: [] }, 'Delete comment', data => {
    data.comments = (data.comments || []).filter(c => c.id !== id)
  })
  return json({ ok: true })
}
