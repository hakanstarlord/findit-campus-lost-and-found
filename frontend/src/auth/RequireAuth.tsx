import { Navigate, Outlet } from 'react-router-dom'
import { useAuth, type Role } from './AuthContext'

export default function RequireAuth({ roles }: { roles?: Role[] }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return <Outlet />
}