import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { getItems, type Item } from '../api/client'
import { useAuth } from '../auth/auth'
import ItemCard from '../components/ItemCard'

export default function Home() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<Item[] | null>(null)

  useEffect(() => {
    getItems().then(setItems)
  }, [])

  // Officers and admins have their own start page
  if (user?.role === 'officer' || user?.role === 'admin') return <Navigate to="/staff" replace />

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = search.trim()
    navigate(value ? `/browse?q=${encodeURIComponent(value)}` : '/browse')
  }

  const recent = (items ?? [])
    .filter((i) => i.item_type === 'found' && i.status !== 'returned' && i.status !== 'closed')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 4)

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">What are you looking for?</h1>

      <form onSubmit={submit} className="flex gap-3 mt-4">
        <input
          className="flex-1 h-12 bg-white border border-line rounded-lg px-4 outline-none focus:border-primary"
          placeholder="Search by item, color or place..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="bg-primary text-white font-semibold rounded-lg h-12 px-10">Search</button>
      </form>

      <div className="grid grid-cols-2 gap-6 mt-8">
        <Link to="/report-lost" className="bg-card border border-line rounded-2xl p-6 hover:border-primary transition-colors">
          <h2 className="text-lg font-semibold">I lost something</h2>
          <p className="text-sm text-muted mt-1">Report a lost item and we'll look for matches.</p>
        </Link>
        <Link to="/report-found" className="bg-card border border-line rounded-2xl p-6 hover:border-primary transition-colors">
          <h2 className="text-lg font-semibold">I found something</h2>
          <p className="text-sm text-muted mt-1">Post a found item and help it get back home.</p>
        </Link>
      </div>

      <div className="flex items-center justify-between mt-12">
        <h2 className="text-2xl font-semibold">Recently found items</h2>
        <Link to="/browse" className="text-sm font-medium text-primary">View all</Link>
      </div>

      {items === null ? (
        <p className="text-muted mt-6">Loading items...</p>
      ) : recent.length === 0 ? (
        <p className="text-muted mt-6">No found items yet.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6 mt-4">
          {recent.map((i) => <ItemCard key={i.item_id} item={i} />)}
        </div>
      )}
    </main>
  )
}