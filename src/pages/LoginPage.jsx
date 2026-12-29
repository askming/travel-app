import { useState } from 'react'
import { login } from '../lib/api'
import RotatingGlobe from '../components/RotatingGlobe'
import '@fontsource/pacifico'
import '@fontsource-variable/quicksand'

const SCRIPT = { fontFamily: "'Pacifico', cursive" }
const ROUNDED = { fontFamily: "'Quicksand Variable', system-ui, sans-serif" }

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(password)
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 to-stone-50 flex flex-col items-center justify-center gap-10 p-4" style={ROUNDED}>
      <RotatingGlobe size={240} />
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-8 w-full max-w-sm text-center">
        <h1 className="text-4xl text-sky-700 mb-3" style={SCRIPT}>Ming's Travel Log</h1>
        <p className="text-stone-500 text-base font-semibold tracking-wide mb-7">Memories from exploring the world</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            autoFocus
            className="w-full px-5 py-2.5 rounded-full border border-sky-200 text-sm text-center focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-sky-500 to-cyan-400 text-white py-2.5 rounded-full text-sm font-bold tracking-wide shadow-sm hover:from-sky-600 hover:to-cyan-500 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Please wait…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
