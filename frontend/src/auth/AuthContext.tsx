import { useEffect, useState, type ReactNode } from 'react'
import { apiLogin, apiMe, apiRegister, getToken, setToken, type ApiUser } from '../api/client'
import { AuthContext, type User } from './auth'

const KEY = 'findit_user'

function toUser(u: ApiUser): User {
  return { id: u.user_id, name: u.full_name, email: u.email, role: u.role }
}

// Keeps the user and the token in the browser so a page refresh does not log out
function store(u: User | null, token: string | null) {
  setToken(token)
  try {
    if (u) localStorage.setItem(KEY, JSON.stringify(u))
    else localStorage.removeItem(KEY)
  } catch { /* storage not available */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    if (!getToken()) return null
    try {
      const saved = localStorage.getItem(KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  // When the app opens, check that the saved token is still valid
  useEffect(() => {
    if (!getToken()) return
    apiMe()
      .then((u) => {
        const next = u ? toUser(u) : null
        setUser(next)
        store(next, u ? getToken() : null)
      })
      .catch(() => { /* server not reachable, keep the saved user for now */ })
  }, [])

  function save(u: User | null, token: string | null) {
    setUser(u)
    store(u, token)
  }

  async function login(email: string, password: string) {
    const data = await apiLogin(email, password)
    save(toUser(data.user), data.access_token)
  }

  // The register endpoint does not return a token, so log in right after it
    async function register(data: { name: string; email: string; password: string; role: 'student' | 'staff' }) {
    await apiRegister({ full_name: data.name, email: data.email, password: data.password, role: data.role })
    await login(data.email, data.password)
  }

  function logout() {
    save(null, null)
  }

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>
}