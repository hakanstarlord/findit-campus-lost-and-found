import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { getItem, type Item } from '../api/client'
import { formatDate } from '../utils/date'

// Printable label for a found item. The QR holds the item's qr_code,
// which the officer scans on the Claim Review page at handover.
export default function QrLabel() {
  const { id } = useParams()
  // undefined = loading, null = not found
  const [item, setItem] = useState<Item | null | undefined>(undefined)

  useEffect(() => {
    getItem(Number(id)).then(setItem)
  }, [id])

  if (item === undefined) return <p className="text-muted text-center mt-24">Loading label...</p>

  // Only found items get a QR code, and only officers and admins receive it
  if (!item || !item.qr_code) {
    return (
      <div className="max-w-xl mx-auto mt-24 bg-card border border-line rounded-2xl p-10 text-center">
        <h1 className="text-2xl font-semibold">No QR label</h1>
        <p className="text-muted mt-2">Only found items have a QR code.</p>
        <Link to="/browse" className="inline-flex mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 items-center">
          Browse items
        </Link>
      </div>
    )
  }

  const place = item.building && item.building !== 'Unknown'
    ? `${item.location_name}, ${item.building}`
    : item.location_name

  return (
    <main className="max-w-[640px] mx-auto py-8 print:py-0">
      <div className="print:hidden">
        <Link to={`/items/${item.item_id}`} className="text-sm font-medium text-muted">← Back to item</Link>
        <h1 className="text-[32px] font-semibold mt-3">QR label</h1>
        <p className="text-muted">Print this label and attach it to the item. At handover, scan it on the claim page.</p>
      </div>

      <div className="mt-6 print:mt-0 w-[480px] bg-white border-2 border-ink rounded-xl p-5 flex gap-5 items-start">
        <div className="w-[140px] shrink-0">
          <QRCodeSVG value={item.qr_code} size={140} level="M" />
          {/* Written code, so it can be typed if the scanner does not work */}
          <p className="text-[10px] leading-tight break-all mt-2">{item.qr_code}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">FindIt · Lost &amp; Found</p>
          <p className="text-lg font-semibold leading-tight mt-1">{item.title}</p>
          <p className="text-sm font-semibold mt-1">Item #{item.item_id}</p>
          <div className="text-sm mt-3 space-y-0.5">
            <p>{item.category_name}</p>
            <p>Found at {place}</p>
            <p>Found on {formatDate(item.event_date)}</p>
            {item.storage_location && <p>Shelf: {item.storage_location}</p>}
            {item.retention_until && <p>Keep until: {formatDate(item.retention_until)}</p>}
          </div>
        </div>
      </div>

      <button
        onClick={() => window.print()}
        className="mt-6 bg-primary text-white font-semibold rounded-lg h-12 px-6 print:hidden"
      >
        Print label
      </button>
    </main>
  )
}