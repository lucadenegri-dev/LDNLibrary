import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import Cover from '../components/Cover'
import StatusBanner from '../components/StatusBanner'
import { listBooks } from '../lib/booksRepo'
import { loadBooksCache, saveBooksCache } from '../lib/cache'
import { coverSources, directSources } from '../lib/covers'
import { classifyError, type ProblemKind } from '../lib/errors'
import { filterBooks, groupByYear } from '../lib/library'
import type { Book } from '../lib/types'

export default function Library() {
  // Si parte dall'ultimo elenco salvato sul dispositivo, così le copertine compaiono subito.
  const [books, setBooks] = useState<Book[] | null>(() => loadBooksCache())
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<ProblemKind | null>(null)
  const [signed, setSigned] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')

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
  const visible = useMemo(() => filterBooks(books ?? [], query), [books, query])
  const groups = useMemo(() => groupByYear(visible), [visible])

  return (
    <main className="screen library">
      <header className="topbar">
        <h1>Libreria</h1>
        <Link to="/impostazioni" className="icon-button" aria-label="Impostazioni">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="8" cy="17" r="2" />
          </svg>
        </Link>
      </header>

      <StatusBanner kind={problem} />

      {books && books.length > 0 && (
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

      {books && books.length === 0 && !problem && (
        <p className="empty">Ancora nessun libro. Tocca + per aggiungere il primo.</p>
      )}

      {books && books.length > 0 && groups.length === 0 && (
        <p className="empty">Nessun libro corrisponde alla ricerca.</p>
      )}

      {groups.map((group) => (
        <section key={group.year} className="year" aria-labelledby={`anno-${group.year}`}>
          <div className="year-head">
            <h2 id={`anno-${group.year}`}>{group.year}</h2>
            <span className="year-count">
              {group.books.length === 1 ? '1 libro' : `${group.books.length} libri`}
            </span>
          </div>
          <ul className="grid">
            {group.books.map((book) => (
              <li key={book.id}>
                <Link
                  to={`/libro/${book.id}`}
                  className="grid-item"
                  aria-label={[book.title, book.authors].filter(Boolean).join(', ')}
                >
                  <Cover src={sources[book.id] ?? null} title={book.title} authors={book.authors} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {problem ? (
        <button type="button" className="fab" aria-label="Aggiungi un libro" disabled>
          <span aria-hidden="true">+</span>
        </button>
      ) : (
        <Link to="/aggiungi" className="fab" aria-label="Aggiungi un libro">
          <span aria-hidden="true">+</span>
        </Link>
      )}
    </main>
  )
}
