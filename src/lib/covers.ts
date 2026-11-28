import { COVERS_BUCKET, getSupabase } from './supabase'
import type { Book } from './types'

const SIGNED_URL_SECONDS = 3600

/** Gli indirizzi disponibili subito: i link di Google Books. */
export function directSources(books: Book[]): Record<string, string> {
  const sources: Record<string, string> = {}
  for (const book of books) if (book.coverUrl) sources[book.id] = book.coverUrl
  return sources
}

/**
 * Indirizzo della copertina di ogni libro. La foto caricata dall'utente ha la precedenza
 * sul link di Google Books; i libri senza copertina non compaiono nel risultato.
 * Le foto stanno in un contenitore privato: servono indirizzi firmati, chiesti tutti insieme.
 */
export async function coverSources(books: Book[]): Promise<Record<string, string>> {
  const sources = directSources(books)
  const withPhoto = books.filter((book) => book.coverPath)
  if (withPhoto.length === 0) return sources

  try {
    const { data, error } = await getSupabase()
      .storage.from(COVERS_BUCKET)
      .createSignedUrls(
        withPhoto.map((book) => book.coverPath as string),
        SIGNED_URL_SECONDS,
      )
    if (error || !data) return sources
    const byPath = new Map(data.map((entry) => [entry.path, entry.signedUrl]))
    for (const book of withPhoto) {
      const signed = byPath.get(book.coverPath as string)
      if (signed) sources[book.id] = signed
    }
  } catch {
    // Senza rete o con il database in pausa restano i link di Google Books.
  }
  return sources
}
