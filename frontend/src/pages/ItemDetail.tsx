import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getItem, updateStorage, type Item } from '../api/client'
import { useAuth } from '../auth/auth'
import { LockIcon, SensitiveBadge, StatusBadge } from '../components/ItemCard'
import ItemImage from '../components/ItemImage'
import { formatDate, timeAgo } from '../utils/date'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[140px_1fr] py-2">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <div className="bg-sand rounded-lg px-4 py-3 text-sm mt-8">{children}</div>
}

export default function ItemDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  // undefined = loading, null = not found
  const [item, setItem] = useState<Item | null | undefined>(undefined)
  // Storage shelf (officers and admins)
  const [shelf, setShelf] = useState('')
  const [savingShelf, setSavingShelf] = useState(false)
  const [shelfSaved, setShelfSaved] = useState(false)
  const [shelfError, setShelfError] = useState('')

  useEffect(() => {
    getItem(Number(id)).then((found) => {
      setItem(found)
      setShelf(found?.storage_location ?? '')
    })
  }, [id])

  if (item === undefined) {
    return <p className="text-muted text-center mt-24">Loading item...</p>
  }

  if (item === null) {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">Item not found</h1>
        <p className="text-muted mt-2">This item may have been removed.</p>
        <Link to="/browse" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
          Browse items
        </Link>
      </div>
    )
  }

  const found = item.item_type === 'found'
  const place = item.building && item.building !== 'Unknown'
    ? `${item.location_name}, ${item.building}`
    : item.location_name
  const ownPost = item.user_id === user?.id
  const canClaim =
    found && !ownPost && (item.status === 'open' || item.status === 'matched') &&
    (user?.role === 'student' || user?.role === 'staff')
  const staff = user?.role === 'officer' || user?.role === 'admin'
  const current = item

  async function saveShelf(e: React.FormEvent) {
    e.preventDefault()
    setSavingShelf(true)
    setShelfError('')
    try {
      const result = await updateStorage(current.item_id, shelf.trim())
      setItem({ ...current, storage_location: result.storage_location })
      setShelfSaved(true)
    } catch (err) {
      setShelfError((err as Error).message)
    } finally {
      setSavingShelf(false)
    }
  }

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-8">
      <Link to="/" className="text-sm font-medium text-muted">← Back to home</Link>

      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-12 mt-4">
        <div className="aspect-[4/3] bg-sand rounded-2xl overflow-hidden flex flex-col items-center justify-center text-muted">
          {/* Officers and admins get the photo of sensitive items too, others see the lock */}
          {item.image_url ? (
            <ItemImage url={item.image_url} alt={item.title} className="w-full h-full object-cover" />
          ) : item.is_sensitive ? (
            <>
              <LockIcon size={32} />
              <span className="text-sm mt-2">Photo hidden for privacy</span>
            </>
          ) : null}
        </div>

        <div>
          <div className="flex gap-2">
            <StatusBadge item={item} />
            {!!item.is_sensitive && <SensitiveBadge />}
          </div>
          <h1 className="text-[32px] font-semibold mt-3">{item.title}</h1>
          <p className="text-sm text-muted">Posted {timeAgo(item.created_at).toLowerCase()}</p>

          <div className="bg-card border border-line rounded-2xl px-6 py-4 mt-6">
            <Row label="Category" value={item.category_name} />
            {item.color && <Row label="Color" value={item.color} />}
            {item.brand && <Row label="Brand" value={item.brand} />}
            <Row label={found ? 'Found at' : 'Lost at'} value={place} />
            <Row label={found ? 'Date found' : 'Date lost'} value={formatDate(item.event_date)} />
          </div>

          <p className="mt-6">{item.description}</p>

          {found && staff && (
            <form onSubmit={saveShelf} className="bg-card border border-line rounded-2xl px-6 py-4 mt-6">
              <label htmlFor="shelf" className="block text-sm font-medium mb-2">Storage shelf</label>
              <div className="flex gap-3">
                <input
                  id="shelf"
                  className="flex-1 h-11 bg-white border border-line rounded-lg px-3 text-sm outline-none focus:border-primary"
                  placeholder="e.g. A-03"
                  maxLength={150}
                  value={shelf}
                  onChange={(e) => {
                    setShelf(e.target.value)
                    setShelfSaved(false)
                  }}
                />
                <button
                  disabled={savingShelf || !shelf.trim() || shelf.trim() === (item.storage_location ?? '')}
                  className="h-11 px-5 rounded-lg bg-primary text-white font-semibold disabled:opacity-50"
                >
                  {savingShelf ? 'Saving...' : 'Save'}
                </button>
              </div>
              {shelfSaved && <p className="text-sm text-[#15803D] mt-2">Shelf saved.</p>}
              {shelfError && <p className="text-sm text-red-600 mt-2">{shelfError}</p>}
            </form>
          )}

          {/* qr_code is only sent to officers and admins */}
          {item.qr_code && (
            <Link
              to={`/staff/items/${item.item_id}/label`}
              className="mt-6 inline-flex h-11 px-5 items-center rounded-lg border border-line bg-white text-primary font-semibold"
            >
              Print QR label
            </Link>
          )}

          {canClaim && (
            <>
              <Link
                to={`/items/${item.item_id}/claim`}
                className="mt-8 bg-primary text-white font-semibold rounded-lg h-12 flex items-center justify-center"
              >
                This is mine
              </Link>
              <p className="text-sm text-muted mt-3">You'll need to describe the item to prove it's yours.</p>
            </>
          )}
          {found && ownPost && item.status !== 'returned' && <Note>This is your post.</Note>}
          {found && item.status === 'claimed' && (
            <Note>This item has been claimed and is waiting to be collected.</Note>
          )}
          {item.status === 'returned' && <Note>This item has been returned to its owner.</Note>}
        </div>
      </div>
    </main>
  )
}