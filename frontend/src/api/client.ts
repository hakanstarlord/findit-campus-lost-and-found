export const API_URL = 'http://127.0.0.1:8000'

export type Option = { id: number; name: string }

export const COLORS = [
  'Black', 'White', 'Gray', 'Blue', 'Red', 'Green', 'Yellow',
  'Orange', 'Purple', 'Pink', 'Brown', 'Beige', 'Multicolor', 'Other',
]

// Used only when the backend is not running
const SAMPLE_CATEGORIES: Option[] = [
  { id: 1, name: 'Bags' }, { id: 2, name: 'Electronics' }, { id: 3, name: 'ID cards' },
  { id: 4, name: 'Keys' }, { id: 5, name: 'Clothing' }, { id: 6, name: 'Other' },
]
const SAMPLE_LOCATIONS: Option[] = [
  { id: 1, name: 'Library' }, { id: 2, name: 'Cafeteria' },
  { id: 3, name: 'Engineering building' }, { id: 4, name: 'Gym' },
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