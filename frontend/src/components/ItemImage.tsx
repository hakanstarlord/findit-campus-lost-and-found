import { useEffect, useState } from 'react'
import { fetchImage } from '../api/client'

// Shows an item photo. It is loaded with fetchImage so the login token is sent.
export default function ItemImage({ url, alt, className }: { url: string; alt: string; className?: string }) {
  const [src, setSrc] = useState('')

  useEffect(() => {
    let active = true
    let local = ''
    fetchImage(url)
      .then((address) => {
        if (!active) return URL.revokeObjectURL(address)
        local = address
        setSrc(address)
      })
      .catch(() => { /* no photo is shown */ })
    // Free the browser memory when the photo is not needed any more
    return () => {
      active = false
      if (local) URL.revokeObjectURL(local)
    }
  }, [url])

  if (!src) return null
  return <img src={src} alt={alt} className={className} />
}