import type { Role } from '../auth/auth'

export const API_URL = 'http://127.0.0.1:8000'

export type Option = { id: number; name: string }

export const COLORS = [
  'Black', 'White', 'Gray', 'Blue', 'Red', 'Green', 'Yellow',
  'Orange', 'Purple', 'Pink', 'Brown', 'Beige', 'Multicolor', 'Other',
]

// ---------- Token and requests ----------

const TOKEN_KEY = 'findit_token'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* storage not available */ }
}

// Sends the JSON header and the login token (if there is one)
async function request(path: string, init: RequestInit = {}) {
  const token = getToken()
  try {
    return await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
  } catch {
    throw new Error('Cannot reach the server. Please try again later.')
  }
}

// FastAPI sends errors as { detail: "..." } or { detail: [{ msg: "..." }] }
async function errorMessage(res: Response) {
  try {
    const body = await res.json()
    if (typeof body.detail === 'string') return body.detail
    if (Array.isArray(body.detail) && body.detail[0]?.msg) return String(body.detail[0].msg)
  } catch { /* not JSON */ }
  return `Request failed (${res.status})`
}

// ---------- Categories and locations ----------

// When a list or an item cannot be loaded, the page gets an empty result and
// this event tells the layout to show an error message (see ServerError).
export const LOAD_ERROR_EVENT = 'findit:load-error'

function reportLoadError(path: string) {
  console.warn(`Could not load ${path}`)
  window.dispatchEvent(new Event(LOAD_ERROR_EVENT))
}

type Row = Record<string, unknown>
// The backend field names are not final yet, so accept a few common ones
function toOptions(rows: Row[], idKey: string, nameKey: string): Option[] {
  return rows.map((r) => ({
    id: Number(r[idKey] ?? r.id),
    name: String(r.name ?? r[nameKey]),
  }))
}

async function getList(path: string, idKey: string, nameKey: string): Promise<Option[]> {
  try {
    const res = await fetch(`${API_URL}${path}`)
    if (!res.ok) throw new Error()
    return toOptions((await res.json()) as Row[], idKey, nameKey)
  } catch {
    reportLoadError(path)
    return []
  }
}

export const getCategories = () =>
  getList('/categories', 'category_id', 'category_name')

export const getLocations = () =>
  getList('/locations', 'location_id', 'location_name')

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
  // Only sent to officers and admins by GET /items/{id}
  qr_code?: string | null
  storage_location?: string | null
  retention_until?: string | null
}

export async function getItems(): Promise<Item[]> {
  try {
    const res = await fetch(`${API_URL}/items`)
    if (!res.ok) throw new Error()
    return (await res.json()) as Item[]
  } catch {
    reportLoadError('/items')
    return []
  }
}

// Returns null when the item does not exist.
// The token is sent so officers and admins get the real description of sensitive items.
export async function getItem(id: number): Promise<Item | null> {
  try {
    let res = await request(`/items/${id}`)
    // An old or wrong token gives 401. The item page is public, so try again without the token.
    if (res.status === 401) res = await fetch(`${API_URL}/items/${id}`)
    if (res.status === 404) return null
    if (!res.ok) throw new Error()
    return (await res.json()) as Item
  } catch {
    reportLoadError(`/items/${id}`)
    return null
  }
}

// The backend takes the user from the login token, so there is no user_id here
export type NewItem = {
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
  const res = await request('/items', { method: 'POST', body: JSON.stringify(item) })
  if (res.status === 401) throw new Error('Your session has expired. Please log out and log in again.')
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}
// POST /items/upload-image (Elif): sends the photo as form data and returns its image_url.
// No Content-Type header here: the browser adds the right one for form data.
export async function uploadImage(file: File): Promise<string> {
  const token = getToken()
  const body = new FormData()
  body.append('file', file)
  let res: Response
  try {
    res = await fetch(`${API_URL}/items/upload-image`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body,
    })
  } catch {
    throw new Error('Cannot reach the server. Please try again later.')
  }
  if (res.status === 401) throw new Error('Your session has expired. Please log out and log in again.')
  if (!res.ok) throw new Error(await errorMessage(res))
  const data = (await res.json()) as { image_url: string }
  return data.image_url
}
// Loads a photo and returns a local address for <img>.
// The token is sent because photos of sensitive items are only for officers and admins,
// and an <img> tag cannot send a token by itself.
export async function fetchImage(imageUrl: string): Promise<string> {
  const url = imageUrl.startsWith('http') ? imageUrl : `${API_URL}${imageUrl}`
  const token = getToken()
  let res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  // An old or wrong token gives 401. Public photos still work without it.
  if (res.status === 401) res = await fetch(url)
  if (!res.ok) throw new Error('Photo not available')
  return URL.createObjectURL(await res.blob())
}

// ---------- Auth ----------

export type ApiUser = { user_id: number; full_name: string; email: string; role: Role }

export async function apiLogin(email: string, password: string): Promise<{ access_token: string; user: ApiUser }> {
  const res = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

export async function apiRegister(data: { full_name: string; email: string; password: string; role: 'student' | 'staff' }) {
  const res = await request('/auth/register', { method: 'POST', body: JSON.stringify(data) })
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

// Returns null when the token is missing, wrong or expired
export async function apiMe(): Promise<ApiUser | null> {
  const res = await request('/auth/me')
  if (res.status === 401) return null
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

// ---------- Claims ----------

export type ClaimStatus = 'pending' | 'approved' | 'rejected'

// claimant_name only comes from GET /claims (officers)
export type Claim = {
  claim_id: number
  item_id: number
  claimant_id: number
  claimant_name?: string
  item_title: string
  proof_description: string
  status: ClaimStatus
  verification_note: string | null
  verified_at: string | null
  created_at: string
}

const SESSION_EXPIRED = 'Your session has expired. Please log out and log in again.'

// For requests that need a logged-in user
async function send<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init)
  if (res.status === 401) throw new Error(SESSION_EXPIRED)
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

export const createClaim = (item_id: number, proof_description: string) =>
  send<{ claim_id: number; status: ClaimStatus }>('/claims', {
    method: 'POST',
    body: JSON.stringify({ item_id, proof_description }),
  })

export const getMyClaims = () => send<Claim[]>('/claims/me')

export const getAllClaims = () => send<Claim[]>('/claims')

export const verifyClaim = (claimId: number, status: 'approved' | 'rejected', verification_note: string) =>
  send<{ claim_id: number; status: ClaimStatus }>(`/claims/${claimId}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ status, verification_note }),
  })


// The officer scans or types the QR code on the item. The backend checks it,
// saves the handover and marks the item as returned.
// Wrong QR gives 400, a claim that is not approved or already handed over gives 409.
export const handOverClaim = (claimId: number, qr_code: string, handover_note?: string) =>
  send<{ handover_id: number; handover_date: string }>(`/claims/${claimId}/handover`, {
    method: 'POST',
    body: JSON.stringify({ qr_code, handover_note: handover_note || undefined }),
  })
// ---------- Matches ----------

// A found item that may match a lost report.
// Sensitive items come like in GET /items: the category name as the title and no photo.
export type MatchItem = Pick<
  Item,
  'item_id' | 'title' | 'category_name' | 'location_name' | 'building' | 'event_date' | 'color' | 'image_url' | 'is_sensitive' | 'status'
>

export type Match = {
  match_id: number
  match_score: number // 0 to 100
  status: string
  item: MatchItem
}

// GET /items/{id}/matches (Enes). id is a lost report. Highest score first.
export async function getMatches(reportId: number): Promise<Match[]> {
  let res: Response
  try {
    res = await request(`/items/${reportId}/matches`)
  } catch {
    reportLoadError(`/items/${reportId}/matches`)
    return []
  }
  if (res.status === 401) throw new Error(SESSION_EXPIRED)
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

// ---------- Categories with storage period ----------

export type Category = {
  category_id: number
  category_name: string
  retention_days: number
  is_sensitive: boolean | number
}

export const getCategoryList = () => send<Category[]>('/categories')

// ---------- Storage limit ----------

export type DisposalOutcome = 'donated' | 'destroyed' | 'handed_to_authority'

export const disposeItem = (itemId: number, disposal_outcome: DisposalOutcome) =>
  send<unknown>(`/items/${itemId}/dispose`, {
    method: 'PATCH',
    body: JSON.stringify({ disposal_outcome }),
  })

// PATCH /items/{id}/storage (officer/admin, found items only)
export const updateStorage = (itemId: number, storage_location: string) =>
  send<{ storage_location: string }>(`/items/${itemId}/storage`, {
    method: 'PATCH',
    body: JSON.stringify({ storage_location }),
  })

// ---------- Admin settings ----------

export type CampusLocation = { location_id: number; location_name: string; building: string | null }
export type AppUser = { user_id: number; full_name: string; email: string; role: Role }

export const getLocationList = () => send<CampusLocation[]>('/locations')

export const updateCategory = (id: number, retention_days: number) =>
  send<unknown>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ retention_days }) })

export const addCategory = (data: { category_name: string; retention_days: number; is_sensitive: boolean }) =>
  send<unknown>('/categories', { method: 'POST', body: JSON.stringify(data) })

export const addLocation = (data: { location_name: string; building: string | null }) =>
  send<unknown>('/locations', { method: 'POST', body: JSON.stringify(data) })

export const getUsers = () => send<AppUser[]>('/users')

export const updateUserRole = (id: number, role: Role) =>
  send<unknown>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) })

// ---------- Notifications ----------

export type AppNotification = {
  notification_id: number
  title: string
  message: string
  is_read: boolean | number
  created_at: string
}

export const getMyNotifications = () => send<AppNotification[]>('/notifications/me')

export const markNotificationRead = (id: number) =>
  send<unknown>(`/notifications/${id}/read`, { method: 'PATCH' })

export const markAllNotificationsRead = () =>
  send<unknown>('/notifications/read-all', { method: 'PATCH' })

// ---------- Retention and dashboard (Enes) ----------

// Found items whose storage period ends within 7 days or has already ended
export type RetentionItem = {
  item_id: number
  title: string
  category_name: string
  event_date: string
  retention_until: string | null
  storage_location: string | null
}

// Without days: only expired items. With days: items whose storage period ends within that many days.
export const getRetentionDue = (days?: number) =>
  send<RetentionItem[]>(days ? `/retention/due?days=${days}` : '/retention/due')

// Expired items and items that expire within 7 days, without duplicates
export async function getRetentionList(): Promise<RetentionItem[]> {
  const [expired, soon] = await Promise.all([getRetentionDue(), getRetentionDue(7)])
  const all = new Map<number, RetentionItem>()
  for (const r of [...expired, ...soon]) all.set(r.item_id, r)
  return [...all.values()]
}

// avg_return_days is null when nothing has been handed over yet
export type DashboardStats = { avg_return_days: number | null; handed_over_this_week: number }

export const getDashboardStats = () => send<DashboardStats>('/dashboard/stats')