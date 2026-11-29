import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Cover from '../components/Cover'
import StatusBanner from '../components/StatusBanner'
import { listBooks } from '../lib/booksRepo'
import { loadBooksCache, saveBooksCache } from '../lib/cache'
import { coverSources, directSources } from '../lib/covers'
import { classifyError, type ProblemKind } from '../lib/errors'
import { filterBooks, groupByYear, readBooks, wishlistBooks } from '../lib/library'
import { formatPrice } from '../lib/price'
import { shortReadDate } from '../lib/readDate'
import type { Book } from '../lib/types'

/** Una riga dell'elenco: copertina piccola, titolo e autore, e a destra la data o il prezzo. */
function BookRow({ book, src, meta }: { book: Book; src: string | null; meta: string }) {
  return (
    <li>
      <Link
        to={`/libro/${book.id}`}
        className="row-item"
        aria-label={[book.title, book.authors].filter(Boolean).join(', ')}
      >
        <Cover src={src} title={book.title} authors={book.authors} width={200} bare />
        <span className="row-text">
          <span className="row-title">{book.title}</span>
          {book.authors && <span className="row-authors">{book.authors}</span>}
        </span>
        {meta && <span className="row-meta">{meta}</span>}
      </Link>
    </li>
  )
}

export default function Library() {
  // Si parte dall'ultimo elenco salvato sul dispositivo, così le copertine compaiono subito.
  const [books, setBooks] = useState<Book[] | null>(() => loadBooksCache())
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<ProblemKind | null>(null)
  const [signed, setSigned] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  // La sezione aperta sta nell'indirizzo, così tornando dalla scheda di un libro si ritrova quella giusta.
  const [params] = useSearchParams()
  const section = params.get('lista') === 'wishlist' ? 'wishlist' : 'read'

  const load = useCallback(async () => {
    try {
      const fresh = await listBooks()
      setBooks(fresh)
      saveBooksCache(fresh)
      setProblem(null)
    } catch (err) {
      setProblem(classifyError(err, navigator.onLine))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void load()
    window.addEventListener('online', load)
    return () => window.removeEventListener('online', load)
  }, [load])

  useEffect(() => {
    if (!books) return
    let alive = true
    void coverSources(books).then((sources) => {
      if (alive) setSigned(sources)
    })
    return () => {
      alive = false
    }
  }, [books])

  const sources = useMemo(() => ({ ...directSources(books ?? []), ...signed }), [books, signed])
  const inSection = useMemo(
    () => (section === 'wishlist' ? wishlistBooks(books ?? []) : readBooks(books ?? [])),
    [books, section],
  )
  const visible = useMemo(() => filterBooks(inSection, query), [inSection, query])
  const groups = useMemo(() => (section === 'read' ? groupByYear(visible) : []), [section, visible])

  return (
    <main className="screen library">
      <header className="topbar">
        <h1>Diario di lettura</h1>
        <Link to="/impostazioni" className="icon-button" aria-label="Impostazioni">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="8" cy="17" r="2" />
          </svg>
        </Link>
      </header>

      <nav className="sections" aria-label="Sezioni">
        <Link to="/" aria-current={section === 'read' ? 'page' : undefined}>
          Letti
        </Link>
        <Link to="/?lista=wishlist" aria-current={section === 'wishlist' ? 'page' : undefined}>
          Wishlist
        </Link>
      </nav>

      <StatusBanner kind={problem} />

      {inSection.length > 0 && (
        <input
          type="search"
          className="search"
          aria-label="Cerca per titolo o autore"
          placeholder="Cerca per titolo o autore"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}

      {!books && !loaded && <p className="muted">Caricamento…</p>}

      {books && inSection.length === 0 && !problem && (
        <p className="empty">
          {section === 'wishlist'
            ? 'La wishlist è vuota. Tocca + per aggiungere un libro che vuoi leggere.'
            : 'Ancora nessun libro. Tocca + per aggiungere il primo.'}
        </p>
      )}

      {inSection.length > 0 && visible.length === 0 && (
        <p className="empty">Nessun libro corrisponde alla ricerca.</p>
      )}

      {section === 'wishlist' && visible.length > 0 && (
        <ul className="rows">
          {visible.map((book) => (
            <BookRow
              key={book.id}
              book={book}
              src={sources[book.id] ?? null}
              meta={book.price === null ? '' : formatPrice(book.price)}
            />
          ))}
        </ul>
      )}

      {groups.map((group) => (
        <section key={group.year} className="year" aria-labelledby={`anno-${group.year}`}>
          <div className="year-head">
            <h2 id={`anno-${group.year}`}>{group.year}</h2>
            <span className="year-count">
              {group.books.length === 1 ? '1 libro' : `${group.books.length} libri`}
            </span>
          </div>
          <ul className="rows">
            {group.books.map((book) => (
              <BookRow
                key={book.id}
                book={book}
                src={sources[book.id] ?? null}
                meta={book.readDate ? shortReadDate(book.readDate, book.readPrecision) : ''}
              />
            ))}
          </ul>
        </section>
      ))}

      {problem ? (
        <button type="button" className="add-bar" disabled>
          Aggiungi un libro
        </button>
      ) : (
        <Link
          to={section === 'wishlist' ? '/aggiungi?lista=wishlist' : '/aggiungi'}
          className="add-bar"
        >
          Aggiungi un libro
        </Link>
      )}
    </main>
  )
}
