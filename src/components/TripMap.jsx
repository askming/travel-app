import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useEffect, useState } from 'react'

function NumberedIcon(number) {
  return L.divIcon({
    className: '',
    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 40" width="28" height="40">
      <circle cx="14" cy="13" r="12" fill="#ef4444" stroke="#b91c1c" stroke-width="1.5"/>
      <text x="14" y="18" text-anchor="middle" fill="white" font-size="11" font-weight="700" font-family="system-ui">${number}</text>
      <line x1="14" y1="25" x2="14" y2="39" stroke="#9f1239" stroke-width="2" stroke-linecap="round"/>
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

function parseActivities(raw) {
  if (!raw) return null
  try {
    const obj = JSON.parse(raw)
    if (typeof obj === 'object' && !Array.isArray(obj)) {
      return Object.values(obj).join('\n')
    }
  } catch {}
  return raw
}

function stripMd(text) {
  if (!text) return ''
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/^[-*+]\s/gm, '')
    .trim()
}

export default function TripMap({ stops, dayPoints = [] }) {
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

  if (stops.length === 0 && dayPoints.length === 0) {
    return (
      <div className="h-80 bg-stone-100 rounded-xl flex items-center justify-center text-stone-400 text-sm">
        Add stops with coordinates to see the map
      </div>
    )
  }

  const polyline = stops.map(s => [s.lat, s.lng])
  const allPoints = [...polyline, ...dayPoints.map(p => [p.lat, p.lng])]
  const fmtDay = d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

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
          {stops.length > 1 && <Polyline positions={polyline} pathOptions={{ color: '#1c1917', weight: 2, dashArray: '6 4' }} />}
          {dayPoints.map(p => (
            <CircleMarker key={p.key} center={[p.lat, p.lng]} radius={6} pathOptions={{ color: '#b91c1c', weight: 1.5, fillColor: '#f87171', fillOpacity: 0.9 }}>
              <Popup maxWidth={220}>
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold">{p.name || `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`}</p>
                  <p className="text-stone-400 text-xs">{fmtDay(p.date)} · {p.destination}</p>
                </div>
              </Popup>
            </CircleMarker>
          ))}
          {stops.map((stop, i) => {
            const activities = parseActivities(stop.activities)
            return (
              <Marker key={stop.id} position={[stop.lat, stop.lng]} icon={NumberedIcon(i + 1)}>
                <Popup maxWidth={220}>
                  <div className="text-sm space-y-1">
                    <p className="font-semibold">{stop.destination}</p>
                    {stop.start_date && (
                      <p className="text-stone-400 text-xs">
                        {new Date(stop.start_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        {stop.end_date && stop.end_date !== stop.start_date && ` – ${new Date(stop.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                      </p>
                    )}
                    {activities && (
                      <p className="text-stone-600 text-xs leading-relaxed whitespace-pre-line">{stripMd(activities)}</p>
                    )}
                    {stop.hotel && <p className="text-stone-500 text-xs">🏨 {stripMd(stop.hotel)}</p>}
                  </div>
                </Popup>
              </Marker>
            )
          })}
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
