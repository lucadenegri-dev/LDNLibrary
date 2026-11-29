import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { classifyError, problemMessage } from '../lib/errors'

function messageFor(err: unknown): string {
  const info = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {}
  if (info.code === 'invalid_credentials' || info.status === 400) {
    return 'Email o password non corretti.'
  }
  return problemMessage(classifyError(err, navigator.onLine))
}

export default function Login() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(messageFor(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen login">
      <h1>Diario di lettura</h1>
      <p className="lede">I libri che hai letto, con la loro copertina.</p>
      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="message message-error">
            {error}
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? 'Accesso…' : 'Accedi'}
        </button>
      </form>
    </main>
  )
}
