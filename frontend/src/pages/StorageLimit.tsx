import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { disposeItem, getCategoryList, getItems, type Category, type DisposalOutcome, type Item } from '../api/client'
import { formatDate } from '../utils/date'

const DAY = 24 * 60 * 60 * 1000
const DEFAULT_RETENTION = 30 // days, same as the backend default

type Tab = 'due' | 'expired' | 'processed'

const ACTIONS: { value: DisposalOutcome; label: string }[] = [
  { value: 'donated', label: 'Donate' },
  { value: 'destroyed', label: 'Dispose' },
  { value: 'handed_to_authority', label: 'Hand over to authority' },
]

const select = 'h-9 px-3 rounded-lg text-sm bg-white border border-line outline-none focus:border-primary'
const columns = 'grid grid-cols-[32px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)] gap-3 items-center px-6'

export default function StorageLimit() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [version, setVersion] = useState(0) // increase to load the items again
  const [now] = useState(() => Date.now())
  const [tab, setTab] = useState<Tab>('due')
  const [selected, setSelected] = useState<number[]>([])
  const [actions, setActions] = useState<Record<number, DisposalOutcome>>({})
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getItems().then(setItems)
    getCategoryList().then(setCategories).catch(() => { /* use the default storage period */ })
  }, [version])

  if (items === null) return <p className="text-muted text-center mt-24">Loading items...</p>

  const retention = (i: Item) =>
    categories.find((c) => c.category_id === i.category_id)?.retention_days ?? DEFAULT_RETENTION
  const daysIn = (i: Item) => Math.floor((now - new Date(i.event_date).getTime()) / DAY)
  const daysLeft = (i: Item) => retention(i) - daysIn(i)

  const found = items.filter((i) => i.item_type === 'found')
  // Items with an approved claim are not listed: they wait for their owner
  const waiting = found.filter((i) => i.status === 'open' || i.status === 'matched')
  const lists: Record<Tab, Item[]> = {
    due: waiting.filter((i) => daysLeft(i) > 0 && daysLeft(i) <= 7),
    expired: waiting.filter((i) => daysLeft(i) <= 0),
    processed: found.filter((i) => i.status === 'closed'),
  }
  const rows = lists[tab]
  const canAct = tab !== 'processed'

  // Sensitive items (for example ID cards) always go to the authority
  const actionFor = (i: Item): DisposalOutcome =>
    i.is_sensitive ? 'handed_to_authority' : actions[i.item_id] ?? 'donated'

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
      const item = rows.find((r) => r.item_id === id)
      if (!item) continue
      try {
        await disposeItem(id, actionFor(item))
      } catch (err) {
        failed.push(`${item.title}: ${(err as Error).message}`)
      }
    }
    setSending(false)
    setSelected([])
    if (failed.length) setError(failed.join(' '))
    else setMessage('Done. The items were moved to Processed.')
    setVersion((v) => v + 1)
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: 'due', label: 'Due in 7 days' },
    { value: 'expired', label: 'Expired' },
    { value: 'processed', label: 'Processed' },
  ]

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">Items past the storage limit</h1>
      <p className="text-muted">
        Each category has its own storage period (default {DEFAULT_RETENTION} days). Choose what happens to each item.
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
          <span>Item</span><span>Category</span><span>Found</span><span>Days in storage</span>
          <span>{canAct ? 'Action' : 'Status'}</span>
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted px-6 py-8 text-center">No items here.</p>
        ) : (
          rows.map((i) => (
            <div key={i.item_id} className={`${columns} h-14 text-sm border-b border-line last:border-b-0`}>
              <span>
                {canAct && (
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-primary"
                    checked={selected.includes(i.item_id)}
                    onChange={() => toggle(i.item_id)}
                  />
                )}
              </span>
              <Link to={`/items/${i.item_id}`} className="font-medium truncate hover:text-primary">{i.title}</Link>
              <span className="truncate">{i.category_name}</span>
              <span className="text-muted">{formatDate(i.event_date)}</span>
              <span className={canAct ? 'font-semibold text-[#DC2626]' : 'text-muted'}>{daysIn(i)} days</span>
              {canAct ? (
                <select
                  className={`${select} w-full`}
                  value={actionFor(i)}
                  disabled={!!i.is_sensitive}
                  onChange={(e) => setActions({ ...actions, [i.item_id]: e.target.value as DisposalOutcome })}
                >
                  {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              ) : (
                <span className="text-muted">Closed</span>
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