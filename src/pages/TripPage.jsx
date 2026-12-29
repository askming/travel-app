import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTripBySlug, updateTrip } from '../lib/api'
import { ArrowLeft, Pencil, Check, X, Globe, Lock, Copy, CheckCheck } from 'lucide-react'
import TripWatermark from '../components/TripWatermark'
import ItineraryTab from '../components/ItineraryTab'
import DiaryTab from '../components/DiaryTab'
import EmojiPicker from '../components/EmojiPicker'

export default function TripPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [trip, setTrip] = useState(null)
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'itinerary')
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    getTripBySlug(slug).then(setTrip)
  }, [slug])

  function startEdit() {
    // Dates and destination are edited in the Trip overview card; the header edits only icon and title.
    setEditForm({ title: trip.title, cover_emoji: trip.cover_emoji })
    setEditing(true)
  }

  async function saveEdit(e) {
    e.preventDefault()
    try {
      const data = await updateTrip(trip.id, editForm)
      setTrip(data)
      setEditing(false)
      if (data.slug !== slug) navigate(`/trips/${data.slug}`, { replace: true })
    } catch (err) {
      alert(`Couldn't save trip: ${err.message}`)
    }
  }

  async function togglePublic() {
    try {
      setTrip(await updateTrip(trip.id, { is_public: !trip.is_public }))
    } catch (err) {
      alert(`Couldn't change sharing: ${err.message}`)
    }
  }

  function copyShareLink() {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}share/${trip.slug}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!trip) return null

  const shareUrl = `${window.location.origin}${import.meta.env.BASE_URL}share/${trip.slug}`

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="relative overflow-hidden bg-white border-b border-stone-200 px-4 sm:px-6 pt-4">
        {/* Trip landmark in the blank centre-right of the top bar */}
        <div className="absolute top-0 right-[2%] sm:right-[10%] h-full max-h-[190px] w-[80%] sm:w-[60%] pointer-events-none">
          <TripWatermark watermark={trip.watermark} header />
        </div>
        <div className="relative">
        <div className="flex items-center gap-3 mb-3">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 text-stone-500 hover:text-sky-700 text-sm py-1">
            <ArrowLeft size={16} /> All trips
          </button>
        </div>

        {editing ? (
          <form onSubmit={saveEdit} className="flex flex-col sm:flex-row items-start gap-3">
            <EmojiPicker value={editForm.cover_emoji} onChange={e => setEditForm(f => ({ ...f, cover_emoji: e }))} />
            <div className="flex-1 space-y-2">
              <input value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} required placeholder="Trip title"
                className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-300" />
              <div className="flex gap-2">
                <button type="submit" className="flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-medium hover:bg-sky-700"><Check size={13} /> Save</button>
                <button type="button" onClick={() => setEditing(false)} className="flex items-center gap-1 px-3 py-1.5 border border-stone-300 text-stone-600 rounded-lg text-xs hover:bg-stone-50"><X size={13} /> Cancel</button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex items-center gap-3 group">
            <span className="text-3xl leading-none">{trip.cover_emoji}</span>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold text-stone-800 break-words">{trip.title}</h1>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-end sm:items-center gap-1 sm:gap-2 shrink-0">
              <button onClick={togglePublic}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${trip.is_public ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'}`}>
                {trip.is_public ? <Globe size={11} /> : <Lock size={11} />}
                {trip.is_public ? 'Public' : 'Private'}
              </button>
              <button onClick={startEdit} className="p-2 sm:p-1.5 text-stone-400 hover:text-sky-700 rounded-lg hover:bg-sky-50 opacity-0 group-hover:opacity-100 transition-opacity" title="Edit trip">
                <Pencil size={15} />
              </button>
            </div>
          </div>
        )}

        {trip.is_public && (
          <div className="mt-3 flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
            <p className="text-xs text-green-700 truncate flex-1">{shareUrl}</p>
            <button onClick={copyShareLink} className="flex items-center gap-1 text-xs text-green-700 hover:text-green-900 font-medium shrink-0 py-1">
              {copied ? <><CheckCheck size={13} /> Copied!</> : <><Copy size={13} /> Copy</>}
            </button>
          </div>
        )}

        <nav className="flex gap-6 mt-4">
          {['itinerary', 'diary'].map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 sm:flex-none pb-2.5 pt-1 border-b-2 text-sm font-medium capitalize transition-colors ${tab === t ? 'border-sky-500 text-sky-700' : 'border-transparent text-stone-500 hover:text-sky-700 hover:border-sky-200'}`}>{t}</button>
          ))}
        </nav>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {tab === 'itinerary'
          ? <ItineraryTab tripId={trip.id} trip={trip} onSaveOverview={async fields => setTrip(await updateTrip(trip.id, fields))} />
          : <DiaryTab tripId={trip.id} tripSlug={trip.slug} />
        }
      </main>
    </div>
  )
}
