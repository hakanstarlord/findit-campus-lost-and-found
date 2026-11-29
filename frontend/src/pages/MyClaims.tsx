import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getItems, getMyClaims, type Claim, type Item } from '../api/client'
import { useAuth } from '../auth/auth'
import { formatDate } from '../utils/date'

type Tab = 'all' | 'pending' | 'approved' | 'rejected' | 'lost'

type Row = {
  key: string
  tab: Tab
  date: string
  badge: ReactNode
  title: string
  text: string
  action: ReactNode
  highlight?: boolean
}

const pill = 'text-xs font-semibold rounded-full px-2.5 py-1'
const button = 'h-10 px-4 rounded-lg border border-line bg-white text-sm font-medium text-primary flex items-center shrink-0'

const BADGES = {
  pending: <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Pending review</span>,
  approved: <span className={`${pill} bg-[#DCFCE7] text-[#16A34A]`}>Approved</span>,
  rejected: <span className={`${pill} bg-[#FEE2E2] text-[#DC2626]`}>Rejected</span>,
}

const LOST_STATUS: Record<Item['status'], string> = {
  open: 'Open',
  matched: 'Match found',
  claimed: 'Claimed',
  returned: 'Returned',
  closed: 'Closed',
}

function claimRow(c: Claim): Row {
  const claimed = `Claimed on ${formatDate(c.created_at)}`
  const view = <Link to={`/items/${c.item_id}`} className={button}>View item</Link>

  if (c.status === 'approved') {
    return {
      key: `c${c.claim_id}`, tab: 'approved', date: c.created_at, badge: BADGES.approved, title: c.item_title,
      text: `${claimed} · Pick up at the Lost & Found office.`,
      action: <span className={button}>Bring your ID card</span>,
      highlight: true,
    }
  }
  if (c.status === 'rejected') {
    return {
      key: `c${c.claim_id}`, tab: 'rejected', date: c.created_at, badge: BADGES.rejected, title: c.item_title,
      text: `Reason: ${c.verification_note || 'The details did not match the item.'}`,
      action: view,
    }
  }
  return {
    key: `c${c.claim_id}`, tab: 'pending', date: c.created_at, badge: BADGES.pending, title: c.item_title,
    text: `${claimed} · An officer usually replies within 1 working day.`,
    action: view,
  }
}

function lostRow(i: Item): Row {
  return {
    key: `i${i.item_id}`, tab: 'lost', date: i.created_at,
    badge: <span className={`${pill} bg-sand text-muted`}>Lost report · {LOST_STATUS[i.status]}</span>,
    title: i.title,
    text: `Reported on ${formatDate(i.created_at)} · ${
      i.status === 'matched' ? 'A possible match was found.' : 'No match yet. We will notify you.'
    }`,
    action: <Link to={`/items/${i.item_id}`} className={button}>View report</Link>,
  }
}

export default function MyClaims() {
  const { user } = useAuth()
  const [claims, setClaims] = useState<Claim[] | null>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('all')

  useEffect(() => {
    getMyClaims()
      .then(setClaims)
      .catch((err) => {
        setClaims([])
        setError((err as Error).message)
      })
    getItems().then(setItems)
  }, [])

  const rows = [
    ...(claims ?? []).map(claimRow),
    ...(items ?? []).filter((i) => i.item_type === 'lost' && i.user_id === user?.id).map(lostRow),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const count = (t: Tab) => (t === 'all' ? rows.length : rows.filter((r) => r.tab === t).length)
  const tabs: { value: Tab; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'lost', label: 'My lost reports' },
  ]
  const shown = tab === 'all' ? rows : rows.filter((r) => r.tab === tab)

  return (
    <main className="max-w-[1000px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">My claims and reports</h1>
      <p className="text-muted">Track the items you reported or claimed.</p>

      <div className="flex gap-2 mt-6 flex-wrap">
        {tabs.map((t) => (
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

      {error && <p className="text-sm text-red-600 mt-4">Could not load your claims. {error}</p>}

      {claims === null || items === null ? (
        <p className="text-muted mt-8">Loading...</p>
      ) : shown.length === 0 ? (
        <div className="bg-card border border-line rounded-2xl p-10 text-center mt-6">
          <p className="font-semibold">Nothing here yet.</p>
          <p className="text-sm text-muted mt-1">Claims and lost reports you create will appear here.</p>
          <Link to="/browse" className="inline-flex mt-4 text-primary font-medium">Browse found items</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4 mt-6">
          {shown.map((r) => (
            <div
              key={r.key}
              className={`bg-card border rounded-2xl p-5 flex items-center gap-5 ${r.highlight ? 'border-primary' : 'border-line'}`}
            >
              <div className="w-16 h-16 rounded-lg bg-sand shrink-0" />
              <div className="flex-1 min-w-0">
                {r.badge}
                <p className="font-semibold mt-2 truncate">{r.title}</p>
                <p className="text-sm text-muted truncate">{r.text}</p>
              </div>
              {r.action}
            </div>
          ))}
        </div>
      )}
    </main>
  )
}