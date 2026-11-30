import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { disposeItem, getItems, getRetentionDue, type DisposalOutcome, type Item, type RetentionItem } from '../api/client'
import { formatDate } from '../utils/date'

const DAY = 24 * 60 * 60 * 1000

type Tab = 'due' | 'expired' | 'processed'

type Row = {
  item_id: number
  title: string
  category_name: string
  event_date: string
  retention_until: string | null
  storage_location: string | null
  sensitive: boolean
}

const ACTIONS: { value: DisposalOutcome; label: string }[] = [
  { value: 'donated', label: 'Donate' },
  { value: 'destroyed', label: 'Dispose' },
  { value: 'handed_to_authority', label: 'Hand over to authority' },
]

const select = 'h-9 px-3 rounded-lg text-sm bg-white border border-line outline-none focus:border-primary'
const columns = 'grid grid-cols-[32px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)] gap-3 items-center px-6'

// YYYY-MM-DD part of a date string
const day = (date: string | null) => (date ?? '').slice(0, 10)

export default function StorageLimit() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [due, setDue] = useState<RetentionItem[]>([])
  const [dueError, setDueError] = useState('')
  const [version, setVersion] = useState(0) // increase to load the lists again
  const [today] = useState(() => new Date())
  const [tab, setTab] = useState<Tab>('expired')
  const [selected, setSelected] = useState<number[]>([])
  const [actions, setActions] = useState<Record<number, DisposalOutcome>>({})
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getItems().then(setItems)
    getRetentionDue()
      .then((rows) => {
        setDue(rows)
        setDueError('')
      })
      .catch((err) => setDueError((err as Error).message))
  }, [version])

  if (items === null) return <p className="text-muted text-center mt-24">Loading items...</p>

  const todayStr = today.toLocaleDateString('en-CA')
  const in7 = new Date(today)
  in7.setDate(in7.getDate() + 7)
  const in7Str = in7.toLocaleDateString('en-CA')

  // GET /retention/due has no is_sensitive, so we take it from the item list
  const toRow = (r: RetentionItem): Row => ({
    ...r,
    sensitive: !!items.find((i) => i.item_id === r.item_id)?.is_sensitive,
  })
  const withDate = due.filter((r) => r.retention_until)

  const lists: Record<Tab, Row[]> = {
    expired: withDate.filter((r) => day(r.retention_until) <= todayStr).map(toRow),
    due: withDate.filter((r) => day(r.retention_until) > todayStr && day(r.retention_until) <= in7Str).map(toRow),
    processed: items
      .filter((i) => i.item_type === 'found' && i.status === 'closed')
      .map((i) => ({
        item_id: i.item_id, title: i.title, category_name: i.category_name, event_date: i.event_date,
        retention_until: null, storage_location: null, sensitive: !!i.is_sensitive,
      })),
  }
  const rows = lists[tab]
  // Only items whose storage period has ended can be processed
  const canAct = tab === 'expired'
  const daysIn = (r: Row) => Math.floor((today.getTime() - new Date(r.event_date).getTime()) / DAY)

  // Sensitive items (for example ID cards) always go to the authority
  const actionFor = (r: Row): DisposalOutcome =>
    r.sensitive ? 'handed_to_authority' : actions[r.item_id] ?? 'donated'

  function changeTab(t: Tab) {
    setTab(t)
    setSelected([])
    setMessage('')
    setError('')
  }

  function toggle(id: number) {
    setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])
  }

  function toggleAll() {
    setSelected(selected.length === rows.length ? [] : rows.map((r) => r.item_id))
  }

  function setForSelected(outcome: DisposalOutcome) {
    const next = { ...actions }
    selected.forEach((id) => { next[id] = outcome })
    setActions(next)
  }

  async function apply() {
    setSending(true)
    setMessage('')
    setError('')
    const failed: string[] = []
    for (const id of selected) {
      const row = rows.find((r) => r.item_id === id)
      if (!row) continue
      try {
        await disposeItem(id, actionFor(row))
      } catch (err) {
        failed.push(`${row.title}: ${(err as Error).message}`)
      }
    }
    setSending(false)
    setSelected([])
    if (failed.length) setError(failed.join(' '))
    else setMessage('Done. The items were moved to Processed.')
    setVersion((v) => v + 1)
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: 'expired', label: 'Expired' },
    { value: 'due', label: 'Due in 7 days' },
    { value: 'processed', label: 'Processed' },
  ]

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">Items past the storage limit</h1>
      <p className="text-muted">
        Each category has its own storage period (default 30 days). Choose what happens to each item.
      </p>

      <div className="flex gap-2 mt-6">
        {tabs.map((t) => (
          <button
            key={t.value}
            onClick={() => changeTab(t.value)}
            className={`h-9 px-4 rounded-full text-sm border ${
              tab === t.value ? 'bg-primary text-white border-primary' : 'bg-card text-ink border-line'
            }`}
          >
            {t.label} ({lists[t.value].length})
          </button>
        ))}
      </div>

      {dueError && tab !== 'processed' && (
        <p className="text-sm text-red-600 mt-4">The storage list is not available yet. ({dueError})</p>
      )}
      {tab === 'due' && !dueError && (
        <p className="text-sm text-muted mt-4">These items can be processed after their storage period ends.</p>
      )}
      {message && <p className="text-sm text-[#16A34A] mt-4">{message}</p>}
      {error && <p className="text-sm text-red-600 mt-4">Some items could not be processed. {error}</p>}

      <div className="bg-card border border-line rounded-2xl mt-6 overflow-hidden">
        {canAct && (
          <div className="flex items-center gap-3 px-6 h-14 border-b border-line bg-page">
            <span className="text-sm">
              <span className="font-semibold">{selected.length} selected</span>
              {selected.length > 0 && ' · Set action:'}
            </span>
            {selected.length > 0 && (
              <select
                className={select}
                defaultValue=""
                onChange={(e) => e.target.value && setForSelected(e.target.value as DisposalOutcome)}
              >
                <option value="" disabled>Choose</option>
                {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            )}
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => setSelected([])}
                disabled={selected.length === 0}
                className="h-9 px-4 rounded-lg border border-line bg-white text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={apply}
                disabled={selected.length === 0 || sending}
                className="h-9 px-4 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50"
              >
                {sending ? 'Applying...' : 'Apply to selected'}
              </button>
            </div>
          </div>
        )}

        <div className={`${columns} h-11 text-sm text-muted border-b border-line`}>
          <span>
            {canAct && rows.length > 0 && (
              <input type="checkbox" className="w-4 h-4 accent-primary" checked={selected.length === rows.length} onChange={toggleAll} />
            )}
          </span>
          <span>Item</span><span>Found</span><span>Storage ends</span><span>Shelf</span>
          <span>{canAct ? 'Action' : 'Status'}</span>
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted px-6 py-8 text-center">No items here.</p>
        ) : (
          rows.map((r) => (
            <div key={r.item_id} className={`${columns} h-16 text-sm border-b border-line last:border-b-0`}>
              <span>
                {canAct && (
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-primary"
                    checked={selected.includes(r.item_id)}
                    onChange={() => toggle(r.item_id)}
                  />
                )}
              </span>
              <span className="min-w-0">
                <Link to={`/items/${r.item_id}`} className="block font-medium truncate hover:text-primary">{r.title}</Link>
                <span className="block text-xs text-muted truncate">{r.category_name}</span>
              </span>
              <span className="text-muted">
                {formatDate(r.event_date)}
                <span className="block text-xs">{daysIn(r)} days ago</span>
              </span>
              <span className={canAct ? 'font-semibold text-[#DC2626]' : 'text-muted'}>
                {r.retention_until ? formatDate(r.retention_until) : '—'}
              </span>
              <span className="text-muted truncate">{r.storage_location || '—'}</span>
              {canAct ? (
                <select
                  className={`${select} w-full`}
                  value={actionFor(r)}
                  disabled={r.sensitive}
                  onChange={(e) => setActions({ ...actions, [r.item_id]: e.target.value as DisposalOutcome })}
                >
                  {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              ) : (
                <span className="text-muted">{tab === 'processed' ? 'Closed' : 'Waiting'}</span>
              )}
            </div>
          ))
        )}
      </div>

      <div className="bg-card border border-line rounded-2xl px-6 py-4 mt-6 text-sm flex items-center gap-3">
        <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-[#FEF3C7] text-[#B45309]">Note</span>
        Sensitive items such as ID cards are always handed over to the authority. Each action is saved with the date.
      </div>
    </main>
  )
}