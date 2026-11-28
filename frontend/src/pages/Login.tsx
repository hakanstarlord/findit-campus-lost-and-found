import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { useAuth } from '../auth/AuthContext'

const input = 'w-full h-12 bg-white border border-line rounded-lg px-4 outline-none focus:border-primary'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  if (user) return <Navigate to="/" replace />

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <AuthShell>
      <h1 className="text-[32px] font-semibold">Welcome back</h1>
      <p className="text-muted">Log in with your university email.</p>
      <form onSubmit={submit} className="mt-10 flex flex-col gap-5">
        <div>
          <label className="block text-sm font-medium mb-2">Email</label>
          <input type="email" required className={input} placeholder="name@university.edu.tr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-2">Password</label>
          <input type="password" required className={input} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="h-12 bg-primary text-white font-semibold rounded-lg mt-2">Log in</button>
        <p className="text-sm text-muted">
          Don't have an account? <Link to="/register" className="text-primary font-semibold">Sign up</Link>
        </p>
      </form>
    </AuthShell>
  )
}