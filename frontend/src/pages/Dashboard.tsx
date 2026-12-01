import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getAllClaims, getDashboardStats, getItems, getRetentionList,
  type Claim, type DashboardStats, type Item, type RetentionItem,
} from '../api/client'
import { useAuth } from '../auth/auth'
import { timeAgo } from '../utils/date'

const DAY = 24 * 60 * 60 * 1000

const card = 'bg-card border border-line rounded-2xl'
const pill = 'text-xs font-semibold rounded-full px-2.5 py-1'

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// 27/11 · 14:20
function shortDateTime(date: string) {
  const d = new Date(date)
  const day = d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${day} · ${time}`
}

function Stat({ label, value, note, color }: { label: string; value: string | number; note: string; color: string }) {
  return (
    <div className={`${card} p-5`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-[32px] font-semibold leading-tight mt-1">{value}</p>
      <p className={`text-xs mt-1 ${color}`}>{note}</p>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [items, setItems] = useState<Item[] | null>(null)
  const [claims, setClaims] = useState<Claim[] | null>(null)
  const [due, setDue] = useState<RetentionItem[] | null>(null) // stays null until the endpoint works
  const [stats, setStats] = useState<DashboardStats | null>(null) // stays null until the endpoint works
  const [error, setError] = useState('')
  const [now] = useState(() => Date.now())

  useEffect(() => {
    getItems().then(setItems)
    getAllClaims()
      .then(setClaims)
      .catch((err) => {
        setClaims([])
        setError((err as Error).message)
      })
    getRetentionList().then(setDue).catch(() => { /* not available yet */ })
    getDashboardStats().then(setStats).catch(() => { /* not available yet */ })
  }, [])

  if (items === null || claims === null) return <p className="text-muted text-center mt-24">Loading dashboard...</p>

  // Items
  const found = items.filter((i) => i.item_type === 'found')
  const inStorage = found.filter((i) => i.status === 'open' || i.status === 'matched' || i.status === 'claimed')
  const newThisWeek = inStorage.filter((i) => now - new Date(i.created_at).getTime() < 7 * DAY).length
  const returned = found.filter((i) => i.status === 'returned').length
  const returnRate = found.length ? Math.round((returned / found.length) * 100) : 0

  // Storage period, from retention_until (GET /retention/due)
  const today = new Date(now).toLocaleDateString('en-CA')
  const expired = (due ?? []).filter((r) => r.retention_until && r.retention_until.slice(0, 10) <= today).length

  // Claims
  const pending = claims.filter((c) => c.status === 'pending')
  const waitingLong = pending.filter((c) => now - new Date(c.created_at).getTime() > DAY).length
    // An approved claim whose item is already returned needs no handover
  const isReturned = (itemId: number) => items.some((i) => i.item_id === itemId && i.status === 'returned')
  const tableRows = claims
    .filter((c) => c.status === 'pending' || (c.status === 'approved' && !isReturned(c.item_id)))
    .slice(0, 5)

  // Recent activity: reviewed claims and newly added found items
  const activity = [
    ...claims
      .filter((c) => c.verified_at && c.status !== 'pending')
      .map((c) => ({ key: `c${c.claim_id}`, date: c.verified_at as string, title: c.item_title, text: `claim ${c.status}` })),
    ...found.map((i) => ({ key: `i${i.item_id}`, date: i.created_at, title: i.title, text: 'added to storage' })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4)

  const firstName = user?.name.split(' ')[0]

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">{greeting()}, {firstName}</h1>
      <p className="text-muted">Lost &amp; Found office</p>

      {error && <p className="text-sm text-red-600 mt-4">Could not load claims. {error}</p>}

      <div className="grid grid-cols-4 gap-5 mt-6">
        <Stat label="Items in storage" value={inStorage.length} note={`+${newThisWeek} this week`} color="text-[#16A34A]" />
        <Stat
          label="Claims to review"
          value={pending.length}
          note={`${waitingLong} waiting over 24 h`}
          color={waitingLong ? 'text-[#B45309]' : 'text-muted'}
        />
        {stats ? (
          <Stat
            label="Handed over this week"
            value={stats.handed_over_this_week}
            note={`Avg. return time ${
              stats.avg_return_days === null ? '—' : `${Math.round(stats.avg_return_days * 10) / 10} days`
            } · Return rate ${returnRate}%`}
            color="text-[#16A34A]"
          />
        ) : (
          <Stat label="Handed over" value={returned} note={`Return rate ${returnRate}%`} color="text-[#16A34A]" />
        )}
        <Stat
          label="Reaching storage limit"
          value={due ? due.length : '—'}
          note={!due ? 'Not available yet' : expired ? `${expired} already expired` : 'Within 7 days'}
          color={due && due.length ? 'text-[#DC2626]' : 'text-muted'}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-6 mt-6">
        <div className={card}>
          <div className="flex items-center justify-between px-6 pt-5 pb-3">
            <h2 className="font-semibold">Claims waiting for review</h2>
            <Link to="/staff/claims" className="text-sm font-medium text-primary">View all</Link>
          </div>
          {tableRows.length === 0 ? (
            <p className="text-sm text-muted px-6 pb-6">No claims waiting.</p>
          ) : (
            <>
              <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_120px_100px] gap-3 px-6 h-10 items-center text-sm text-muted border-y border-line">
                <span>Item</span><span>Claimant</span><span>Submitted</span><span>Status</span><span />
              </div>
              {tableRows.map((c) => (
                <div
                  key={c.claim_id}
                  className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_120px_100px] gap-3 px-6 h-14 items-center text-sm border-b border-line last:border-b-0"
                >
                  <span className="font-medium truncate">{c.item_title}</span>
                  <span className="truncate">{c.claimant_name}</span>
                  <span className="text-muted">{shortDateTime(c.created_at)}</span>
                  <span>
                    {c.status === 'pending' ? (
                      <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Pending</span>
                    ) : (
                      <span className={`${pill} bg-[#DCFCE7] text-[#16A34A]`}>Ready for pickup</span>
                    )}
                  </span>
                  <Link
                    to={`/staff/claims/${c.claim_id}`}
                    className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center ${
                      c.status === 'pending' ? 'bg-primary text-white' : 'border border-line bg-white text-primary'
                    }`}
                  >
                    {c.status === 'pending' ? 'Review' : 'Hand over'}
                  </Link>
                </div>
              ))}
            </>
          )}
        </div>

        <div className={`${card} p-6 self-start`}>
          <h2 className="font-semibold">Recent activity</h2>
          {activity.length === 0 ? (
            <p className="text-sm text-muted mt-3">Nothing yet.</p>
          ) : (
            activity.map((a) => (
              <div key={a.key} className="py-3 border-b border-line last:border-b-0">
                <p className="text-sm"><span className="font-semibold">{a.title}</span> {a.text}</p>
                <p className="text-xs text-muted mt-0.5">{timeAgo(a.date)}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </main>
  )
}