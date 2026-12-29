import { useState } from 'react'
import { Compass, Plane, BedDouble, Pencil, Calendar, Plus, MapPin } from 'lucide-react'
import MarkdownEditor from './MarkdownEditor'
import MarkdownContent from './MarkdownContent'
import { formatTripDates } from '../lib/dates'
import { parseLatLngPair } from '../lib/dayLocations'

// Trip-level summary shown above the stops: dates, then destination, transportation and lodging.
// Saves { start_date, end_date, lat, lng, overview: { destination, transportation, lodging } } on the trip;
// lat/lng is the trip's single pin on the home-page map.
// Older trips only had a short `trip.destination`; it is shown (and pre-filled) as the Destination.
// Stored on the trip as `overview: { destination, transportation, lodging }` (markdown).
const SECTIONS = [
  { key: 'destination', label: 'Destination', Icon: Compass, placeholder: 'Where the trip goes, highlights, the overall plan…' },
  { key: 'transportation', label: 'Transportation', Icon: Plane, placeholder: 'Flights, trains, rental car… e.g. **UA 837** SFO → NRT, Dec 20 11:05' },
  { key: 'lodging', label: 'Hotel / lodging', Icon: BedDouble, placeholder: 'Where you stay, confirmation numbers, check-in times…' },
]

export default function TripOverview({ trip, onSave, readOnly = false }) {
  const overview = { ...trip.overview, destination: trip.overview?.destination || trip.destination || '' }
  const hasPin = trip.lat != null && trip.lng != null
  const hasContent = hasPin || SECTIONS.some(s => overview[s.key]?.trim())
  const dates = formatTripDates(trip.start_date, trip.end_date)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)

  if (readOnly && !hasContent && !dates) return null

  function start() {
    setDraft({ ...Object.fromEntries(SECTIONS.map(s => [s.key, overview[s.key] || ''])), start_date: trip.start_date || '', end_date: trip.end_date || '', lat: trip.lat ?? '', lng: trip.lng ?? '' })
    setEditing(true)
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const lat = parseFloat(draft.lat), lng = parseFloat(draft.lng)
      const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      if ((String(draft.lat).trim() || String(draft.lng).trim()) && !valid) throw new Error('Latitude/longitude are not valid numbers')
      await onSave({
        start_date: draft.start_date || null,
        end_date: draft.end_date || null,
        lat: valid ? lat : null,
        lng: valid ? lng : null,
        overview: Object.fromEntries(SECTIONS.map(s => [s.key, draft[s.key].trim()])),
      })
      setEditing(false)
    } catch (err) {
      alert(`Couldn't save overview: ${err.message}`)
    }
    setSaving(false)
  }

  if (editing) {
    return (
      <form onSubmit={save} className="bg-white border border-sky-200 rounded-xl p-3 sm:p-4 mb-5 space-y-4">
        <h3 className="font-semibold text-stone-800">Trip overview</h3>
        <div className="flex gap-2">
          {[['start_date', 'Start date'], ['end_date', 'End date']].map(([key, label]) => (
            <div key={key} className="flex-1 min-w-0">
              <label className="flex items-center gap-1.5 text-xs font-medium text-stone-500 uppercase tracking-wide mb-1">
                <Calendar size={13} className="text-sky-500" /> {label}
              </label>
              <input type="date" value={draft[key]} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))}
                min={key === 'end_date' ? draft.start_date || undefined : undefined}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300" />
            </div>
          ))}
        </div>
        {SECTIONS.map(({ key, label, Icon, placeholder }) => (
          <div key={key}>
            <label className="flex items-center gap-1.5 text-xs font-medium text-stone-500 uppercase tracking-wide mb-1">
              <Icon size={13} className="text-sky-500" /> {label}
            </label>
            <MarkdownEditor value={draft[key]} onChange={v => setDraft(d => ({ ...d, [key]: v }))} placeholder={placeholder} height={110} />
            {key === 'destination' && (
              <div className="mt-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-stone-500 uppercase tracking-wide mb-1">
                  <MapPin size={13} className="text-sky-500" /> Map pin (home page)
                </label>
                <div className="flex gap-2">
                  {[['lat', 'Latitude (e.g. 35.6762)'], ['lng', 'Longitude (e.g. 139.6503)']].map(([coord, ph]) => (
                    <input key={coord} inputMode="decimal" placeholder={ph} value={draft[coord]}
                      onChange={e => {
                        const pair = parseLatLngPair(e.target.value)
                        setDraft(d => (pair ? { ...d, lat: pair[0], lng: pair[1] } : { ...d, [coord]: e.target.value }))
                      }}
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300" />
                  ))}
                </div>
                <p className="text-xs text-stone-400 mt-1">Right-click a spot on maps.google.com to copy its coordinates, then paste "lat, lng" into either box.</p>
              </div>
            )}
          </div>
        ))}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm text-stone-600 hover:bg-stone-50">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    )
  }

  return (
    <section className="group relative mb-6 rounded-2xl border border-sky-200 border-l-4 border-l-sky-500 bg-gradient-to-br from-sky-50 via-white to-cyan-50 shadow-sm p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-sky-700">Trip overview</h3>
          {dates && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-stone-700">
              <Calendar size={14} className="text-sky-500" />
              <span className="font-medium">{dates.dateStr}</span>
              {dates.duration && <span className="text-stone-400">· {dates.duration} day{dates.duration !== 1 ? 's' : ''}</span>}
            </p>
          )}

        </div>
        {!readOnly && (hasContent || dates) && (
          <button onClick={start} title="Edit overview" className="p-2 sm:p-1.5 text-sky-600/70 hover:text-sky-700 rounded-lg hover:bg-white/70 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"><Pencil size={14} /></button>
        )}
      </div>

      {hasContent && (
        <div className="mt-4 pt-4 border-t border-sky-100 grid gap-4 sm:grid-cols-3 text-sm">
          {SECTIONS.filter(s => overview[s.key]?.trim() || (s.key === 'destination' && hasPin)).map(({ key, label, Icon }) => (
            <div key={key} className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-medium text-sky-800/70 uppercase tracking-wide mb-1">
                <Icon size={13} className="text-sky-500" /> {label}
              </p>
              {overview[key]?.trim() && <MarkdownContent source={overview[key]} />}
              {key === 'destination' && hasPin && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-stone-400" title="Pin on the home-page map">
                  <MapPin size={12} className="text-sky-400" />{Number(trip.lat).toFixed(4)}, {Number(trip.lng).toFixed(4)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {!readOnly && !hasContent && (
        <button onClick={start} className="mt-3 flex items-center gap-1.5 text-sm font-medium text-sky-700 hover:text-sky-900 bg-white/70 hover:bg-white rounded-lg px-3 py-2 border border-sky-200">
          <Plus size={14} /> {dates ? 'Add destination, transportation and lodging' : 'Add dates, destination, transportation and lodging'}
        </button>
      )}
    </section>
  )
}
