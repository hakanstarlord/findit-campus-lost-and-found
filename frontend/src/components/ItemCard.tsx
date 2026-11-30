import { Link } from 'react-router-dom'
import type { Item } from '../api/client'
import { timeAgo } from '../utils/date'
import ItemImage from './ItemImage'

export function LockIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}

const pill = 'text-xs font-semibold rounded-full px-2.5 py-1'

export function StatusBadge({ item }: { item: Item }) {
  if (item.item_type === 'lost') return <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Lost</span>
  if (item.status === 'claimed') return <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Claimed</span>
  if (item.status === 'returned') return <span className={`${pill} bg-sand text-muted`}>Returned</span>
  return <span className={`${pill} bg-[#DCFCE7] text-[#16A34A]`}>Found</span>
}

export function SensitiveBadge() {
  return <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-sand text-primary">Sensitive</span>
}

export default function ItemCard({ item }: { item: Item }) {
  return (
    <Link
      to={`/items/${item.item_id}`}
      className="block bg-card border border-line rounded-2xl overflow-hidden hover:border-primary transition-colors"
    >
      <div className="relative h-44 bg-sand flex flex-col items-center justify-center text-muted">
        {item.is_sensitive ? (
          <>
            <LockIcon />
            <span className="text-xs mt-2">Photo hidden for privacy</span>
          </>
        ) : (
          item.image_url && <ItemImage url={item.image_url} alt={item.title} className="w-full h-full object-cover" />
        )}
        <div className="absolute top-3 left-3">
          <StatusBadge item={item} />
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold truncate">{item.title}</h3>
          {!!item.is_sensitive && <SensitiveBadge />}
        </div>
        <p className="text-sm text-muted mt-1 truncate">
          {item.location_name} · {timeAgo(item.created_at)}
        </p>
        <p className="text-sm font-medium text-primary mt-3">View details</p>
      </div>
    </Link>
  )
}