import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listTrips, listMappedTrips, fillTripCoordinates, createTrip as apiCreateTrip, updateTrip, deleteTrip as apiDeleteTrip, logout, tripPoints, saveWatermarks } from '../lib/api'
import { loadRegions, guessRegions, buildWatermark } from '../lib/watermark'
import { guessLandmark } from '../lib/landmarks'
import TripWatermark from '../components/TripWatermark'
import BackgroundPicker from '../components/BackgroundPicker'
import RotatingGlobe from '../components/RotatingGlobe'
import { Plus, LogOut, MapPin, Calendar, Pencil, Trash2, Map } from 'lucide-react'
import EmojiPicker from '../components/EmojiPicker'
import WorldMap from '../components/WorldMap'

const inputCls = 'w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300'

function tripDuration(start, end) {
  if (!start || !end) return null
  const days = Math.round((new Date(end + 'T00:00:00') - new Date(start + 'T00:00:00')) / 86400000) + 1
  return `${days} day${days !== 1 ? 's' : ''}`
}

// Turn a background choice into the stored watermark.
// choice: 'auto' | null | { kind: 'landmark', id } | { kind: 'map', regions }
async function makeWatermark(choice, trip, points = []) {
  if (choice === null) return null
  if (choice?.kind === 'landmark') return { kind: 'landmark', id: choice.id }
  if (choice === 'auto') {
    const id = guessLandmark(trip)
    if (id) return { kind: 'landmark', id }
  }
  const all = await loadRegions()
  const labels = choice?.kind === 'map' ? choice.regions : guessRegions(all, trip, points)
  const wm = buildWatermark(all, labels)
  return wm ? { kind: 'map', ...wm } : null
}

// The picker's view of a stored watermark.
function choiceOf(watermark) {
  if (!watermark) return null
  if (watermark.kind === 'landmark') return { kind: 'landmark', id: watermark.id }
  return { kind: 'map', regions: watermark.regions || [] }
}

function TripFormModal({ title, form, setForm, onSubmit, onClose, submitLabel }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-start justify-center sm:p-4 z-50 overflow-y-auto">
      <div className="bg-white sm:rounded-2xl shadow-lg px-4 pt-5 sm:p-6 w-full max-w-lg min-h-full sm:min-h-0 sm:my-auto">
        <h2 className="text-lg font-semibold text-stone-800 mb-4">{title}</h2>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-medium text-stone-500 uppercase tracking-wide">Icon</label>
            <div className="mt-1">
              <EmojiPicker value={form.cover_emoji} onChange={e => setForm(f => ({ ...f, cover_emoji: e }))} />
            </div>
          </div>
          <input placeholder="Trip title *" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required className={inputCls} />
          <input placeholder="Destination" value={form.destination} onChange={e => setForm(f => ({ ...f, destination: e.target.value }))} className={inputCls} />
          <div>
            <label className="text-xs font-medium text-stone-500 uppercase tracking-wide">Card background</label>
            <div className="mt-1">
              <BackgroundPicker value={form.bg} onChange={bg => setForm(f => ({ ...f, bg }))} allowAuto={form.bg === 'auto' || !form.id} />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-xs text-stone-500">Start date</label>
              <input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} className={inputCls} />
            </div>
            <div className="flex-1">
              <label className="text-xs text-stone-500">End date</label>
              <input type="date" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} min={form.start_date || undefined} className={inputCls} />
            </div>
          </div>
          <div className="sticky bottom-0 -mx-4 sm:mx-0 px-4 sm:px-0 pt-3 pb-safe sm:pb-0 bg-white/95 backdrop-blur border-t border-stone-100 sm:border-0 flex gap-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 sm:py-2 rounded-lg border border-stone-300 text-sm text-stone-600 hover:bg-stone-50">Cancel</button>
            <button type="submit" className="flex-1 py-2.5 sm:py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700">{submitLabel}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

const EMPTY_FORM = { title: '', destination: '', start_date: '', end_date: '', cover_emoji: '✈️', bg: 'auto' }

export default function TripsPage() {
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingTrip, setEditingTrip] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [mapStops, setMapStops] = useState([])
  const [showMap, setShowMap] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    fetchTrips()
  }, [])

  async function fetchTrips() {
    try {
      let list = await listTrips()
      // One-time: trips get a map pin from their stops' coordinates (then edited in the Trip overview).
      if (await fillTripCoordinates().catch(() => false)) list = await listTrips()
      setTrips(list)
      setMapStops(await listMappedTrips())
      fillMissingWatermarks(list)
    } catch (err) {
      alert(`Couldn't load trips: ${err.message}`)
    }
    setLoading(false)
  }

  // One-time: trips without a watermark (or with the old map-only format) get one guessed,
  // all saved in a single commit. Trips with no match are stored as null so they aren't guessed again.
  async function fillMissingWatermarks(list) {
    const missing = list.filter(t => !('watermark' in t) || (t.watermark && !t.watermark.kind))
    if (!missing.length) return
    try {
      const points = await tripPoints()
      const updates = {}
      for (const t of missing) updates[t.id] = await makeWatermark('auto', t, points[t.id] || [])
      await saveWatermarks(updates)
      setTrips(prev => prev.map(t => (t.id in updates ? { ...t, watermark: updates[t.id] } : t)))
    } catch (err) {
      console.warn('Watermark fill failed', err)
    }
  }

  async function createTrip(e) {
    e.preventDefault()
    try {
      const { bg, ...fields } = form
      const watermark = await makeWatermark(bg, fields)
      const trip = await apiCreateTrip({ ...fields, watermark })
      setShowForm(false)
      navigate(`/trips/${trip.slug}`)
    } catch (err) {
      alert(`Couldn't create trip: ${err.message}`)
    }
  }

  function openEdit(e, trip) {
    e.stopPropagation()
    setEditingTrip(trip)
    setForm({ title: trip.title, destination: trip.destination || '', start_date: trip.start_date || '', end_date: trip.end_date || '', cover_emoji: trip.cover_emoji, id: trip.id, bg: choiceOf(trip.watermark) })
  }

  async function saveEdit(e) {
    e.preventDefault()
    try {
      const { bg, id: _id, ...fields } = form
      if (JSON.stringify(bg) !== JSON.stringify(choiceOf(editingTrip.watermark))) {
        fields.watermark = await makeWatermark(bg, fields)
      }
      await updateTrip(editingTrip.id, fields)
    } catch (err) {
      return alert(`Couldn't save trip: ${err.message}`)
    }
    setEditingTrip(null)
    fetchTrips()
  }

  async function deleteTrip(e, trip) {
    e.stopPropagation()
    if (!confirm(`Delete "${trip.title}" and all its stops, diary entries, and photos? This cannot be undone.`)) return
    try {
      await apiDeleteTrip(trip.id)
    } catch (err) {
      alert(`Couldn't delete trip: ${err.message}`)
    }
    fetchTrips()
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <RotatingGlobe size={34} />
          <h1 className="text-lg sm:text-xl font-semibold text-stone-800 truncate">Ming's Travel Log</h1>
        </div>
        <div className="flex gap-1 sm:gap-3 shrink-0">
          <button onClick={() => { setForm(EMPTY_FORM); setShowForm(true) }} title="New trip"
            className="flex items-center gap-2 text-sky-700 bg-sky-50 hover:bg-sky-100 font-medium px-3 sm:px-4 py-2 rounded-lg text-sm transition-colors">
            <Plus size={16} /> <span className="hidden sm:inline">New trip</span>
          </button>
          <button onClick={logout} title="Sign out" className="p-2 text-stone-400 hover:text-sky-700">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8">
        {mapStops.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-stone-400 uppercase tracking-widest flex items-center gap-1.5">
                <Map size={12} /> Places visited ({new Set(mapStops.map(m => m.slug)).size} trip{new Set(mapStops.map(m => m.slug)).size !== 1 ? 's' : ''})
              </p>
              <button onClick={() => setShowMap(v => !v)} className="text-xs text-stone-400 hover:text-stone-600">
                {showMap ? 'Hide map' : 'Show map'}
              </button>
            </div>
            {showMap && (
              <div className="isolate h-56 sm:h-72 rounded-xl overflow-hidden border border-stone-200">
                <WorldMap stops={mapStops} />
              </div>
            )}
          </div>
        )}

        {loading ? (
          <p className="text-stone-400 text-center py-16">Loading…</p>
        ) : trips.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-4xl mb-4">🗺️</p>
            <p className="text-stone-500">No trips yet. Create your first one!</p>
          </div>
        ) : (
          <div className="space-y-8">
            {Object.entries(
              trips.reduce((acc, trip) => {
                const year = trip.start_date ? new Date(trip.start_date + 'T00:00:00').getFullYear() : 'No date'
                ;(acc[year] = acc[year] || []).push(trip)
                return acc
              }, {})
            )
              .sort(([a], [b]) => (b === 'No date' ? -1 : a === 'No date' ? 1 : Number(b) - Number(a)))
              .map(([year, yearTrips]) => (
                <div key={year}>
                  <h2 className="text-sm font-semibold text-stone-400 uppercase tracking-widest mb-3">{year}</h2>
                  <div className="space-y-3">
                    {yearTrips.map(trip => {
              const duration = tripDuration(trip.start_date, trip.end_date)
              const tripUrl = trip.slug ? `/trips/${trip.slug}` : `/trips/${trip.id}`
              return (
                <div key={trip.id} className="relative group">
                  <button onClick={() => navigate(tripUrl)}
                    className="relative overflow-hidden w-full bg-white border border-stone-200 rounded-xl p-4 sm:p-5 text-left hover:border-sky-300 hover:shadow-sm transition-all">
                    <TripWatermark watermark={trip.watermark} />
                    <div className="relative flex items-start gap-3 sm:gap-4">
                      <span className="text-2xl sm:text-3xl leading-none">{trip.cover_emoji}</span>
                      <div className="flex-1 min-w-0 pr-16 sm:pr-8">
                        <h2 className="font-semibold text-stone-800 line-clamp-2 sm:truncate">{trip.title}</h2>
                        <div className="flex items-center gap-x-4 gap-y-0.5 mt-1 text-sm text-stone-500 flex-wrap">
                          {trip.destination && <span className="flex items-center gap-1"><MapPin size={13} className="text-sky-500" />{trip.destination}</span>}
                          {trip.start_date && (
                            <span className="flex flex-wrap items-center gap-1">
                              <Calendar size={13} className="text-sky-500" />
                              {new Date(trip.start_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                              {trip.end_date && ` – ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
                              {duration && <span className="text-stone-400">· {duration}</span>}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                  <div className="absolute right-2 top-2 sm:right-4 sm:top-1/2 sm:-translate-y-1/2 flex gap-0.5 sm:gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={e => openEdit(e, trip)} className="p-2 sm:p-1.5 text-stone-400 hover:text-sky-700 rounded-lg hover:bg-sky-50" title="Edit trip"><Pencil size={15} /></button>
                    <button onClick={e => deleteTrip(e, trip)} className="p-2 sm:p-1.5 text-stone-400 hover:text-red-500 rounded-lg hover:bg-red-50" title="Delete trip"><Trash2 size={15} /></button>
                  </div>
                </div>
              )
                    })}
                  </div>
                </div>
              ))}
          </div>
        )}
      </main>

      {showForm && <TripFormModal title="New trip" form={form} setForm={setForm} onSubmit={createTrip} onClose={() => setShowForm(false)} submitLabel="Create trip" />}
      {editingTrip && <TripFormModal title="Edit trip" form={form} setForm={setForm} onSubmit={saveEdit} onClose={() => setEditingTrip(null)} submitLabel="Save changes" />}
    </div>
  )
}
