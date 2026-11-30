import { useEffect, useState } from 'react'
import {
  addCategory, addLocation, getCategoryList, getLocationList, getUsers, updateCategory, updateUserRole,
  type AppUser, type CampusLocation, type Category,
} from '../api/client'
import { useAuth, type Role } from '../auth/auth'

const card = 'bg-card border border-line rounded-2xl p-6'
const input = 'h-10 bg-white border border-line rounded-lg px-3 text-sm outline-none focus:border-primary'
const button = 'h-10 px-4 rounded-lg bg-primary text-white text-sm font-semibold shrink-0 disabled:opacity-50'
const ROLES: Role[] = ['student', 'staff', 'officer', 'admin']

export default function AdminSettings() {
  const { user } = useAuth()
  const [categories, setCategories] = useState<Category[]>([])
  const [days, setDays] = useState<Record<number, string>>({})
  const [locations, setLocations] = useState<CampusLocation[]>([])
  const [users, setUsers] = useState<AppUser[] | null>(null)
  const [usersError, setUsersError] = useState('')
  const [search, setSearch] = useState('')
  const [newCategory, setNewCategory] = useState({ name: '', days: '365', sensitive: false })
  const [newLocation, setNewLocation] = useState({ name: '', building: '' })
  const [version, setVersion] = useState(0) // increase to load everything again
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getCategoryList().then(setCategories).catch((err) => setError((err as Error).message))
    getLocationList().then(setLocations).catch(() => { /* list stays empty */ })
    getUsers()
      .then(setUsers)
      .catch((err) => {
        setUsers([])
        setUsersError((err as Error).message)
      })
  }, [version])

  // Runs a save action and shows the result
  async function run(action: () => Promise<unknown>, done: string) {
    setMessage('')
    setError('')
    try {
      await action()
      setMessage(done)
      setVersion((v) => v + 1)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const validDays = (value: string) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 3650

  const text = search.trim().toLowerCase()
  const shownUsers = (users ?? []).filter(
    (u) => !text || u.full_name.toLowerCase().includes(text) || u.email.toLowerCase().includes(text),
  )

  return (
    <main className="max-w-[1280px] mx-auto px-20 py-10">
      <h1 className="text-[32px] font-semibold">Admin settings</h1>
      <p className="text-muted">Manage categories, campus locations and user roles.</p>

      {message && <p className="text-sm text-[#16A34A] mt-4">{message}</p>}
      {error && <p className="text-sm text-red-600 mt-4">{error}</p>}

      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 mt-6 items-start">
        <section className={card}>
          <h2 className="font-semibold">Categories and storage period</h2>
          <p className="text-sm text-muted">Days an unclaimed item is kept. Changes apply only to items reported after the change.</p>

          <div className="mt-4">
            {categories.map((c) => {
              const value = days[c.category_id] ?? String(c.retention_days)
              const changed = value !== String(c.retention_days)
              return (
                <div key={c.category_id} className="flex items-center gap-3 py-2 border-b border-line last:border-b-0">
                  <span className="flex-1 min-w-0 text-sm font-medium truncate">
                    {c.category_name}
                    {!!c.is_sensitive && (
                      <span className="ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-sand text-primary">Sensitive</span>
                    )}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    className={`${input} w-20`}
                    value={value}
                    onChange={(e) => setDays({ ...days, [c.category_id]: e.target.value })}
                  />
                  <span className="text-sm text-muted w-8">days</span>
                  <button
                    disabled={!changed || !validDays(value)}
                    onClick={() => run(() => updateCategory(c.category_id, Number(value)), `${c.category_name}: storage period saved.`)}
                    className={button}
                  >
                    Save
                  </button>
                </div>
              )
            })}
          </div>

          <div className="flex items-center gap-3 mt-5 pt-5 border-t border-line">
            <input
              className={`${input} flex-1 min-w-0`}
              placeholder="New category"
              value={newCategory.name}
              onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
            />
            <input
              type="number"
              min={1}
              max={3650}
              className={`${input} w-20`}
              value={newCategory.days}
              onChange={(e) => setNewCategory({ ...newCategory, days: e.target.value })}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="w-4 h-4 accent-primary"
                checked={newCategory.sensitive}
                onChange={(e) => setNewCategory({ ...newCategory, sensitive: e.target.checked })}
              />
              Sensitive
            </label>
            <button
              disabled={!newCategory.name.trim() || !validDays(newCategory.days)}
              onClick={() =>
                run(async () => {
                  await addCategory({
                    category_name: newCategory.name.trim(),
                    retention_days: Number(newCategory.days),
                    is_sensitive: newCategory.sensitive,
                  })
                  setNewCategory({ name: '', days: '365', sensitive: false })
                }, 'Category added.')
              }
              className={button}
            >
              + Add
            </button>
          </div>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Locations</h2>
          <div className="mt-4">
            {locations.map((l) => (
              <div key={l.location_id} className="py-2 border-b border-line last:border-b-0 text-sm">
                {l.location_name}
                {l.building && l.building !== 'Unknown' && <span className="text-muted"> · {l.building}</span>}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 mt-5 pt-5 border-t border-line">
            <input
              className={input}
              placeholder="New location, e.g. Cafeteria"
              value={newLocation.name}
              onChange={(e) => setNewLocation({ ...newLocation, name: e.target.value })}
            />
            <div className="flex gap-3">
              <input
                className={`${input} flex-1 min-w-0`}
                placeholder="Building (optional)"
                value={newLocation.building}
                onChange={(e) => setNewLocation({ ...newLocation, building: e.target.value })}
              />
              <button
                disabled={!newLocation.name.trim()}
                onClick={() =>
                  run(async () => {
                    await addLocation({
                      location_name: newLocation.name.trim(),
                      building: newLocation.building.trim() || 'Unknown',
                    })
                    setNewLocation({ name: '', building: '' })
                  }, 'Location added.')
                }
                className={button}
              >
                + Add
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className={`${card} mt-6`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">User roles</h2>
            <p className="text-sm text-muted">Student · Staff (university personnel) · Officer (lost-and-found office) · Admin</p>
          </div>
          <input
            className={`${input} w-64`}
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {usersError ? (
          <p className="text-sm text-muted mt-4">The user list is not available yet. ({usersError})</p>
        ) : users === null ? (
          <p className="text-sm text-muted mt-4">Loading users...</p>
        ) : (
          <div className="mt-4">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_160px] gap-4 h-10 items-center text-sm text-muted border-b border-line">
              <span>Name</span><span>Email</span><span>Role</span>
            </div>
            {shownUsers.map((u) => (
              <div key={u.user_id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_160px] gap-4 h-14 items-center text-sm border-b border-line last:border-b-0">
                <span className="font-medium truncate">{u.full_name}</span>
                <span className="text-muted truncate">{u.email}</span>
                <select
                  className={`${input} capitalize`}
                  value={u.role}
                  disabled={u.user_id === user?.id}
                  title={u.user_id === user?.id ? 'You cannot change your own role' : undefined}
                  onChange={(e) =>
                    run(() => updateUserRole(u.user_id, e.target.value as Role), `${u.full_name} is now ${e.target.value}.`)
                  }
                >
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}