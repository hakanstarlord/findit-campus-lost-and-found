import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import RequireAuth from './auth/RequireAuth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Register from './pages/Register'
import Home from './pages/Home'
import Browse from './pages/Browse'
import ItemDetail from './pages/ItemDetail'
import ClaimRequest from './pages/ClaimRequest'
import ReportItem from './pages/ReportItem'

function ComingSoon({ title }: { title: string }) {
  return <h1 className="text-2xl font-semibold text-center mt-24">{title} – coming soon</h1>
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
              <Route path="/items/:id/claim" element={<ClaimRequest />} />
              <Route path="/report-lost" element={<ReportItem key="lost" type="lost" />} />
              <Route path="/report-found" element={<ReportItem key="found" type="found" />} />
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