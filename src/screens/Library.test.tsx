import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { emptyDraft, listBooks } from '../lib/booksRepo'
import { loadBooksCache, saveBooksCache } from '../lib/cache'
import type { Book } from '../lib/types'
import { renderScreen } from '../test-utils'
import Library from './Library'

vi.mock('../lib/booksRepo', async (original) => ({
  ...(await original<typeof import('../lib/booksRepo')>()),
  listBooks: vi.fn(),
}))

const book = (id: string, patch: Partial<Book>): Book => ({
  ...emptyDraft('2026-01-01'),
  id,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...patch,
})

const rosa = book('b1', { title: 'Il nome della rosa', authors: 'Umberto Eco', readDate: '2026-11-28' })
const classici = book('b2', {
  title: 'Perché leggere i classici',
  authors: 'Italo Calvino',
  readDate: '2025-03-01',
})

const mockedList = vi.mocked(listBooks)

test('raggruppa per anno con il più recente in alto', async () => {
  mockedList.mockResolvedValue([classici, rosa])
  renderScreen(<Library />)
  await screen.findByRole('link', { name: /Il nome della rosa/ })
  const years = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(years).toEqual(['2026', '2025'])
  const section2026 = screen.getByRole('region', { name: '2026' })
  expect(within(section2026).getByRole('link', { name: /Il nome della rosa/ })).toBeInTheDocument()
  expect(within(section2026).queryByRole('link', { name: /classici/ })).not.toBeInTheDocument()
})

test('ogni copertina porta alla scheda del libro', async () => {
  mockedList.mockResolvedValue([rosa])
  renderScreen(<Library />)
  const link = await screen.findByRole('link', { name: 'Il nome della rosa, Umberto Eco' })
  expect(link).toHaveAttribute('href', '/libro/b1')
})

test('la ricerca filtra per titolo e autore', async () => {
  mockedList.mockResolvedValue([classici, rosa])
  renderScreen(<Library />)
  await screen.findByRole('link', { name: /Il nome della rosa/ })
  await userEvent.type(screen.getByRole('searchbox', { name: 'Cerca per titolo o autore' }), 'calvino')
  expect(screen.queryByRole('link', { name: /Il nome della rosa/ })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /classici/ })).toBeInTheDocument()
})

test('ricerca senza risultati lo dice', async () => {
  mockedList.mockResolvedValue([rosa])
  renderScreen(<Library />)
  await screen.findByRole('link', { name: /Il nome della rosa/ })
  await userEvent.type(screen.getByRole('searchbox'), 'zzz')
  expect(screen.getByText('Nessun libro corrisponde alla ricerca.')).toBeInTheDocument()
})

test('senza libri mostra l’invito ad aggiungere il primo', async () => {
  mockedList.mockResolvedValue([])
  renderScreen(<Library />)
  expect(
    await screen.findByText('Ancora nessun libro. Tocca + per aggiungere il primo.'),
  ).toBeInTheDocument()
})

test('il bottone + porta all’aggiunta', async () => {
  mockedList.mockResolvedValue([])
  renderScreen(<Library />)
  expect(await screen.findByRole('link', { name: 'Aggiungi un libro' })).toHaveAttribute(
    'href',
    '/aggiungi',
  )
})

test('a caricamento riuscito aggiorna la copia locale', async () => {
  mockedList.mockResolvedValue([rosa])
  renderScreen(<Library />)
  await screen.findByRole('link', { name: /Il nome della rosa/ })
  expect(loadBooksCache()).toEqual([rosa])
})

test('se il database non risponde mostra l’elenco salvato, l’avviso e disattiva l’aggiunta', async () => {
  saveBooksCache([rosa])
  mockedList.mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<Library />)
  expect(await screen.findByRole('status')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.getByRole('link', { name: /Il nome della rosa/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Aggiungi un libro' })).toBeDisabled()
  expect(screen.queryByRole('link', { name: 'Aggiungi un libro' })).not.toBeInTheDocument()
})

test('se il database non risponde e non c’è copia locale mostra solo l’avviso', async () => {
  mockedList.mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<Library />)
  expect(await screen.findByRole('status')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.queryByText(/Ancora nessun libro/)).not.toBeInTheDocument()
})

test('accanto a ogni anno dice quanti libri contiene', async () => {
  mockedList.mockResolvedValue([
    classici,
    rosa,
    book('b3', { title: 'Lessico famigliare', readDate: '2026-02-01' }),
  ])
  renderScreen(<Library />)
  await screen.findByRole('link', { name: /Il nome della rosa/ })
  expect(within(screen.getByRole('region', { name: '2026' })).getByText('2 libri')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: '2025' })).getByText('1 libro')).toBeInTheDocument()
})

describe('letti e wishlist', () => {
  const barone = book('w1', {
    status: 'wishlist',
    readDate: null,
    title: 'Il barone rampante',
    authors: 'Italo Calvino',
    createdAt: '2026-11-01T10:00:00Z',
  })
  const gattopardo = book('w2', {
    status: 'wishlist',
    readDate: null,
    title: 'Il Gattopardo',
    authors: 'Giuseppe Tomasi di Lampedusa',
    createdAt: '2026-11-20T10:00:00Z',
  })
  const wishlist = { route: '/?lista=wishlist' }

  test('due sezioni, con quella aperta segnalata', async () => {
    mockedList.mockResolvedValue([rosa, barone])
    renderScreen(<Library />)
    await screen.findByRole('link', { name: /Il nome della rosa/ })
    expect(screen.getByRole('link', { name: 'Letti' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Letti' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Wishlist' })).toHaveAttribute('href', '/?lista=wishlist')
    expect(screen.getByRole('link', { name: 'Wishlist' })).not.toHaveAttribute('aria-current')
  })

  test('i letti non mostrano i libri della wishlist', async () => {
    mockedList.mockResolvedValue([rosa, barone])
    renderScreen(<Library />)
    await screen.findByRole('link', { name: /Il nome della rosa/ })
    expect(screen.queryByRole('link', { name: /barone/ })).not.toBeInTheDocument()
  })

  test('la wishlist mostra solo i suoi libri, senza anni, dall’ultimo aggiunto', async () => {
    mockedList.mockResolvedValue([rosa, barone, gattopardo])
    renderScreen(<Library />, wishlist)
    await screen.findByRole('link', { name: /barone/ })
    expect(screen.queryByRole('link', { name: /Il nome della rosa/ })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
    const titles = screen.getAllByRole('link', { name: /Calvino|Lampedusa/ }).map((a) => a.getAttribute('aria-label'))
    expect(titles).toEqual(['Il Gattopardo, Giuseppe Tomasi di Lampedusa', 'Il barone rampante, Italo Calvino'])
    expect(screen.getByRole('link', { name: 'Wishlist' })).toHaveAttribute('aria-current', 'page')
  })

  test('wishlist vuota: invito ad aggiungere, anche se ci sono libri letti', async () => {
    mockedList.mockResolvedValue([rosa])
    renderScreen(<Library />, wishlist)
    expect(
      await screen.findByText('La wishlist è vuota. Tocca + per aggiungere un libro che vuoi leggere.'),
    ).toBeInTheDocument()
  })

  test('letti vuoti ma wishlist piena: l’invito dei letti compare lo stesso', async () => {
    mockedList.mockResolvedValue([barone])
    renderScreen(<Library />)
    expect(await screen.findByText('Ancora nessun libro. Tocca + per aggiungere il primo.')).toBeInTheDocument()
  })

  test('dalla wishlist il + aggiunge alla wishlist', async () => {
    mockedList.mockResolvedValue([barone])
    renderScreen(<Library />, wishlist)
    expect(await screen.findByRole('link', { name: 'Aggiungi un libro' })).toHaveAttribute(
      'href',
      '/aggiungi?lista=wishlist',
    )
  })

  test('la ricerca cerca nella sezione aperta', async () => {
    mockedList.mockResolvedValue([rosa, barone, gattopardo])
    renderScreen(<Library />, wishlist)
    await screen.findByRole('link', { name: /barone/ })
    await userEvent.type(screen.getByRole('searchbox'), 'il')
    expect(screen.getByRole('link', { name: /barone/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Il nome della rosa/ })).not.toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox'), ' gatto')
    expect(screen.queryByRole('link', { name: /barone/ })).not.toBeInTheDocument()
  })

  test('i libri della wishlist portano alla loro scheda', async () => {
    mockedList.mockResolvedValue([barone])
    renderScreen(<Library />, wishlist)
    expect(await screen.findByRole('link', { name: /barone/ })).toHaveAttribute('href', '/libro/w1')
  })
})

describe('righe dell’elenco', () => {
  test('ogni libro letto mostra titolo, autore e quando è stato letto', async () => {
    mockedList.mockResolvedValue([
      rosa,
      book('m', { title: 'Solo il mese', readDate: '2026-05-01', readPrecision: 'month' }),
      book('y', { title: 'Solo l’anno', readDate: '2026-01-01', readPrecision: 'year' }),
    ])
    renderScreen(<Library />)
    const row = await screen.findByRole('link', { name: /Il nome della rosa/ })
    expect(within(row).getByText('Il nome della rosa')).toBeInTheDocument()
    expect(within(row).getByText('Umberto Eco')).toBeInTheDocument()
    expect(within(row).getByText('28 nov')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Solo il mese/ })).getByText('mag')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Solo l’anno/ })).queryByText(/gen|2026/)).not.toBeInTheDocument()
  })

  test('in wishlist la riga mostra il prezzo, quando c’è', async () => {
    mockedList.mockResolvedValue([
      book('w1', { status: 'wishlist', readDate: null, title: 'Siddhartha', authors: 'Hermann Hesse', price: 13 }),
      book('w2', { status: 'wishlist', readDate: null, title: 'Senza prezzo', authors: 'Qualcuno' }),
    ])
    renderScreen(<Library />, { route: '/?lista=wishlist' })
    const row = await screen.findByRole('link', { name: /Siddhartha/ })
    expect(within(row).getByText('13,00 €')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Senza prezzo/ })).queryByText(/€/)).not.toBeInTheDocument()
  })

  test('il bottone per aggiungere dice cosa fa, a parole', async () => {
    mockedList.mockResolvedValue([rosa])
    renderScreen(<Library />)
    expect(await screen.findByRole('link', { name: 'Aggiungi un libro' })).toHaveTextContent('Aggiungi un libro')
  })
})

test('la schermata principale si intitola "Diario di lettura"', async () => {
  mockedList.mockResolvedValue([])
  renderScreen(<Library />)
  expect(screen.getByRole('heading', { level: 1, name: 'Diario di lettura' })).toBeInTheDocument()
})
