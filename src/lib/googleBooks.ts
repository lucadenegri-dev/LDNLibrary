import { parseIsbn } from './isbn'
import type { Edition } from './types'

const ENDPOINT = 'https://www.googleapis.com/books/v1/volumes'

export type GoogleBooksErrorKind = 'no-key' | 'bad-key' | 'quota' | 'network' | 'other'

export class GoogleBooksError extends Error {
  kind: GoogleBooksErrorKind

  constructor(kind: GoogleBooksErrorKind) {
    super(`Google Books: ${kind}`)
    this.name = 'GoogleBooksError'
    this.kind = kind
  }
}

type Json = Record<string, unknown>

const asObject = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? (value as Json) : {}
const asText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null
// Google usa 0 per "non indicato" (per esempio il numero di pagine nei risultati di ricerca).
const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null

function plainText(raw: string): string {
  // Le descrizioni arrivano a volte con tag ed entità HTML, a volte come testo semplice.
  if (!/<[a-z/][^>]*>|&[#\w]+;/i.test(raw)) return raw.trim()
  const withBreaks = raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? ''
  return text.replace(/\n{3,}/g, '\n\n').trim()
}

function cleanCoverUrl(raw: string | null): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    // I link arrivano spesso in http: su un sito https il browser li bloccherebbe.
    url.protocol = 'https:'
    // edge=curl disegna un angolo piegato sulla copertina.
    url.searchParams.delete('edge')
    return url.toString()
  } catch {
    return null
  }
}

function pickIsbn(identifiers: unknown): string | null {
  if (!Array.isArray(identifiers)) return null
  const byType = (type: string) =>
    asText(asObject(identifiers.find((id) => asObject(id).type === type)).identifier)
  for (const candidate of [byType('ISBN_13'), byType('ISBN_10')]) {
    const parsed = candidate ? parseIsbn(candidate) : null
    if (parsed) return parsed.isbn13
  }
  return null
}

const DECIMAL = /-?\d+(?:\.\d+)?/

/** '18.00 cm' → { value: 18, unit: 'cm' } */
function measure(raw: unknown): { value: number; unit: string } | null {
  const text = asText(raw)
  const match = text?.match(DECIMAL)
  if (!text || !match) return null
  const value = Number(match[0])
  if (!Number.isFinite(value) || value <= 0) return null
  return { value, unit: text.replace(match[0], '').trim() || 'cm' }
}

const italianNumber = (value: number) => String(Math.round(value * 10) / 10).replace('.', ',')

/** Altezza × larghezza × spessore, per quello che il catalogo conosce. Senza altezza non si mostra nulla. */
function formatDimensions(raw: unknown): string | null {
  const dims = asObject(raw)
  const height = measure(dims.height)
  if (!height) return null
  const width = measure(dims.width)
  if (!width) return `altezza ${italianNumber(height.value)} ${height.unit}`
  const thickness = measure(dims.thickness)
  const values = [height, width, ...(thickness ? [thickness] : [])].map((m) => italianNumber(m.value))
  return `${values.join(' × ')} ${height.unit}`
}

function joinCategories(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null
  const names = raw.filter((c): c is string => typeof c === 'string' && c.trim() !== '').map((c) => c.trim())
  return names.length > 0 ? names.join(', ') : null
}

export function mapVolume(item: unknown): Edition {
  const volume = asObject(item)
  const info = asObject(volume.volumeInfo)
  const images = asObject(info.imageLinks)
  const authors = Array.isArray(info.authors)
    ? info.authors.filter((a): a is string => typeof a === 'string')
    : []

  return {
    googleVolumeId: asText(volume.id) ?? '',
    title: asText(info.title) ?? '',
    subtitle: asText(info.subtitle),
    authors: authors.join(', '),
    publisher: asText(info.publisher),
    publishedDate: asText(info.publishedDate),
    isbn: pickIsbn(info.industryIdentifiers),
    pageCount: asNumber(info.pageCount),
    language: asText(info.language),
    description: plainText(asText(info.description) ?? ''),
    categories: joinCategories(info.categories),
    dimensions: formatDimensions(info.dimensions),
    coverUrl: cleanCoverUrl(asText(images.thumbnail) ?? asText(images.smallThumbnail)),
  }
}

async function getJson(url: URL, key: string, fetchFn: typeof fetch): Promise<unknown> {
  const cleanKey = key.trim()
  if (!cleanKey) throw new GoogleBooksError('no-key')
  url.searchParams.set('key', cleanKey)

  let response: Response
  try {
    response = await fetchFn(url.toString())
  } catch {
    throw new GoogleBooksError('network')
  }

  if (response.status === 400 || response.status === 403) throw new GoogleBooksError('bad-key')
  if (response.status === 429) throw new GoogleBooksError('quota')
  if (!response.ok) throw new GoogleBooksError('other')

  try {
    return await response.json()
  } catch {
    throw new GoogleBooksError('other')
  }
}

async function request(
  query: string,
  key: string,
  extra: Record<string, string>,
  fetchFn: typeof fetch,
): Promise<Edition[]> {
  const url = new URL(ENDPOINT)
  url.searchParams.set('q', query)
  for (const [name, value] of Object.entries(extra)) url.searchParams.set(name, value)
  const items = asObject(await getJson(url, key, fetchFn)).items
  return Array.isArray(items) ? items.map(mapVolume) : []
}

/** La scheda di un singolo volume: è più ricca di quella che compare nei risultati di ricerca. */
export async function fetchVolume(
  volumeId: string,
  key: string,
  fetchFn: typeof fetch = fetch,
): Promise<Edition> {
  const url = new URL(`${ENDPOINT}/${encodeURIComponent(volumeId)}`)
  return mapVolume(await getJson(url, key, fetchFn))
}

/**
 * Nei risultati di ricerca Google Books omette spesso editore, descrizione e numero di pagine.
 * Qui si chiede la scheda completa del volume e si riempiono i vuoti; ciò che la ricerca aveva
 * già trovato resta. Se la scheda completa non arriva, si tengono i dati della ricerca.
 */
export async function completeEdition(
  edition: Edition,
  key: string,
  fetchFn: typeof fetch = fetch,
): Promise<Edition> {
  if (!edition.googleVolumeId) return edition
  let detail: Edition
  try {
    detail = await fetchVolume(edition.googleVolumeId, key, fetchFn)
  } catch {
    return edition
  }
  return {
    googleVolumeId: edition.googleVolumeId,
    title: detail.title || edition.title,
    subtitle: detail.subtitle ?? edition.subtitle,
    authors: detail.authors || edition.authors,
    publisher: detail.publisher ?? edition.publisher,
    publishedDate: detail.publishedDate ?? edition.publishedDate,
    isbn: detail.isbn ?? edition.isbn,
    pageCount: detail.pageCount ?? edition.pageCount,
    language: detail.language ?? edition.language,
    description: detail.description || edition.description,
    categories: detail.categories ?? edition.categories,
    dimensions: detail.dimensions ?? edition.dimensions,
    coverUrl: detail.coverUrl ?? edition.coverUrl,
  }
}

/** Cerca un'edizione precisa. Se l'ISBN-13 non dà risultati riprova con la forma a 10 cifre. */
export async function searchByIsbn(
  isbn13: string,
  key: string,
  fetchFn: typeof fetch = fetch,
): Promise<Edition[]> {
  const found = await request(`isbn:${isbn13}`, key, {}, fetchFn)
  if (found.length > 0) return found
  const isbn10 = parseIsbn(isbn13)?.isbn10
  return isbn10 ? request(`isbn:${isbn10}`, key, {}, fetchFn) : []
}

/** Cerca per titolo e, se indicato, autore: restituisce più edizioni tra cui scegliere. */
export async function searchByText(
  title: string,
  author: string,
  key: string,
  fetchFn: typeof fetch = fetch,
): Promise<Edition[]> {
  const terms = [`intitle:${title.trim()}`]
  if (author.trim()) terms.push(`inauthor:${author.trim()}`)
  // Lo spazio diventa "+" nell'indirizzo, che è la forma documentata da Google.
  return request(terms.join(' '), key, { printType: 'books', maxResults: '20' }, fetchFn)
}

/**
 * Il link salvato è la miniatura di Google Books, larga circa 128 pixel: su un telefono appare sgranata.
 * Con il parametro `fife` Google restituisce la versione più grande che possiede fino alla larghezza
 * chiesta (per molti libri italiani non supera i 300 pixel). Gli altri indirizzi restano invariati.
 */
export function coverAtWidth(src: string, width: number): string {
  let url: URL
  try {
    url = new URL(src)
  } catch {
    return src
  }
  // Anche il sito Adelphi serve le copertine alla larghezza indicata nell'indirizzo.
  if (url.hostname === 'www.adelphi.it' && /^\/spool\/i__id\d+_mw\d+__1x\.jpg$/.test(url.pathname)) {
    url.pathname = url.pathname.replace(/_mw\d+__/, `_mw${width}__`)
    return url.toString()
  }
  if (url.hostname !== 'books.google.com' || url.pathname !== '/books/content') return src
  url.searchParams.set('fife', `w${width}`)
  return url.toString()
}
