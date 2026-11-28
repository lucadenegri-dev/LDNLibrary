import { loadSignedCovers, saveSignedCovers } from './cache'
import { COVERS_BUCKET, getSupabase } from './supabase'
import type { Book } from './types'

// Gli indirizzi firmati durano una settimana e si riusano finché manca più di un giorno alla
// scadenza: un indirizzo che non cambia permette al browser di non riscaricare la foto a ogni visita.
const SIGNED_URL_SECONDS = 7 * 24 * 3600
const RENEW_BEFORE_MS = 24 * 3600 * 1000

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
export async function coverSources(books: Book[], now: number = Date.now()): Promise<Record<string, string>> {
  const sources = directSources(books)
  const paths = [...new Set(books.flatMap((book) => (book.coverPath ? [book.coverPath] : [])))]
  if (paths.length === 0) return sources

  const known = loadSignedCovers()
  const toSign = paths.filter((path) => {
    const entry = known[path]
    return !entry || entry.expiresAt - now < RENEW_BEFORE_MS
  })

  if (toSign.length > 0) {
    try {
      const { data, error } = await getSupabase()
        .storage.from(COVERS_BUCKET)
        .createSignedUrls(toSign, SIGNED_URL_SECONDS)
      if (!error && data) {
        for (const entry of data) {
          if (entry.path && entry.signedUrl) {
            known[entry.path] = { url: entry.signedUrl, expiresAt: now + SIGNED_URL_SECONDS * 1000 }
          }
        }
        // Gli indirizzi scaduti non servono più.
        for (const path of Object.keys(known)) if (known[path].expiresAt <= now) delete known[path]
        saveSignedCovers(known)
      }
    } catch {
      // Senza rete o con il database in pausa valgono gli indirizzi già firmati e i link di Google Books.
    }
  }

  for (const book of books) {
    const entry = book.coverPath ? known[book.coverPath] : undefined
    if (entry && entry.expiresAt > now) sources[book.id] = entry.url
  }
  return sources
}

const MAX_SIDE = 1200
const JPEG_QUALITY = 0.85

/** Dimensioni che stanno dentro `max` mantenendo le proporzioni, senza mai ingrandire. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** Rimpicciolisce la foto sul dispositivo prima di caricarla: una foto del telefono pesa diversi megabyte. */
export async function resizeImage(file: Blob, max: number = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossibile elaborare la foto')
    context.drawImage(bitmap, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Impossibile elaborare la foto'))),
        'image/jpeg',
        JPEG_QUALITY,
      ),
    )
  } finally {
    bitmap.close()
  }
}

/**
 * La cartella è l'id dell'utente (i permessi dello Storage si basano su questo).
 * Ogni caricamento ha un nome nuovo, così una copertina cambiata non resta quella vecchia in cache.
 */
export function coverPathFor(userId: string, bookId: string, stamp: number): string {
  return `${userId}/${bookId}-${stamp}.jpg`
}

type UploadDeps = { resize: (file: Blob) => Promise<Blob>; now: () => number }

export async function uploadCover(
  userId: string,
  bookId: string,
  file: Blob,
  deps: UploadDeps = { resize: resizeImage, now: Date.now },
): Promise<string> {
  const path = coverPathFor(userId, bookId, deps.now())
  const resized = await deps.resize(file)
  const { error } = await getSupabase()
    .storage.from(COVERS_BUCKET)
    .upload(path, resized, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

/** Toglie una foto non più usata. Se non ci riesce resta un file orfano: non è un problema dell'utente. */
export async function removeCover(path: string): Promise<void> {
  try {
    await getSupabase().storage.from(COVERS_BUCKET).remove([path])
  } catch {
    // vedi sopra
  }
}
