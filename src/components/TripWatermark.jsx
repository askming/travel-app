import { LANDMARKS } from '../lib/landmarks'

// Large, faint landmark (or map outline) behind a trip card, clipped by the card edges.
//  - `anchor` landmarks are scaled past the card and keep their most recognisable part in view.
//  - `place` landmarks fit a `focus` box (the part that must stay whole) to `size`% of the card height,
//    optionally tilted by `rotate` degrees; anything outside the focus box (scenery) spills past the edges.
// `fit` draws the whole landmark inside its box instead (picker thumbnails).
// `header` (trip page top bar): fitted landmarks fill ~1.2× the bar height and sit on the bottom edge,
// spilling past it the way the anchored ones (Fuji, Hollywood) do.
const PLACEMENT = {
  tall: { top: '-16%', height: '170%' },
  bottom: { bottom: '-45%', height: '200%' },
  center: { top: '50%', height: '230%', transform: 'translateY(-46%)' },
  map: { top: '50%', height: '190%', transform: 'translateY(-50%)' },
}

function Layers({ layers }) {
  return layers.map((l, i) => l.text ? (
    <text key={i} x={l.x} y={l.y} fontSize={l.size} fontWeight="900" letterSpacing="3" fill="currentColor"
      style={{ fontFamily: 'Impact, "Arial Black", sans-serif' }}>{l.text}</text>
  ) : l.stroke ? (
    <path key={i} d={l.d} transform={l.t} fill="none" stroke="currentColor" strokeWidth={l.stroke} strokeDasharray={l.dash} strokeLinecap="butt" opacity={l.o ?? 1} />
  ) : (
    <path key={i} d={l.d} transform={l.t} fill="currentColor" fillRule={l.holes ? 'evenodd' : 'nonzero'} opacity={l.o ?? 1} />
  ))
}

const FAINT = 'text-sky-900 opacity-[0.14] group-hover:opacity-[0.2] transition-opacity pointer-events-none'

export default function TripWatermark({ watermark, fit = false, header = false }) {
  if (!watermark) return null
  const landmark = watermark.kind === 'landmark' ? LANDMARKS[watermark.id] : null
  const isMap = !landmark && watermark.path
  if (!landmark && !isMap) return null
  const [w, h] = landmark ? landmark.viewBox : [watermark.w, watermark.h]
  const content = isMap ? <path d={watermark.path} fill="currentColor" /> : <Layers layers={landmark.layers} />

  if (fit) {
    return (
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"
        className="absolute inset-1 w-[calc(100%-0.5rem)] h-[calc(100%-0.5rem)] text-sky-900 pointer-events-none">
        {content}
      </svg>
    )
  }

  if (landmark?.place) {
    const { focus = [0, 0, w, h], size = 95, rotate = 0, right = 4, dy = 0 } = landmark.place
    const [fx, fy, fw, fh] = focus
    const box = !header
      ? { top: `calc(50% + ${dy}%)`, height: `${size}%`, transform: `translateY(-50%) rotate(${rotate}deg)` }
      : rotate
        ? { top: '50%', height: `${size * 1.15}%`, transform: `translateY(-50%) rotate(${rotate}deg)` }
        : { bottom: '-10%', height: '120%' }
    return (
      <div aria-hidden="true" className={`absolute ${FAINT}`}
        style={{ right: `${right}%`, aspectRatio: `${fw} / ${fh}`, ...box }}>
        <svg viewBox={`${fx} ${fy} ${fw} ${fh}`} preserveAspectRatio="xMidYMid meet" overflow="visible" className="w-full h-full">
          {content}
        </svg>
      </div>
    )
  }

  const place = PLACEMENT[landmark ? landmark.anchor : 'map']
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"
      className={`absolute right-[4%] ${FAINT}`} style={{ ...place, width: 'auto', aspectRatio: `${w} / ${h}` }}>
      {content}
    </svg>
  )
}
