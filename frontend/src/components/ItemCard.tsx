import { Link } from 'react-router-dom'
import type { Item } from '../api/client'
import { formatDate } from '../utils/date'

function LockIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}

function BoxIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8 12 3 3 8v8l9 5 9-5V8z" />
      <path d="M3 8l9 5 9-5" />
      <path d="M12 13v8" />
    </svg>
  )
}

export function TypeBadge({ type }: { type: Item['item_type'] }) {
  return type === 'found' ? (
    <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-[#DCFCE7] text-[#16A34A]">Found</span>
  ) : (
    <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-[#FEF3C7] text-[#B45309]">Lost</span>
  )
}

export function SensitiveBadge() {
  return <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-sand text-ink">Sensitive</span>
}

export default function ItemCard({ item }: { item: Item }) {
  return (
    <Link
      to={`/items/${item.item_id}`}
      className="block bg-card border border-line rounded-2xl overflow-hidden hover:border-primary transition-colors"
    >
      <div className="h-40 bg-sand flex flex-col items-center justify-center text-muted">
        {item.is_sensitive ? (
          <>
            <LockIcon />
            <span className="text-sm mt-2">Photo hidden for privacy</span>
          </>
        ) : item.image_url ? (
          <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
        ) : (
          <BoxIcon />
        )}
      </div>

      <div className="p-4">
        <div className="flex gap-2">
          <TypeBadge type={item.item_type} />
          {item.is_sensitive && <SensitiveBadge />}
        </div>
        <h3 className="font-semibold text-lg mt-3 truncate">{item.title}</h3>
        <p className="text-sm text-muted mt-1 truncate">
          {item.category_name} · {item.location_name}
        </p>
        <p className="text-sm text-muted mt-1">{formatDate(item.event_date)}</p>
      </div>
    </Link>
  )
}