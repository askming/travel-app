import { useEffect, useState } from 'react'
import { listStops, saveStop as apiSaveStop, deleteStop as apiDeleteStop } from '../lib/api'
import { Plus, MapPin, Pencil, Trash2, X } from 'lucide-react'
import TripMap from './TripMap'
import MarkdownEditor from './MarkdownEditor'
import MarkdownContent from './MarkdownContent'
import TripOverview from './TripOverview'
import { parseDayLocations, serializeDayLocations, collectDayPoints, isValidLoc } from '../lib/dayLocations'

const EMPTY_STOP = { start_date: '', end_date: '', destination: '', lat: '', lng: '', activities: '', hotel: '', transportation: '', food: '', notes: '' }

function getDays(start, end) {
  if (!start) return []
  const s = new Date(start + 'T00:00:00')
  const e = end ? new Date(end + 'T00:00:00') : s
  const days = []
  const cur = new Date(s)
  while (cur <= e && days.length < 30) {
    days.push(cur.toISOString().split('T')[0])
    cur.setDate(cur.getDate() + 1)
  }
  return days
}

function parseActivities(raw, startDate) {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch {}
  return startDate ? { [startDate]: raw } : {}
}

function serializeActivities(dayActivities) {
  const filtered = Object.fromEntries(Object.entries(dayActivities).filter(([, v]) => v.trim()))
  return Object.keys(filtered).length ? JSON.stringify(filtered) : ''
}

function formatDateRange(start, end) {
  if (!start) return 'No date'
  const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  if (!end || end === start) return fmt(start)
  const s = new Date(start + 'T00:00:00')
  const e = new Date(end + 'T00:00:00')
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  if (sameMonth) {
    return `${s.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} – ${e.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}`
  }
  return `${fmt(start)} – ${fmt(end)}`
}

export function DayLocationChips({ locations }) {
  const locs = (locations || []).filter(isValidLoc)
  if (!locs.length) return null
  return (
    <div className="flex flex-wrap gap-1 mb-1">
      {locs.map((l, i) => (
        <span key={i} className="inline-flex items-center gap-0.5 text-xs text-stone-600 bg-stone-100 rounded-full px-2 py-0.5">
          <MapPin size={10} className="text-red-500" />{l.name || `${Number(l.lat).toFixed(3)}, ${Number(l.lng).toFixed(3)}`}
        </span>
      ))}
    </div>
  )
}

function dayLabel(dateStr, index) {
  return `Day ${index + 1} — ${new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`
}

export default function ItineraryTab({ tripId, trip, onSaveOverview }) {
  const [stops, setStops] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_STOP)
  const [dayActivities, setDayActivities] = useState({})
  const [dayLocations, setDayLocations] = useState({})
  const [view, setView] = useState('timeline')
  // Hotel, transportation, food and notes are optional per stop: hidden unless added (or already filled in).
  const [showHotel, setShowHotel] = useState(false)
  const [showTransport, setShowTransport] = useState(false)
  const [showFood, setShowFood] = useState(false)
  const [showNotes, setShowNotes] = useState(false)

  useEffect(() => { fetchStops() }, [tripId])

  async function fetchStops() {
    setStops(await listStops(tripId))
  }

  function openNew() {
    setForm(EMPTY_STOP)
    setDayActivities({})
    setDayLocations({})
    setShowHotel(false)
    setShowTransport(false)
    setShowFood(false)
    setShowNotes(false)
    setEditing(null)
    setShowForm(true)
  }

  function openEdit(stop) {
    setForm(stop)
    setDayActivities(parseActivities(stop.activities, stop.start_date))
    setDayLocations(parseDayLocations(stop.day_locations))
    setShowHotel(!!stop.hotel?.trim())
    setShowTransport(!!stop.transportation?.trim())
    setShowFood(!!stop.food?.trim())
    setShowNotes(!!stop.notes?.trim())
    setEditing(stop.id)
    setShowForm(true)
  }

  function handleDateChange(key, value) {
    const newForm = { ...form, [key]: value }
    setForm(newForm)
    const days = getDays(newForm.start_date, newForm.end_date)
    setDayActivities(prev => Object.fromEntries(days.map(d => [d, prev[d] ?? ''])))
  }

  async function saveStop(e) {
    e.preventDefault()
    const { id: _id, created_at: _c, ...fields } = form
    const payload = {
      ...fields,
      trip_id: tripId,
      lat: form.lat ? parseFloat(form.lat) : null,
      lng: form.lng ? parseFloat(form.lng) : null,
      end_date: form.end_date || null,
      activities: serializeActivities(dayActivities),
      day_locations: serializeDayLocations(dayLocations, getDays(form.start_date, form.end_date)),
    }
    try {
      await apiSaveStop(editing, payload)
    } catch (err) {
      return alert(`Couldn't save stop: ${err.message}`)
    }
    setShowForm(false)
    fetchStops()
  }

  async function deleteStop(id) {
    if (!confirm('Delete this stop?')) return
    try {
      await apiDeleteStop(id)
    } catch (err) {
      alert(`Couldn't delete stop: ${err.message}`)
    }
    fetchStops()
  }

  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }))

  function addLoc(d) {
    setDayLocations(prev => ({ ...prev, [d]: [...(prev[d] || []), { name: '', lat: '', lng: '' }] }))
  }
  function removeLoc(d, i) {
    setDayLocations(prev => ({ ...prev, [d]: (prev[d] || []).filter((_, j) => j !== i) }))
  }
  function updateLoc(d, i, key, value) {
    setDayLocations(prev => ({
      ...prev,
      [d]: (prev[d] || []).map((l, j) => {
        if (j !== i) return l
        // Accept a pasted "lat, lng" pair (Google Maps copy format) in either coordinate field
        const pair = (key === 'lat' || key === 'lng') && value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
        return pair ? { ...l, lat: pair[1], lng: pair[2] } : { ...l, [key]: value }
      }),
    }))
  }
  const inputCls = 'w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300'
  const mapStops = stops.filter(s => s.lat && s.lng)
  const dayPoints = collectDayPoints(stops)

  return (
    <div>
      {trip && <TripOverview trip={trip} onSave={onSaveOverview} />}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-1">
          <h3 className="font-semibold text-stone-800 mr-2">Stops</h3>
          {['timeline', 'map'].map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`px-3 py-1 rounded-lg text-sm capitalize transition-colors ${view === v ? 'bg-sky-100 text-sky-800 font-medium' : 'text-stone-500 hover:bg-stone-100'}`}
            >{v}</button>
          ))}
        </div>
        <button onClick={openNew} className="flex items-center gap-1.5 text-sky-700 bg-sky-50 hover:bg-sky-100 font-medium px-3 py-2 sm:py-1.5 rounded-lg text-sm transition-colors">
          <Plus size={14} /> Add stop
        </button>
      </div>

      {view === 'map' ? (
        <TripMap stops={mapStops} dayPoints={dayPoints} />
      ) : stops.length === 0 ? (
        <div className="text-center py-16 text-stone-400">
          <MapPin size={32} className="mx-auto mb-3 opacity-40" />
          <p>No stops yet. Add your first destination.</p>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-3 sm:left-4 top-0 bottom-0 w-px bg-sky-100" />
          <div className="space-y-4">
            {stops.map((stop, i) => {
              const days = getDays(stop.start_date, stop.end_date)
              const acts = parseActivities(stop.activities, stop.start_date)
              const locs = parseDayLocations(stop.day_locations)
              const multiDay = days.length > 1
              return (
                <div key={stop.id} className="relative pl-9 sm:pl-12">
                  <div className="absolute left-0.5 sm:left-2 top-4 w-5 h-5 rounded-full bg-sky-600 text-white text-xs flex items-center justify-center font-medium">
                    {i + 1}
                  </div>
                  <div className="group bg-white border border-stone-200 rounded-xl p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-stone-400 font-medium">{formatDateRange(stop.start_date, stop.end_date)}</p>
                        <h3 className="font-semibold text-stone-800 mt-0.5 flex items-center gap-1">
                          <MapPin size={14} className="text-sky-500 shrink-0" />{stop.destination}
                        </h3>
                      </div>
                      <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button onClick={() => openEdit(stop)} className="p-2 sm:p-1.5 text-stone-400 hover:text-sky-700 rounded-lg hover:bg-sky-50"><Pencil size={14} /></button>
                        <button onClick={() => deleteStop(stop.id)} className="p-2 sm:p-1.5 text-stone-400 hover:text-red-500 rounded-lg hover:bg-red-50"><Trash2 size={14} /></button>
                      </div>
                    </div>
                    <div className="mt-3 space-y-3 text-sm">
                      {(stop.activities || Object.keys(locs).length > 0) && (
                        multiDay ? (
                          <div className="space-y-3">
                            {days.map((d, di) => (acts[d]?.trim() || locs[d]?.length) ? (
                              <div key={d}>
                                <p className="text-xs font-semibold text-stone-500 mb-1">{dayLabel(d, di)}</p>
                                <DayLocationChips locations={locs[d]} />
                                {acts[d]?.trim() && <MarkdownContent source={acts[d]} />}
                              </div>
                            ) : null)}
                          </div>
                        ) : (
                          <div>
                            <DayLocationChips locations={locs[days[0]]} />
                            {stop.activities && <MarkdownContent source={Object.values(acts)[0]} />}
                          </div>
                        )
                      )}
                      {stop.hotel && (
                        <div>
                          <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-0.5">Hotel</p>
                          <MarkdownContent source={stop.hotel} />
                        </div>
                      )}
                      {stop.transportation && (
                        <div>
                          <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-0.5">Transport</p>
                          <MarkdownContent source={stop.transportation} />
                        </div>
                      )}
                      {stop.food && (
                        <div>
                          <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-0.5">Food</p>
                          <MarkdownContent source={stop.food} />
                        </div>
                      )}
                      {stop.notes && (
                        <div>
                          <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-0.5">Notes</p>
                          <MarkdownContent source={stop.notes} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-start justify-center sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white sm:rounded-2xl shadow-lg px-4 pt-5 sm:p-6 w-full max-w-2xl min-h-full sm:min-h-0 sm:my-auto">
            <h2 className="text-lg font-semibold text-stone-800 mb-4">{editing ? 'Edit stop' : 'Add stop'}</h2>
            <form onSubmit={saveStop} className="space-y-4">
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="text-xs text-stone-500">Start date *</label>
                  <input type="date" value={form.start_date} onChange={e => handleDateChange('start_date', e.target.value)} required className={inputCls} />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-stone-500">End date</label>
                  <input type="date" value={form.end_date ?? ''} onChange={e => handleDateChange('end_date', e.target.value)} min={form.start_date || undefined} className={inputCls} />
                </div>
              </div>
              <input placeholder="Destination *" value={form.destination} onChange={e => set('destination', e.target.value)} required className={inputCls} />
              <div className="flex gap-2">
                <input placeholder="Latitude (e.g. 35.6762)" inputMode="decimal" value={form.lat ?? ''} onChange={e => set('lat', e.target.value)} className={inputCls + ' min-w-0'} />
                <input placeholder="Longitude (e.g. 139.6503)" inputMode="decimal" value={form.lng ?? ''} onChange={e => set('lng', e.target.value)} className={inputCls + ' min-w-0'} />
              </div>
              <p className="text-xs text-stone-400 -mt-2">Tip: right-click on maps.google.com to copy coordinates. Paste "lat, lng" into a day location's Lat field to fill both. Locations without valid coordinates aren't saved.</p>

              {getDays(form.start_date, form.end_date).length > 0 && (
                <div className="space-y-3">
                  <label className="text-xs font-medium text-stone-500">Activities</label>
                  {getDays(form.start_date, form.end_date).map((d, di) => (
                    <div key={d}>
                      <p className="text-xs font-semibold text-stone-500 mb-1">{dayLabel(d, di)}</p>
                      <MarkdownEditor
                        value={dayActivities[d] ?? ''}
                        onChange={v => setDayActivities(prev => ({ ...prev, [d]: v }))}
                        placeholder="- Visit Senso-ji Temple&#10;- Tsukiji fish market"
                        height={120}
                      />
                      <div className="mt-2 space-y-1.5">
                        {(dayLocations[d] || []).map((loc, li) => (
                          <div key={li} className="flex flex-wrap sm:flex-nowrap gap-1.5 items-center bg-stone-50 sm:bg-transparent rounded-lg p-1.5 sm:p-0">
                            <MapPin size={14} className="hidden sm:block text-red-500 shrink-0" />
                            <input placeholder="Place name" value={loc.name} onChange={e => updateLoc(d, li, 'name', e.target.value)} className={inputCls + ' w-full sm:w-auto sm:flex-[2]'} />
                            <input placeholder="Lat" inputMode="decimal" value={loc.lat} onChange={e => updateLoc(d, li, 'lat', e.target.value)} className={inputCls + ' flex-1 min-w-0 ' + (loc.lat !== '' && !isValidLoc(loc) ? 'border-red-300' : '')} />
                            <input placeholder="Lng" inputMode="decimal" value={loc.lng} onChange={e => updateLoc(d, li, 'lng', e.target.value)} className={inputCls + ' flex-1 min-w-0 ' + (loc.lng !== '' && !isValidLoc(loc) ? 'border-red-300' : '')} />
                            <button type="button" onClick={() => removeLoc(d, li)} className="p-2 sm:p-1.5 text-stone-400 hover:text-red-500 rounded-lg hover:bg-stone-100 shrink-0"><X size={14} /></button>
                          </div>
                        ))}
                        <button type="button" onClick={() => addLoc(d)} className="flex items-center gap-1 text-xs text-sky-600 hover:text-sky-800 py-1">
                          <Plus size={12} /> Add location
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showHotel && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-stone-500">Hotel / lodging</label>
                    <button type="button" onClick={() => { setShowHotel(false); set('hotel', '') }} className="flex items-center gap-0.5 text-xs text-stone-400 hover:text-red-500 py-1"><X size={12} /> Remove</button>
                  </div>
                  <MarkdownEditor value={form.hotel ?? ''} onChange={v => set('hotel', v)} placeholder="e.g. [Park Hyatt Tokyo](https://...)" height={90} />
                </div>
              )}
              {showTransport && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-stone-500">Transportation</label>
                    <button type="button" onClick={() => { setShowTransport(false); set('transportation', '') }} className="flex items-center gap-0.5 text-xs text-stone-400 hover:text-red-500 py-1"><X size={12} /> Remove</button>
                  </div>
                  <MarkdownEditor value={form.transportation ?? ''} onChange={v => set('transportation', v)} placeholder="e.g. Shinkansen Tokyo → Kyoto" height={90} />
                </div>
              )}
              {showFood && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-stone-500">Food</label>
                    <button type="button" onClick={() => { setShowFood(false); set('food', '') }} className="flex items-center gap-0.5 text-xs text-stone-400 hover:text-red-500 py-1"><X size={12} /> Remove</button>
                  </div>
                  <MarkdownEditor value={form.food ?? ''} onChange={v => set('food', v)} placeholder="Restaurants, dishes to try… e.g. **Ichiran** ramen, Tsukiji outer market" height={90} />
                </div>
              )}
              {showNotes && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-stone-500">Notes</label>
                    <button type="button" onClick={() => { setShowNotes(false); set('notes', '') }} className="flex items-center gap-0.5 text-xs text-stone-400 hover:text-red-500 py-1"><X size={12} /> Remove</button>
                  </div>
                  <MarkdownEditor value={form.notes ?? ''} onChange={v => set('notes', v)} placeholder="Any other notes..." height={110} />
                </div>
              )}
              {(!showHotel || !showTransport || !showFood || !showNotes) && (
                <div className="flex flex-wrap gap-2">
                  {!showHotel && (
                    <button type="button" onClick={() => setShowHotel(true)} className="flex items-center gap-1 text-xs text-sky-700 border border-dashed border-sky-300 hover:bg-sky-50 rounded-full px-3 py-1.5">
                      <Plus size={12} /> Hotel / lodging
                    </button>
                  )}
                  {!showTransport && (
                    <button type="button" onClick={() => setShowTransport(true)} className="flex items-center gap-1 text-xs text-sky-700 border border-dashed border-sky-300 hover:bg-sky-50 rounded-full px-3 py-1.5">
                      <Plus size={12} /> Transportation
                    </button>
                  )}
                  {!showFood && (
                    <button type="button" onClick={() => setShowFood(true)} className="flex items-center gap-1 text-xs text-sky-700 border border-dashed border-sky-300 hover:bg-sky-50 rounded-full px-3 py-1.5">
                      <Plus size={12} /> Food
                    </button>
                  )}
                  {!showNotes && (
                    <button type="button" onClick={() => setShowNotes(true)} className="flex items-center gap-1 text-xs text-sky-700 border border-dashed border-sky-300 hover:bg-sky-50 rounded-full px-3 py-1.5">
                      <Plus size={12} /> Notes
                    </button>
                  )}
                </div>
              )}

              <div className="sticky bottom-0 -mx-4 sm:mx-0 px-4 sm:px-0 pt-3 pb-safe sm:pb-0 bg-white/95 backdrop-blur border-t border-stone-100 sm:border-0 flex gap-2">
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2.5 sm:py-2 rounded-lg border border-stone-300 text-sm text-stone-600 hover:bg-stone-50">Cancel</button>
                <button type="submit" className="flex-1 py-2.5 sm:py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
