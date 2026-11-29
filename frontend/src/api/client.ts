export const API_URL = 'http://127.0.0.1:8000'

export type Option = { id: number; name: string }

export const COLORS = [
  'Black', 'White', 'Gray', 'Blue', 'Red', 'Green', 'Yellow',
  'Orange', 'Purple', 'Pink', 'Brown', 'Beige', 'Multicolor', 'Other',
]

// Used only when the backend is not running (same as backend/seed.sql)
const SAMPLE_CATEGORIES: Option[] = [
  { id: 1, name: 'Electronics' }, { id: 2, name: 'Books' }, { id: 3, name: 'Clothing' },
  { id: 4, name: 'Bags' }, { id: 5, name: 'Keys' }, { id: 6, name: 'ID Cards' },
  { id: 7, name: 'Accessories' }, { id: 8, name: 'Other' },
]
const SAMPLE_LOCATIONS: Option[] = [
  { id: 1, name: 'Library' }, { id: 2, name: 'Classroom' },
]

type Row = Record<string, unknown>
// The backend field names are not final yet, so accept a few common ones
function toOptions(rows: Row[], idKey: string, nameKey: string): Option[] {
  return rows.map((r) => ({
    id: Number(r[idKey] ?? r.id),
    name: String(r.name ?? r[nameKey]),
  }))
}

async function getList(path: string, idKey: string, nameKey: string, fallback: Option[]) {
  try {
    const res = await fetch(`${API_URL}${path}`)
    if (!res.ok) throw new Error()
    return toOptions((await res.json()) as Row[], idKey, nameKey)
  } catch {
    console.warn(`Backend not reachable, using sample data for ${path}`)
    return fallback
  }
}

export const getCategories = () =>
  getList('/categories', 'category_id', 'category_name', SAMPLE_CATEGORIES)

export const getLocations = () =>
  getList('/locations', 'location_id', 'location_name', SAMPLE_LOCATIONS)

// ---------- Items ----------

export type ItemStatus = 'open' | 'matched' | 'claimed' | 'returned' | 'closed'

// One item as returned by GET /items and GET /items/{id}.
// For sensitive items the backend already hides title, description, brand and image_url.
export type Item = {
  item_id: number
  user_id: number
  category_id: number
  location_id: number
  title: string
  description: string
  item_type: 'lost' | 'found'
  color: string | null
  brand: string | null
  event_date: string
  image_url: string | null
  status: ItemStatus
  created_at: string
  category_name: string
  is_sensitive: boolean
  location_name: string
  building: string | null
}

// Used only when the backend is not running
const SAMPLE_ITEMS: Item[] = [
  {
    item_id: 1, user_id: 1, category_id: 1, location_id: 1,
    title: 'Blue Headphones', description: 'Over-ear headphones found on a desk on the second floor.',
    item_type: 'found', color: 'Blue', brand: 'Sony', event_date: '2026-11-28', image_url: null,
    status: 'open', created_at: '2026-11-28T10:00:00', category_name: 'Electronics',
    is_sensitive: false, location_name: 'Library', building: 'Unknown',
  },
  {
    item_id: 2, user_id: 1, category_id: 6, location_id: 2,
    title: 'ID Cards', description: 'Sensitive item information is hidden.',
    item_type: 'found', color: 'White', brand: null, event_date: '2026-11-27', image_url: null,
    status: 'open', created_at: '2026-11-27T14:30:00', category_name: 'ID Cards',
    is_sensitive: true, location_name: 'Classroom', building: 'Unknown',
  },
  {
    item_id: 3, user_id: 1, category_id: 4, location_id: 2,
    title: 'Black Backpack', description: 'Black backpack left under a chair after the lecture.',
    item_type: 'found', color: 'Black', brand: null, event_date: '2026-11-26', image_url: null,
    status: 'open', created_at: '2026-11-26T16:15:00', category_name: 'Bags',
    is_sensitive: false, location_name: 'Classroom', building: 'Unknown',
  },
  {
    item_id: 4, user_id: 1, category_id: 7, location_id: 1,
    title: 'Black Wallet', description: 'I lost my black wallet in the library.',
    item_type: 'lost', color: 'Black', brand: null, event_date: '2026-11-27', image_url: null,
    status: 'open', created_at: '2026-11-27T09:00:00', category_name: 'Accessories',
    is_sensitive: false, location_name: 'Library', building: 'Unknown',
  },
]

export async function getItems(): Promise<Item[]> {
  try {
    const res = await fetch(`${API_URL}/items`)
    if (!res.ok) throw new Error()
    return (await res.json()) as Item[]
  } catch {
    console.warn('Backend not reachable, using sample data for /items')
    return SAMPLE_ITEMS
  }
}

// Returns null when the item does not exist
export async function getItem(id: number): Promise<Item | null> {
  try {
    const res = await fetch(`${API_URL}/items/${id}`)
    if (res.status === 404) return null
    if (!res.ok) throw new Error()
    return (await res.json()) as Item
  } catch {
    console.warn(`Backend not reachable, using sample data for /items/${id}`)
    return SAMPLE_ITEMS.find((i) => i.item_id === id) ?? null
  }
}

export type NewItem = {
  user_id: number
  category_id: number
  location_id: number
  title: string
  description: string
  item_type: 'lost' | 'found'
  color: string
  brand: string | null
  event_date: string
  image_url: string | null
}

export async function createItem(item: NewItem) {
  const res = await fetch(`${API_URL}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}