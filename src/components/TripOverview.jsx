import { useState } from 'react'
import { Compass, Plane, BedDouble, Pencil } from 'lucide-react'
import MarkdownEditor from './MarkdownEditor'
import MarkdownContent from './MarkdownContent'

// Trip-level details shown above the stops: overall destination, transportation, lodging.
// Stored on the trip as `overview: { destination, transportation, lodging }` (markdown).
const SECTIONS = [
  { key: 'destination', label: 'Destination', Icon: Compass, placeholder: 'Where the trip goes, highlights, the overall plan…' },
  { key: 'transportation', label: 'Transportation', Icon: Plane, placeholder: 'Flights, trains, rental car… e.g. **UA 837** SFO → NRT, Dec 20 11:05' },
  { key: 'lodging', label: 'Hotel / lodging', Icon: BedDouble, placeholder: 'Where you stay, confirmation numbers, check-in times…' },
]

export default function TripOverview({ trip, onSave, readOnly = false }) {
  const overview = trip.overview || {}
  const hasContent = SECTIONS.some(s => overview[s.key]?.trim())
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)

  if (readOnly && !hasContent) return null

  function start() {
    setDraft(Object.fromEntries(SECTIONS.map(s => [s.key, overview[s.key] || ''])))
    setEditing(true)
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(Object.fromEntries(SECTIONS.map(s => [s.key, draft[s.key].trim()])))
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
        {SECTIONS.map(({ key, label, Icon, placeholder }) => (
          <div key={key}>
            <label className="flex items-center gap-1.5 text-xs font-medium text-stone-500 uppercase tracking-wide mb-1">
              <Icon size={13} className="text-sky-500" /> {label}
            </label>
            <MarkdownEditor value={draft[key]} onChange={v => setDraft(d => ({ ...d, [key]: v }))} placeholder={placeholder} height={110} />
          </div>
        ))}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm text-stone-600 hover:bg-stone-50">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    )
  }

  if (!hasContent) {
    return (
      <button onClick={start}
        className="w-full mb-5 border border-dashed border-sky-300 rounded-xl p-4 text-left text-sm text-stone-500 hover:border-sky-400 hover:bg-sky-50/50 transition-colors">
        <span className="font-medium text-sky-700">+ Add trip overview</span>
        <span className="block text-xs text-stone-400 mt-0.5">Overall destination, transportation and hotel / lodging for the whole trip</span>
      </button>
    )
  }

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-3 sm:p-4 mb-5 group">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-stone-800">Trip overview</h3>
        {!readOnly && (
          <button onClick={start} title="Edit overview" className="p-2 sm:p-1.5 text-stone-400 hover:text-sky-700 rounded-lg hover:bg-sky-50"><Pencil size={14} /></button>
        )}
      </div>
      <div className="grid gap-3 sm:gap-4 sm:grid-cols-3 text-sm">
        {SECTIONS.filter(s => overview[s.key]?.trim()).map(({ key, label, Icon }) => (
          <div key={key} className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-400 uppercase tracking-wide mb-1">
              <Icon size={13} className="text-sky-500" /> {label}
            </p>
            <MarkdownContent source={overview[key]} />
          </div>
        ))}
      </div>
    </div>
  )
}
