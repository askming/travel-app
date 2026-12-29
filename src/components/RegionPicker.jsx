import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { loadRegions } from '../lib/watermark'

// Pick countries / US states for a trip's watermark outline.
export default function RegionPicker({ value, onChange }) {
  const [labels, setLabels] = useState(null)
  const [input, setInput] = useState('')

  useEffect(() => { loadRegions().then(r => setLabels(r.map(x => x.label))) }, [])

  const q = input.trim().toLowerCase()
  const hints = labels && q
    ? labels.filter(l => l.toLowerCase().includes(q) && !value.includes(l))
        .sort((a, b) => a.toLowerCase().indexOf(q) - b.toLowerCase().indexOf(q))
        .slice(0, 8)
    : []

  function add(label) { onChange([...value, label]); setInput('') }

  return (
    <div className="relative">
      <div className="min-h-[38px] w-full px-2 py-1.5 rounded-lg border border-stone-300 flex flex-wrap gap-1.5 items-center focus-within:ring-2 focus-within:ring-stone-400">
        {value.map(l => (
          <span key={l} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800">
            {l}
            <button type="button" onClick={() => onChange(value.filter(v => v !== l))} className="hover:opacity-70"><X size={10} /></button>
          </span>
        ))}
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); if (hints[0]) add(hints[0]) }
            else if (e.key === 'Backspace' && !input && value.length) onChange(value.slice(0, -1))
          }}
          placeholder={labels ? (value.length ? '' : 'Country or US state…') : 'Loading places…'}
          disabled={!labels}
          className="flex-1 min-w-[120px] text-sm outline-none bg-transparent"
        />
      </div>
      {hints.length > 0 && (
        <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg py-1 max-h-56 overflow-y-auto">
          {hints.map(l => (
            <button key={l} type="button" onClick={() => add(l)} className="block w-full text-left px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-100">{l}</button>
          ))}
        </div>
      )}
    </div>
  )
}
