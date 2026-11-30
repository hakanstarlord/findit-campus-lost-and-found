import { useEffect, useState } from 'react'
import { getMyNotifications, markAllNotificationsRead, markNotificationRead, type AppNotification } from '../api/client'
import { timeAgo } from '../utils/date'

export default function Notifications() {
  const [list, setList] = useState<AppNotification[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getMyNotifications()
      .then((rows) => setList([...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))))
      .catch((err) => {
        setList([])
        setError((err as Error).message)
      })
  }, [])

  const unread = (list ?? []).filter((n) => !n.is_read).length

  async function read(n: AppNotification) {
    if (n.is_read) return
    try {
      await markNotificationRead(n.notification_id)
      setList((list ?? []).map((x) => (x.notification_id === n.notification_id ? { ...x, is_read: true } : x)))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function readAll() {
    try {
      await markAllNotificationsRead()
      setList((list ?? []).map((x) => ({ ...x, is_read: true })))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <main className="max-w-[720px] mx-auto py-10">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[32px] font-semibold">Notifications</h1>
          <p className="text-muted">
            {unread === 0 ? 'You have no unread notifications.' : `You have ${unread} unread notification${unread === 1 ? '' : 's'}.`}
          </p>
        </div>
        {unread > 0 && (
          <button onClick={readAll} className="text-sm font-medium text-primary">Mark all as read</button>
        )}
      </div>

      {error && <p className="text-sm text-red-600 mt-4">Could not load notifications. {error}</p>}

      {list === null ? (
        <p className="text-muted mt-8">Loading...</p>
      ) : list.length === 0 ? (
        <div className="bg-card border border-line rounded-2xl p-10 text-center mt-6">
          <p className="font-semibold">No notifications yet.</p>
          <p className="text-sm text-muted mt-1">We will let you know about matches and claim decisions here.</p>
        </div>
      ) : (
        <div className="bg-card border border-line rounded-2xl mt-6 overflow-hidden">
          {list.map((n) => (
            <button
              key={n.notification_id}
              onClick={() => read(n)}
              className={`w-full text-left flex items-start gap-4 px-6 py-5 border-b border-line last:border-b-0 ${
                n.is_read ? '' : 'bg-page'
              }`}
            >
              <span className={`w-2 h-2 rounded-full mt-2 shrink-0 ${n.is_read ? 'bg-transparent' : 'bg-primary'}`} />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold">{n.title}</span>
                <span className="block text-sm text-muted mt-0.5">{n.message}</span>
              </span>
              <span className="text-xs text-muted shrink-0 mt-1">{timeAgo(n.created_at)}</span>
            </button>
          ))}
        </div>
      )}
    </main>
  )
}