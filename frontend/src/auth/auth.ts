import { createContext, useContext } from 'react'

export type Role = 'student' | 'staff' | 'officer' | 'admin'
export type User = { id: number; name: string; email: string; role: Role }

export type AuthValue = {
  user: User | null
  login: (email: string, password: string) => Promise<void>
  register: (data: { name: string; email: string; password: string; role: 'student' | 'staff' }) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}