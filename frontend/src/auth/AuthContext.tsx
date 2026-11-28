import { useState, type ReactNode } from 'react'
import { AuthContext, type Role, type User } from './auth'

const KEY = 'findit_user'

// TODO: replace with real API calls when the backend auth endpoints are ready
function mockRole(email: string): Role {
  if (email.startsWith('admin')) return 'admin'
  if (email.startsWith('officer')) return 'officer'
  return 'student'
}

function nameFromEmail(email: string) {
  return email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem(KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  function save(u: User | null) {
    setUser(u)
    try {
      if (u) localStorage.setItem(KEY, JSON.stringify(u))
      else localStorage.removeItem(KEY)
    } catch { /* storage not available */ }
  }

  async function login(email: string, password: string) {
    if (!email || !password) throw new Error('Please enter your email and password.')
    save({ id: 1, name: nameFromEmail(email), email, role: mockRole(email) })
  }

  async function register(data: { name: string; email: string; password: string }) {
    save({ id: 1, name: data.name, email: data.email, role: 'student' })
  }

  function logout() {
    save(null)
  }

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>
}