import type { Book } from './types'

/** Copia di sicurezza leggibile: dati, descrizioni, note e link delle copertine. Non contiene le foto. */
export function buildBackup(books: Book[], exportedAt: string): string {
  return JSON.stringify({ app: 'Libreria', version: 1, exportedAt, books }, null, 2)
}

export function backupFileName(exportedAt: string): string {
  return `libreria-backup-${exportedAt.slice(0, 10)}.json`
}

export function downloadBackup(books: Book[], now: Date = new Date()): void {
  const exportedAt = now.toISOString()
  const blob = new Blob([buildBackup(books, exportedAt)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = backupFileName(exportedAt)
  document.body.append(link)
  link.click()
  link.remove()
  // Rilasciato subito, l'indirizzo farebbe annullare lo scaricamento a Safari.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
