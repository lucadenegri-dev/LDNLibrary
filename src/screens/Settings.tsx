import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { downloadBackup } from '../lib/backup'
import { listBooks } from '../lib/booksRepo'
import { classifyError, problemMessage } from '../lib/errors'
import { addInvite, InviteError, listInvites, removeInvite } from '../lib/invitesRepo'
import { getAppSettings, setGoogleBooksKey } from '../lib/settingsRepo'
import { MIN_PASSWORD } from './Login'

const describe = (err: unknown) => problemMessage(classifyError(err, navigator.onLine))

/** La chiave di Google Books: la vede e la cambia solo chi gestisce l'app, e vale per tutti. */
function GoogleBooksKey({ initial }: { initial: string }) {
  const [key, setKey] = useState(initial)
  const [visible, setVisible] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      await setGoogleBooksKey(key.trim())
      setKey(key.trim())
      setSaved(true)
    } catch (err) {
      setError(describe(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-section">
      <h2>Google Books</h2>
      <p className="muted">
        Serve per trovare le edizioni e le copertine. La chiave si crea gratis nella console Google Cloud,
        abilitando la Books API. Vale per te e per gli amici che inviti.
      </p>
      <form onSubmit={save} className="stack">
        <label className="field">
          <span>Chiave Google Books</span>
          <input
            // Non un campo password: il telefono proporrebbe di salvarla al posto della password di accesso.
            type="text"
            className={visible ? undefined : 'masked'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={key}
            onChange={(event) => {
              setKey(event.target.value)
              setSaved(false)
            }}
          />
        </label>
        <div className="row">
          <button type="submit" className="button button-primary" disabled={saving}>
            Salva chiave
          </button>
          <button type="button" className="button button-quiet" onClick={() => setVisible((v) => !v)}>
            {visible ? 'Nascondi' : 'Mostra'}
          </button>
        </div>
        {saved && (
          <p role="status" className="message message-ok">
            Chiave salvata.
          </p>
        )}
        {error && (
          <p role="alert" className="message message-error">
            {error}
          </p>
        )}
      </form>
    </section>
  )
}

const INVITE_MESSAGES = {
  'invalid-email': 'Scrivi un indirizzo email valido.',
  'already-invited': 'Questa email è già nell’elenco.',
} as const

/** Le email che possono creare un account. Solo chi gestisce l'app vede questa sezione. */
function Friends() {
  const [invites, setInvites] = useState<string[] | null>(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    listInvites()
      .then((list) => alive && setInvites(list))
      .catch((err) => alive && setError(describe(err)))
    return () => {
      alive = false
    }
  }, [])

  async function invite(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const added = await addInvite(email)
      setInvites((list) => [...(list ?? []), added].sort())
      setEmail('')
    } catch (err) {
      setError(err instanceof InviteError ? INVITE_MESSAGES[err.kind] : describe(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(target: string) {
    setError(null)
    try {
      await removeInvite(target)
      setInvites((list) => (list ?? []).filter((item) => item !== target))
    } catch (err) {
      setError(describe(err))
    }
  }

  return (
    <section className="settings-section">
      <h2>Amici</h2>
      <p className="muted">
        Solo chi ha un’email in questo elenco può creare un account. Ognuno ha il suo diario, separato dal tuo.
        Dopo che un amico si è registrato puoi togliere la sua email: l’account resta.
      </p>
      {invites && invites.length === 0 && <p className="muted">Nessun invito in attesa.</p>}
      {invites && invites.length > 0 && (
        <ul className="invites">
          {invites.map((item) => (
            <li key={item}>
              <span>{item}</span>
              <button
                type="button"
                className="button button-quiet"
                aria-label={`Togli ${item}`}
                onClick={() => void remove(item)}
              >
                Togli
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={invite} className="inline-form" noValidate>
        <label className="field">
          <span>Email da invitare</span>
          <input
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button type="submit" className="button" disabled={busy}>
          Invita
        </button>
      </form>
      {error && (
        <p role="alert" className="message message-error">
          {error}
        </p>
      )}
    </section>
  )
}

function ChangePassword() {
  const { changePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setDone(false)
    setError(null)
    if (password.length < MIN_PASSWORD) {
      setError(`La password deve avere almeno ${MIN_PASSWORD} caratteri.`)
      return
    }
    setBusy(true)
    try {
      await changePassword(password)
      setPassword('')
      setDone(true)
    } catch (err) {
      const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined
      setError(
        code === 'same_password'
          ? 'È la stessa password di prima.'
          : code === 'weak_password'
            ? 'Questa password è troppo debole. Scegline una più lunga.'
            : describe(err),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <label className="field">
        <span>Nuova password</span>
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setDone(false)
          }}
        />
      </label>
      <div className="row">
        <button type="submit" className="button" disabled={busy}>
          Cambia password
        </button>
      </div>
      {done && (
        <p role="status" className="message message-ok">
          Password cambiata.
        </p>
      )}
      {error && <p className="message message-error">{error}</p>}
    </form>
  )
}

export default function Settings() {
  const { signOut, userId } = useAuth()

  // Chi gestisce l'app e la chiave condivisa. Finché non si sa, le sezioni riservate non compaiono.
  const [app, setApp] = useState<{ ownerId: string | null; googleBooksKey: string } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getAppSettings()
      .then((settings) => alive && setApp(settings))
      .catch((err) => alive && setLoadError(describe(err)))
    return () => {
      alive = false
    }
  }, [])

  const isOwner = app !== null && app.ownerId !== null && app.ownerId === userId

  async function exportBackup() {
    setExporting(true)
    setExportError(null)
    try {
      downloadBackup(await listBooks())
    } catch (err) {
      setExportError(describe(err))
    } finally {
      setExporting(false)
    }
  }

  async function handleSignOut() {
    setSignOutError(null)
    try {
      await signOut()
    } catch (err) {
      setSignOutError(describe(err))
    }
  }

  return (
    <main className="screen settings">
      <header className="topbar">
        <Link to="/" className="back-link">
          <span className="back-arrow" aria-hidden="true">
            ←
          </span>
          Indietro
        </Link>
        <h1>Impostazioni</h1>
      </header>

      {loadError && (
        <p role="alert" className="message message-error">
          {loadError}
        </p>
      )}

      {isOwner && <GoogleBooksKey initial={app.googleBooksKey} />}
      {isOwner && <Friends />}

      <section className="settings-section">
        <h2>Copia di sicurezza</h2>
        <p className="muted">
          Il backup contiene dati, descrizioni e note. Le foto di copertina che hai caricato restano su Supabase.
        </p>
        <button type="button" className="button" disabled={exporting} onClick={exportBackup}>
          Esporta backup
        </button>
        {exportError && <p className="message message-error">{exportError}</p>}
      </section>

      <section className="settings-section">
        <h2>Account</h2>
        <ChangePassword />
        <button type="button" className="button" onClick={handleSignOut}>
          Esci
        </button>
        {signOutError && <p className="message message-error">{signOutError}</p>}
      </section>
    </main>
  )
}
