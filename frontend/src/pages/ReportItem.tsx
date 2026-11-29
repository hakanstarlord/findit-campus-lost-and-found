import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { COLORS, createItem, getCategories, getLocations, type Option } from '../api/client'

const input = 'w-full h-12 bg-white border border-line rounded-lg px-4 text-base outline-none focus:border-primary'
const label = 'block text-sm font-medium mb-2'

const TEXT = {
  lost: {
    title: 'Report a lost item',
    intro: "Tell us what you lost. We'll let you know if a matching item is found.",
    when: 'When did you lose it?',
    where: 'Where did you lose it?',
    descLabel: 'Description',
    descHint: 'Add any details that can help identify your item',
    button: 'Submit report',
    doneTitle: 'Report submitted',
    doneText: "We'll let you know if a matching item is found.",
  },
  found: {
    title: 'Report a found item',
    intro: 'Found something on campus? Post it here so the owner can find it.',
    when: 'When did you find it?',
    where: 'Where did you find it?',
    descLabel: 'Short public description',
    descHint: 'e.g. Black backpack, medium size',
    button: 'Post found item',
    doneTitle: 'Item posted',
    doneText: 'Thank you! The owner can now find it in Browse items.',
  },
}

export default function ReportItem({ type }: { type: 'lost' | 'found' }) {
  const t = TEXT[type]
  const today = new Date().toISOString().slice(0, 10)

  const [categories, setCategories] = useState<Option[]>([])
  const [locations, setLocations] = useState<Option[]>([])
  const [form, setForm] = useState({
    title: '', category_id: '', color: '', brand: '',
    event_date: '', location_id: '', description: '',
  })
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    getCategories().then(setCategories)
    getLocations().then(setLocations)
  }, [])

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    try {
      await createItem({
        user_id: 1, // TODO: replace with the logged-in user after auth is ready
        item_type: type,
        title: form.title,
        category_id: Number(form.category_id),
        location_id: Number(form.location_id),
        color: form.color,
        brand: form.brand || null,
        event_date: form.event_date,
        description: form.description,
        image_url: null,
      })
      setStatus('done')
    } catch (err) {
      setError(String(err))
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">{t.doneTitle}</h1>
        <p className="text-muted mt-2">{t.doneText}</p>
        <Link to="/" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">Back to home</Link>
      </div>
    )
  }

  return (
    <main className="max-w-[640px] mx-auto py-8">
      <Link to="/" className="text-sm font-medium text-muted">← Back to home</Link>
      <h1 className="text-[32px] font-semibold mt-3">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>

      <form onSubmit={submit} className="bg-card border border-line rounded-2xl p-8 mt-6 flex flex-col gap-4">
        <div>
          <label className={label}>Item name</label>
          <input required className={input} placeholder="e.g. Black backpack" value={form.title} onChange={set('title')} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Category</label>
            <select required className={input} value={form.category_id} onChange={set('category_id')}>
              <option value="">Select a category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Color</label>
            <select required className={input} value={form.color} onChange={set('color')}>
              <option value="">Select a color</option>
              {COLORS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Brand (optional)</label>
            <input className={input} placeholder="e.g. Nike, Apple" value={form.brand} onChange={set('brand')} />
          </div>
          <div>
            <label className={label}>{t.when}</label>
            <input required type="date" max={today} className={input} value={form.event_date} onChange={set('event_date')} />
          </div>
        </div>

        <div>
          <label className={label}>{t.where}</label>
          <select required className={input} value={form.location_id} onChange={set('location_id')}>
            <option value="">Select a location</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>

        {type === 'found' && (
          <div className="bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D] rounded-lg px-4 py-3 text-sm">
            <strong>!</strong> Don't write distinctive details (what is inside, marks, stickers). We will ask the owner
            about them to confirm the item is theirs.
          </div>
        )}

        <div>
          <label className={label}>{t.descLabel}</label>
          <textarea
            required={type === 'found'}
            className={`${input} h-24 py-3`}
            placeholder={t.descHint}
            value={form.description}
            onChange={set('description')}
          />
        </div>

        {type === 'found' && (
          <div>
            <label className={label}>Photo</label>
            <div className="h-16 border border-dashed border-line rounded-lg flex items-center justify-center text-sm text-muted bg-white">
              Photo upload will be available soon.
            </div>
          </div>
        )}

        {status === 'error' && (
          <p className="text-sm text-red-600">Could not send the report. Is the backend running? {error}</p>
        )}

        <button disabled={status === 'sending'} className="bg-primary text-white font-semibold rounded-lg h-12 disabled:opacity-60">
          {status === 'sending' ? 'Sending...' : t.button}
        </button>
      </form>
    </main>
  )
}