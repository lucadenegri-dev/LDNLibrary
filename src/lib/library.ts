import { readYear } from './readDate'
import type { Book } from './types'

export type YearGroup = { year: number; books: Book[] }

/** Anni dal più recente; dentro ogni anno i libri dal più recente, a parità di data l'ultimo inserito. */
export function groupByYear(books: Book[]): YearGroup[] {
  const sorted = [...books].sort(
    (a, b) => b.readDate.localeCompare(a.readDate) || b.createdAt.localeCompare(a.createdAt),
  )
  const groups: YearGroup[] = []
  for (const book of sorted) {
    const year = readYear(book.readDate)
    const last = groups[groups.length - 1]
    if (last && last.year === year) last.books.push(book)
    else groups.push({ year, books: [book] })
  }
  return groups
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Cerca in titolo e autore, ignorando maiuscole e accenti. */
export function filterBooks(books: Book[], query: string): Book[] {
  const needle = normalize(query)
  if (!needle) return books
  return books.filter((book) => normalize(`${book.title} ${book.authors}`).includes(needle))
}
