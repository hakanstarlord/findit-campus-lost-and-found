import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { useAuth } from '../auth/auth'

const input = 'w-full h-12 bg-white border border-line rounded-lg px-4 outline-none focus:border-primary'
const label = 'block text-sm font-medium mb-2'

// Only Istinye University staff and student emails can register
const ALLOWED_DOMAINS = ['@istinye.edu.tr', '@stu.istinye.edu.tr']

const ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'staff', label: 'Staff' },
] as const

export default function Register() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', kvkk: false })
  const [role, setRole] = useState<'student' | 'staff'>('student')
  const [error, setError] = useState('')

  if (user) return <Navigate to="/" replace />

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const email = f.email.trim().toLowerCase()
    if (!ALLOWED_DOMAINS.some((d) => email.endsWith(d))) {
      return setError('Please use your Istinye University email (@istinye.edu.tr or @stu.istinye.edu.tr).')
    }
    if (f.password.length < 8) return setError('Password must be at least 8 characters.')
    if (f.password !== f.confirm) return setError('Passwords do not match.')
    if (!f.kvkk) return setError('Please accept the privacy notice.')
    setError('')
    try {
      await register({ name: f.name, email, password: f.password, role })
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <AuthShell>
      <h1 className="text-[32px] font-semibold">Create an account</h1>
      <p className="text-muted">Use your university email to sign up.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
        <div>
          <label className={label}>I am a</label>
          <div className="grid grid-cols-2 gap-3">
            {ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRole(r.value)}
                className={`h-12 rounded-lg border font-medium ${
                  role === r.value ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <div><label className={label}>Full name</label><input required className={input} placeholder="e.g. Ayşe Yılmaz" value={f.name} onChange={set('name')} /></div>
        <div><label className={label}>University email</label><input type="email" required className={input} placeholder="name@stu.istinye.edu.tr" value={f.email} onChange={set('email')} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className={label}>Password</label><input type="password" required className={input} placeholder="••••••••" value={f.password} onChange={set('password')} /></div>
          <div><label className={label}>Confirm password</label><input type="password" required className={input} placeholder="••••••••" value={f.confirm} onChange={set('confirm')} /></div>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="w-5 h-5 accent-primary" checked={f.kvkk} onChange={set('kvkk')} />
          I agree to the <span className="text-primary font-medium">privacy notice (KVKK)</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="h-12 bg-primary text-white font-semibold rounded-lg">Create account</button>
        <p className="text-sm text-muted">Already have an account? <Link to="/login" className="text-primary font-semibold">Log in</Link></p>
      </form>
    </AuthShell>
  )
}