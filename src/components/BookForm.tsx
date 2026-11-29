import { useEffect, useState, type FormEvent } from 'react'
import { classifyError, problemMessage } from '../lib/errors'
import type { BookDraft } from '../lib/types'
import Cover from './Cover'
import ReadDateField from './ReadDateField'

type Props = {
  initial: BookDraft
  onSubmit: (draft: BookDraft) => Promise<void>
  submitLabel: string
  /** L'indirizzo della copertina attuale, se diverso dal link di Google Books (foto già caricata). */
  coverPreview?: string | null
  /** Se presente compare "Cambia copertina"; riceve la foto scelta, da caricare al salvataggio. */
  onPickCover?: (file: File) => void
}

const orNull = (text: string) => (text.trim() === '' ? null : text.trim())

/** La scheda di un libro, usata sia per aggiungerlo sia per modificarlo. */
export default function BookForm({ initial, onSubmit, submitLabel, coverPreview, onPickCover }: Props) {
  const [title, setTitle] = useState(initial.title)
  const [subtitle, setSubtitle] = useState(initial.subtitle ?? '')
  const [categories, setCategories] = useState(initial.categories ?? '')
  const [dimensions, setDimensions] = useState(initial.dimensions ?? '')
  const [authors, setAuthors] = useState(initial.authors)
  const [publisher, setPublisher] = useState(initial.publisher ?? '')
  const [publishedDate, setPublishedDate] = useState(initial.publishedDate ?? '')
  const [isbn, setIsbn] = useState(initial.isbn ?? '')
  const [pageCount, setPageCount] = useState(initial.pageCount === null ? '' : String(initial.pageCount))
  const [description, setDescription] = useState(initial.description)
  const [note, setNote] = useState(initial.note)
  const [read, setRead] = useState({ date: initial.readDate, precision: initial.readPrecision })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // I dati dell'edizione arrivano già compilati dal catalogo: restano chiusi finché non servono.
  const [detailsOpen, setDetailsOpen] = useState(initial.title.trim() === '')
  const [pickedPreview, setPickedPreview] = useState<string | null>(null)

  // L'anteprima della foto scelta occupa memoria finché non viene rilasciata.
  useEffect(() => {
    return () => {
      if (pickedPreview) URL.revokeObjectURL(pickedPreview)
    }
  }, [pickedPreview])

  function pickCover(file: File | undefined) {
    if (!file || !onPickCover) return
    setPickedPreview(URL.createObjectURL(file))
    onPickCover(file)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (title.trim() === '') {
      setDetailsOpen(true)
      setError('Il titolo è obbligatorio.')
      return
    }
    const pages = Number.parseInt(pageCount, 10)
    const draft: BookDraft = {
      ...initial,
      title: title.trim(),
      subtitle: orNull(subtitle),
      categories: orNull(categories),
      dimensions: orNull(dimensions),
      authors: authors.trim(),
      publisher: orNull(publisher),
      publishedDate: orNull(publishedDate),
      isbn: orNull(isbn),
      pageCount: Number.isFinite(pages) && pages > 0 ? pages : null,
      description: description.trim(),
      note: note.trim(),
      readDate: read.date,
      readPrecision: read.precision,
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(draft)
    } catch (err) {
      setError(problemMessage(classifyError(err, navigator.onLine)))
    } finally {
      setBusy(false)
    }
  }

  const edition = [publisher.trim(), publishedDate.trim().slice(0, 4)].filter(Boolean).join(', ')

  return (
    <form onSubmit={handleSubmit} className="book-form stack" noValidate>
      <div className="book-head">
        <Cover
          src={pickedPreview ?? coverPreview ?? initial.coverUrl}
          title={title || 'Senza titolo'}
          authors={authors}
          loading="eager"
        />
        <div className="book-head-text">
          <p className="book-title">{title || 'Nuovo libro'}</p>
          {subtitle.trim() && <p className="book-subtitle">{subtitle}</p>}
          {authors && <p>{authors}</p>}
          {edition && <p className="muted">{edition}</p>}
          {onPickCover && (
            <label className="button button-quiet file-button">
              <span>Cambia copertina</span>
              <input
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(event) => pickCover(event.target.files?.[0])}
              />
            </label>
          )}
        </div>
      </div>

      <ReadDateField value={read} onChange={setRead} />

      <label className="field">
        <span>Descrizione</span>
        <textarea rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>

      <label className="field">
        <span>La mia nota</span>
        <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <details
        className="book-details"
        open={detailsOpen}
        onToggle={(event) => setDetailsOpen(event.currentTarget.open)}
      >
        <summary>Dati del libro</summary>
        <div className="stack">
          <label className="field">
            <span>Titolo</span>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Sottotitolo</span>
            <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Autore</span>
            <input type="text" value={authors} onChange={(e) => setAuthors(e.target.value)} />
          </label>
          <label className="field">
            <span>Editore</span>
            <input type="text" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </label>
          <label className="field">
            <span>Anno di pubblicazione</span>
            <input
              type="text"
              inputMode="numeric"
              value={publishedDate}
              onChange={(e) => setPublishedDate(e.target.value)}
            />
          </label>
          <label className="field">
            <span>ISBN</span>
            <input type="text" inputMode="numeric" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
          </label>
          <label className="field">
            <span>Pagine</span>
            <input
              type="text"
              inputMode="numeric"
              value={pageCount}
              onChange={(e) => setPageCount(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="field">
            <span>Categoria</span>
            <input type="text" value={categories} onChange={(e) => setCategories(e.target.value)} />
          </label>
          <label className="field">
            <span>Dimensioni</span>
            <input type="text" value={dimensions} onChange={(e) => setDimensions(e.target.value)} />
          </label>
        </div>
      </details>

      {error && (
        <p role="alert" className="message message-error">
          {error}
        </p>
      )}

      <button type="submit" className="button button-primary" disabled={busy}>
        {busy ? 'Salvataggio…' : submitLabel}
      </button>
    </form>
  )
}
