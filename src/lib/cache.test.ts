import { emptyDraft } from './booksRepo'
import { loadBooksCache, saveBooksCache } from './cache'
import type { Book } from './types'

const books: Book[] = [
  { ...emptyDraft('2026-11-28'), id: 'b1', title: 'Uno', createdAt: 'c', updatedAt: 'u' },
]

test('copia locale: andata e ritorno', () => {
  saveBooksCache(books)
  expect(loadBooksCache()).toEqual(books)
})

test('copia locale assente', () => {
  expect(loadBooksCache()).toBeNull()
})

test('copia locale rovinata', () => {
  localStorage.setItem('libreria.books.v1', '{')
  expect(loadBooksCache()).toBeNull()
  localStorage.setItem('libreria.books.v1', '{"non":"un elenco"}')
  expect(loadBooksCache()).toBeNull()
})

test('se il dispositivo rifiuta il salvataggio non dà errore', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('QuotaExceededError')
  })
  expect(() => saveBooksCache(books)).not.toThrow()
})
