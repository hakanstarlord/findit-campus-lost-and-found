import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAllClaims, getItems, type Claim, type ClaimStatus, type Item } from '../api/client'
import ClaimBadge from '../components/ClaimBadge'
import { formatDate } from '../utils/date'

type Tab = ClaimStatus | 'all'

const TABS: { value: Tab; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

const columns = 'grid grid-cols-[100px_minmax(0,2fr)_minmax(0,1.5fr)_120px_140px_90px] gap-4 items-center px-6'

export default function StaffClaims() {
  const [claims, setClaims] = useState<Claim[] | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('pending')
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    getAllClaims()
      .then(setClaims)
      .catch((err) => {
        setClaims([])
        setError((err as Error).message)
      })
    getItems().then(setItems)
  }, [])

  const isReturned = (itemId: number) => items.some((i) => i.item_id === itemId && i.status === 'returned')

  const count = (t: Tab) => (claims ?? []).filter((c) => t === 'all' || c.status === t).length
  const shown = (claims ?? []).filter((c) => tab === 'all' || c.status === tab)

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">Claims</h1>
      <p className="text-muted">Review ownership claims and hand items over to their owners.</p>

      <div className="flex gap-2 mt-6">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`h-9 px-4 rounded-full text-sm border ${
              tab === t.value ? 'bg-primary text-white border-primary' : 'bg-card text-ink border-line'
            }`}
          >
            {t.label} ({count(t.value)})
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600 mt-4">Could not load claims. {error}</p>}

      {claims === null ? (
        <p className="text-muted mt-8">Loading claims...</p>
      ) : shown.length === 0 ? (
        <div className="bg-card border border-line rounded-2xl p-10 text-center mt-6">
          <p className="font-semibold">No claims here.</p>
        </div>
      ) : (
        <div className="bg-card border border-line rounded-2xl mt-6 overflow-hidden">
          <div className={`${columns} h-12 text-sm text-muted border-b border-line`}>
            <span>Claim</span><span>Item</span><span>Claimant</span><span>Submitted</span><span>Status</span><span />
          </div>
          {shown.map((c) => (
            <div key={c.claim_id} className={`${columns} h-16 border-b border-line last:border-b-0`}>
              <span className="font-medium">#C-{c.claim_id}</span>
              <span className="truncate">{c.item_title}</span>
              <span className="truncate">{c.claimant_name}</span>
              <span className="text-sm text-muted">{formatDate(c.created_at)}</span>
              <span><ClaimBadge status={c.status} returned={isReturned(c.item_id)} /></span>
              <Link to={`/staff/claims/${c.claim_id}`} className="text-sm font-medium text-primary">Review</Link>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}