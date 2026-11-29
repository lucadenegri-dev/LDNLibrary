import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deleteBook, emptyDraft, getBook, updateBook } from '../lib/booksRepo'
import { claimBooksCache, saveBooksCache } from '../lib/cache'
import { removeCover, uploadCover } from '../lib/covers'
import type { Book } from '../lib/types'
import { renderScreen } from '../test-utils'
import BookDetail from './BookDetail'

vi.mock('../lib/booksRepo', async (original) => ({
  ...(await original<typeof import('../lib/booksRepo')>()),
  getBook: vi.fn(),
  updateBook: vi.fn(),
  deleteBook: vi.fn(),
}))
vi.mock('../lib/readDate', async (original) => ({
  ...(await original<typeof import('../lib/readDate')>()),
  todayLocal: () => '2026-11-29',
}))
vi.mock('../lib/covers', async (original) => ({
  ...(await original<typeof import('../lib/covers')>()),
  coverSources: vi.fn().mockResolvedValue({}),
  uploadCover: vi.fn(),
  removeCover: vi.fn().mockResolvedValue(undefined),
}))

const rosa: Book = {
  ...emptyDraft('2026-11-28'),
  id: 'b1',
  createdAt: 'c',
  updatedAt: 'u',
  title: 'Il nome della rosa',
  authors: 'Umberto Eco',
  publisher: 'Bompiani',
  publishedDate: '1989',
  isbn: '9788845207051',
  description: 'Un’abbazia, sette morti.',
  note: 'Letto in montagna.',
}

const open = (book: Book | null = rosa) => {
  vi.mocked(getBook).mockResolvedValue(book)
  return renderScreen(<BookDetail />, { route: '/libro/b1', path: '/libro/:id' })
}

beforeEach(() => {
  vi.mocked(updateBook).mockImplementation(async (id, draft) => ({ ...rosa, ...draft, id }))
  vi.mocked(deleteBook).mockResolvedValue(undefined)
  URL.createObjectURL = vi.fn(() => 'blob:anteprima')
  URL.revokeObjectURL = vi.fn()
})

test('mostra dati, data formattata, descrizione e nota', async () => {
  open()
  expect(await screen.findByRole('heading', { name: 'Il nome della rosa' })).toBeInTheDocument()
  expect(getBook).toHaveBeenCalledWith('b1')
  // Senza immagine il nome compare anche nel riquadro che sostituisce la copertina: qui si guarda la scheda.
  expect(screen.getByText('Umberto Eco', { selector: 'p' })).toBeInTheDocument()
  expect(screen.getByText('Bompiani, 1989')).toBeInTheDocument()
  expect(screen.getByText('Letto il 28 novembre 2026')).toBeInTheDocument()
  expect(screen.getByText('Un’abbazia, sette morti.')).toBeInTheDocument()
  expect(screen.getByText('Letto in montagna.')).toBeInTheDocument()
})

test('precisione mese e anno hanno la loro frase', async () => {
  const first = open({ ...rosa, readDate: '2019-03-01', readPrecision: 'month' })
  expect(await screen.findByText('Letto a marzo 2019')).toBeInTheDocument()
  first.unmount()
  open({ ...rosa, readDate: '2008-01-01', readPrecision: 'year' })
  expect(await screen.findByText('Letto nel 2008')).toBeInTheDocument()
})

test('senza descrizione né nota non mostra sezioni vuote', async () => {
  open({ ...rosa, description: '', note: '' })
  await screen.findByRole('heading', { name: 'Il nome della rosa' })
  expect(screen.queryByRole('heading', { name: 'Descrizione' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'La mia nota' })).not.toBeInTheDocument()
})

test('modifica: updateBook riceve la nota nuova e la scheda la mostra', async () => {
  open()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Modifica' }))
  const note = screen.getByLabelText('La mia nota')
  await user.clear(note)
  await user.type(note, 'Riletto al mare.')
  await user.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  await waitFor(() => expect(updateBook).toHaveBeenCalled())
  expect(vi.mocked(updateBook).mock.calls[0][0]).toBe('b1')
  expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({
    title: 'Il nome della rosa',
    note: 'Riletto al mare.',
    coverPath: null,
  })
  expect(await screen.findByText('Riletto al mare.')).toBeInTheDocument()
  expect(uploadCover).not.toHaveBeenCalled()
})

test('cambio copertina: carica la foto, salva il percorso e toglie la foto precedente', async () => {
  vi.mocked(uploadCover).mockResolvedValue('u1/b1-2.jpg')
  open({ ...rosa, coverPath: 'u1/b1-1.jpg' })
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Modifica' }))
  const file = new File(['foto'], 'copertina.jpg', { type: 'image/jpeg' })
  await user.upload(screen.getByLabelText('Cambia copertina'), file)
  expect(screen.getByRole('img', { name: /Copertina di/ })).toHaveAttribute('src', 'blob:anteprima')
  await user.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  await waitFor(() => expect(updateBook).toHaveBeenCalled())
  expect(uploadCover).toHaveBeenCalledWith('u1', 'b1', file)
  expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({ coverPath: 'u1/b1-2.jpg' })
  expect(removeCover).toHaveBeenCalledWith('u1/b1-1.jpg')
})

test('se la foto non si carica il libro non viene modificato e l’errore si vede', async () => {
  vi.mocked(uploadCover).mockRejectedValue(new TypeError('Failed to fetch'))
  open()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Modifica' }))
  await user.upload(
    screen.getByLabelText('Cambia copertina'),
    new File(['foto'], 'c.jpg', { type: 'image/jpeg' }),
  )
  await user.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(updateBook).not.toHaveBeenCalled()
})

test('elimina: chiede conferma, poi deleteBook e ritorno alla Libreria', async () => {
  open()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Elimina' }))
  expect(screen.getByText('Eliminare questo libro? Non si può annullare.')).toBeInTheDocument()
  expect(deleteBook).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Sì, elimina' }))
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
  expect(deleteBook).toHaveBeenCalledWith('b1')
})

test('elimina annullato: deleteBook non chiamato', async () => {
  open()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Elimina' }))
  await user.click(screen.getByRole('button', { name: 'Annulla' }))
  expect(deleteBook).not.toHaveBeenCalled()
  expect(screen.queryByText(/Eliminare questo libro/)).not.toBeInTheDocument()
  expect(screen.getByTestId('location').textContent).toBe('/libro/b1')
})

test('libro inesistente', async () => {
  open(null)
  expect(await screen.findByText('Libro non trovato.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Indietro' })).toHaveAttribute('href', '/')
})

test('database irraggiungibile: mostra il libro dall’elenco salvato, in sola lettura', async () => {
  claimBooksCache('u1')
  saveBooksCache([rosa])
  vi.mocked(getBook).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<BookDetail />, { route: '/libro/b1', path: '/libro/:id' })
  expect(await screen.findByRole('heading', { name: 'Il nome della rosa' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.getByRole('button', { name: 'Modifica' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Elimina' })).toBeDisabled()
})

test('database irraggiungibile e libro non salvato sul dispositivo: solo l’avviso', async () => {
  vi.mocked(getBook).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<BookDetail />, { route: '/libro/b1', path: '/libro/:id' })
  expect(await screen.findByRole('status')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.queryByText('Libro non trovato.')).not.toBeInTheDocument()
})

test('cambio copertina annullato: un salvataggio successivo non carica la foto scartata', async () => {
  vi.mocked(uploadCover).mockResolvedValue('u1/b1-9.jpg')
  open({ ...rosa, coverPath: 'u1/b1-1.jpg' })
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Modifica' }))
  await user.upload(
    screen.getByLabelText('Cambia copertina'),
    new File(['foto'], 'scartata.jpg', { type: 'image/jpeg' }),
  )
  await user.click(screen.getByRole('button', { name: 'Annulla' }))
  await user.click(screen.getByRole('button', { name: 'Modifica' }))
  await user.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  await waitFor(() => expect(updateBook).toHaveBeenCalled())
  expect(uploadCover).not.toHaveBeenCalled()
  expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({ coverPath: 'u1/b1-1.jpg' })
  expect(removeCover).not.toHaveBeenCalled()
})

describe('dati del libro nella scheda', () => {
  const complete: Book = {
    ...rosa,
    subtitle: 'Romanzo',
    pageCount: 503,
    language: 'it',
    categories: 'Fiction / Classics',
    dimensions: 'altezza 21 cm',
    googleVolumeId: 'abc123',
  }
  const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

  test('mostra tutti i dati disponibili, ISBN compreso', async () => {
    open(complete)
    expect(await screen.findByText('Romanzo')).toBeInTheDocument()
    expect(valueOf('Editore')).toBe('Bompiani')
    expect(valueOf('Anno di pubblicazione')).toBe('1989')
    expect(valueOf('Pagine')).toBe('503')
    expect(valueOf('Lingua')).toBe('Italiano')
    expect(valueOf('ISBN')).toBe('9788845207051')
    expect(valueOf('Categoria')).toBe('Fiction / Classics')
    expect(valueOf('Dimensioni')).toBe('altezza 21 cm')
  })

  test('collega alla pagina del libro su Google Books', async () => {
    open(complete)
    const link = await screen.findByRole('link', { name: 'Apri su Google Books' })
    expect(link).toHaveAttribute('href', 'https://books.google.com/books?id=abc123')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  test('i dati mancanti non lasciano righe vuote', async () => {
    open({ ...rosa, publisher: null, publishedDate: null, isbn: null })
    await screen.findByRole('heading', { name: 'Il nome della rosa' })
    for (const label of ['Editore', 'Pagine', 'Lingua', 'ISBN', 'Categoria', 'Dimensioni']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('link', { name: 'Apri su Google Books' })).not.toBeInTheDocument()
  })

  test('una lingua sconosciuta resta scritta com’è', async () => {
    open({ ...rosa, language: 'xx-zz' })
    await screen.findByRole('heading', { name: 'Il nome della rosa' })
    expect(valueOf('Lingua')).toBeTruthy()
  })
})

describe('libro in wishlist', () => {
  const wished: Book = {
    ...rosa,
    status: 'wishlist',
    readDate: null,
    price: 12.5,
    whereToBuy: 'Libreria sotto casa',
    createdAt: new Date(2026, 10, 20, 12, 0).toISOString(),
  }
  const valueOf = (label: string) => screen.getByText(label).nextElementSibling

  test('mostra da quando è in wishlist e il bottone, non una data di lettura', async () => {
    open(wished)
    expect(await screen.findByText('In wishlist dal 20 novembre 2026')).toBeInTheDocument()
    // La nota del libro di prova comincia per "Letto in…": qui si cerca solo la frase con la data.
    expect(screen.queryByText(/^Letto (il|l'|a|ad|nel) /)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: "L'ho letto" })).toBeInTheDocument()
  })

  test('mostra prezzo e dove comprarlo', async () => {
    open(wished)
    await screen.findByRole('heading', { name: 'Il nome della rosa' })
    expect(valueOf('Prezzo')).toHaveTextContent('12,50 €')
    expect(valueOf('Dove comprarlo')).toHaveTextContent('Libreria sotto casa')
    expect(screen.queryByRole('link', { name: 'Libreria sotto casa' })).not.toBeInTheDocument()
  })

  test('dove comprarlo scritto come indirizzo web diventa un collegamento', async () => {
    open({ ...wished, whereToBuy: 'https://www.ibs.it/libro' })
    // Si mostra il nome del sito, non l'indirizzo intero, che occuperebbe tre righe.
    const link = await screen.findByRole('link', { name: 'ibs.it' })
    expect(link).toHaveAttribute('href', 'https://www.ibs.it/libro')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  test('il ritorno porta alla wishlist', async () => {
    open(wished)
    await screen.findByRole('heading', { name: 'Il nome della rosa' })
    expect(screen.getByRole('link', { name: 'Indietro' })).toHaveAttribute('href', '/?lista=wishlist')
  })

  test('"L’ho letto": salva tra i letti con la data di oggi e la scheda lo mostra', async () => {
    open(wished)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: "L'ho letto" }))
    expect(screen.getByLabelText('Giorno')).toHaveValue('2026-11-29')
    expect(updateBook).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Conferma' }))
    await waitFor(() => expect(updateBook).toHaveBeenCalled())
    expect(vi.mocked(updateBook).mock.calls[0][0]).toBe('b1')
    expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({
      status: 'read',
      readDate: '2026-11-29',
      readPrecision: 'day',
      title: 'Il nome della rosa',
      price: 12.5,
    })
    expect(await screen.findByText('Letto il 29 novembre 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "L'ho letto" })).not.toBeInTheDocument()
  })

  test('"L’ho letto" con un’altra data', async () => {
    open(wished)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: "L'ho letto" }))
    fireEvent.change(screen.getByLabelText('Giorno'), { target: { value: '2026-11-25' } })
    await user.click(screen.getByRole('button', { name: 'Conferma' }))
    await waitFor(() => expect(updateBook).toHaveBeenCalled())
    expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({ status: 'read', readDate: '2026-11-25' })
  })

  test('"Annulla" non salva nulla', async () => {
    open(wished)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: "L'ho letto" }))
    await user.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(updateBook).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: "L'ho letto" })).toBeInTheDocument()
  })

  test('se il salvataggio fallisce il libro resta in wishlist e l’errore si vede', async () => {
    vi.mocked(updateBook).mockRejectedValue(new TypeError('Failed to fetch'))
    open(wished)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: "L'ho letto" }))
    await user.click(screen.getByRole('button', { name: 'Conferma' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
    expect(screen.queryByText(/^Letto il/)).not.toBeInTheDocument()
  })

  test('un libro letto non mostra prezzo, dove comprarlo né il bottone, e torna ai letti', async () => {
    open({ ...rosa, price: 12.5, whereToBuy: 'Libreria sotto casa' })
    await screen.findByRole('heading', { name: 'Il nome della rosa' })
    expect(screen.queryByText('Prezzo')).not.toBeInTheDocument()
    expect(screen.queryByText('Dove comprarlo')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "L'ho letto" })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Indietro' })).toHaveAttribute('href', '/')
  })
})

test('collana e traduzione compaiono tra i dati del libro', async () => {
  open({ ...rosa, series: 'Piccola Biblioteca, 12', translator: 'Traduttore Esempio' })
  await screen.findByRole('heading', { name: 'Il nome della rosa' })
  expect(screen.getByText('Collana').nextElementSibling).toHaveTextContent('Piccola Biblioteca, 12')
  expect(screen.getByText('Traduzione').nextElementSibling).toHaveTextContent('Traduttore Esempio')
})

test('il tasto per tornare all’elenco si chiama "Indietro", con la freccia', async () => {
  open()
  await screen.findByRole('heading', { name: 'Il nome della rosa' })
  const back = screen.getByRole('link', { name: 'Indietro' })
  // Lo spazio tra freccia e parola lo dà lo stile, non il testo.
  expect(back).toHaveTextContent(/^←\s*Indietro$/)
  expect(back).toHaveAttribute('href', '/')
})
