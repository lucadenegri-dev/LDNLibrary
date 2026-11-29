import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import BarcodeScanner from '../components/BarcodeScanner'
import BookForm from '../components/BookForm'
import EditionList from '../components/EditionList'
import { useAuth } from '../auth/AuthProvider'
import { BookPageError, publisherPageUrl, readBookPage, type BookPageErrorKind } from '../lib/bookPage'
import { createBook, draftFromEdition, emptyDraft, listBooks, updateBook } from '../lib/booksRepo'
import { loadBooksCache } from '../lib/cache'
import { uploadCover } from '../lib/covers'
import { classifyError, problemMessage } from '../lib/errors'
import {
  completeEdition,
  GoogleBooksError,
  searchByIsbn,
  searchByText,
  type GoogleBooksErrorKind,
} from '../lib/googleBooks'
import { isBookBarcode, parseIsbn } from '../lib/isbn'
import { todayLocal } from '../lib/readDate'
import { getGoogleBooksKey } from '../lib/settingsRepo'
import type { Book, BookDraft, BookStatus, Edition } from '../lib/types'

type Step =
  | { kind: 'start' }
  | { kind: 'editions'; editions: Edition[]; isbn?: string }
  | { kind: 'form'; draft: BookDraft }
  | { kind: 'saved-without-photo'; bookId: string }

type Problem = { message: string; manualIsbn?: string }

const GOOGLE_MESSAGES: Record<GoogleBooksErrorKind, string> = {
  'no-key': 'Manca la chiave di Google Books: la inserisce nelle Impostazioni chi gestisce l’app.',
  'bad-key': 'La chiave di Google Books non è valida. Controllala nelle Impostazioni.',
  quota: 'Hai raggiunto il limite giornaliero di Google Books. Riprova domani o inserisci il libro a mano.',
  network: 'Non riesco a contattare Google Books. Riprova o inserisci il libro a mano.',
  other: 'Non riesco a contattare Google Books. Riprova o inserisci il libro a mano.',
}

const listPath = (status: BookStatus) => (status === 'wishlist' ? '/?lista=wishlist' : '/')

const PAGE_MESSAGES: Record<BookPageErrorKind, string> = {
  unavailable: 'La lettura delle pagine non è attiva: va installata la funzione su Supabase.',
  unreadable: 'Non riesco a leggere questa pagina. Controlla il link o inserisci il libro a mano.',
  'not-a-book': 'In questa pagina non ho trovato i dati di un libro. Prova con la pagina dell’editore.',
}

export default function AddBook() {
  const navigate = useNavigate()
  // Si arriva dalla sezione "Letti" o dalla wishlist: la scheda parte da lì, ma si può cambiare.
  const [params] = useSearchParams()
  const target: BookStatus = params.get('lista') === 'wishlist' ? 'wishlist' : 'read'
  const { userId } = useAuth()
  const [photo, setPhoto] = useState<File | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'start' })
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [isbnText, setIsbnText] = useState('')
  const [titleText, setTitleText] = useState('')
  const [authorText, setAuthorText] = useState('')
  const [linkText, setLinkText] = useState('')
  const [existing, setExisting] = useState<Book[]>(() => loadBooksCache() ?? [])
  const titleInput = useRef<HTMLInputElement>(null)
  // Ogni ricerca ha un numero: se nel frattempo l'utente ha fatto altro, il risultato in ritardo si scarta.
  const searchRun = useRef(0)

  // Serve solo per avvisare se il libro c'è già: se non si riesce a leggere, vale l'ultimo elenco salvato.
  useEffect(() => {
    let alive = true
    listBooks()
      .then((books) => alive && setExisting(books))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  /** Esegue una ricerca su Google Books con la chiave dell'utente, traducendo gli errori in messaggi. */
  async function search(run: (key: string, stillWanted: () => boolean) => Promise<void>) {
    const mine = ++searchRun.current
    const stillWanted = () => searchRun.current === mine
    setBusy(true)
    setProblem(null)
    try {
      const key = await getGoogleBooksKey()
      await run(key, stillWanted)
    } catch (err) {
      if (!stillWanted()) return
      setProblem({
        message:
          err instanceof GoogleBooksError
            ? GOOGLE_MESSAGES[err.kind]
            : problemMessage(classifyError(err, navigator.onLine)),
      })
    } finally {
      if (stillWanted()) setBusy(false)
    }
  }

  async function handleIsbn(raw: string, source: 'typed' | 'scanned') {
    const compact = raw.replace(/[\s-]/g, '')
    if (source === 'scanned' && /^\d{13}$/.test(compact) && !isBookBarcode(compact)) {
      setProblem({
        message: 'Questo codice a barre non è di un libro. Cerca quello che inizia con 978 o 979.',
      })
      return
    }
    const parsed = parseIsbn(raw)
    if (!parsed) {
      setProblem({ message: 'Questo non sembra un ISBN valido. Controlla le cifre.' })
      return
    }
    // Se l'editore ha una pagina raggiungibile dall'ISBN la si legge per prima: è più affidabile
    // del catalogo. Se non si riesce, si prosegue con Google Books come prima.
    const pageUrl = publisherPageUrl(parsed.isbn13)
    if (pageUrl) {
      const mine = ++searchRun.current
      setBusy(true)
      setProblem(null)
      const fromPage = await readBookPage(pageUrl).catch(() => null)
      if (searchRun.current !== mine) return
      if (fromPage) {
        openForm({ ...draftFromEdition(fromPage, todayLocal(), target), isbn: parsed.isbn13 })
        return
      }
    }
    await search(async (key, stillWanted) => {
      const editions = await searchByIsbn(parsed.isbn13, key)
      if (!stillWanted()) return
      if (editions.length === 0) {
        setProblem({ message: 'Nessuna edizione trovata per questo ISBN.', manualIsbn: parsed.isbn13 })
      } else if (editions.length === 1) {
        const full = await completeEdition(editions[0], key)
        if (!stillWanted()) return
        // L'ISBN letto dal libro vale più di quello, a volte assente, del catalogo.
        openForm({ ...draftFromEdition(full, todayLocal(), target), isbn: parsed.isbn13 })
      } else {
        setStep({ kind: 'editions', editions, isbn: parsed.isbn13 })
      }
    })
  }

  /** Apre la scheda dell'edizione scelta dall'elenco, dopo averne chiesto i dati completi. */
  async function pickEdition(edition: Edition, isbn?: string) {
    const mine = ++searchRun.current
    setBusy(true)
    let full = edition
    try {
      full = await completeEdition(edition, await getGoogleBooksKey())
    } catch {
      // Se la chiave non si legge si apre comunque la scheda con i dati della ricerca.
    }
    if (searchRun.current !== mine) return
    const draft = draftFromEdition(full, todayLocal(), target)
    openForm(isbn ? { ...draft, isbn } : draft)
  }

  async function handleTextSearch(event: FormEvent) {
    event.preventDefault()
    if (titleText.trim() === '') {
      setProblem({ message: 'Scrivi almeno il titolo.' })
      return
    }
    await search(async (key, stillWanted) => {
      const editions = await searchByText(titleText.trim(), authorText.trim(), key)
      if (!stillWanted()) return
      if (editions.length === 0) {
        setProblem({
          message: 'Nessuna edizione trovata. Prova con meno parole o inserisci il libro a mano.',
        })
      } else {
        setStep({ kind: 'editions', editions })
      }
    })
  }

  /** Legge i dati dalla pagina del libro incollata dall'utente (editore o libreria online). */
  async function handleLink(event: FormEvent) {
    event.preventDefault()
    const url = linkText.trim()
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(url)) {
      setProblem({ message: 'Incolla un indirizzo web completo, che inizi con https://' })
      return
    }
    const mine = ++searchRun.current
    setBusy(true)
    setProblem(null)
    try {
      const edition = await readBookPage(url)
      if (searchRun.current !== mine) return
      openForm(draftFromEdition(edition, todayLocal(), target))
    } catch (err) {
      if (searchRun.current !== mine) return
      setProblem({ message: PAGE_MESSAGES[err instanceof BookPageError ? err.kind : 'unreadable'] })
      setBusy(false)
    }
  }

  function openForm(draft: BookDraft) {
    // Aprire una scheda annulla qualsiasi ricerca ancora in corso.
    searchRun.current++
    setBusy(false)
    setProblem(null)
    setPhoto(null)
    setStep({ kind: 'form', draft })
  }

  function backToStart() {
    searchRun.current++
    setBusy(false)
    setProblem(null)
    setStep({ kind: 'start' })
  }

  async function save(draft: BookDraft) {
    const book = await createBook(draft)
    if (photo && userId) {
      // La foto ha bisogno dell'id del libro, quindi viene dopo. Se non va, il libro resta salvato.
      try {
        const coverPath = await uploadCover(userId, book.id, photo)
        await updateBook(book.id, { ...draft, coverPath })
      } catch {
        setStep({ kind: 'saved-without-photo', bookId: book.id })
        return
      }
    }
    // Si torna alla lista in cui il libro è finito, che può non essere quella di partenza.
    navigate(listPath(draft.status))
  }

  const draftIsbn = step.kind === 'form' ? step.draft.isbn : null
  const duplicate = draftIsbn ? existing.find((book) => book.isbn === draftIsbn) : undefined

  return (
    <main className="screen add-book">
      <header className="topbar">
        {step.kind === 'start' || step.kind === 'saved-without-photo' ? (
          <Link to={listPath(target)} className="back-link">
            {step.kind === 'start' ? (
              'Annulla'
            ) : (
              <>
                <span className="back-arrow" aria-hidden="true">
                  ←
                </span>
                Indietro
              </>
            )}
          </Link>
        ) : (
          <button type="button" className="back-link" onClick={backToStart}>
            <span className="back-arrow" aria-hidden="true">
              ←
            </span>
            Indietro
          </button>
        )}
        <h1>Aggiungi un libro</h1>
      </header>

      {step.kind === 'start' && (
        <div className="stack">
          <button
            type="button"
            className="button button-primary button-large"
            onClick={() => {
              setProblem(null)
              setScanning(true)
            }}
          >
            Inquadra il codice a barre
          </button>

          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault()
              void handleIsbn(isbnText, 'typed')
            }}
          >
            <label className="field">
              <span>ISBN</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="978…"
                value={isbnText}
                onChange={(event) => setIsbnText(event.target.value)}
              />
            </label>
            <button type="submit" className="button" disabled={busy} aria-label="Cerca ISBN">
              Cerca
            </button>
          </form>

          <form className="stack text-search" onSubmit={handleTextSearch}>
            <p className="divider">oppure cerca l'edizione</p>
            <label className="field">
              <span>Titolo del libro</span>
              <input
                ref={titleInput}
                type="text"
                value={titleText}
                onChange={(event) => setTitleText(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Autore (facoltativo)</span>
              <input type="text" value={authorText} onChange={(event) => setAuthorText(event.target.value)} />
            </label>
            <button type="submit" className="button" disabled={busy}>
              Cerca edizioni
            </button>
          </form>

          {/* noValidate: il controllo dell'indirizzo lo fa l'app, con un messaggio in italiano. */}
          <form className="stack text-search" onSubmit={handleLink} noValidate>
            <p className="divider">oppure incolla il link della pagina del libro</p>
            <label className="field">
              <span>Link alla pagina del libro</span>
              <input
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="https://…"
                value={linkText}
                onChange={(event) => setLinkText(event.target.value)}
              />
            </label>
            <button type="submit" className="button" disabled={busy}>
              Leggi pagina
            </button>
          </form>

          {busy && <p className="muted">Ricerca in corso…</p>}

          {problem && (
            <div className="message message-error">
              <p role="alert">{problem.message}</p>
              {problem.manualIsbn && (
                <div className="message-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      setProblem(null)
                      titleInput.current?.focus()
                    }}
                  >
                    Cerca per titolo
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => openForm({ ...emptyDraft(todayLocal(), target), isbn: problem.manualIsbn ?? null })}
                  >
                    Inserisci a mano con questo ISBN
                  </button>
                </div>
              )}
            </div>
          )}

          <button type="button" className="button button-quiet" onClick={() => openForm(emptyDraft(todayLocal(), target))}>
            Inserisci a mano
          </button>
        </div>
      )}

      {step.kind === 'editions' && (
        <div className="stack">
          <p className="muted">Scegli l'edizione che hai letto.</p>
          <EditionList editions={step.editions} onPick={(edition) => void pickEdition(edition, step.isbn)} />
          {busy && <p className="muted">Recupero i dati dell'edizione…</p>}
        </div>
      )}

      {step.kind === 'form' && (
        <div className="stack">
          {duplicate && (
            <p className="message message-warn">
              {duplicate.status === 'wishlist'
                ? 'Questo libro è già nella tua wishlist.'
                : 'Questo libro è già tra i tuoi libri letti.'}
            </p>
          )}
          <BookForm initial={step.draft} onSubmit={save} submitLabel="Salva" onPickCover={setPhoto} />
        </div>
      )}

      {step.kind === 'saved-without-photo' && (
        <div className="stack">
          <p className="message message-warn">
            Libro salvato, ma la foto non è stata caricata. Riprova dalla scheda.
          </p>
          <Link to={`/libro/${step.bookId}`} className="button button-primary">
            Apri la scheda
          </Link>
          <Link to="/" className="button">
            Torna alla libreria
          </Link>
        </div>
      )}

      {scanning && (
        <BarcodeScanner
          onDetected={(code) => {
            setScanning(false)
            void handleIsbn(code, 'scanned')
          }}
          onClose={() => setScanning(false)}
        />
      )}
    </main>
  )
}
