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
import MyClaims from './pages/MyClaims'
import StaffClaims from './pages/StaffClaims'
import ClaimReview from './pages/ClaimReview'
import Dashboard from './pages/Dashboard'
import StorageLimit from './pages/StorageLimit'
import AdminSettings from './pages/AdminSettings'
import Notifications from './pages/Notifications'
import ReportItem from './pages/ReportItem'
import QrLabel from './pages/QrLabel'
import MyReports from './pages/MyReports'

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
              <Route path="/my-claims" element={<MyClaims />} />
              <Route path="/my-reports" element={<MyReports />} />
              <Route path="/notifications" element={<Notifications />} />

              <Route element={<RequireAuth roles={['officer', 'admin']} />}>
              <Route path="/staff" element={<Dashboard />} />
                <Route path="/staff/claims" element={<StaffClaims />} />
                <Route path="/staff/claims/:id" element={<ClaimReview />} />
                <Route path="/staff/storage" element={<StorageLimit />} />
                <Route path="/staff/items/:id/label" element={<QrLabel />} />
              </Route>

              <Route element={<RequireAuth roles={['admin']} />}>
              <Route path="/admin" element={<AdminSettings />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}