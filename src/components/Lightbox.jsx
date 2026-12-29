import { useState, useEffect, useCallback, useRef } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'

export default function Lightbox({ photos, startIndex, onClose }) {
  const [index, setIndex] = useState(startIndex)
  const prev = useCallback(() => setIndex(i => (i - 1 + photos.length) % photos.length), [photos.length])
  const next = useCallback(() => setIndex(i => (i + 1) % photos.length), [photos.length])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, onClose])

  // Stop the page behind from scrolling while the viewer is open.
  useEffect(() => {
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = old }
  }, [])

  // Swipe left/right to change photo; swipe down to close.
  const touch = useRef(null)
  function onTouchStart(e) { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY } }
  function onTouchEnd(e) {
    if (!touch.current) return
    const t = e.changedTouches[0]
    const dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(); else prev() }
    else if (dy > 80 && Math.abs(dy) > Math.abs(dx)) onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center" onClick={onClose} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <button onClick={onClose} className="absolute top-[max(1rem,env(safe-area-inset-top))] right-3 sm:right-4 text-white/80 hover:text-white p-2" aria-label="Close"><X size={26} /></button>
      <p className="absolute top-[max(1.5rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 text-white/60 text-sm">{index + 1} / {photos.length}</p>
      {photos.length > 1 && (
        <button onClick={e => { e.stopPropagation(); prev() }} className="absolute left-1 sm:left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors">
          <ChevronLeft size={32} />
        </button>
      )}
      <img src={photos[index].url} alt="" className="max-w-full sm:max-w-[90vw] max-h-[85vh] sm:max-h-[90vh] object-contain select-none" onClick={e => e.stopPropagation()} />
      {photos.length > 1 && (
        <button onClick={e => { e.stopPropagation(); next() }} className="absolute right-1 sm:right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors">
          <ChevronRight size={32} />
        </button>
      )}
    </div>
  )
}
