import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import BookForm from '../components/BookForm'
import Cover from '../components/Cover'
import StatusBanner from '../components/StatusBanner'
import { deleteBook, getBook, updateBook } from '../lib/booksRepo'
import { loadBooksCache } from '../lib/cache'
import { coverSources, removeCover, uploadCover } from '../lib/covers'
import { classifyError, problemMessage, type ProblemKind } from '../lib/errors'
import { formatPrice, isWebLink, siteName } from '../lib/price'
import { readSentence, todayLocal, wishlistSince } from '../lib/readDate'
import type { Book, BookDraft, ReadPrecision } from '../lib/types'
import ReadDateField from '../components/ReadDateField'

type Mode = 'view' | 'edit' | 'confirm-delete' | 'mark-read'

/** 'it' → 'Italiano'. Un codice che il dispositivo non conosce resta scritto com'è. */
function languageName(code: string | null): string | null {
  if (!code) return null
  try {
    const name = new Intl.DisplayNames(['it'], { type: 'language' }).of(code)
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : code
  } catch {
    return code
  }
}

export default function BookDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { userId } = useAuth()

  const [book, setBook] = useState<Book | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<ProblemKind | null>(null)
  const [coverSrc, setCoverSrc] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [photo, setPhoto] = useState<File | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [finished, setFinished] = useState<{ date: string; precision: ReadPrecision }>({
    date: todayLocal(),
    precision: 'day',
  })
  const [markError, setMarkError] = useState<string | null>(null)
  const [marking, setMarking] = useState(false)

  useEffect(() => {
    let alive = true
    setLoaded(false)
    getBook(id)
      .then((found) => {
        if (!alive) return
        setBook(found)
        setProblem(null)
      })
      .catch((err) => {
        if (!alive) return
        // Senza rete o con il database in pausa si mostra la copia salvata, in sola lettura.
        setBook(loadBooksCache()?.find((cached) => cached.id === id) ?? null)
        setProblem(classifyError(err, navigator.onLine))
      })
      .finally(() => alive && setLoaded(true))
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    if (!book) return
    let alive = true
    setCoverSrc(book.coverPath ? null : book.coverUrl)
    void coverSources([book]).then((sources) => {
      if (alive) setCoverSrc(sources[book.id] ?? null)
    })
    return () => {
      alive = false
    }
  }, [book])

  async function saveEdit(draft: BookDraft) {
    if (!book) return
    let next = draft
    if (photo && userId) {
      // Prima la foto: se non si carica, il libro resta com'era e l'errore compare nella scheda.
      next = { ...draft, coverPath: await uploadCover(userId, book.id, photo) }
    }
    const updated = await updateBook(book.id, next)
    if (book.coverPath && book.coverPath !== updated.coverPath) void removeCover(book.coverPath)
    setBook(updated)
    setPhoto(null)
    setMode('view')
  }

  /** "L'ho letto": il libro passa dalla wishlist ai letti con la data scelta. */
  async function markAsRead() {
    if (!book) return
    setMarking(true)
    setMarkError(null)
    try {
      const updated = await updateBook(book.id, {
        ...book,
        status: 'read',
        readDate: finished.date,
        readPrecision: finished.precision,
      })
      setBook(updated)
      setMode('view')
    } catch (err) {
      setMarkError(problemMessage(classifyError(err, navigator.onLine)))
    } finally {
      setMarking(false)
    }
  }

  async function confirmDelete() {
    if (!book) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteBook(book.id)
      navigate(book.status === 'wishlist' ? '/?lista=wishlist' : '/')
    } catch (err) {
      setDeleteError(problemMessage(classifyError(err, navigator.onLine)))
      setDeleting(false)
    }
  }

  // Si torna alla sezione a cui il libro appartiene.
  const inWishlist = book?.status === 'wishlist'
  const back = (
    <Link to={inWishlist ? '/?lista=wishlist' : '/'} className="back-link">
      <span className="back-arrow" aria-hidden="true">
        ←
      </span>
      Indietro
    </Link>
  )

  if (!loaded) {
    return (
      <main className="screen" aria-busy="true">
        <header className="topbar">{back}</header>
        <p className="muted">Caricamento…</p>
      </main>
    )
  }

  if (!book) {
    return (
      <main className="screen">
        <header className="topbar">{back}</header>
        <StatusBanner kind={problem} />
        {!problem && <p className="empty">Libro non trovato.</p>}
      </main>
    )
  }

  if (mode === 'edit') {
    return (
      <main className="screen">
        <header className="topbar">
          <button
            type="button"
            className="back-link"
            onClick={() => {
              // Annullare scarta anche la foto scelta: non deve riapparire a un salvataggio successivo.
              setPhoto(null)
              setMode('view')
            }}
          >
            Annulla
          </button>
          <h1>Modifica</h1>
        </header>
        <BookForm
          initial={book}
          onSubmit={saveEdit}
          submitLabel="Salva modifiche"
          coverPreview={coverSrc}
          onPickCover={setPhoto}
        />
      </main>
    )
  }

  const edition = [book.publisher, book.publishedDate?.slice(0, 4)].filter(Boolean).join(', ')
  const readOnly = problem !== null
  const whereToBuy = book.whereToBuy
  // Solo le righe che hanno un valore: un dato mancante non lascia un'etichetta vuota.
  const facts: { label: string; value: ReactNode }[] = [
    // Prezzo e dove comprarlo servono finché il libro è da comprare.
    { label: 'Prezzo', value: inWishlist && book.price !== null ? formatPrice(book.price) : null },
    {
      label: 'Dove comprarlo',
      value:
        inWishlist && whereToBuy ? (
          isWebLink(whereToBuy) ? (
            <a href={whereToBuy.trim()} target="_blank" rel="noopener noreferrer">
              {siteName(whereToBuy)}
            </a>
          ) : (
            whereToBuy
          )
        ) : null,
    },
    { label: 'Traduzione', value: book.translator },
    { label: 'Editore', value: book.publisher },
    { label: 'Collana', value: book.series },
    { label: 'Anno di pubblicazione', value: book.publishedDate },
    { label: 'Pagine', value: book.pageCount === null ? null : String(book.pageCount) },
    { label: 'Lingua', value: languageName(book.language) },
    { label: 'ISBN', value: book.isbn },
    { label: 'Categoria', value: book.categories },
    { label: 'Dimensioni', value: book.dimensions },
  ].filter((fact) => Boolean(fact.value))

  return (
    <main className="screen book-detail">
      <header className="topbar">{back}</header>
      <StatusBanner kind={problem} />

      <div className="detail-cover">
        <Cover src={coverSrc} title={book.title} authors={book.authors} loading="eager" width={800} />
      </div>

      <h1 className="detail-title">{book.title}</h1>
      {book.subtitle && <p className="detail-subtitle">{book.subtitle}</p>}
      {book.authors && <p className="detail-authors">{book.authors}</p>}
      {edition && <p className="muted">{edition}</p>}
      {inWishlist ? (
        <>
          <p className="detail-read">{wishlistSince(book.createdAt)}</p>
          {mode === 'mark-read' ? (
            <div className="mark-read stack">
              <ReadDateField value={finished} onChange={setFinished} />
              {markError && (
                <p role="alert" className="message message-error">
                  {markError}
                </p>
              )}
              <div className="row">
                <button type="button" className="button button-primary" disabled={marking} onClick={markAsRead}>
                  Conferma
                </button>
                <button type="button" className="button" disabled={marking} onClick={() => setMode('view')}>
                  Annulla
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="button button-primary mark-read-button"
              disabled={readOnly}
              onClick={() => {
                setFinished({ date: todayLocal(), precision: 'day' })
                setMarkError(null)
                setMode('mark-read')
              }}
            >
              L'ho letto
            </button>
          )}
        </>
      ) : (
        book.readDate && <p className="detail-read">{readSentence(book.readDate, book.readPrecision)}</p>
      )}

      {book.note && (
        <section className="detail-section detail-note">
          <h2>La mia nota</h2>
          <p className="prose">{book.note}</p>
        </section>
      )}

      {book.description && (
        <section className="detail-section">
          <h2>Descrizione</h2>
          <p className="prose">{book.description}</p>
        </section>
      )}

      {(facts.length > 0 || book.googleVolumeId) && (
        <section className="detail-section">
          <h2>Dati del libro</h2>
          <dl className="facts">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {book.googleVolumeId && (
            <a
              className="detail-link"
              href={`https://books.google.com/books?id=${encodeURIComponent(book.googleVolumeId)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Apri su Google Books
            </a>
          )}
        </section>
      )}

      {mode === 'confirm-delete' ? (
        <div className="message message-error" role="group" aria-label="Conferma eliminazione">
          <p>Eliminare questo libro? Non si può annullare.</p>
          {deleteError && <p role="alert">{deleteError}</p>}
          <div className="message-actions">
            <button type="button" className="button button-danger" disabled={deleting} onClick={confirmDelete}>
              Sì, elimina
            </button>
            <button type="button" className="button" disabled={deleting} onClick={() => setMode('view')}>
              Annulla
            </button>
          </div>
        </div>
      ) : (
        <div className="detail-actions">
          <button
            type="button"
            className="button"
            disabled={readOnly}
            onClick={() => {
              setPhoto(null)
              setMode('edit')
            }}
          >
            Modifica
          </button>
          <button
            type="button"
            className="button button-quiet button-danger-text"
            disabled={readOnly}
            onClick={() => setMode('confirm-delete')}
          >
            Elimina
          </button>
        </div>
      )}
    </main>
  )
}
