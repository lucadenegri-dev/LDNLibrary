import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { emptyDraft } from '../lib/booksRepo'

vi.mock('../lib/readDate', async (original) => ({
  ...(await original<typeof import('../lib/readDate')>()),
  todayLocal: () => '2026-11-29',
}))
import type { BookDraft } from '../lib/types'
import BookForm from './BookForm'

const initial: BookDraft = {
  ...emptyDraft('2026-11-28'),
  title: 'Il nome della rosa',
  authors: 'Umberto Eco',
  publisher: 'Bompiani',
  publishedDate: '1989',
  isbn: '9788845207051',
  pageCount: 503,
  description: 'Un’abbazia, sette morti.',
}

test('mostra i dati iniziali', () => {
  render(<BookForm initial={initial} onSubmit={vi.fn()} submitLabel="Salva" />)
  expect(screen.getByLabelText('Titolo')).toHaveValue('Il nome della rosa')
  expect(screen.getByLabelText('Autore')).toHaveValue('Umberto Eco')
  expect(screen.getByLabelText('Editore')).toHaveValue('Bompiani')
  expect(screen.getByLabelText('Descrizione')).toHaveValue('Un’abbazia, sette morti.')
  expect(screen.getByLabelText('La mia nota')).toHaveValue('')
})

test('invia le modifiche a descrizione e nota, il resto invariato', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(<BookForm initial={initial} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.clear(screen.getByLabelText('Descrizione'))
  await user.type(screen.getByLabelText('Descrizione'), 'Giallo medievale.')
  await user.type(screen.getByLabelText('La mia nota'), 'Letto in montagna.')
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit).toHaveBeenCalledWith({
    ...initial,
    description: 'Giallo medievale.',
    note: 'Letto in montagna.',
  })
})

test('titolo vuoto: non invia e lo dice', async () => {
  const onSubmit = vi.fn()
  const user = userEvent.setup()
  render(<BookForm initial={emptyDraft('2026-11-28')} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('Il titolo è obbligatorio.')
})

test('campi facoltativi lasciati vuoti diventano null, non stringhe vuote', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(<BookForm initial={initial} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.clear(screen.getByLabelText('Editore'))
  await user.clear(screen.getByLabelText('Anno di pubblicazione'))
  await user.clear(screen.getByLabelText('ISBN'))
  await user.clear(screen.getByLabelText('Pagine'))
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit).toHaveBeenCalledWith({
    ...initial,
    publisher: null,
    publishedDate: null,
    isbn: null,
    pageCount: null,
  })
})

test('titolo e autore vengono ripuliti dagli spazi ai lati', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(<BookForm initial={emptyDraft('2026-11-28')} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.type(screen.getByLabelText('Titolo'), '  Lessico famigliare ')
  await user.type(screen.getByLabelText('Autore'), ' Natalia Ginzburg ')
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit.mock.calls[0][0]).toMatchObject({
    title: 'Lessico famigliare',
    authors: 'Natalia Ginzburg',
  })
})

test('se il salvataggio fallisce mostra l’errore e si può riprovare', async () => {
  const onSubmit = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
  const user = userEvent.setup()
  render(<BookForm initial={initial} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.getByRole('button', { name: 'Salva' })).toBeEnabled()
})

test('la data di lettura scelta finisce nel salvataggio', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(<BookForm initial={initial} onSubmit={onSubmit} submitLabel="Salva" />)
  await user.click(screen.getByRole('radio', { name: 'Solo anno' }))
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ readDate: '2026-01-01', readPrecision: 'year' })
})

test('sottotitolo, categoria e dimensioni si vedono e si possono correggere', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  const withExtras: BookDraft = {
    ...initial,
    subtitle: 'Romanzo',
    categories: 'Fiction / Classics',
    dimensions: 'altezza 21 cm',
  }
  render(<BookForm initial={withExtras} onSubmit={onSubmit} submitLabel="Salva" />)
  expect(screen.getByLabelText('Sottotitolo')).toHaveValue('Romanzo')
  expect(screen.getByLabelText('Categoria')).toHaveValue('Fiction / Classics')
  expect(screen.getByLabelText('Dimensioni')).toHaveValue('altezza 21 cm')
  await user.clear(screen.getByLabelText('Categoria'))
  await user.type(screen.getByLabelText('Categoria'), 'Giallo storico')
  await user.clear(screen.getByLabelText('Sottotitolo'))
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit).toHaveBeenCalledWith({ ...withExtras, categories: 'Giallo storico', subtitle: null })
})

describe('letto oppure da leggere', () => {
  const wished: BookDraft = { ...emptyDraft('2026-11-29', 'wishlist'), title: 'Il barone rampante' }

  test('scheda di wishlist: niente data, compaiono prezzo e dove comprarlo, e si salvano', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<BookForm initial={wished} onSubmit={onSubmit} submitLabel="Salva" />)
    expect(screen.getByRole('radio', { name: 'Lo voglio leggere' })).toBeChecked()
    expect(screen.queryByLabelText('Giorno')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Prezzo'), '12,5')
    await user.type(screen.getByLabelText('Dove comprarlo'), ' Libreria sotto casa ')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(onSubmit).toHaveBeenCalledWith({
      ...wished,
      status: 'wishlist',
      readDate: null,
      price: 12.5,
      whereToBuy: 'Libreria sotto casa',
    })
  })

  test('scheda di un libro letto: prezzo e dove comprarlo non compaiono', () => {
    render(<BookForm initial={initial} onSubmit={vi.fn()} submitLabel="Salva" />)
    expect(screen.getByRole('radio', { name: "L'ho letto" })).toBeChecked()
    expect(screen.queryByLabelText('Prezzo')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dove comprarlo')).not.toBeInTheDocument()
  })

  test('prezzo che non è un numero: non salva e lo dice', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<BookForm initial={wished} onSubmit={onSubmit} submitLabel="Salva" />)
    await user.type(screen.getByLabelText('Prezzo'), 'dodici')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Il prezzo non è un numero valido.')
  })

  test('da wishlist a letto: compare la data di oggi e viene salvata', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<BookForm initial={wished} onSubmit={onSubmit} submitLabel="Salva" />)
    await user.click(screen.getByRole('radio', { name: "L'ho letto" }))
    expect(screen.getByLabelText('Giorno')).toHaveValue('2026-11-29')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ status: 'read', readDate: '2026-11-29', readPrecision: 'day' })
  })

  test('da letto a wishlist e ritorno: la data che c’era non si perde', async () => {
    const user = userEvent.setup()
    render(<BookForm initial={{ ...initial, readDate: '2026-11-20' }} onSubmit={vi.fn()} submitLabel="Salva" />)
    await user.click(screen.getByRole('radio', { name: 'Lo voglio leggere' }))
    expect(screen.queryByLabelText('Giorno')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: "L'ho letto" }))
    expect(screen.getByLabelText('Giorno')).toHaveValue('2026-11-20')
  })

  test('un libro passato a wishlist si salva senza data', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<BookForm initial={initial} onSubmit={onSubmit} submitLabel="Salva" />)
    await user.click(screen.getByRole('radio', { name: 'Lo voglio leggere' }))
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ status: 'wishlist', readDate: null })
  })

  test('il prezzo già salvato si rilegge nel campo', () => {
    render(<BookForm initial={{ ...wished, price: 9 }} onSubmit={vi.fn()} submitLabel="Salva" />)
    expect(screen.getByLabelText('Prezzo')).toHaveValue('9,00')
  })
})

test('collana e traduzione si vedono e si possono correggere', async () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  const withSeries: BookDraft = { ...initial, series: 'Piccola Biblioteca, 12', translator: 'Traduttore Esempio' }
  render(<BookForm initial={withSeries} onSubmit={onSubmit} submitLabel="Salva" />)
  expect(screen.getByLabelText('Collana')).toHaveValue('Piccola Biblioteca, 12')
  expect(screen.getByLabelText('Traduzione')).toHaveValue('Traduttore Esempio')
  await user.clear(screen.getByLabelText('Traduzione'))
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onSubmit).toHaveBeenCalledWith({ ...withSeries, translator: null })
})
