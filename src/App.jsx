import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { isLoggedIn, onAuthChange, verifySession } from './lib/api'
import LoginPage from './pages/LoginPage'
import TripsPage from './pages/TripsPage'
import TripPage from './pages/TripPage'
import DiaryEntryPage from './pages/DiaryEntryPage'
import SharePage from './pages/SharePage'
import ShareEntryPage from './pages/ShareEntryPage'

export default function App() {
  const [session, setSession] = useState(isLoggedIn())

  useEffect(() => {
    verifySession()
    return onAuthChange(setSession)
  }, [])

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/login" element={!session ? <LoginPage /> : <Navigate to="/" />} />
        <Route path="/" element={session ? <TripsPage /> : <Navigate to="/login" />} />
        <Route path="/trips/:slug" element={session ? <TripPage /> : <Navigate to="/login" />} />
        <Route path="/trips/:slug/diary/:entryId" element={session ? <DiaryEntryPage /> : <Navigate to="/login" />} />
        <Route path="/share/:slug" element={<SharePage />} />
        <Route path="/share/:slug/diary/:entryId" element={<ShareEntryPage />} />
      </Routes>
    </BrowserRouter>
  )
}
