import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getItems, getMatches, type Item, type Match } from '../api/client'
import { useAuth } from '../auth/auth'
import { LockIcon } from '../components/ItemCard'
import ItemImage from '../components/ItemImage'
import { formatDate } from '../utils/date'

const pill = 'text-xs font-semibold rounded-full px-2.5 py-1 whitespace-nowrap'
const green = 'bg-[#DCFCE7] text-[#15803D]'

const STATUS_LABEL: Record<Item['status'], string> = {
  open: 'Open',
  matched: 'Match found',
  claimed: 'Claimed',
  returned: 'Returned',
  closed: 'Closed',
}

function place(i: { location_name: string; building: string | null }) {
  return i.building && i.building !== 'Unknown' ? `${i.location_name}, ${i.building}` : i.location_name
}

// 75 and above is a high match, 50 and above a medium match
function level(score: number) {
  if (score >= 75) return { text: 'High match', style: green }
  if (score >= 50) return { text: 'Medium match', style: 'bg-[#FEF3C7] text-[#B45309]' }
  return { text: 'Low match', style: 'bg-sand text-muted' }
}

// A returned or closed report does not look for matches any more
const finished = (i: Item) => i.status === 'returned' || i.status === 'closed'

export default function MyReports() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [reports, setReports] = useState<Item[] | null>(null)
  // Matches of each report by item_id. A missing key means it is still loading.
  const [matches, setMatches] = useState<Record<number, Match[]>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getItems().then((items) => {
      if (!active) return
      const mine = items
        .filter((i) => i.item_type === 'lost' && i.user_id === user?.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
      setReports(mine)
      for (const r of mine.filter((i) => !finished(i))) {
        getMatches(r.item_id)
          .then((rows) => {
            if (active) setMatches((m) => ({ ...m, [r.item_id]: rows }))
          })
          .catch((err) => {
            if (!active) return
            setError((err as Error).message)
            setMatches((m) => ({ ...m, [r.item_id]: [] }))
          })
      }
    })
    return () => {
      active = false
    }
  }, [user?.id])

  if (reports === null) return <p className="text-muted text-center mt-24">Loading your reports...</p>

  if (reports.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">No lost reports yet</h1>
        <p className="text-muted mt-2">Report a lost item and we will show the found items that may match it.</p>
        <Link to="/report-lost" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
          Report a lost item
        </Link>
      </div>
    )
  }

  const report = reports.find((r) => r.item_id === Number(params.get('id'))) ?? reports[0]
  const list = matches[report.item_id]

  function badge(r: Item) {
    if (finished(r)) return <span className={`${pill} ${r.status === 'returned' ? green : 'bg-sand text-muted'}`}>{STATUS_LABEL[r.status]}</span>
    const rows = matches[r.item_id]
    if (!rows) return null
    if (rows.length === 0) return <span className={`${pill} bg-sand text-muted`}>No match</span>
    return <span className={`${pill} ${green}`}>{rows.length} {rows.length === 1 ? 'match' : 'matches'}</span>
  }

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">My lost reports</h1>
      <p className="text-muted">See your reports and the found items that may match them.</p>

      <div className="grid grid-cols-[320px_minmax(0,1fr)] gap-6 mt-6 items-start">
        <div className="flex flex-col gap-3">
          {reports.map((r) => (
            <button
              key={r.item_id}
              onClick={() => setParams({ id: String(r.item_id) })}
              className={`bg-card border rounded-2xl p-3 flex items-center gap-3 text-left ${
                r.item_id === report.item_id ? 'border-primary' : 'border-line'
              }`}
            >
              <div className="w-12 h-12 rounded-lg bg-sand shrink-0 overflow-hidden">
                {r.image_url && <ItemImage url={r.image_url} alt={r.title} className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{r.title}</p>
                <p className="text-xs text-muted truncate">
                  Reported {formatDate(r.created_at)} · {r.location_name}
                </p>
              </div>
              {badge(r)}
            </button>
          ))}
          <Link to="/report-lost" className="bg-card border border-line rounded-2xl h-11 flex items-center justify-center text-sm font-semibold text-primary">
            + Report another item
          </Link>
        </div>

        <div>
          <div className="bg-card border border-line rounded-2xl p-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <span className={`${pill} bg-sand text-muted`}>{STATUS_LABEL[report.status]}</span>
              <h2 className="text-2xl font-semibold mt-2">{report.title}</h2>
              <p className="text-sm text-muted">
                {report.category_name}{report.color ? ` · ${report.color}` : ''} · Lost at {place(report)} · {formatDate(report.event_date)}
              </p>
            </div>
            <Link to={`/items/${report.item_id}`} className="shrink-0 h-9 px-4 rounded-lg border border-line bg-white text-sm font-medium flex items-center">
              View report
            </Link>
          </div>

          {finished(report) ? (
            <p className="text-muted mt-6">
              {report.status === 'returned' ? 'This item has been returned to you.' : 'This report is closed.'}
            </p>
          ) : (
            <>
              <h3 className="font-semibold mt-6">Possible matches{list ? ` (${list.length})` : ''}</h3>
              <p className="text-sm text-muted">Matched by category, color, brand, place, date and description.</p>
              {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

              {!list ? (
                <p className="text-muted mt-4">Looking for matches...</p>
              ) : list.length === 0 ? (
                <div className="bg-card border border-line rounded-2xl p-8 text-center mt-4">
                  <p className="font-semibold">No matches yet</p>
                  <p className="text-sm text-muted mt-1">We will notify you when a matching item is found.</p>
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 mt-4">
                  {list.map((m) => {
                    const l = level(Number(m.match_score))
                    const canClaim = m.item.status === 'open' || m.item.status === 'matched'
                    return (
                      <div key={m.match_id} className="bg-card border border-line rounded-2xl overflow-hidden">
                        <div className="relative h-32 bg-sand flex items-center justify-center text-muted">
                          {m.item.image_url ? (
                            <ItemImage url={m.item.image_url} alt={m.item.title} className="w-full h-full object-cover" />
                          ) : m.item.is_sensitive ? (
                            <LockIcon />
                          ) : null}
                          <span className={`${pill} ${l.style} absolute top-3 left-3`}>{l.text}</span>
                        </div>
                        <div className="p-4">
                          <p className="font-semibold truncate">{m.item.title}</p>
                          <p className="text-sm text-muted truncate">
                            {m.item.color ? `${m.item.color} · ` : ''}{m.item.location_name} · {formatDate(m.item.event_date)}
                          </p>
                          <div className="grid grid-cols-2 gap-2 mt-4">
                            {canClaim ? (
                              <Link to={`/items/${m.item.item_id}/claim`} className="h-9 rounded-lg bg-primary text-white text-sm font-semibold flex items-center justify-center">
                                This is mine
                              </Link>
                            ) : (
                              <span className="h-9 rounded-lg bg-sand text-muted text-sm font-semibold flex items-center justify-center">
                                Claimed
                              </span>
                            )}
                            <Link to={`/items/${m.item.item_id}`} className="h-9 rounded-lg border border-line bg-white text-sm font-medium flex items-center justify-center">
                              View details
                            </Link>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}