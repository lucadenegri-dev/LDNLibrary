import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import BookForm from '../components/BookForm'
import Cover from '../components/Cover'
import StatusBanner from '../components/StatusBanner'
import { deleteBook, getBook, updateBook } from '../lib/booksRepo'
import { loadBooksCache } from '../lib/cache'
import { coverSources, removeCover, uploadCover } from '../lib/covers'
import { classifyError, problemMessage, type ProblemKind } from '../lib/errors'
import { readSentence } from '../lib/readDate'
import type { Book, BookDraft } from '../lib/types'

type Mode = 'view' | 'edit' | 'confirm-delete'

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

  async function confirmDelete() {
    if (!book) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteBook(book.id)
      navigate('/')
    } catch (err) {
      setDeleteError(problemMessage(classifyError(err, navigator.onLine)))
      setDeleting(false)
    }
  }

  const back = (
    <Link to="/" className="back-link">
      Libreria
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

  return (
    <main className="screen book-detail">
      <header className="topbar">{back}</header>
      <StatusBanner kind={problem} />

      <div className="detail-cover">
        <Cover src={coverSrc} title={book.title} authors={book.authors} loading="eager" width={800} />
      </div>

      <h1 className="detail-title">{book.title}</h1>
      {book.authors && <p className="detail-authors">{book.authors}</p>}
      {edition && <p className="muted">{edition}</p>}
      <p className="detail-read">{readSentence(book.readDate, book.readPrecision)}</p>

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
