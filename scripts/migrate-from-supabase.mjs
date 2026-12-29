#!/usr/bin/env node
// One-time migration: Supabase (tables + diary-photos bucket) → Worker (GitHub db.json + R2).
//
// Run in Terminal.app from the project root (it asks for passwords interactively):
//   node scripts/migrate-from-supabase.mjs            # aborts if the new store already has trips
//   node scripts/migrate-from-supabase.mjs --force    # overwrite db.json anyway
//
// Reads VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_URL from .env.local.
// Supabase is only read, never changed. A full local backup (JSON + photos) is written to backup/.

import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const FORCE = process.argv.includes('--force')
const TABLES = ['trips', 'stops', 'diary_entries', 'diary_photos', 'comments']

function loadEnv(file) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}

function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  if (hidden) rl._writeToOutput = s => { if (s.includes(question)) process.stdout.write(s) }
  return new Promise(resolve => rl.question(question, a => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()) }))
}

function fail(msg) { console.error(`\n✘ ${msg}`); process.exit(1) }

loadEnv('.env.local')
loadEnv('.env')
const { VITE_SUPABASE_URL: SB_URL, VITE_SUPABASE_ANON_KEY: SB_KEY, VITE_API_URL } = process.env
if (!SB_URL || !SB_KEY) fail('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not found in .env.local')
if (!VITE_API_URL) fail('VITE_API_URL not found in .env.local')
const API = VITE_API_URL.replace(/\/+$/, '')

let token = null
async function api(p, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const res = await fetch(API + p, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status} ${data.error || ''}`)
  return data
}

// ── 1. sign in to both sides ────────────────────────────────
console.log('Supabase → GitHub/R2 migration\n')
const email = await ask('Supabase email: ')
const sbPassword = await ask('Supabase password: ', true)
const ownerPassword = await ask('New app password (OWNER_PASSWORD): ', true)

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } })
const { error: authErr } = await sb.auth.signInWithPassword({ email, password: sbPassword })
if (authErr) fail(`Supabase sign-in failed: ${authErr.message}`)
try { token = (await api('/api/login', { method: 'POST', body: { password: ownerPassword } })).token } catch (e) { fail(`Worker login failed: ${e.message}`) }
console.log('✓ Signed in to Supabase and the Worker')

const current = await api('/api/db')
if (current.db.trips.length && !FORCE) fail(`The new store already has ${current.db.trips.length} trip(s). Re-run with --force to overwrite db.json.`)

// ── 2. export Supabase ──────────────────────────────────────
const exported = {}
for (const table of TABLES) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('*').range(from, from + 999)
    if (error) fail(`Reading ${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < 1000) break
  }
  exported[table] = rows
  console.log(`✓ Exported ${table}: ${rows.length}`)
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const backupDir = path.join('backup', `supabase-${stamp}`)
fs.mkdirSync(path.join(backupDir, 'photos'), { recursive: true })
fs.writeFileSync(path.join(backupDir, 'export.json'), JSON.stringify(exported, null, 1))
console.log(`✓ Backup written to ${backupDir}/export.json`)

// ── 3. copy photos to R2 ────────────────────────────────────
const photoRows = []
const photoErrors = []
for (const [i, ph] of exported.diary_photos.entries()) {
  process.stdout.write(`\r  Photos ${i + 1}/${exported.diary_photos.length}`)
  try {
    let blob
    const { data, error } = await sb.storage.from('diary-photos').download(ph.path)
    if (!error && data) blob = data
    else {
      const res = await fetch(ph.url)
      if (!res.ok) throw new Error(`download ${res.status}`)
      blob = await res.blob()
    }
    const bytes = Buffer.from(await blob.arrayBuffer())
    const name = path.basename(ph.path)
    fs.writeFileSync(path.join(backupDir, 'photos', `${ph.id}_${name}`), bytes)
    const type = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg'
    const up = await api(`/api/photos?entry=${encodeURIComponent(ph.entry_id)}`, {
      method: 'POST', raw: true, body: bytes,
      headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) },
    })
    photoRows.push({ id: ph.id, entry_id: ph.entry_id, path: up.path, created_at: ph.created_at })
  } catch (e) {
    photoErrors.push(`${ph.path}: ${e.message}`)
  }
}
console.log(`\n✓ Copied ${photoRows.length}/${exported.diary_photos.length} photos to R2`)
if (photoErrors.length) console.log('  ✘ Failed:\n   ' + photoErrors.join('\n   '))

// ── 4. write db.json and comments.json ─────────────────────
const strip = ({ user_id: _u, ...rest }) => rest
const db = {
  trips: exported.trips.map(strip),
  stops: exported.stops.map(strip),
  diary_entries: exported.diary_entries.map(strip),
  diary_photos: photoRows,
}
const latest = await api('/api/db')
await api('/api/db', { method: 'PUT', body: { db, sha: latest.sha, message: 'Import from Supabase' } })
console.log('✓ Wrote db.json')

await api('/api/comments', { method: 'PUT', body: { comments: exported.comments } })
console.log('✓ Wrote comments.json')

// ── 5. verify ───────────────────────────────────────────────
const check = (await api('/api/db')).db
const comments = (await api('/api/comments')).comments || []
const rows = [
  ['trips', exported.trips.length, check.trips.length],
  ['stops', exported.stops.length, check.stops.length],
  ['diary_entries', exported.diary_entries.length, check.diary_entries.length],
  ['diary_photos', exported.diary_photos.length, check.diary_photos.length],
  ['comments', exported.comments.length, comments.filter(c => exported.comments.some(e => e.id === c.id)).length],
]
console.log('\n  table          supabase  new')
for (const [t, a, b] of rows) console.log(`  ${(a === b ? '✓' : '✘')} ${t.padEnd(14)} ${String(a).padStart(6)}  ${String(b).padStart(4)}`)
const ok = rows.every(([, a, b]) => a === b)
console.log(ok ? '\n✓ Migration complete. Supabase was not modified.' : '\n✘ Counts differ — check the errors above. Supabase was not modified; you can re-run with --force.')
process.exit(ok ? 0 : 1)
