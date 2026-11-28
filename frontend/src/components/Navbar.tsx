import { NavLink, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const link = ({ isActive }: { isActive: boolean }) => (isActive ? 'text-primary font-medium' : 'text-muted')

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const staff = user?.role === 'officer' || user?.role === 'admin'
  const initials = user?.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <header className="h-[72px] bg-card border-b border-line flex items-center px-20">
      <Link to="/" className="text-2xl font-bold">FindIt</Link>
      {staff && (
        <span className="ml-2 text-xs font-semibold text-primary bg-sand rounded-full px-2.5 py-1 capitalize">{user?.role}</span>
      )}
      <nav className="mx-auto flex gap-10">
        {staff ? (
          <>
            <NavLink to="/staff" end className={link}>Dashboard</NavLink>
            <NavLink to="/browse" className={link}>Items</NavLink>
            <NavLink to="/staff/claims" className={link}>Claims</NavLink>
            {user?.role === 'admin' && <NavLink to="/admin" className={link}>Settings</NavLink>}
          </>
        ) : (
          <>
            <NavLink to="/" end className={link}>Home</NavLink>
            <NavLink to="/browse" className={link}>Browse items</NavLink>
            <NavLink to="/my-claims" className={link}>My claims</NavLink>
          </>
        )}
      </nav>
      <Link to="/report-lost" className="bg-primary text-white text-sm font-semibold rounded-lg h-10 px-5 flex items-center">
        Report item
      </Link>
      <div className="ml-5 w-10 h-10 rounded-full bg-sand flex items-center justify-center text-sm font-semibold" title={user?.email}>
        {initials}
      </div>
      <button onClick={() => { logout(); navigate('/login') }} className="ml-4 text-sm text-muted hover:text-primary">
        Log out
      </button>
    </header>
  )
}