import { emptyDraft } from './booksRepo'
import { filterBooks, groupByYear, readBooks, wishlistBooks } from './library'
import type { Book } from './types'

const book = (id: string, patch: Partial<Book>): Book => ({
  ...emptyDraft('2026-01-01'),
  id,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  title: id,
  ...patch,
})

test('anni dal più recente, libri dal più recente', () => {
  const groups = groupByYear([
    book('a', { readDate: '2025-05-10' }),
    book('b', { readDate: '2026-11-28' }),
    book('c', { readDate: '2026-01-01' }),
    book('d', { readDate: '2024-01-01' }),
  ])
  expect(groups.map((g) => g.year)).toEqual([2026, 2025, 2024])
  expect(groups[0].books.map((b) => b.id)).toEqual(['b', 'c'])
})

test('a parità di data vince quello creato dopo', () => {
  const groups = groupByYear([
    book('vecchio', { readDate: '2026-03-01', createdAt: '2026-03-01T08:00:00Z' }),
    book('nuovo', { readDate: '2026-03-01', createdAt: '2026-03-02T08:00:00Z' }),
  ])
  expect(groups[0].books.map((b) => b.id)).toEqual(['nuovo', 'vecchio'])
})

test('elenco vuoto', () => {
  expect(groupByYear([])).toEqual([])
})

test('non modifica l’elenco ricevuto', () => {
  const input = [book('a', { readDate: '2024-01-01' }), book('b', { readDate: '2026-01-01' })]
  groupByYear(input)
  expect(input.map((b) => b.id)).toEqual(['a', 'b'])
})

test('filtro senza maiuscole né accenti, su titolo e autore', () => {
  const books = [
    book('1', { title: 'Perché leggere i classici', authors: 'Italo Calvino' }),
    book('2', { title: 'Il nome della rosa', authors: 'Umberto Eco' }),
  ]
  expect(filterBooks(books, 'perche').map((b) => b.id)).toEqual(['1'])
  expect(filterBooks(books, 'CALVINO').map((b) => b.id)).toEqual(['1'])
  expect(filterBooks(books, '  rosa ').map((b) => b.id)).toEqual(['2'])
  expect(filterBooks(books, '')).toHaveLength(2)
  expect(filterBooks(books, '   ')).toHaveLength(2)
  expect(filterBooks(books, 'zzz')).toEqual([])
})

describe('letti e wishlist', () => {
  const letto = book('letto', { readDate: '2026-01-01' })
  const vecchio = { ...book('vecchio', { readDate: '2025-01-01' }), status: undefined } as unknown as Book
  const desiderato = book('d1', { status: 'wishlist', readDate: null, createdAt: '2026-11-01T10:00:00Z' })
  const appenaAggiunto = book('d2', { status: 'wishlist', readDate: null, createdAt: '2026-11-20T10:00:00Z' })
  const tutti = [letto, desiderato, vecchio, appenaAggiunto]

  test('readBooks tiene i letti, compresi i libri salvati prima che esistesse lo stato', () => {
    expect(readBooks(tutti).map((b) => b.id)).toEqual(['letto', 'vecchio'])
  })

  test('wishlistBooks: solo la wishlist, ultimo inserito per primo', () => {
    expect(wishlistBooks(tutti).map((b) => b.id)).toEqual(['d2', 'd1'])
  })

  test('groupByYear ignora i libri senza data: nessun anno fantasma', () => {
    const groups = groupByYear(tutti)
    expect(groups.map((g) => g.year)).toEqual([2026, 2025])
    expect(groups.flatMap((g) => g.books.map((b) => b.id))).toEqual(['letto', 'vecchio'])
  })
})
