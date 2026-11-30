import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { COLORS, getCategories, getItems, getLocations, type Item, type Option } from '../api/client'
import ItemCard from '../components/ItemCard'

const chip = 'h-9 px-4 rounded-full text-sm border'
const dropdown = 'h-9 px-3 rounded-full text-sm bg-card border border-line outline-none focus:border-primary'

// The date `days` days before `from`, as YYYY-MM-DD in local time
function daysBefore(from: Date, days: number) {
  const d = new Date(from)
  d.setDate(d.getDate() - days)
  return d.toLocaleDateString('en-CA')
}

export default function Browse() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''

  const [draft, setDraft] = useState(q)
  const [items, setItems] = useState<Item[] | null>(null)
  const [categories, setCategories] = useState<Option[]>([])
  const [locations, setLocations] = useState<Option[]>([])
  const [category, setCategory] = useState(0) // 0 = all
  const [location, setLocation] = useState('')
  const [color, setColor] = useState('')
  const [sort, setSort] = useState('newest')
  const [date, setDate] = useState('') // '' = any date, otherwise number of days
  const [today] = useState(() => new Date())

  useEffect(() => {
    getItems().then(setItems)
    getCategories().then(setCategories)
    getLocations().then(setLocations)
  }, [])

  function search(e: React.FormEvent) {
    e.preventDefault()
    const value = draft.trim()
    setParams(value ? { q: value } : {})
  }

  function clearFilters() {
    setDraft('')
    setParams({})
    setCategory(0)
    setLocation('')
    setColor('')
    setDate('')
  }

  // Only found items that are still at the office
  const found = (items ?? []).filter(
    (i) => i.item_type === 'found' && i.status !== 'returned' && i.status !== 'closed',
  )

  const text = q.toLowerCase()
  const shown = found
    .filter((i) => {
      if (category && i.category_id !== category) return false
      if (location && i.location_id !== Number(location)) return false
      if (color && i.color !== color) return false
      // event_date is a day, so compare days, not hours
      if (date && i.event_date.slice(0, 10) < daysBefore(today, Number(date))) return false
      if (!text) return true
      return [i.title, i.description, i.category_name, i.location_name, i.brand, i.color]
        .some((v) => v?.toLowerCase().includes(text))
    })
    .sort((a, b) =>
      sort === 'newest' ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at),
    )

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">Browse found items</h1>
      <p className="text-muted">Items found on campus and kept at the lost-and-found office.</p>

      <form onSubmit={search} className="flex gap-3 mt-6">
        <input
          className="flex-1 h-12 bg-white border border-line rounded-lg px-4 outline-none focus:border-primary"
          placeholder="Search by item, color or place..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="bg-primary text-white font-semibold rounded-lg h-12 px-10">Search</button>
      </form>

      <div className="flex items-center gap-2 mt-5 flex-wrap">
        {[{ id: 0, name: 'All' }, ...categories].map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`${chip} ${category === c.id ? 'bg-primary text-white border-primary' : 'bg-card text-ink border-line'}`}
          >
            {c.name}
          </button>
        ))}

        <div className="ml-auto flex gap-2">
          <select className={dropdown} value={location} onChange={(e) => setLocation(e.target.value)}>
            <option value="">All locations</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select className={dropdown} value={color} onChange={(e) => setColor(e.target.value)}>
            <option value="">All colors</option>
            {COLORS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className={dropdown} value={date} onChange={(e) => setDate(e.target.value)}>
            <option value="">Any date</option>
            <option value="1">Since yesterday</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
          <select className={dropdown} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
          </select>
        </div>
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
          <p className="text-sm text-muted mt-6">Showing {shown.length} of {found.length} items</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6 mt-3">
            {shown.map((i) => <ItemCard key={i.item_id} item={i} />)}
          </div>
        </>
      )}
    </main>
  )
}