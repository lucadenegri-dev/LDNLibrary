import { useEffect, useId, useState, type FormEvent } from 'react'
import { classifyError, problemMessage } from '../lib/errors'
import { parsePrice, priceInputText } from '../lib/price'
import { todayLocal } from '../lib/readDate'
import type { BookDraft, BookStatus } from '../lib/types'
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
  const [series, setSeries] = useState(initial.series ?? '')
  const [translator, setTranslator] = useState(initial.translator ?? '')
  const [authors, setAuthors] = useState(initial.authors)
  const [publisher, setPublisher] = useState(initial.publisher ?? '')
  const [publishedDate, setPublishedDate] = useState(initial.publishedDate ?? '')
  const [isbn, setIsbn] = useState(initial.isbn ?? '')
  const [pageCount, setPageCount] = useState(initial.pageCount === null ? '' : String(initial.pageCount))
  const [description, setDescription] = useState(initial.description)
  const [note, setNote] = useState(initial.note)
  const statusGroup = useId()
  const [status, setStatus] = useState<BookStatus>(initial.status)
  // La data resta in memoria anche mentre il libro è in wishlist: tornando a "L'ho letto" si ritrova.
  const [read, setRead] = useState({
    date: initial.readDate ?? todayLocal(),
    precision: initial.readPrecision,
  })
  const [priceText, setPriceText] = useState(priceInputText(initial.price))
  const [whereToBuy, setWhereToBuy] = useState(initial.whereToBuy ?? '')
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
    const price = status === 'wishlist' ? parsePrice(priceText) : initial.price
    if (price === 'invalid') {
      setError('Il prezzo non è un numero valido.')
      return
    }
    const pages = Number.parseInt(pageCount, 10)
    const draft: BookDraft = {
      ...initial,
      status,
      title: title.trim(),
      subtitle: orNull(subtitle),
      categories: orNull(categories),
      dimensions: orNull(dimensions),
      series: orNull(series),
      translator: orNull(translator),
      authors: authors.trim(),
      publisher: orNull(publisher),
      publishedDate: orNull(publishedDate),
      isbn: orNull(isbn),
      pageCount: Number.isFinite(pages) && pages > 0 ? pages : null,
      description: description.trim(),
      note: note.trim(),
      readDate: status === 'wishlist' ? null : read.date,
      readPrecision: read.precision,
      // Prezzo e dove comprarlo si modificano solo in wishlist; per un libro letto restano com'erano.
      price,
      whereToBuy: status === 'wishlist' ? orNull(whereToBuy) : initial.whereToBuy,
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

      <fieldset className="field">
        <legend>Stato</legend>
        <div className="segmented">
          {(
            [
              ['read', "L'ho letto"],
              ['wishlist', 'Lo voglio leggere'],
            ] as const
          ).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name={statusGroup}
                checked={status === value}
                onChange={() => setStatus(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {status === 'read' ? (
        <ReadDateField value={read} onChange={setRead} />
      ) : (
        <div className="wishlist-fields">
          <label className="field">
            <span>Prezzo</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="€"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Dove comprarlo</span>
            <input
              type="text"
              placeholder="Una libreria o un indirizzo web"
              autoCapitalize="none"
              value={whereToBuy}
              onChange={(e) => setWhereToBuy(e.target.value)}
            />
          </label>
        </div>
      )}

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
            <span>Traduzione</span>
            <input type="text" value={translator} onChange={(e) => setTranslator(e.target.value)} />
          </label>
          <label className="field">
            <span>Editore</span>
            <input type="text" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </label>
          <label className="field">
            <span>Collana</span>
            <input type="text" value={series} onChange={(e) => setSeries(e.target.value)} />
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
