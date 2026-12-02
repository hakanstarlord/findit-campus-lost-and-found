import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import ServerError from './ServerError'

export default function Layout() {
  const { pathname } = useLocation()
  return (
    <>
      <Navbar />
      {/* key: the message is cleared when the user opens another page */}
      <ServerError key={pathname} />
      <Outlet />
    </>
  )
}
