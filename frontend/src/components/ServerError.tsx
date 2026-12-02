import { useEffect, useState } from 'react'
import { LOAD_ERROR_EVENT } from '../api/client'

// Shown at the top of the page when the API could not be reached,
// so an empty list is not mistaken for "no items".
export default function ServerError() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const onError = () => setShow(true)
    window.addEventListener(LOAD_ERROR_EVENT, onError)
    return () => window.removeEventListener(LOAD_ERROR_EVENT, onError)
  }, [])

  if (!show) return null

  return (
    <div role="alert" className="bg-red-50 border-b border-red-200 text-red-700 text-sm px-20 py-3 flex items-center gap-4 print:hidden">
      <p>Cannot reach the server, so some data could not be loaded. Please try again later.</p>
      <button type="button" onClick={() => window.location.reload()} className="ml-auto font-semibold underline shrink-0">
        Try again
      </button>
    </div>
  )
}
