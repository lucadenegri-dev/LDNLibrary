import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { classifyError, problemMessage } from '../lib/errors'
import { normalizeEmail } from '../lib/invitesRepo'

export const MIN_PASSWORD = 8

type Mode = 'sign-in' | 'sign-up'

const info = (err: unknown) => (typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {})

function signInMessage(err: unknown): string {
  const { code, status } = info(err)
  if (code === 'invalid_credentials' || status === 400) return 'Email o password non corretti.'
  return problemMessage(classifyError(err, navigator.onLine))
}

function signUpMessage(err: unknown): string {
  const { code, status } = info(err)
  if (code === 'user_already_exists') return 'Esiste già un account con questa email. Accedi.'
  if (code === 'signup_disabled') return 'Le registrazioni non sono attive.'
  if (code === 'weak_password') return 'Questa password è troppo debole. Scegline una più lunga.'
  // Il controllo delle registrazioni nel database rifiuta con 403 le email non in elenco.
  if (status === 403) return 'Questa email non è stata invitata.'
  return problemMessage(classifyError(err, navigator.onLine))
}

export default function Login() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setNotice(null)
    setPassword('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (mode === 'sign-up') {
      const cleanEmail = normalizeEmail(email)
      if (!cleanEmail) {
        setError('Scrivi un indirizzo email valido.')
        return
      }
      if (password.length < MIN_PASSWORD) {
        setError(`La password deve avere almeno ${MIN_PASSWORD} caratteri.`)
        return
      }
      setBusy(true)
      try {
        const outcome = await signUp(cleanEmail, password)
        if (outcome === 'needs-confirmation') {
          setMode('sign-in')
          setPassword('')
          setNotice('Account creato. Controlla la posta per confermare l’email, poi accedi.')
        }
      } catch (err) {
        setError(signUpMessage(err))
      } finally {
        setBusy(false)
      }
      return
    }

    setBusy(true)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(signInMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const registering = mode === 'sign-up'

  return (
    <main className="screen login">
      <h1>Diario di lettura</h1>
      <p className="lede">
        {registering
          ? 'Crea il tuo diario. Serve un’email che sia stata invitata.'
          : 'I libri che hai letto, con la loro copertina.'}
      </p>
      <form onSubmit={handleSubmit} className="stack" noValidate>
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
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {notice && (
          <p role="status" className="message message-ok">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="message message-error">
            {error}
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={busy}>
          {registering ? (busy ? 'Creazione…' : 'Crea account') : busy ? 'Accesso…' : 'Accedi'}
        </button>
        <button
          type="button"
          className="button button-quiet"
          onClick={() => switchMode(registering ? 'sign-in' : 'sign-up')}
        >
          {registering ? 'Ho già un account' : 'Crea un account'}
        </button>
      </form>
    </main>
  )
}
