import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { getMyNotifications } from '../api/client'
import { useAuth } from '../auth/auth'

const link = ({ isActive }: { isActive: boolean }) => (isActive ? 'text-primary font-medium' : 'text-muted')

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const staff = user?.role === 'officer' || user?.role === 'admin'
  const initials = user?.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  const { pathname } = useLocation()
  const [unread, setUnread] = useState(0)

  // Count unread notifications again on every page change
  useEffect(() => {
    if (staff) return
    getMyNotifications()
      .then((rows) => setUnread(rows.filter((n) => !n.is_read).length))
      .catch(() => setUnread(0))
  }, [pathname, staff])

  return (
    <header className="h-[72px] bg-card border-b border-line flex items-center px-20 print:hidden">
      <Link to="/" className="text-2xl font-bold">FindIt</Link>
      {staff && (
        <span className="ml-2 text-xs font-semibold text-primary bg-sand rounded-full px-2.5 py-1 capitalize">{user?.role}</span>
      )}
        <nav className="mx-auto flex gap-8 px-6 whitespace-nowrap">
        {staff ? (
          <>
            <NavLink to="/staff" end className={link}>Dashboard</NavLink>
            <NavLink to="/browse" className={link}>Items</NavLink>
            <NavLink to="/staff/claims" className={link}>Claims</NavLink>
            <NavLink to="/staff/storage" className={link}>Storage</NavLink>
            {user?.role === 'admin' && <NavLink to="/admin" className={link}>Settings</NavLink>}
          </>
        ) : (
          <>
            <NavLink to="/" end className={link}>Home</NavLink>
            <NavLink to="/browse" className={link}>Browse items</NavLink>
        {/* My lost reports (screen 13) belongs to My claims, as in Figma */}
            <NavLink to="/my-claims" className={({ isActive }) => link({ isActive: isActive || pathname === '/my-reports' })}>
              My claims
            </NavLink>
          </>
        )}
      </nav>
      {/* Officers and admins add found items, students and staff report lost ones (Figma) */}
      <Link
        to={staff ? '/report-found' : '/report-lost'}
        className="bg-primary text-white text-sm font-semibold rounded-lg h-10 px-5 flex items-center shrink-0 whitespace-nowrap"
      >
        {staff ? '+ Add found item' : 'Report item'}
      </Link>
            {!staff && (
        <Link to="/notifications" className="ml-5 relative w-10 h-10 flex items-center justify-center" title="Notifications">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
             {unread > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[11px] font-semibold flex items-center justify-center">
              {unread}
            </span>
          )}
        </Link>
      )}
      <div className="ml-5 w-10 h-10 shrink-0 rounded-full bg-sand flex items-center justify-center text-sm font-semibold" title={user?.email}>
        {initials}
      </div>
      <button onClick={() => { logout(); navigate('/login') }} className="ml-4 text-sm text-muted hover:text-primary whitespace-nowrap">
        Log out
      </button>
    </header>
  )
}