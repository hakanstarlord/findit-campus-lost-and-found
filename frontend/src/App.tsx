import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/auth'
import RequireAuth from './auth/RequireAuth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Register from './pages/Register'
import ReportLost from './pages/ReportLost'
import Browse from './pages/Browse'
import ItemDetail from './pages/ItemDetail'

function ComingSoon({ title }: { title: string }) {
  return <h1 className="text-2xl font-semibold text-center mt-24">{title} – coming soon</h1>
}

function Home() {
  const { user } = useAuth()
  if (user?.role === 'officer' || user?.role === 'admin') return <Navigate to="/staff" replace />
  return <ComingSoon title="Home" />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/browse" element={<Browse />} />
              <Route path="/items/:id" element={<ItemDetail />} />
              <Route path="/items/:id/claim" element={<ComingSoon title="Claim request" />} />
              <Route path="/report-lost" element={<ReportLost />} />
              <Route path="/my-claims" element={<ComingSoon title="My claims" />} />
               <Route path="/notifications" element={<ComingSoon title="Notifications" />} />
              <Route element={<RequireAuth roles={['officer', 'admin']} />}>
                <Route path="/staff" element={<ComingSoon title="Staff dashboard" />} />
                <Route path="/staff/claims" element={<ComingSoon title="Claims to review" />} />
              </Route>

              <Route element={<RequireAuth roles={['admin']} />}>
                <Route path="/admin" element={<ComingSoon title="Admin settings" />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}