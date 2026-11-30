import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/auth'
import { COLORS, createItem, getCategories, getLocations, uploadImage, type Option } from '../api/client'

const input = 'w-full h-12 bg-white border border-line rounded-lg px-4 text-base outline-none focus:border-primary'
const label = 'block text-sm font-medium mb-2'

// Same limits as the backend
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO = 5 * 1024 * 1024 // 5 MB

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
  const { user } = useAuth()
  const staff = user?.role === 'officer' || user?.role === 'admin'
  const [newId, setNewId] = useState(0) // item_id of the new item, for the QR label link
  const today = new Date().toLocaleDateString('en-CA') // local date as YYYY-MM-DD

  const [categories, setCategories] = useState<Option[]>([])
  const [locations, setLocations] = useState<Option[]>([])
  const [form, setForm] = useState({
    title: '', category_id: '', color: '', brand: '',
    event_date: '', location_id: '', description: '',
  })
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [photoError, setPhotoError] = useState('')

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be chosen again
    if (!file) return
    if (!PHOTO_TYPES.includes(file.type)) return setPhotoError('Please choose a JPEG, PNG or WebP image.')
    if (file.size > MAX_PHOTO) return setPhotoError('The photo must be 5 MB or smaller.')
    setPhotoError('')
    if (preview) URL.revokeObjectURL(preview)
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
  }

  function removePhoto() {
    if (preview) URL.revokeObjectURL(preview)
    setPhoto(null)
    setPreview('')
  }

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
      // Upload the photo first, then send its address with the report
      const image_url = photo ? await uploadImage(photo) : null
      const created = await createItem({
        item_type: type,
        title: form.title,
        category_id: Number(form.category_id),
        location_id: Number(form.location_id),
        color: form.color,
        brand: form.brand || null,
        event_date: form.event_date,
        description: form.description,
        image_url,
      })
      setNewId(created.item_id)
      setStatus('done')
    } catch (err) {
      setError((err as Error).message)
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">{t.doneTitle}</h1>
        <p className="text-muted mt-2">{t.doneText}</p>
      <div className="flex justify-center gap-3 mt-6">
          {type === 'found' && staff && newId > 0 && (
            <Link to={`/staff/items/${newId}/label`} className="inline-flex bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
              Print QR label
            </Link>
          )}
          <Link to="/" className="inline-flex border border-line bg-white text-ink font-semibold rounded-lg h-12 px-6 items-center">Back to home</Link>
        </div>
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
          required
            className={`${input} h-24 py-3`}
            placeholder={t.descHint}
            value={form.description}
            onChange={set('description')}
          />
        </div>

        <div>
          <label className={label}>Photo (optional)</label>
          <label className="h-20 border border-dashed border-line rounded-lg flex items-center justify-center gap-3 px-4 text-sm bg-white cursor-pointer hover:border-primary">
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickPhoto} />
            {photo ? (
              <>
                <img src={preview} alt="" className="h-14 w-14 object-cover rounded-md" />
                <span className="truncate">{photo.name}</span>
                <span className="text-primary font-medium shrink-0">Change</span>
              </>
            ) : (
              <span className="text-primary font-medium">Click to upload a photo</span>
            )}
          </label>
          <div className="flex justify-between mt-1">
            <p className="text-xs text-muted">JPEG, PNG or WebP, up to 5 MB.</p>
            {photo && (
              <button type="button" onClick={removePhoto} className="text-xs text-muted hover:text-primary">Remove photo</button>
            )}
          </div>
          {photoError && <p className="text-sm text-red-600 mt-1">{photoError}</p>}
        </div>

        {status === 'error' && (
        <p className="text-sm text-red-600">Could not send the report. {error}</p>
        )}
        <button disabled={status === 'sending'} className="bg-primary text-white font-semibold rounded-lg h-12 disabled:opacity-60">
          {status === 'sending' ? 'Sending...' : t.button}
        </button>
      </form>
    </main>
  )
}