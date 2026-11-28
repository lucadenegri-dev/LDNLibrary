import { emptyDraft } from './booksRepo'
import { clearBooksCache } from './cache'
import { coverPathFor, coverSources, fitWithin, removeCover, uploadCover } from './covers'
import type { Book } from './types'

const createSignedUrls = vi.fn()
const upload = vi.fn()
const remove = vi.fn()
vi.mock('./supabase', () => ({
  COVERS_BUCKET: 'covers',
  getSupabase: () => ({ storage: { from: () => ({ createSignedUrls, upload, remove }) } }),
}))

const book = (id: string, patch: Partial<Book>): Book => ({
  ...emptyDraft('2026-01-01'),
  id,
  title: id,
  createdAt: 'c',
  updatedAt: 'u',
  ...patch,
})

beforeEach(() => {
  createSignedUrls.mockReset()
  upload.mockReset()
  remove.mockReset()
})

test('senza foto caricate usa i link di Google Books e non chiama Supabase', async () => {
  const sources = await coverSources([
    book('a', { coverUrl: 'https://books.google.com/a' }),
    book('b', {}),
  ])
  expect(sources).toEqual({ a: 'https://books.google.com/a' })
  expect(createSignedUrls).not.toHaveBeenCalled()
})

test('la foto caricata ha la precedenza, con una sola richiesta per tutte', async () => {
  createSignedUrls.mockResolvedValue({
    data: [
      { path: 'u1/a.jpg', signedUrl: 'https://signed/a' },
      { path: 'u1/c.jpg', signedUrl: 'https://signed/c' },
    ],
    error: null,
  })
  const sources = await coverSources([
    book('a', { coverUrl: 'https://books.google.com/a', coverPath: 'u1/a.jpg' }),
    book('b', { coverUrl: 'https://books.google.com/b' }),
    book('c', { coverPath: 'u1/c.jpg' }),
  ])
  expect(createSignedUrls).toHaveBeenCalledTimes(1)
  expect(createSignedUrls).toHaveBeenCalledWith(['u1/a.jpg', 'u1/c.jpg'], 7 * 24 * 3600)
  expect(sources).toEqual({
    a: 'https://signed/a',
    b: 'https://books.google.com/b',
    c: 'https://signed/c',
  })
})

test('se Supabase non risponde ripiega sui link di Google Books', async () => {
  createSignedUrls.mockRejectedValue(new TypeError('Failed to fetch'))
  const sources = await coverSources([
    book('a', { coverUrl: 'https://books.google.com/a', coverPath: 'u1/a.jpg' }),
    book('c', { coverPath: 'u1/c.jpg' }),
  ])
  expect(sources).toEqual({ a: 'https://books.google.com/a' })
})

test('se Supabase restituisce un errore ripiega allo stesso modo', async () => {
  createSignedUrls.mockResolvedValue({ data: null, error: { message: 'no' } })
  const sources = await coverSources([book('a', { coverUrl: 'https://g/a', coverPath: 'u1/a.jpg' })])
  expect(sources).toEqual({ a: 'https://g/a' })
})

test('fitWithin mantiene le proporzioni e non ingrandisce mai', () => {
  expect(fitWithin(4032, 3024, 1200)).toEqual({ width: 1200, height: 900 })
  expect(fitWithin(3024, 4032, 1200)).toEqual({ width: 900, height: 1200 })
  expect(fitWithin(800, 600, 1200)).toEqual({ width: 800, height: 600 })
  expect(fitWithin(1200, 1200, 1200)).toEqual({ width: 1200, height: 1200 })
})

test('coverPathFor: cartella dell’utente, nome con libro e versione', () => {
  expect(coverPathFor('u1', 'b1', 1700000000000)).toBe('u1/b1-1700000000000.jpg')
})

test('uploadCover ridimensiona, carica nel percorso dell’utente e lo restituisce', async () => {
  upload.mockResolvedValue({ data: {}, error: null })
  const small = new Blob(['jpeg'], { type: 'image/jpeg' })
  const resize = vi.fn().mockResolvedValue(small)
  const path = await uploadCover('u1', 'b1', new Blob(['grande']), { resize, now: () => 42 })
  expect(path).toBe('u1/b1-42.jpg')
  expect(resize).toHaveBeenCalledTimes(1)
  expect(upload).toHaveBeenCalledWith('u1/b1-42.jpg', small, { contentType: 'image/jpeg' })
})

test('uploadCover rilancia l’errore di Supabase', async () => {
  upload.mockResolvedValue({ data: null, error: { message: 'no', status: 413 } })
  await expect(
    uploadCover('u1', 'b1', new Blob(['x']), { resize: async (b) => b, now: () => 1 }),
  ).rejects.toMatchObject({ status: 413 })
})

test('removeCover non fallisce mai: una foto orfana non deve bloccare l’utente', async () => {
  remove.mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(removeCover('u1/b1-1.jpg')).resolves.toBeUndefined()
  expect(remove).toHaveBeenCalledWith(['u1/b1-1.jpg'])
})

describe('riuso degli indirizzi firmati', () => {
  const DAY = 24 * 3600 * 1000
  const photo = [book('a', { coverPath: 'u1/a.jpg' })]
  const signed = (path: string, url: string) => ({ data: [{ path, signedUrl: url }], error: null })

  test('tra una visita e l’altra si riusa lo stesso indirizzo, così il browser non riscarica la foto', async () => {
    createSignedUrls.mockResolvedValue(signed('u1/a.jpg', 'https://signed/a1'))
    const first = await coverSources(photo, 1_000)
    const second = await coverSources(photo, 1_000 + DAY)
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
    expect(second).toEqual({ a: 'https://signed/a1' })
  })

  test('vicino alla scadenza l’indirizzo si rinnova', async () => {
    createSignedUrls
      .mockResolvedValueOnce(signed('u1/a.jpg', 'https://signed/a1'))
      .mockResolvedValueOnce(signed('u1/a.jpg', 'https://signed/a2'))
    await coverSources(photo, 1_000)
    const later = await coverSources(photo, 1_000 + 6.5 * DAY)
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
    expect(later).toEqual({ a: 'https://signed/a2' })
  })

  test('si firmano solo le foto nuove', async () => {
    createSignedUrls
      .mockResolvedValueOnce(signed('u1/a.jpg', 'https://signed/a1'))
      .mockResolvedValueOnce(signed('u1/n.jpg', 'https://signed/n1'))
    await coverSources(photo, 1_000)
    const both = await coverSources([...photo, book('n', { coverPath: 'u1/n.jpg' })], 2_000)
    expect(createSignedUrls).toHaveBeenLastCalledWith(['u1/n.jpg'], 7 * 24 * 3600)
    expect(both).toEqual({ a: 'https://signed/a1', n: 'https://signed/n1' })
  })

  test('senza rete valgono ancora gli indirizzi firmati in precedenza', async () => {
    createSignedUrls.mockResolvedValueOnce(signed('u1/a.jpg', 'https://signed/a1'))
    await coverSources(photo, 1_000)
    createSignedUrls.mockRejectedValue(new TypeError('Failed to fetch'))
    const offline = await coverSources([...photo, book('n', { coverPath: 'u1/n.jpg' })], 2_000)
    expect(offline).toEqual({ a: 'https://signed/a1' })
  })

  test('alla fine della sessione gli indirizzi firmati spariscono con l’elenco', async () => {
    createSignedUrls.mockResolvedValue(signed('u1/a.jpg', 'https://signed/a1'))
    await coverSources(photo, 1_000)
    clearBooksCache()
    await coverSources(photo, 2_000)
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })
})
