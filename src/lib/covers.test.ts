import { emptyDraft } from './booksRepo'
import { coverSources } from './covers'
import type { Book } from './types'

const createSignedUrls = vi.fn()
vi.mock('./supabase', () => ({
  COVERS_BUCKET: 'covers',
  getSupabase: () => ({ storage: { from: () => ({ createSignedUrls }) } }),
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
  expect(createSignedUrls).toHaveBeenCalledWith(['u1/a.jpg', 'u1/c.jpg'], 3600)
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
