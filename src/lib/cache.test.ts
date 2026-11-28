import { emptyDraft } from './booksRepo'
import { cacheOwner, claimBooksCache, loadBooksCache, saveBooksCache } from './cache'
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

describe('a chi appartiene la copia locale', () => {
  test('stesso utente: la copia resta', () => {
    claimBooksCache('u1')
    saveBooksCache(books)
    claimBooksCache('u1')
    expect(loadBooksCache()).toEqual(books)
  })

  test('utente diverso: la copia si cancella', () => {
    claimBooksCache('u1')
    saveBooksCache(books)
    claimBooksCache('u2')
    expect(loadBooksCache()).toBeNull()
  })

  test('nessun utente: la copia si cancella', () => {
    claimBooksCache('u1')
    saveBooksCache(books)
    claimBooksCache(null)
    expect(loadBooksCache()).toBeNull()
  })

  test('copia senza proprietario noto: si cancella al primo accesso', () => {
    saveBooksCache(books)
    claimBooksCache('u1')
    expect(loadBooksCache()).toBeNull()
  })
})

test('cacheOwner dice a chi appartiene la copia locale', () => {
  expect(cacheOwner()).toBeNull()
  claimBooksCache('u1')
  expect(cacheOwner()).toBe('u1')
  claimBooksCache(null)
  expect(cacheOwner()).toBeNull()
})
