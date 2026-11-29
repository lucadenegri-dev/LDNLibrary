import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createBook, emptyDraft, listBooks, updateBook } from '../lib/booksRepo'
import { uploadCover } from '../lib/covers'
import { completeEdition, GoogleBooksError, searchByIsbn, searchByText } from '../lib/googleBooks'
import { BookPageError, readBookPage } from '../lib/bookPage'
import { getGoogleBooksKey } from '../lib/settingsRepo'
import type { Book, Edition } from '../lib/types'
import { renderScreen } from '../test-utils'
import AddBook from './AddBook'

vi.mock('../lib/booksRepo', async (original) => ({
  ...(await original<typeof import('../lib/booksRepo')>()),
  listBooks: vi.fn(),
  createBook: vi.fn(),
  updateBook: vi.fn(),
}))
vi.mock('../lib/covers', async (original) => ({
  ...(await original<typeof import('../lib/covers')>()),
  uploadCover: vi.fn(),
}))
vi.mock('../lib/googleBooks', async (original) => ({
  ...(await original<typeof import('../lib/googleBooks')>()),
  searchByIsbn: vi.fn(),
  searchByText: vi.fn(),
  completeEdition: vi.fn(),
}))
vi.mock('../lib/settingsRepo', () => ({ getGoogleBooksKey: vi.fn() }))
vi.mock('../lib/bookPage', async (original) => ({
  ...(await original<typeof import('../lib/bookPage')>()),
  readBookPage: vi.fn(),
}))
vi.mock('../lib/readDate', async (original) => ({
  ...(await original<typeof import('../lib/readDate')>()),
  todayLocal: () => '2026-11-28',
}))
// Lettore finto: appena aperto "rileva" il codice impostato dal test.
let scannedCode = ''
vi.mock('../components/BarcodeScanner', () => ({
  default: ({ onDetected }: { onDetected: (code: string) => void }) => (
    <button onClick={() => onDetected(scannedCode)}>rileva</button>
  ),
}))

const rosa: Edition = {
  googleVolumeId: 'abc123',
  title: 'Il nome della rosa',
  subtitle: 'Romanzo',
  categories: 'Fiction / Classics',
  dimensions: 'altezza 21 cm',
  authors: 'Umberto Eco',
  publisher: 'Bompiani',
  publishedDate: '1989',
  isbn: '9788845207051',
  pageCount: 503,
  language: 'it',
  description: 'Un’abbazia, sette morti.',
  coverUrl: 'https://books.google.com/books/content?id=abc123',
}
const rosa2018: Edition = { ...rosa, googleVolumeId: 'def456', publishedDate: '2018', publisher: 'La nave di Teseo' }

const saved = (patch: Partial<Book> = {}): Book => ({
  ...emptyDraft('2026-11-28'),
  id: 'b1',
  createdAt: 'c',
  updatedAt: 'u',
  ...patch,
})

beforeEach(() => {
  scannedCode = ''
  vi.mocked(listBooks).mockResolvedValue([])
  vi.mocked(getGoogleBooksKey).mockResolvedValue('KEY')
  vi.mocked(searchByIsbn).mockResolvedValue([rosa])
  vi.mocked(searchByText).mockResolvedValue([rosa, rosa2018])
  vi.mocked(completeEdition).mockImplementation(async (edition) => edition)
  vi.mocked(readBookPage).mockRejectedValue(new BookPageError('unavailable'))
  vi.mocked(createBook).mockImplementation(async (draft) => saved(draft))
})

async function typeIsbn(value: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('ISBN'), value)
  await user.click(screen.getByRole('button', { name: 'Cerca ISBN' }))
  return user
}

test('ISBN con trattini: cerca il 13 pulito e apre la scheda compilata', async () => {
  renderScreen(<AddBook />)
  await typeIsbn('978-88-452-0705-1')
  expect(await screen.findByLabelText('Titolo')).toHaveValue('Il nome della rosa')
  expect(searchByIsbn).toHaveBeenCalledWith('9788845207051', 'KEY')
  expect(screen.getByLabelText('Descrizione')).toHaveValue('Un’abbazia, sette morti.')
})

test('ISBN non valido: messaggio, nessuna ricerca', async () => {
  renderScreen(<AddBook />)
  await typeIsbn('9788845207052')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Questo non sembra un ISBN valido. Controlla le cifre.',
  )
  expect(searchByIsbn).not.toHaveBeenCalled()
})

test('codice a barre non di un libro: messaggio, nessuna ricerca', async () => {
  scannedCode = '8001120000002'
  renderScreen(<AddBook />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Inquadra il codice a barre' }))
  await user.click(screen.getByRole('button', { name: 'rileva' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Questo codice a barre non è di un libro. Cerca quello che inizia con 978 o 979.',
  )
  expect(searchByIsbn).not.toHaveBeenCalled()
})

test('codice a barre di un libro: chiude il lettore e apre la scheda compilata', async () => {
  scannedCode = '9788845207051'
  renderScreen(<AddBook />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Inquadra il codice a barre' }))
  await user.click(screen.getByRole('button', { name: 'rileva' }))
  expect(await screen.findByLabelText('Titolo')).toHaveValue('Il nome della rosa')
  expect(screen.queryByRole('button', { name: 'rileva' })).not.toBeInTheDocument()
})

test('nessun risultato: propone ricerca per titolo e inserimento a mano con ISBN già scritto', async () => {
  vi.mocked(searchByIsbn).mockResolvedValue([])
  renderScreen(<AddBook />)
  const user = await typeIsbn('9788845207051')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Nessuna edizione trovata per questo ISBN.',
  )
  expect(screen.getByRole('button', { name: 'Cerca per titolo' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Inserisci a mano con questo ISBN' }))
  expect(screen.getByLabelText('Titolo')).toHaveValue('')
  expect(screen.getByLabelText('ISBN')).toHaveValue('9788845207051')
})

test('più edizioni: si sceglie dall’elenco', async () => {
  renderScreen(<AddBook />)
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Titolo del libro'), 'nome della rosa')
  await user.type(screen.getByLabelText('Autore (facoltativo)'), 'eco')
  await user.click(screen.getByRole('button', { name: 'Cerca edizioni' }))
  expect(searchByText).toHaveBeenCalledWith('nome della rosa', 'eco', 'KEY')
  await user.click(await screen.findByRole('button', { name: /La nave di Teseo, 2018/ }))
  expect(screen.getByLabelText('Editore')).toHaveValue('La nave di Teseo')
})

test('ricerca per titolo senza risultati lo dice', async () => {
  vi.mocked(searchByText).mockResolvedValue([])
  renderScreen(<AddBook />)
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Titolo del libro'), 'zzzz')
  await user.click(screen.getByRole('button', { name: 'Cerca edizioni' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Nessuna edizione trovata.')
})

test('libro già presente: avviso ma si può salvare', async () => {
  vi.mocked(listBooks).mockResolvedValue([saved({ id: 'vecchio', isbn: '9788845207051' })])
  renderScreen(<AddBook />)
  const user = await typeIsbn('9788845207051')
  expect(await screen.findByText('Questo libro è già tra i tuoi libri letti.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  await waitFor(() => expect(createBook).toHaveBeenCalled())
})

test.each([
  ['no-key', 'Manca la chiave di Google Books: la inserisce nelle Impostazioni chi gestisce l’app.'],
  ['bad-key', 'La chiave di Google Books non è valida. Controllala nelle Impostazioni.'],
  ['quota', 'Hai raggiunto il limite giornaliero di Google Books. Riprova domani o inserisci il libro a mano.'],
  ['network', 'Non riesco a contattare Google Books. Riprova o inserisci il libro a mano.'],
  ['other', 'Non riesco a contattare Google Books. Riprova o inserisci il libro a mano.'],
] as const)('errore %s mostra il suo messaggio e lascia l’inserimento a mano', async (kind, message) => {
  vi.mocked(searchByIsbn).mockRejectedValue(new GoogleBooksError(kind))
  renderScreen(<AddBook />)
  await typeIsbn('9788845207051')
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(screen.getByRole('button', { name: 'Inserisci a mano' })).toBeInTheDocument()
})

test('se la chiave non si riesce a leggere dal database lo dice', async () => {
  vi.mocked(getGoogleBooksKey).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<AddBook />)
  await typeIsbn('9788845207051')
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
})

test('inserimento a mano: scheda vuota con la data di oggi', async () => {
  renderScreen(<AddBook />)
  await userEvent.click(screen.getByRole('button', { name: 'Inserisci a mano' }))
  expect(screen.getByLabelText('Titolo')).toHaveValue('')
  expect(screen.getByLabelText('Giorno')).toHaveValue('2026-11-28')
})

test('salvataggio: createBook riceve dati, data e nota, poi si torna alla Libreria', async () => {
  renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
  const user = await typeIsbn('9788845207051')
  await user.type(await screen.findByLabelText('La mia nota'), 'Letto in montagna.')
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/'))
  expect(createBook).toHaveBeenCalledWith({
    ...emptyDraft('2026-11-28'),
    title: 'Il nome della rosa',
    subtitle: 'Romanzo',
    categories: 'Fiction / Classics',
    dimensions: 'altezza 21 cm',
    authors: 'Umberto Eco',
    publisher: 'Bompiani',
    publishedDate: '1989',
    isbn: '9788845207051',
    pageCount: 503,
    language: 'it',
    googleVolumeId: 'abc123',
    description: 'Un’abbazia, sette morti.',
    note: 'Letto in montagna.',
    coverUrl: 'https://books.google.com/books/content?id=abc123',
  })
  expect(screen.getByTestId('location').textContent).toBe('/')
})

describe('con una foto di copertina', () => {
  const file = new File(['foto'], 'copertina.jpg', { type: 'image/jpeg' })

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:anteprima')
    URL.revokeObjectURL = vi.fn()
    vi.mocked(updateBook).mockImplementation(async (id, draft) => saved({ ...draft, id }))
  })

  test('crea il libro, carica la foto e poi salva il percorso', async () => {
    vi.mocked(uploadCover).mockResolvedValue('u1/b1-7.jpg')
    renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
    const user = await typeIsbn('9788845207051')
    await user.upload(await screen.findByLabelText('Cambia copertina'), file)
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
    expect(uploadCover).toHaveBeenCalledWith('u1', 'b1', file)
    expect(vi.mocked(updateBook).mock.calls[0][0]).toBe('b1')
    expect(vi.mocked(updateBook).mock.calls[0][1]).toMatchObject({ coverPath: 'u1/b1-7.jpg' })
  })

  test('se la foto non si carica il libro resta salvato e lo dice', async () => {
    vi.mocked(uploadCover).mockRejectedValue(new TypeError('Failed to fetch'))
    renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
    const user = await typeIsbn('9788845207051')
    await user.upload(await screen.findByLabelText('Cambia copertina'), file)
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(
      await screen.findByText('Libro salvato, ma la foto non è stata caricata. Riprova dalla scheda.'),
    ).toBeInTheDocument()
    expect(createBook).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Apri la scheda' })).toHaveAttribute('href', '/libro/b1')
    expect(screen.queryByRole('button', { name: 'Salva' })).not.toBeInTheDocument()
  })
})

test('ricerca lenta superata dall’inserimento a mano: il risultato in ritardo non sovrascrive la scheda', async () => {
  let deliver: (editions: Edition[]) => void = () => {}
  vi.mocked(searchByIsbn).mockReturnValue(new Promise((resolve) => (deliver = resolve)))
  renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
  const user = await typeIsbn('9788845207051')
  await user.click(screen.getByRole('button', { name: 'Inserisci a mano' }))
  await user.type(screen.getByLabelText('Titolo'), 'Un altro libro')
  deliver([rosa])
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(screen.getByLabelText('Titolo')).toHaveValue('Un altro libro')
  await user.click(screen.getByRole('button', { name: 'Salva' }))
  await waitFor(() => expect(createBook).toHaveBeenCalled())
  expect(vi.mocked(createBook).mock.calls[0][0]).toMatchObject({
    title: 'Un altro libro',
    googleVolumeId: null,
    coverUrl: null,
    isbn: null,
  })
})

describe('dati completi dell’edizione', () => {
  // Come arriva spesso dalla ricerca: senza editore, descrizione e pagine.
  const lite: Edition = { ...rosa, publisher: null, description: '', pageCount: null }

  test('dopo la ricerca per ISBN la scheda si apre con i dati completi del volume', async () => {
    vi.mocked(searchByIsbn).mockResolvedValue([lite])
    vi.mocked(completeEdition).mockResolvedValue(rosa)
    renderScreen(<AddBook />)
    await typeIsbn('9788845207051')
    expect(await screen.findByLabelText('Descrizione')).toHaveValue('Un’abbazia, sette morti.')
    expect(screen.getByLabelText('Editore')).toHaveValue('Bompiani')
    expect(screen.getByLabelText('Pagine')).toHaveValue('503')
    expect(completeEdition).toHaveBeenCalledWith(lite, 'KEY')
  })

  test('anche l’edizione scelta dall’elenco viene completata', async () => {
    vi.mocked(searchByText).mockResolvedValue([lite, rosa2018])
    vi.mocked(completeEdition).mockResolvedValue(rosa)
    renderScreen(<AddBook />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Titolo del libro'), 'nome della rosa')
    await user.click(screen.getByRole('button', { name: 'Cerca edizioni' }))
    await user.click(await screen.findByRole('button', { name: /Il nome della rosa, 1989/ }))
    expect(await screen.findByLabelText('Descrizione')).toHaveValue('Un’abbazia, sette morti.')
    expect(completeEdition).toHaveBeenCalledWith(lite, 'KEY')
  })

  test('ISBN con più edizioni: quella scelta conserva l’ISBN cercato', async () => {
    const senzaIsbn: Edition = { ...rosa2018, isbn: null }
    vi.mocked(searchByIsbn).mockResolvedValue([rosa, senzaIsbn])
    renderScreen(<AddBook />)
    const user = await typeIsbn('978-88-452-0705-1')
    await user.click(await screen.findByRole('button', { name: /La nave di Teseo, 2018/ }))
    expect(await screen.findByLabelText('ISBN')).toHaveValue('9788845207051')
  })
})

describe('aggiunta alla wishlist', () => {
  const fromWishlist = { route: '/aggiungi?lista=wishlist', path: '/aggiungi' }

  test('dalla wishlist la scheda parte da "Lo voglio leggere", salva senza data e torna alla wishlist', async () => {
    renderScreen(<AddBook />, fromWishlist)
    const user = await typeIsbn('9788845207051')
    expect(await screen.findByRole('radio', { name: 'Lo voglio leggere' })).toBeChecked()
    expect(screen.queryByLabelText('Giorno')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Prezzo'), '14')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/?lista=wishlist'))
    expect(vi.mocked(createBook).mock.calls[0][0]).toMatchObject({
      status: 'wishlist',
      readDate: null,
      price: 14,
      title: 'Il nome della rosa',
    })
  })

  test('dai letti la scheda parte da "L’ho letto" e torna ai letti', async () => {
    renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
    const user = await typeIsbn('9788845207051')
    expect(await screen.findByRole('radio', { name: "L'ho letto" })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
  })

  test('scelta cambiata nella scheda: si torna alla lista in cui è finito il libro', async () => {
    renderScreen(<AddBook />, { route: '/aggiungi', path: '/aggiungi' })
    const user = await typeIsbn('9788845207051')
    await user.click(await screen.findByRole('radio', { name: 'Lo voglio leggere' }))
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/?lista=wishlist'))
  })

  test('inserimento a mano dalla wishlist parte anch’esso da "Lo voglio leggere"', async () => {
    renderScreen(<AddBook />, fromWishlist)
    await userEvent.click(screen.getByRole('button', { name: 'Inserisci a mano' }))
    expect(screen.getByRole('radio', { name: 'Lo voglio leggere' })).toBeChecked()
  })

  test('libro già in wishlist: l’avviso dice in quale lista', async () => {
    vi.mocked(listBooks).mockResolvedValue([
      saved({ id: 'w', isbn: '9788845207051', status: 'wishlist', readDate: null }),
    ])
    renderScreen(<AddBook />)
    await typeIsbn('9788845207051')
    expect(await screen.findByText('Questo libro è già nella tua wishlist.')).toBeInTheDocument()
  })

  test('"Annulla" dalla wishlist riporta alla wishlist', () => {
    renderScreen(<AddBook />, fromWishlist)
    expect(screen.getByRole('link', { name: 'Annulla' })).toHaveAttribute('href', '/?lista=wishlist')
  })
})

describe('scelta di un’edizione mentre arrivano i dati completi', () => {
  const pickFirst = async () => {
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Titolo del libro'), 'nome della rosa')
    await user.click(screen.getByRole('button', { name: 'Cerca edizioni' }))
    await user.click(await screen.findByRole('button', { name: /Il nome della rosa, Bompiani, 1989/ }))
    return user
  }

  test('se nel frattempo si torna indietro, i dati in ritardo non aprono la scheda', async () => {
    let deliver: (edition: Edition) => void = () => {}
    vi.mocked(completeEdition).mockReturnValue(new Promise((resolve) => (deliver = resolve)))
    renderScreen(<AddBook />)
    const user = await pickFirst()
    await user.click(screen.getByRole('button', { name: 'Indietro' }))
    await user.click(screen.getByRole('button', { name: 'Inserisci a mano' }))
    await user.type(screen.getByLabelText('Titolo'), 'Un altro libro')
    deliver(rosa)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByLabelText('Titolo')).toHaveValue('Un altro libro')
    // I campi visibili non cambierebbero comunque: il danno sarebbe nei dati nascosti
    // (copertina e identificativo di un altro libro), quindi si controlla ciò che viene salvato.
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(() => expect(createBook).toHaveBeenCalled())
    expect(vi.mocked(createBook).mock.calls[0][0]).toMatchObject({
      title: 'Un altro libro',
      googleVolumeId: null,
      coverUrl: null,
      publisher: null,
    })
  })

  test('se la chiave non si riesce a leggere, la scheda si apre con i dati della ricerca', async () => {
    renderScreen(<AddBook />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Titolo del libro'), 'nome della rosa')
    await user.click(screen.getByRole('button', { name: 'Cerca edizioni' }))
    const choice = await screen.findByRole('button', { name: /Il nome della rosa, Bompiani, 1989/ })
    vi.mocked(getGoogleBooksKey).mockRejectedValue(new TypeError('Failed to fetch'))
    await user.click(choice)
    expect(await screen.findByLabelText('Titolo')).toHaveValue('Il nome della rosa')
    expect(screen.getByLabelText('Editore')).toHaveValue('Bompiani')
    expect(completeEdition).not.toHaveBeenCalled()
  })
})

describe('lettura dalla pagina dell’editore', () => {
  const ADELPHI_ISBN = '9788845901843'
  const fromPage: Edition = {
    ...rosa,
    googleVolumeId: '',
    title: 'Siddhartha',
    subtitle: 'Romanzo',
    authors: 'Hermann Hesse',
    publisher: 'Adelphi',
    isbn: ADELPHI_ISBN,
    coverUrl: 'https://www.adelphi.it/spool/i__id12100_mw600__1x.jpg',
    series: 'Piccola Biblioteca Adelphi, 32',
    translator: 'Massimo Mila',
    price: 13,
    pageUrl: 'https://www.adelphi.it/libro/9788845901843',
  }

  test('ISBN Adelphi: usa la pagina dell’editore e non interroga Google', async () => {
    vi.mocked(readBookPage).mockResolvedValue(fromPage)
    renderScreen(<AddBook />)
    await typeIsbn(ADELPHI_ISBN)
    expect(await screen.findByLabelText('Titolo')).toHaveValue('Siddhartha')
    expect(readBookPage).toHaveBeenCalledWith('https://www.adelphi.it/libro/9788845901843')
    expect(screen.getByLabelText('Collana')).toHaveValue('Piccola Biblioteca Adelphi, 32')
    expect(screen.getByLabelText('Traduzione')).toHaveValue('Massimo Mila')
    expect(searchByIsbn).not.toHaveBeenCalled()
  })

  test('ISBN Adelphi ma pagina non leggibile: prosegue con Google come prima', async () => {
    renderScreen(<AddBook />)
    await typeIsbn(ADELPHI_ISBN)
    expect(await screen.findByLabelText('Titolo')).toHaveValue('Il nome della rosa')
    expect(searchByIsbn).toHaveBeenCalledWith(ADELPHI_ISBN, 'KEY')
  })

  test('ISBN di un altro editore: non cerca nessuna pagina', async () => {
    renderScreen(<AddBook />)
    await typeIsbn('9788845207051')
    await screen.findByLabelText('Titolo')
    expect(readBookPage).not.toHaveBeenCalled()
  })

  test('in wishlist il prezzo letto dalla pagina compila il campo', async () => {
    vi.mocked(readBookPage).mockResolvedValue(fromPage)
    renderScreen(<AddBook />, { route: '/aggiungi?lista=wishlist', path: '/aggiungi' })
    await typeIsbn(ADELPHI_ISBN)
    expect(await screen.findByLabelText('Prezzo')).toHaveValue('13,00')
    expect(screen.getByLabelText('Dove comprarlo')).toHaveValue('https://www.adelphi.it/libro/9788845901843')
  })

  describe('incolla il link', () => {
    const paste = async (text: string) => {
      const user = userEvent.setup()
      await user.type(screen.getByLabelText('Link alla pagina del libro'), text)
      await user.click(screen.getByRole('button', { name: 'Leggi pagina' }))
      return user
    }

    test('legge la pagina e apre la scheda compilata', async () => {
      vi.mocked(readBookPage).mockResolvedValue(fromPage)
      renderScreen(<AddBook />)
      await paste(' https://www.adelphi.it/libro/9788845901843 ')
      expect(await screen.findByLabelText('Titolo')).toHaveValue('Siddhartha')
      expect(readBookPage).toHaveBeenCalledWith('https://www.adelphi.it/libro/9788845901843')
    })

    test('testo che non è un indirizzo web: lo dice senza chiamare nulla', async () => {
      renderScreen(<AddBook />)
      await paste('adelphi siddharta')
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Incolla un indirizzo web completo, che inizi con https://',
      )
      expect(readBookPage).not.toHaveBeenCalled()
    })

    test.each([
      ['unavailable', 'La lettura delle pagine non è attiva: va installata la funzione su Supabase.'],
      ['unreadable', 'Non riesco a leggere questa pagina. Controlla il link o inserisci il libro a mano.'],
      ['not-a-book', 'In questa pagina non ho trovato i dati di un libro. Prova con la pagina dell’editore.'],
    ] as const)('errore %s: messaggio e inserimento a mano ancora disponibile', async (kind, message) => {
      vi.mocked(readBookPage).mockRejectedValue(new BookPageError(kind))
      renderScreen(<AddBook />)
      await paste('https://www.example.com/libro')
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByRole('button', { name: 'Inserisci a mano' })).toBeInTheDocument()
    })
  })
})
