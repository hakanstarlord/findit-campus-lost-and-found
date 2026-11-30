import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getAllClaims, getItem, verifyClaim, type Claim, type Item } from '../api/client'
import ClaimBadge from '../components/ClaimBadge'
import { LockIcon } from '../components/ItemCard'
import ItemImage from '../components/ItemImage'
import { formatDate } from '../utils/date'

const card = 'bg-card border border-line rounded-2xl p-6'

// 28/11/2026, 09:12
function dateTime(date: string) {
  return new Date(date).toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function ClaimReview() {
  const { id } = useParams()
  // undefined = loading, null = not found
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined)
  const [item, setItem] = useState<Item | null>(null)
  const [version, setVersion] = useState(0) // increase to load the claim again
  const [note, setNote] = useState('')
  const [checks, setChecks] = useState({ contents: false, details: false })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    // GET /claims gives the claimant name, so we use the list and pick this claim
    getAllClaims()
      .then(async (all) => {
        const found = all.find((c) => c.claim_id === Number(id)) ?? null
        const foundItem = found ? await getItem(found.item_id) : null
        if (active) {
          setClaim(found)
          setItem(foundItem)
        }
      })
      .catch((err) => {
        if (active) {
          setError((err as Error).message)
          setClaim(null)
        }
      })
    return () => {
      active = false
    }
  }, [id, version])

  if (claim === undefined) return <p className="text-muted text-center mt-24">Loading claim...</p>

  if (claim === null) {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">Claim not found</h1>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        <Link to="/staff/claims" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
          Back to claims
        </Link>
      </div>
    )
  }

  const current = claim
  const pending = current.status === 'pending'
  const place = item && item.building && item.building !== 'Unknown'
    ? `${item.location_name}, ${item.building}`
    : item?.location_name

  async function decide(status: 'approved' | 'rejected') {
    const text = note.trim() || (status === 'approved' ? 'Approved by officer.' : 'The details did not match the item.')
    setSending(true)
    setError('')
    try {
      await verifyClaim(current.claim_id, status, text)
      setNote('')
      setVersion((v) => v + 1)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-8">
      <Link to="/staff/claims" className="text-sm font-medium text-muted">← Back to claims</Link>

      <div className="flex items-start justify-between mt-3">
        <div>
          <h1 className="text-[32px] font-semibold">Review claim #C-{current.claim_id}</h1>
          <p className="text-sm text-muted">
            Submitted by {current.claimant_name} · {dateTime(current.created_at)}
          </p>
        </div>
        <ClaimBadge status={current.status} />
      </div>

      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-6 mt-6">
        <div className="flex flex-col gap-6">
          <div className={`${card} flex items-center gap-5`}>
            <div className="w-20 h-20 rounded-lg bg-sand flex items-center justify-center text-muted overflow-hidden shrink-0">
            {item?.image_url ? (
                <ItemImage url={item.image_url} alt={current.item_title} className="w-full h-full object-cover" />
              ) : item?.is_sensitive ? (
                <LockIcon />
              ) : null}
            </div>
            <div>
              <p className="text-lg font-semibold">{current.item_title}</p>
              {item && (
                <>
                  <p className="text-sm text-muted">
                    {item.category_name}{item.color ? ` · ${item.color}` : ''} · Found at {place} · {formatDate(item.event_date)}
                  </p>
              <p className="text-sm mt-2">{item.description}</p>
              {item.storage_location && (
                    <p className="text-sm text-muted mt-1">Storage shelf: {item.storage_location}</p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className={card}>
            <h2 className="font-semibold">Claimant's description</h2>
            <p className="text-sm text-muted">Compare it with the item in storage.</p>
            <p className="bg-white border border-line rounded-lg px-4 py-3 mt-4 whitespace-pre-line">{current.proof_description}</p>

            {pending && (
              <>
                <p className="text-sm font-medium mt-6">Officer check</p>
                <label className="flex items-center gap-3 text-sm mt-2">
                  <input
                    type="checkbox"
                    className="w-5 h-5 accent-primary"
                    checked={checks.contents}
                    onChange={(e) => setChecks({ ...checks, contents: e.target.checked })}
                  />
                  Contents match the item
                </label>
                <label className="flex items-center gap-3 text-sm mt-2">
                  <input
                    type="checkbox"
                    className="w-5 h-5 accent-primary"
                    checked={checks.details}
                    onChange={(e) => setChecks({ ...checks, details: e.target.checked })}
                  />
                  Unique details match
                </label>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className={card}>
            <h2 className="font-semibold">1. Decision</h2>
            {pending ? (
              <>
               <label className="block text-sm font-medium mt-4 mb-2">Reason (the claimant will see this)</label>
                <textarea
                  className="w-full h-20 bg-white border border-line rounded-lg px-4 py-3 text-sm outline-none focus:border-primary"
                  placeholder="e.g. The description does not match the contents."
                  maxLength={2000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3 mt-4">
                  <button
                    onClick={() => decide('approved')}
                    disabled={sending || !checks.contents || !checks.details}
                    className="h-11 rounded-lg bg-primary text-white font-semibold disabled:opacity-50"
                  >
                    Approve claim
                  </button>
                  <button
                    onClick={() => decide('rejected')}
                    disabled={sending}
                    className="h-11 rounded-lg border border-line bg-white text-[#DC2626] font-semibold disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
                {(!checks.contents || !checks.details) && (
                  <p className="text-xs text-muted mt-2">Tick both officer checks to approve.</p>
                )}
                {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
              </>
            ) : (
              <div className="text-sm mt-3">
                <p>
                  {current.status === 'approved' ? 'Approved' : 'Rejected'}
                  {current.verified_at ? ` on ${dateTime(current.verified_at)}` : ''}
                </p>
                {current.verification_note && <p className="text-muted mt-1">Note: {current.verification_note}</p>}
              </div>
            )}
          </div>

          <div className={card}>
            <h2 className="font-semibold">2. Handover</h2>
            <p className="text-sm text-muted">
              {current.status === 'approved' ? 'Handover will be available soon.' : 'Available after approval.'}
            </p>
            <div className="flex gap-2 mt-4 opacity-60">
              <input disabled placeholder="Item QR" className="flex-1 min-w-0 h-11 bg-white border border-line rounded-lg px-3 text-sm" />
              <button disabled className="h-11 px-4 rounded-lg border border-line bg-white text-sm font-medium text-primary">
                Scan item QR
              </button>
            </div>
            <label className="flex items-center gap-3 text-sm mt-3 opacity-60">
              <input type="checkbox" disabled className="w-5 h-5" />
              ID card checked and name matches
            </label>
            <button disabled className="w-full mt-4 h-11 rounded-lg bg-primary text-white font-semibold opacity-40">
              Confirm handover
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}