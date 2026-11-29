import page from './fixtures/pagina-editore.html?raw'
import { BookPageError, parseBookPage, publisherPageUrl, readBookPage } from './bookPage'

const invoke = vi.fn()
vi.mock('./supabase', () => ({ getSupabase: () => ({ functions: { invoke } }) }))

const URL_ADELPHI = 'https://www.adelphi.it/libro/9788845901843'

beforeEach(() => {
  invoke.mockReset()
})

describe('lettura dei dati da una pagina', () => {
  test('pagina dell’editore: dati strutturati più i dettagli della pagina', () => {
    expect(parseBookPage(page, URL_ADELPHI)).toEqual({
      googleVolumeId: '',
      title: 'Il libro di prova',
      subtitle: 'Racconto',
      authors: 'Autrice Di Prova',
      publisher: 'Adelphi',
      publishedDate: '1975',
      isbn: '9788845901843',
      pageCount: 180,
      language: 'it',
      description: 'Una sinossi breve, ma qui completa, senza troncature.\nSecondo capoverso della sinossi.',
      categories: null,
      dimensions: null,
      coverUrl: 'https://www.adelphi.it/spool/i__id999_mw600__1x.jpg',
      series: 'Piccola Biblioteca Adelphi, 32',
      translator: 'Traduttore Esempio',
      price: 13,
      pageUrl: URL_ADELPHI,
    })
  })

  test('ricorda l’indirizzo della pagina, che serve come "dove comprarlo"', () => {
    const html = '<html><head><meta property="og:title" content="T" /></head></html>'
    expect(parseBookPage(html, 'https://www.example.com/libri/t?ref=1')?.pageUrl).toBe(
      'https://www.example.com/libri/t?ref=1',
    )
    expect(parseBookPage(html, 'non un indirizzo')?.pageUrl).toBeNull()
  })

  test('gli a capo dentro la sinossi restano a capo', () => {
    const withBreaks = page.replace(
      '<p>Secondo capoverso della sinossi.</p>',
      '<p>Riga uno.<br>Riga due.<br /><br>Riga tre.</p>',
    )
    expect(parseBookPage(withBreaks, URL_ADELPHI)?.description).toBe(
      'Una sinossi breve, ma qui completa, senza troncature.\nRiga uno.\nRiga due.\nRiga tre.',
    )
  })

  test('senza prezzo barrato vale il prezzo dei dati strutturati', () => {
    const noDiscount = page.replace(/<span class="price-strike">.*?<\/span>/, '')
    expect(parseBookPage(noDiscount, URL_ADELPHI)?.price).toBe(12.35)
  })

  test('dati strutturati di un altro sito: libro alla radice, autore come testo, immagini in elenco', () => {
    const html = `<html><head><script type="application/ld+json">${JSON.stringify({
      '@type': 'Book',
      name: 'Lessico famigliare',
      author: 'Natalia Ginzburg',
      publisher: 'Einaudi',
      datePublished: '2014-05-20',
      numberOfPages: '262',
      isbn: '978-88-06-21929-1',
      image: ['/img/copertina.jpg'],
      description: 'Una famiglia e le sue parole.',
      translator: { '@type': 'Person', name: 'Nessuno' },
    })}</script></head><body></body></html>`
    expect(parseBookPage(html, 'https://www.example.it/libri/lessico')).toMatchObject({
      title: 'Lessico famigliare',
      subtitle: null,
      authors: 'Natalia Ginzburg',
      publisher: 'Einaudi',
      publishedDate: '2014-05-20',
      pageCount: 262,
      isbn: '9788806219291',
      coverUrl: 'https://www.example.it/img/copertina.jpg',
      description: 'Una famiglia e le sue parole.',
      translator: 'Nessuno',
      price: null,
    })
  })

  test('solo anteprima del link (OpenGraph): titolo, descrizione e copertina', () => {
    const html = `<html><head>
      <meta property="og:title" content="Il Gattopardo &amp; altro" />
      <meta property="og:description" content="Il principe di Salina." />
      <meta property="og:image" content="https://cdn.example.com/gattopardo.jpg" />
    </head><body></body></html>`
    expect(parseBookPage(html, 'https://www.example.com/p/1')).toMatchObject({
      title: 'Il Gattopardo & altro',
      authors: '',
      publisher: null,
      description: 'Il principe di Salina.',
      coverUrl: 'https://cdn.example.com/gattopardo.jpg',
      isbn: null,
    })
  })

  test('dati strutturati rovinati: si usa l’anteprima del link, senza errori', () => {
    const html = `<html><head><script type="application/ld+json">{ rotto</script>
      <meta property="og:title" content="Titolo" /></head><body></body></html>`
    expect(parseBookPage(html, 'https://www.example.com/p/1')?.title).toBe('Titolo')
  })

  test('pagina senza dati di un libro', () => {
    expect(parseBookPage('<html><head><title>Chi siamo</title></head><body>Ciao</body></html>', 'https://x.example/')).toBeNull()
    expect(parseBookPage('', 'https://x.example/')).toBeNull()
  })

  test('una copertina con un indirizzo non web viene ignorata', () => {
    const html = `<html><head><meta property="og:title" content="T" />
      <meta property="og:image" content="javascript:alert(1)" /></head></html>`
    expect(parseBookPage(html, 'https://www.example.com/p/1')?.coverUrl).toBeNull()
  })
})

test('pagina dell’editore a partire dall’ISBN: solo per gli editori conosciuti', () => {
  expect(publisherPageUrl('9788845901843')).toBe(URL_ADELPHI)
  expect(publisherPageUrl('9788845207051')).toBeNull()
  expect(publisherPageUrl('9791280000002')).toBeNull()
})

describe('richiesta della pagina tramite la funzione su Supabase', () => {
  test('chiede la pagina alla funzione e ne legge i dati', async () => {
    invoke.mockResolvedValue({ data: { url: URL_ADELPHI, html: page }, error: null })
    const edition = await readBookPage(URL_ADELPHI)
    expect(invoke).toHaveBeenCalledWith('book-page', { body: { url: URL_ADELPHI } })
    expect(edition.title).toBe('Il libro di prova')
  })

  test('funzione non installata o non raggiungibile', async () => {
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsHttpError', context: { status: 404 } } })
    await expect(readBookPage(URL_ADELPHI)).rejects.toMatchObject({ kind: 'unavailable' })
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsFetchError' } })
    await expect(readBookPage(URL_ADELPHI)).rejects.toMatchObject({ kind: 'unavailable' })
    invoke.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(readBookPage(URL_ADELPHI)).rejects.toBeInstanceOf(BookPageError)
  })

  test('la funzione non è riuscita a leggere la pagina', async () => {
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsHttpError', context: { status: 422 } } })
    await expect(readBookPage('https://www.example.com/x')).rejects.toMatchObject({ kind: 'unreadable' })
  })

  test('pagina letta ma senza dati di un libro', async () => {
    invoke.mockResolvedValue({ data: { url: 'https://x.example/', html: '<html></html>' }, error: null })
    await expect(readBookPage('https://x.example/')).rejects.toMatchObject({ kind: 'not-a-book' })
  })
})
