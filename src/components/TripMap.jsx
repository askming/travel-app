import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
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

function FitBounds({ stops }) {
  const map = useMap()
  useEffect(() => {
    if (stops.length > 0) {
      const bounds = L.latLngBounds(stops.map(s => [s.lat, s.lng]))
      map.fitBounds(bounds, { padding: [40, 40] })
    }
  }, [stops])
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

export default function TripMap({ stops }) {
  const [height, setHeight] = useState(384)

  function startResize(e) {
    e.preventDefault()
    const startY = e.clientY
    const startH = height
    function onMove(e) { setHeight(Math.max(180, Math.min(900, startH + e.clientY - startY))) }
    function onUp() {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  if (stops.length === 0) {
    return (
      <div className="h-80 bg-stone-100 rounded-xl flex items-center justify-center text-stone-400 text-sm">
        Add stops with coordinates to see the map
      </div>
    )
  }

  const polyline = stops.map(s => [s.lat, s.lng])

  return (
    <div className="rounded-xl overflow-hidden border border-stone-200 select-none" style={{ height }}>
      <div className="h-full relative">
        <MapContainer center={[stops[0].lat, stops[0].lng]} zoom={5} className="h-full w-full">
          <TileLayer
            attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds stops={stops} />
          <InvalidateOnResize height={height} />
          {stops.length > 1 && <Polyline positions={polyline} pathOptions={{ color: '#1c1917', weight: 2, dashArray: '6 4' }} />}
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
          onMouseDown={startResize}
          className="absolute bottom-0 left-0 right-0 h-3 flex items-center justify-center cursor-ns-resize bg-white/70 hover:bg-white/90 transition-colors z-[1000]"
          title="Drag to resize"
        >
          <div className="w-10 h-1 rounded-full bg-stone-400" />
        </div>
      </div>
    </div>
  )
}
