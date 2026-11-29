import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { downloadBackup } from '../lib/backup'
import { listBooks } from '../lib/booksRepo'
import { classifyError, problemMessage } from '../lib/errors'
import { getGoogleBooksKey, setGoogleBooksKey } from '../lib/settingsRepo'

const describe = (err: unknown) => problemMessage(classifyError(err, navigator.onLine))

export default function Settings() {
  const { signOut } = useAuth()

  const [key, setKey] = useState('')
  const [keyLoaded, setKeyLoaded] = useState(false)
  const [keyVisible, setKeyVisible] = useState(false)
  const [keySaved, setKeySaved] = useState(false)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [savingKey, setSavingKey] = useState(false)

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getGoogleBooksKey()
      .then((stored) => {
        if (!alive) return
        setKey(stored)
        setKeyLoaded(true)
      })
      // Se la chiave non si legge il campo resta bloccato: salvarlo vuoto la cancellerebbe.
      .catch((err) => alive && setKeyError(describe(err)))
    return () => {
      alive = false
    }
  }, [])

  async function saveKey(event: FormEvent) {
    event.preventDefault()
    setSavingKey(true)
    setKeySaved(false)
    setKeyError(null)
    try {
      await setGoogleBooksKey(key.trim())
      setKey(key.trim())
      setKeySaved(true)
    } catch (err) {
      setKeyError(describe(err))
    } finally {
      setSavingKey(false)
    }
  }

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

      <section className="settings-section">
        <h2>Google Books</h2>
        <p className="muted">
          Serve per trovare le edizioni e le copertine. La chiave si crea gratis nella console Google Cloud,
          abilitando la Books API, e resta salvata nel tuo account.
        </p>
        <form onSubmit={saveKey} className="stack">
          <label className="field">
            <span>Chiave Google Books</span>
            <input
              // Non un campo password: il telefono proporrebbe di salvarla al posto della password di accesso.
              type="text"
              className={keyVisible ? undefined : 'masked'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={key}
              disabled={!keyLoaded}
              onChange={(event) => {
                setKey(event.target.value)
                setKeySaved(false)
              }}
            />
          </label>
          <div className="row">
            <button type="submit" className="button button-primary" disabled={!keyLoaded || savingKey}>
              Salva chiave
            </button>
            <button type="button" className="button button-quiet" onClick={() => setKeyVisible((v) => !v)}>
              {keyVisible ? 'Nascondi' : 'Mostra'}
            </button>
          </div>
          {keySaved && (
            <p role="status" className="message message-ok">
              Chiave salvata.
            </p>
          )}
          {keyError && (
            <p role="alert" className="message message-error">
              {keyError}
            </p>
          )}
        </form>
      </section>

      <section className="settings-section">
        <h2>Copia di sicurezza</h2>
        <p className="muted">
          Il backup contiene dati, descrizioni e note. Le foto di copertina che hai caricato restano su Supabase.
        </p>
        <button type="button" className="button" disabled={exporting} onClick={exportBackup}>
          Esporta backup
        </button>
        {exportError && (
          <p role="alert" className="message message-error">
            {exportError}
          </p>
        )}
      </section>

      <section className="settings-section">
        <h2>Account</h2>
        <button type="button" className="button" onClick={handleSignOut}>
          Esci
        </button>
        {signOutError && (
          <p role="alert" className="message message-error">
            {signOutError}
          </p>
        )}
      </section>
    </main>
  )
}
