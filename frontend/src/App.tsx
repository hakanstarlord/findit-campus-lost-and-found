import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import ReportLost from './pages/ReportLost'

function ComingSoon({ title }: { title: string }) {
  return <h1 className="text-2xl font-semibold text-center mt-24">{title} – coming soon</h1>
}

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <Routes>
        <Route path="/" element={<ComingSoon title="Home" />} />
        <Route path="/report-lost" element={<ReportLost />} />
        <Route path="/browse" element={<ComingSoon title="Browse items" />} />
        <Route path="/my-claims" element={<ComingSoon title="My claims" />} />
      </Routes>
    </BrowserRouter>
  )
}