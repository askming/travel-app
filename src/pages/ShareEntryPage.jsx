import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getShare } from '../lib/api'
import { ArrowLeft } from 'lucide-react'
import RotatingGlobe from '../components/RotatingGlobe'
import MarkdownContent from '../components/MarkdownContent'
import Lightbox from '../components/Lightbox'
import LabelChip from '../components/LabelChip'

function PhotoGrid({ photos, onPhotoClick }) {
  if (!photos.length) return null
  return (
    <div className="grid grid-cols-3 gap-2">
      {photos.map((p, i) => (
        <button key={p.id} onClick={() => onPhotoClick(i)} className="aspect-square overflow-hidden rounded-xl">
          <img src={p.url} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
        </button>
      ))}
    </div>
  )
}

export default function ShareEntryPage() {
  const { slug, entryId } = useParams()
  const navigate = useNavigate()
  const [entry, setEntry] = useState(null)
  const [lightboxIndex, setLightboxIndex] = useState(null)

  useEffect(() => {
    // Entries are only reachable through a shared (public) trip.
    getShare(slug).then(d => setEntry(d?.entries.find(e => e.id === entryId) || null))
  }, [slug, entryId])

  if (!entry) return null
  const photos = entry.diary_photos || []

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="bg-white border-b border-stone-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center gap-3">
        <RotatingGlobe size={30} />
        <button onClick={() => navigate(`/share/${slug}?tab=diary`)} className="flex items-center gap-2 text-stone-500 hover:text-sky-700 text-sm">
          <ArrowLeft size={16} /> Back to diary
        </button>
      </header>
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
        <div>
          <p className="text-sm text-stone-400 font-medium">
            {entry.date ? new Date(entry.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''}
          </p>
          {entry.title && <h1 className="text-xl sm:text-2xl font-semibold text-stone-800 mt-1 break-words">{entry.title}</h1>}
          {entry.labels?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {entry.labels.map(l => <LabelChip key={l} label={l} />)}
            </div>
          )}
        </div>
        {entry.body && <MarkdownContent source={entry.body} />}
        {photos.length > 0 && <PhotoGrid photos={photos} onPhotoClick={setLightboxIndex} />}
      </main>
      {lightboxIndex !== null && <Lightbox photos={photos} startIndex={lightboxIndex} onClose={() => setLightboxIndex(null)} />}
    </div>
  )
}
