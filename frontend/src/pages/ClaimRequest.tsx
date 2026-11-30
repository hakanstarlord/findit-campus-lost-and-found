import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createClaim, getItem, type Item } from '../api/client'
import { useAuth } from '../auth/auth'
import { LockIcon } from '../components/ItemCard'
import ItemImage from '../components/ItemImage'
import { timeAgo } from '../utils/date'

const MIN_LENGTH = 10 // same as the backend

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted mt-2">{text}</p>
      <Link to="/my-claims" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
        Go to My claims
      </Link>
    </div>
  )
}

export default function ClaimRequest() {
  const { id } = useParams()
  const { user } = useAuth()
  // undefined = loading, null = not found
  const [item, setItem] = useState<Item | null | undefined>(undefined)
  const [text, setText] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    getItem(Number(id)).then(setItem)
  }, [id])

  if (item === undefined) return <p className="text-muted text-center mt-24">Loading item...</p>
  if (item === null) return <Message title="Item not found" text="This item may have been removed." />

  if (status === 'done') {
    return <Message title="Claim submitted" text="An officer will compare your description with the item. You can follow your claim in My claims." />
  }

  const available = item.item_type === 'found' && (item.status === 'open' || item.status === 'matched')
  if (!available) return <Message title="This item cannot be claimed" text="It may already be claimed or returned." />
  if (item.user_id === user?.id) return <Message title="This is your own post" text="You cannot claim an item that you reported." />

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (text.trim().length < MIN_LENGTH) return setError(`Please write at least ${MIN_LENGTH} characters.`)
    if (!confirmed) return setError('Please confirm that this item belongs to you.')
    setError('')
    setStatus('sending')
    try {
      await createClaim(Number(id), text.trim())
      setStatus('done')
    } catch (err) {
      setError((err as Error).message)
      setStatus('idle')
    }
  }

  return (
    <main className="max-w-[640px] mx-auto py-8">
      <Link to={`/items/${item.item_id}`} className="text-sm font-medium text-muted">← Back to item</Link>
      <h1 className="text-[32px] font-semibold mt-3">Claim this item</h1>
      <p className="text-muted">Describe the item so the officer can confirm it is yours.</p>

      <form onSubmit={submit} className="bg-card border border-line rounded-2xl p-8 mt-6">
        <div className="flex items-center gap-4 pb-6 border-b border-line">
          <div className="w-16 h-16 rounded-lg bg-sand flex items-center justify-center text-muted overflow-hidden shrink-0">
            {item.is_sensitive ? (
              <LockIcon />
            ) : (
              item.image_url && <ItemImage url={item.image_url} alt={item.title} className="w-full h-full object-cover" />
            )}
          </div>
          <div>
            <p className="font-semibold">{item.title}</p>
            <p className="text-sm text-muted">Found at {item.location_name} · {timeAgo(item.created_at)}</p>
          </div>
        </div>

        <label className="block text-sm font-medium mt-6 mb-2">Describe your item</label>
        <textarea
          className="w-full h-36 bg-white border border-line rounded-lg px-4 py-3 outline-none focus:border-primary"
          placeholder="What is inside? Any unique details such as stickers, marks, scratches or a keychain?"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="text-sm text-muted mt-2">
          The officer compares your description with the item in storage. Be as specific as you can.
        </p>

        <label className="flex items-center gap-3 text-sm mt-5">
          <input type="checkbox" className="w-5 h-5 accent-primary" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I confirm this item belongs to me.
        </label>

        {error && <p className="text-sm text-red-600 mt-4">{error}</p>}

        <button
          disabled={status === 'sending'}
          className="w-full mt-6 bg-primary text-white font-semibold rounded-lg h-12 disabled:opacity-60"
        >
          {status === 'sending' ? 'Sending...' : 'Submit claim'}
        </button>
        <p className="text-sm text-muted text-center mt-3">
          If approved, bring your university ID card to the Lost &amp; Found office to collect the item.
        </p>
      </form>
    </main>
  )
}