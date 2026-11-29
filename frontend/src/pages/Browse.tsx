import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { COLORS, getCategories, getItems, getLocations, type Item, type Option } from '../api/client'
import ItemCard from '../components/ItemCard'

const select = 'h-12 bg-white border border-line rounded-lg px-4 text-base outline-none focus:border-primary'
const TYPES = [
  { value: 'found', label: 'Found items' },
  { value: 'lost', label: 'Lost reports' },
  { value: 'all', label: 'All' },
]

export default function Browse() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''

  const [items, setItems] = useState<Item[] | null>(null)
  const [categories, setCategories] = useState<Option[]>([])
  const [locations, setLocations] = useState<Option[]>([])
  const [type, setType] = useState('found')
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [color, setColor] = useState('')

  useEffect(() => {
    getItems().then(setItems)
    getCategories().then(setCategories)
    getLocations().then(setLocations)
  }, [])

  function setSearch(value: string) {
    setParams(value ? { q: value } : {}, { replace: true })
  }

  function clearFilters() {
    setSearch('')
    setCategory('')
    setLocation('')
    setColor('')
  }

  const text = q.trim().toLowerCase()
  const shown = (items ?? []).filter((i) => {
    if (i.status === 'returned' || i.status === 'closed') return false
    if (type !== 'all' && i.item_type !== type) return false
    if (category && i.category_id !== Number(category)) return false
    if (location && i.location_id !== Number(location)) return false
    if (color && i.color !== color) return false
    if (!text) return true
    return [i.title, i.description, i.category_name, i.location_name, i.brand]
      .some((v) => v?.toLowerCase().includes(text))
  })

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-8">
      <h1 className="text-[32px] font-semibold">Browse items</h1>
      <p className="text-muted">Look through items that were found on campus.</p>

      <div className="flex gap-2 mt-6">
        {TYPES.map((t) => (
          <button
            key={t.value}
            onClick={() => setType(t.value)}
            className={`h-10 px-4 rounded-full text-sm font-medium border ${
              type === t.value ? 'bg-primary text-white border-primary' : 'bg-card text-muted border-line'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex gap-3 mt-4">
        <input
          className={`${select} flex-1`}
          placeholder="Search by name, place or brand"
          value={q}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className={select} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className={select} value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">All locations</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select className={select} value={color} onChange={(e) => setColor(e.target.value)}>
          <option value="">All colors</option>
          {COLORS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {items === null ? (
        <p className="text-muted mt-10">Loading items...</p>
      ) : shown.length === 0 ? (
        <div className="bg-card border border-line rounded-2xl p-10 text-center mt-8">
          <p className="font-semibold">No items match your search.</p>
          <button onClick={clearFilters} className="text-primary font-medium mt-2">Clear filters</button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted mt-6">{shown.length} item{shown.length === 1 ? '' : 's'}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6 mt-3">
            {shown.map((i) => <ItemCard key={i.item_id} item={i} />)}
          </div>
        </>
      )}
    </main>
  )
}