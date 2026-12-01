import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getItems, getMyClaims, type Claim, type Item } from '../api/client'
import { useAuth } from '../auth/auth'
import { formatDate } from '../utils/date'
import ItemImage from '../components/ItemImage'

type Tab = 'all' | 'pending' | 'approved' | 'rejected' | 'reports'

type Row = {
  key: string
  tab: Tab
  date: string
  badge: ReactNode
  title: string
  text: string
  action: ReactNode
  highlight?: boolean
  imageUrl?: string | null
}

const pill = 'text-xs font-semibold rounded-full px-2.5 py-1'
const button = 'h-10 px-4 rounded-lg border border-line bg-white text-sm font-medium text-primary flex items-center shrink-0'

const BADGES = {
  pending: <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Pending review</span>,
  approved: <span className={`${pill} bg-[#DCFCE7] text-[#16A34A]`}>Approved</span>,
  rejected: <span className={`${pill} bg-[#FEE2E2] text-[#DC2626]`}>Rejected</span>,
  returned: <span className={`${pill} bg-[#DCFCE7] text-[#15803D]`}>Returned</span>,
}

const STATUS_LABEL: Record<Item['status'], string> = {
  open: 'Open',
  matched: 'Match found',
  claimed: 'Claimed',
  returned: 'Returned',
  closed: 'Closed',
}

// What we tell the user about their own report, by type and status
function reportText(i: Item) {
  if (i.item_type === 'lost') {
    if (i.status === 'open') return 'No match yet. We will notify you.'
    if (i.status === 'matched') return 'A possible match was found.'
    return ''
  }
  if (i.status === 'open' || i.status === 'matched') return 'Waiting for the owner.'
  if (i.status === 'claimed') return "The owner's claim was approved."
  if (i.status === 'returned') return 'Returned to the owner.'
  return ''
}

function claimRow(c: Claim, item?: Item): Row {
  const claimed = `Claimed on ${formatDate(c.created_at)}`
  const view = <Link to={`/items/${c.item_id}`} className={button}>View item</Link>

    // The claim stays approved after the handover, only the item becomes returned
  if (c.status === 'approved' && item?.status === 'returned') {
    return {
      key: `c${c.claim_id}`, tab: 'approved', date: c.created_at, badge: BADGES.returned, title: c.item_title,
      text: `${claimed} · Returned to you.`,
      action: view,
    }
  }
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
    text: `${claimed} · Waiting for an officer to review it.`,
    action: view,
  }
}

function reportRow(i: Item): Row {
  const type = i.item_type === 'lost' ? 'Lost report' : 'Found report'
  const extra = reportText(i)
  return {
    key: `i${i.item_id}`, tab: 'reports', date: i.created_at,
    badge: <span className={`${pill} bg-sand text-muted`}>{type} · {STATUS_LABEL[i.status]}</span>,
    title: i.title,
    imageUrl: i.image_url,
    text: `Reported on ${formatDate(i.created_at)}${extra ? ` · ${extra}` : ''}`,
    action: i.item_type === 'lost'
      ? <Link to={`/my-reports?id=${i.item_id}`} className={button}>View matches</Link>
      : <Link to={`/items/${i.item_id}`} className={button}>View report</Link>,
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
      // Claims have no photo address, so take it from the item list
    ...(claims ?? []).map((c) => {
      const item = (items ?? []).find((i) => i.item_id === c.item_id)
      return { ...claimRow(c, item), imageUrl: item?.image_url ?? null }
    }),
    ...(items ?? []).filter((i) => i.user_id === user?.id).map(reportRow),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const count = (t: Tab) => (t === 'all' ? rows.length : rows.filter((r) => r.tab === t).length)
  const tabs: { value: Tab; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'reports', label: 'My reports' },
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
          <p className="text-sm text-muted mt-1">Claims and reports you create will appear here.</p>
          <Link to="/browse" className="inline-flex mt-4 text-primary font-medium">Browse found items</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4 mt-6">
          {shown.map((r) => (
            <div
              key={r.key}
              className={`bg-card border rounded-2xl p-5 flex items-center gap-5 ${r.highlight ? 'border-primary' : 'border-line'}`}
            >
              <div className="w-16 h-16 rounded-lg bg-sand shrink-0 overflow-hidden">
                {r.imageUrl && <ItemImage url={r.imageUrl} alt={r.title} className="w-full h-full object-cover" />}
              </div>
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