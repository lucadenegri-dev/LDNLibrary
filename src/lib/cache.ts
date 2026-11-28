import type { Book } from './types'

const KEY = 'libreria.books.v1'

/** Copia dell'ultimo elenco caricato, da mostrare quando il database non risponde. */
export function saveBooksCache(books: Book[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(books))
  } catch {
    // Spazio esaurito o navigazione privata: la copia locale è un di più, si va avanti senza.
  }
}

export function loadBooksCache(): Book[] | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Book[]) : null
  } catch {
    return null
  }
}

export function clearBooksCache(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // come sopra
  }
}
