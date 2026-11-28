import { NavLink, Link } from 'react-router-dom'

const link = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'text-primary font-medium' : 'text-muted'

export default function Navbar() {
  return (
    <header className="h-[72px] bg-card border-b border-line flex items-center px-20">
      <Link to="/" className="text-2xl font-bold">FindIt</Link>
      <nav className="ml-auto mr-auto flex gap-10">
        <NavLink to="/" end className={link}>Home</NavLink>
        <NavLink to="/browse" className={link}>Browse items</NavLink>
        <NavLink to="/my-claims" className={link}>My claims</NavLink>
      </nav>
      <Link to="/report-lost" className="bg-primary text-white text-sm font-semibold rounded-lg h-10 px-5 flex items-center">
        Report item
      </Link>
      <div className="ml-5 w-10 h-10 rounded-full bg-sand flex items-center justify-center text-sm font-semibold">
        AY
      </div>
    </header>
  )
}