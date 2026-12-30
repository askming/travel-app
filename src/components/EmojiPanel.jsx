import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import emojiData from 'emojilib/emojis.json'

// Searchable emoji grid (emojilib: names, keywords, categories). The data is already in the
// bundle via remark-emoji, so importing it here adds nothing.
const CATEGORIES = [
  ['travel_and_places', '✈️', 'Travel'],
  ['food_and_drink', '🍜', 'Food'],
  ['activity', '⚽', 'Activities'],
  ['animals_and_nature', '🌸', 'Nature'],
  ['people', '😀', 'Smileys & people'],
  ['objects', '💡', 'Objects'],
  ['symbols', '❤️', 'Symbols'],
  ['flags', '🏳️', 'Flags'],
]

const EMOJIS = Object.entries(emojiData).map(([name, v]) => ({
  name, char: v.char, category: v.category, words: [name, ...(v.keywords || [])].join(' ').replace(/_/g, ' '),
}))

export default function EmojiPanel({ onPick }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('travel_and_places')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? EMOJIS.filter(e => e.words.includes(q)).slice(0, 120) : EMOJIS.filter(e => e.category === category)
  }, [query, category])

  return (
    <div className="w-72 max-w-[calc(100vw-2rem)] bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden">
      <div className="p-2 border-b border-stone-100">
        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-stone-50 border border-stone-200 focus-within:ring-2 focus-within:ring-sky-300">
          <Search size={13} className="text-stone-400 shrink-0" />
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search emoji… (beach, ramen, train)"
            className="flex-1 min-w-0 bg-transparent text-sm outline-none" />
        </div>
      </div>
      {!query && (
        <div className="flex px-1 pt-1 border-b border-stone-100">
          {CATEGORIES.map(([key, icon, label]) => (
            <button key={key} type="button" title={label} onClick={() => setCategory(key)}
              className={`flex-1 py-1.5 text-base rounded-t-md border-b-2 transition-colors ${category === key ? 'border-sky-500 bg-sky-50' : 'border-transparent hover:bg-stone-50'}`}>{icon}</button>
          ))}
        </div>
      )}
      <div className="h-52 overflow-y-auto p-1.5">
        {shown.length === 0 ? (
          <p className="text-xs text-stone-400 text-center py-8">No emoji found</p>
        ) : (
          <div className="grid grid-cols-8 gap-0.5">
            {shown.map(e => (
              <button key={e.name} type="button" title={e.name.replace(/_/g, ' ')} onClick={() => onPick(e.char)}
                className="text-xl leading-none p-1.5 rounded-md hover:bg-sky-50 transition-colors">{e.char}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
