import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { useAuth } from '../auth/AuthContext'

const input = 'w-full h-12 bg-white border border-line rounded-lg px-4 outline-none focus:border-primary'
const label = 'block text-sm font-medium mb-2'

export default function Register() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [f, setF] = useState({ name: '', email: '', studentId: '', password: '', confirm: '', kvkk: false })
  const [error, setError] = useState('')

  if (user) return <Navigate to="/" replace />

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.email.endsWith('.edu.tr')) return setError('Please use your university email (.edu.tr).')
    if (f.password.length < 8) return setError('Password must be at least 8 characters.')
    if (f.password !== f.confirm) return setError('Passwords do not match.')
    if (!f.kvkk) return setError('Please accept the privacy notice.')
    setError('')
    await register({ name: f.name, email: f.email, studentId: f.studentId, password: f.password })
    navigate('/')
  }

  return (
    <AuthShell>
      <h1 className="text-[32px] font-semibold">Create an account</h1>
      <p className="text-muted">Use your university email to sign up.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
        <div><label className={label}>Full name</label><input required className={input} placeholder="e.g. Ayşe Yılmaz" value={f.name} onChange={set('name')} /></div>
        <div><label className={label}>University email</label><input type="email" required className={input} placeholder="name@university.edu.tr" value={f.email} onChange={set('email')} /></div>
        <div><label className={label}>Student / staff ID</label><input required className={input} placeholder="e.g. 2021123456" value={f.studentId} onChange={set('studentId')} /></div>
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