import full from './fixtures/volume-full.json'
import minimal from './fixtures/volume-minimal.json'
import {
  completeEdition,
  coverAtWidth,
  fetchVolume,
  GoogleBooksError,
  mapVolume,
  searchByIsbn,
  searchByText,
} from './googleBooks'

const okJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const failing = (status: number) =>
  vi.fn().mockResolvedValue(new Response('{"error":{}}', { status })) as unknown as typeof fetch
const withVolumeInfo = (patch: Record<string, unknown>) => ({
  ...full,
  volumeInfo: { ...full.volumeInfo, ...patch },
})
const queryOf = (fetchFn: ReturnType<typeof vi.fn>, call = 0) =>
  new URL(String(fetchFn.mock.calls[call][0]))

test('volume completo', () => {
  expect(mapVolume(full)).toEqual({
    googleVolumeId: 'abc123',
    title: 'Il nome della rosa',
    subtitle: 'Romanzo',
    authors: 'Umberto Eco',
    publisher: 'Bompiani',
    publishedDate: '1989',
    isbn: '9788845207051',
    pageCount: 503,
    language: 'it',
    description: "Ultima settimana del novembre 1327.\nUn'abbazia.\nSette morti.",
    categories: 'Fiction / Classics, Fiction / Historical',
    dimensions: '21 × 13,5 × 3,2 cm',
    coverUrl:
      'https://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=1&source=gbs_api',
  })
})

test('volume con campi mancanti non dà errore', () => {
  expect(mapVolume(minimal)).toEqual({
    googleVolumeId: 'min1',
    title: 'Senza niente',
    subtitle: null,
    authors: '',
    publisher: null,
    publishedDate: null,
    isbn: null,
    pageCount: null,
    language: null,
    description: '',
    categories: null,
    dimensions: null,
    coverUrl: null,
  })
})

test('elemento del tutto vuoto non dà errore', () => {
  expect(mapVolume({})).toMatchObject({ googleVolumeId: '', title: '', authors: '', coverUrl: null })
  expect(mapVolume(null)).toMatchObject({ googleVolumeId: '', title: '' })
})

test('più autori uniti da virgola', () => {
  expect(mapVolume(withVolumeInfo({ authors: ['A', 'B'] })).authors).toBe('A, B')
})

test('solo ISBN_10 viene convertito a 13', () => {
  const item = withVolumeInfo({
    industryIdentifiers: [{ type: 'ISBN_10', identifier: '8845207056' }],
  })
  expect(mapVolume(item).isbn).toBe('9788845207051')
})

test('identificatore che non è un ISBN viene ignorato', () => {
  const item = withVolumeInfo({
    industryIdentifiers: [{ type: 'OTHER', identifier: 'UOM:39015012345678' }],
  })
  expect(mapVolume(item).isbn).toBeNull()
})

test('senza thumbnail usa smallThumbnail, sempre in https e senza edge=curl', () => {
  const item = withVolumeInfo({
    imageLinks: { smallThumbnail: 'http://books.google.com/books/content?id=x&edge=curl&zoom=5' },
  })
  expect(mapVolume(item).coverUrl).toBe('https://books.google.com/books/content?id=x&zoom=5')
})

test('descrizione in testo semplice resta com’è', () => {
  expect(mapVolume(withVolumeInfo({ description: 'Riga uno.\nRiga due & basta.' })).description).toBe(
    'Riga uno.\nRiga due & basta.',
  )
})

test('ricerca per ISBN: indirizzo richiesto', async () => {
  const fetchFn = vi.fn().mockResolvedValue(okJson({ totalItems: 1, items: [full] }))
  const out = await searchByIsbn('9788845207051', 'KEY', fetchFn as unknown as typeof fetch)
  const url = queryOf(fetchFn)
  expect(url.origin + url.pathname).toBe('https://www.googleapis.com/books/v1/volumes')
  expect(url.searchParams.get('q')).toBe('isbn:9788845207051')
  expect(url.searchParams.get('key')).toBe('KEY')
  expect(out).toHaveLength(1)
  expect(out[0].title).toBe('Il nome della rosa')
})

test('ISBN-13 senza risultati: riprova con ISBN-10', async () => {
  const fetchFn = vi
    .fn()
    .mockResolvedValueOnce(okJson({ totalItems: 0 }))
    .mockResolvedValueOnce(okJson({ totalItems: 1, items: [full] }))
  const out = await searchByIsbn('9788845207051', 'KEY', fetchFn as unknown as typeof fetch)
  expect(fetchFn).toHaveBeenCalledTimes(2)
  expect(queryOf(fetchFn, 1).searchParams.get('q')).toBe('isbn:8845207056')
  expect(out).toHaveLength(1)
})

test('nessun risultato: elenco vuoto, non errore', async () => {
  const fetchFn = vi.fn().mockImplementation(async () => okJson({ totalItems: 0 }))
  await expect(
    searchByIsbn('9788845207051', 'KEY', fetchFn as unknown as typeof fetch),
  ).resolves.toEqual([])
})

test('ISBN 979 senza risultati: una sola chiamata', async () => {
  const fetchFn = vi.fn().mockImplementation(async () => okJson({ totalItems: 0 }))
  await searchByIsbn('9791280000002', 'KEY', fetchFn as unknown as typeof fetch)
  expect(fetchFn).toHaveBeenCalledTimes(1)
})

test('ricerca per testo: autore facoltativo', async () => {
  const fetchFn = vi.fn().mockImplementation(async () => okJson({ totalItems: 0 }))
  await searchByText('rosa', 'eco', 'KEY', fetchFn as unknown as typeof fetch)
  await searchByText(' rosa ', '  ', 'KEY', fetchFn as unknown as typeof fetch)
  const first = queryOf(fetchFn, 0).searchParams
  expect(first.get('q')).toBe('intitle:rosa inauthor:eco')
  expect(String(fetchFn.mock.calls[0][0])).toContain('q=intitle%3Arosa+inauthor%3Aeco')
  expect(first.get('printType')).toBe('books')
  expect(first.get('maxResults')).toBe('20')
  expect(queryOf(fetchFn, 1).searchParams.get('q')).toBe('intitle:rosa')
})

test.each([
  [400, 'bad-key'],
  [403, 'bad-key'],
  [429, 'quota'],
  [500, 'other'],
])('risposta %i → errore %s', async (status, kind) => {
  const promise = searchByIsbn('9788845207051', 'KEY', failing(status))
  await expect(promise).rejects.toBeInstanceOf(GoogleBooksError)
  await expect(promise).rejects.toMatchObject({ kind })
})

test('chiave vuota: errore no-key senza chiamare la rete', async () => {
  const fetchFn = vi.fn()
  await expect(
    searchByIsbn('9788845207051', '  ', fetchFn as unknown as typeof fetch),
  ).rejects.toMatchObject({ kind: 'no-key' })
  expect(fetchFn).not.toHaveBeenCalled()
})

test('rete assente: errore network', async () => {
  const fetchFn = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(
    searchByIsbn('9788845207051', 'KEY', fetchFn as unknown as typeof fetch),
  ).rejects.toMatchObject({ kind: 'network' })
})

describe('copertina alla larghezza richiesta', () => {
  const google = 'https://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=1&source=gbs_api'

  test('ai link di Google Books chiede la versione più grande disponibile fino a quella larghezza', () => {
    expect(coverAtWidth(google, 800)).toBe(`${google}&fife=w800`)
    expect(coverAtWidth(google, 400)).toBe(`${google}&fife=w400`)
  })

  test('una richiesta già presente viene sostituita, non raddoppiata', () => {
    expect(coverAtWidth(`${google}&fife=w200`, 800)).toBe(`${google}&fife=w800`)
  })

  test('alle copertine del sito Adelphi chiede la larghezza adatta', () => {
    const adelphi = 'https://www.adelphi.it/spool/i__id12100_mw600__1x.jpg'
    expect(coverAtWidth(adelphi, 400)).toBe('https://www.adelphi.it/spool/i__id12100_mw400__1x.jpg')
    expect(coverAtWidth(adelphi, 800)).toBe('https://www.adelphi.it/spool/i__id12100_mw800__1x.jpg')
    const other = 'https://www.adelphi.it/spool/social__id12100_w1200__1x.jpg'
    expect(coverAtWidth(other, 400)).toBe(other)
  })

  test('gli altri indirizzi restano come sono', () => {
    const signed = 'https://xyz.supabase.co/storage/v1/object/sign/covers/u1/b1-1.jpg?token=abc'
    expect(coverAtWidth(signed, 800)).toBe(signed)
    expect(coverAtWidth('blob:http://localhost/123', 800)).toBe('blob:http://localhost/123')
    expect(coverAtWidth('non un indirizzo', 800)).toBe('non un indirizzo')
  })
})

test('zero pagine significa "non indicato", non un libro di zero pagine', () => {
  expect(mapVolume(withVolumeInfo({ pageCount: 0 })).pageCount).toBeNull()
})

describe('scheda completa di un volume', () => {
  // Nei risultati di ricerca Google Books omette spesso editore, descrizione e pagine,
  // che invece restituisce chiedendo il singolo volume.
  const lite = {
    ...mapVolume(full),
    subtitle: null,
    publisher: null,
    description: '',
    pageCount: null,
    categories: null,
    dimensions: null,
  }

  test('fetchVolume chiede il singolo volume con la chiave', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okJson(full))
    const edition = await fetchVolume('abc123', 'KEY', fetchFn as unknown as typeof fetch)
    const url = queryOf(fetchFn)
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/books/v1/volumes/abc123')
    expect(url.searchParams.get('key')).toBe('KEY')
    expect(edition.publisher).toBe('Bompiani')
  })

  test('completeEdition aggiunge ciò che la ricerca non aveva restituito', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okJson(full))
    const complete = await completeEdition(lite, 'KEY', fetchFn as unknown as typeof fetch)
    expect(complete).toEqual(mapVolume(full))
  })

  test('ciò che la ricerca aveva già trovato non viene perso se la scheda completa non lo ha', async () => {
    const poorer = withVolumeInfo({ industryIdentifiers: undefined, imageLinks: undefined, authors: undefined })
    const fetchFn = vi.fn().mockResolvedValue(okJson(poorer))
    const complete = await completeEdition(lite, 'KEY', fetchFn as unknown as typeof fetch)
    expect(complete.isbn).toBe('9788845207051')
    expect(complete.coverUrl).toBe(lite.coverUrl)
    expect(complete.authors).toBe('Umberto Eco')
    expect(complete.publisher).toBe('Bompiani')
  })

  test('se la scheda completa non arriva restano i dati della ricerca, senza errori', async () => {
    await expect(completeEdition(lite, 'KEY', failing(429))).resolves.toEqual(lite)
    const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(completeEdition(lite, 'KEY', offline as unknown as typeof fetch)).resolves.toEqual(lite)
  })

  test('senza identificativo del volume non chiama la rete', async () => {
    const fetchFn = vi.fn()
    const manual = { ...lite, googleVolumeId: '' }
    await expect(completeEdition(manual, 'KEY', fetchFn as unknown as typeof fetch)).resolves.toEqual(manual)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('dimensioni del libro', () => {
  const dims = (dimensions: unknown) => mapVolume(withVolumeInfo({ dimensions })).dimensions

  test('solo l’altezza, come capita per molte edizioni italiane', () => {
    expect(dims({ height: '18.00 cm' })).toBe('altezza 18 cm')
  })

  test('altezza e larghezza', () => {
    expect(dims({ height: '18.00 cm', width: '10.50 cm' })).toBe('18 × 10,5 cm')
  })

  test('valori assenti o illeggibili: nessuna dimensione', () => {
    expect(dims(undefined)).toBeNull()
    expect(dims({})).toBeNull()
    expect(dims({ height: 'boh' })).toBeNull()
    expect(dims({ width: '10.50 cm' })).toBeNull()
  })
})

test('categorie assenti o vuote: nessuna categoria', () => {
  expect(mapVolume(withVolumeInfo({ categories: [] })).categories).toBeNull()
  expect(mapVolume(withVolumeInfo({ categories: undefined })).categories).toBeNull()
})
