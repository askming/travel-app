import { LANDMARKS } from '../lib/landmarks'
import TripWatermark from './TripWatermark'
import RegionPicker from './RegionPicker'

// Choose a trip card's watermark: a landmark, a map of countries/states, none, or (new trips) auto.
// value: 'auto' | null | { kind: 'landmark', id } | { kind: 'map', regions: [] }
export default function BackgroundPicker({ value, onChange, allowAuto = false }) {
  const isMap = value?.kind === 'map'
  const tile = (active, onClick, children, title) => (
    <button type="button" onClick={onClick} title={title}
      className={`relative h-16 rounded-lg border overflow-hidden text-[11px] text-stone-500 flex items-end justify-center pb-1 transition-colors ${active ? 'border-sky-500 ring-2 ring-sky-200 bg-sky-50' : 'border-stone-200 hover:border-stone-400 bg-white'}`}>
      {children}
    </button>
  )

  return (
    <div>
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
        {allowAuto && tile(value === 'auto', () => onChange('auto'), <span className="mb-3 font-medium">✨ Auto</span>, 'Pick from the title and destination')}
        {tile(value === null, () => onChange(null), <span className="mb-3">None</span>, 'No watermark')}
        {Object.entries(LANDMARKS).map(([id, l]) => tile(
          value?.kind === 'landmark' && value.id === id,
          () => onChange({ kind: 'landmark', id }),
          <>
            <span className="absolute inset-x-0 top-0 bottom-4 opacity-50"><TripWatermark watermark={{ kind: 'landmark', id }} fit /></span>
            <span className="relative leading-tight truncate max-w-full px-0.5">{l.label}</span>
          </>,
          l.label,
        ))}
        {tile(isMap, () => onChange({ kind: 'map', regions: isMap ? value.regions : [] }), <span className="mb-3">🗺️ Map</span>, 'Outline of countries or US states')}
      </div>
      {isMap && (
        <div className="mt-2">
          <RegionPicker value={value.regions} onChange={regions => onChange({ kind: 'map', regions })} />
        </div>
      )}
    </div>
  )
}
