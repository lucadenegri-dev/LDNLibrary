import { backupFileName, buildBackup, downloadBackup } from './backup'
import { emptyDraft } from './booksRepo'
import type { Book } from './types'

const books: Book[] = [
  { ...emptyDraft('2026-11-28'), id: 'b1', title: 'Uno', note: 'Bello', createdAt: 'c', updatedAt: 'u' },
]

test('backup con tutti i libri', () => {
  const parsed = JSON.parse(buildBackup(books, '2026-11-28T10:00:00.000Z'))
  expect(parsed).toEqual({
    app: 'Libreria',
    version: 1,
    exportedAt: '2026-11-28T10:00:00.000Z',
    books,
  })
})

test('il file è indentato, leggibile da una persona', () => {
  expect(buildBackup(books, '2026-11-28T10:00:00.000Z')).toContain('\n  "books": [')
})

test('nome del file con la data', () => {
  expect(backupFileName('2026-11-28T10:00:00.000Z')).toBe('libreria-backup-2026-11-28.json')
})

test('lo scaricamento non viene interrotto: l’indirizzo del file si rilascia solo più tardi', () => {
  vi.useFakeTimers()
  try {
    URL.createObjectURL = vi.fn(() => 'blob:backup')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    downloadBackup(books, new Date('2026-11-28T10:00:00.000Z'))
    expect(click).toHaveBeenCalledTimes(1)
    // Safari annulla lo scaricamento se l'indirizzo viene rilasciato subito dopo il clic.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(60_000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:backup')
  } finally {
    vi.useRealTimers()
  }
})
