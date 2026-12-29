import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useEffect, useState } from 'react'
import { parseDayLocations, isValidLoc } from '../lib/dayLocations'

// Numbered pin in the stop's colour (white ring so neighbouring pins stay readable).
function NumberedIcon(number, color) {
  return L.divIcon({
    className: '',
    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 40" width="28" height="40">
      <line x1="14" y1="24" x2="14" y2="39" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="14" cy="13" r="12" fill="${color}" stroke="white" stroke-width="2"/>
      <text x="14" y="17.5" text-anchor="middle" fill="white" font-size="11" font-weight="700" font-family="system-ui">${number}</text>
    </svg>`,
    iconSize: [28, 40],
    iconAnchor: [14, 40],
    popupAnchor: [0, -42],
  })
}

function FitBounds({ points }) {
  const map = useMap()
  const key = points.map(p => p.join(',')).join(';')
  useEffect(() => {
    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 14 })
    }
  }, [key])
  return null
}

function InvalidateOnResize({ height }) {
  const map = useMap()
  useEffect(() => {
    setTimeout(() => map.invalidateSize(), 0)
  }, [height])
  return null
}

// Each stop gets its own colour for its pins and the line joining its places.
const LINE_COLORS = ['#0284c7', '#db2777', '#16a34a', '#d97706', '#7c3aed', '#0d9488', '#dc2626', '#4f46e5']
// Tied to the stop number so a stop keeps its colour when other stops gain or lose locations.
const colorOf = number => LINE_COLORS[(number - 1) % LINE_COLORS.length]

// Places per stop, in visit order: its day locations, or (older stops) the stop's own coordinates.
function stopGroups(stops) {
  return stops.map((stop, i) => {
    const byDay = parseDayLocations(stop.day_locations)
    const places = Object.keys(byDay).sort().flatMap(date =>
      (byDay[date] || []).filter(isValidLoc).map(l => ({ name: l.name, lat: Number(l.lat), lng: Number(l.lng), date })))
    if (!places.length && stop.lat != null && stop.lng != null && stop.lat !== '' && stop.lng !== '') {
      places.push({ name: '', lat: Number(stop.lat), lng: Number(stop.lng), date: stop.start_date })
    }
    return { stop, number: i + 1, places }
  }).filter(g => g.places.length)
}

const fmtDay = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '')

// `stops`: all of the trip's stops in timeline order (numbers match the timeline badges).
export default function TripMap({ stops }) {
  const [height, setHeight] = useState(() => (window.innerWidth < 640 ? 300 : 384))

  // Drag handle works with mouse, touch and pen (pointer events).
  function startResize(e) {
    e.preventDefault()
    const startY = e.clientY
    const startH = height
    function onMove(ev) { setHeight(Math.max(180, Math.min(900, startH + ev.clientY - startY))) }
    function onUp() {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onUp)
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onUp)
  }

  const groups = stopGroups(stops)
  if (!groups.length) {
    return (
      <div className="h-80 bg-stone-100 rounded-xl flex items-center justify-center text-stone-400 text-sm text-center px-6">
        Add the places you visit under each stop's days to see them on the map
      </div>
    )
  }

  const allPoints = groups.flatMap(g => g.places.map(p => [p.lat, p.lng]))

  return (
    <div className="isolate rounded-xl overflow-hidden border border-stone-200 select-none" style={{ height }}>
      <div className="h-full relative">
        <MapContainer center={allPoints[0]} zoom={5} className="h-full w-full">
          <TileLayer
            attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds points={allPoints} />
          <InvalidateOnResize height={height} />
          {groups.map(g => g.places.length > 1 && (
            <Polyline key={`line-${g.stop.id}`} positions={g.places.map(p => [p.lat, p.lng])}
              pathOptions={{ color: colorOf(g.number), weight: 3, opacity: 0.8, dashArray: '6 5' }} />
          ))}
          {groups.flatMap(g => g.places.map((p, pi) => (
            <Marker key={`${g.stop.id}-${pi}`} position={[p.lat, p.lng]} icon={NumberedIcon(g.number, colorOf(g.number))}>
              <Popup maxWidth={220}>
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold">{p.name || g.stop.destination}</p>
                  <p className="text-stone-500 text-xs">Stop {g.number} · {g.stop.destination}</p>
                  {p.date && <p className="text-stone-400 text-xs">{fmtDay(p.date)}</p>}
                </div>
              </Popup>
            </Marker>
          )))}
        </MapContainer>

        {/* Drag-to-resize handle */}
        <div
          onPointerDown={startResize}
          style={{ touchAction: 'none' }}
          className="absolute bottom-0 left-0 right-0 h-5 sm:h-3 flex items-center justify-center cursor-ns-resize bg-white/70 hover:bg-white/90 transition-colors z-[1000]"
          title="Drag to resize"
        >
          <div className="w-10 h-1 rounded-full bg-stone-400" />
        </div>
      </div>
    </div>
  )
}
