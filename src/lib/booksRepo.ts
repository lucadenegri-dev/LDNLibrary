import { withStatus } from './dbError'
import { COVERS_BUCKET, getSupabase } from './supabase'
import type { Book, BookDraft, BookStatus, Edition, ReadPrecision } from './types'

type Row = Record<string, unknown>

/** Una scheda vuota. Per la wishlist la data di lettura non c'è. */
export function emptyDraft(today: string, status: BookStatus = 'read'): BookDraft {
  return {
    status,
    title: '',
    subtitle: null,
    authors: '',
    publisher: null,
    publishedDate: null,
    isbn: null,
    pageCount: null,
    language: null,
    googleVolumeId: null,
    categories: null,
    dimensions: null,
    series: null,
    translator: null,
    description: '',
    note: '',
    readDate: status === 'wishlist' ? null : today,
    readPrecision: 'day',
    coverUrl: null,
    coverPath: null,
    price: null,
    whereToBuy: null,
  }
}

export function draftFromEdition(edition: Edition, today: string, status: BookStatus = 'read'): BookDraft {
  return {
    ...emptyDraft(today, status),
    title: edition.title,
    subtitle: edition.subtitle,
    authors: edition.authors,
    publisher: edition.publisher,
    publishedDate: edition.publishedDate,
    isbn: edition.isbn,
    pageCount: edition.pageCount,
    language: edition.language,
    googleVolumeId: edition.googleVolumeId || null,
    categories: edition.categories,
    dimensions: edition.dimensions,
    series: edition.series ?? null,
    translator: edition.translator ?? null,
    price: edition.price ?? null,
    // Si vede solo finché il libro è in wishlist, ma si conserva comunque.
    whereToBuy: edition.pageUrl ?? null,
    description: edition.description,
    coverUrl: edition.coverUrl,
  }
}

/** Solo le colonne che l'utente scrive: id, user_id e date tecniche le gestisce il database. */
export function toRow(draft: BookDraft): Row {
  return {
    status: draft.status,
    title: draft.title,
    subtitle: draft.subtitle,
    authors: draft.authors,
    publisher: draft.publisher,
    published_date: draft.publishedDate,
    isbn: draft.isbn,
    page_count: draft.pageCount,
    language: draft.language,
    google_volume_id: draft.googleVolumeId,
    categories: draft.categories,
    dimensions: draft.dimensions,
    series: draft.series,
    translator: draft.translator,
    description: draft.description,
    note: draft.note,
    // Un libro in wishlist non ha una data di lettura, qualunque cosa ci sia nella scheda.
    read_date: draft.status === 'wishlist' ? null : draft.readDate,
    read_precision: draft.readPrecision,
    cover_url: draft.coverUrl,
    cover_path: draft.coverPath,
    price: draft.price,
    where_to_buy: draft.whereToBuy,
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const optionalText = (value: unknown): string | null => (typeof value === 'string' ? value : null)
// Le colonne numeric di Postgres arrivano come numero o, a seconda dei casi, come testo.
const optionalNumber = (value: unknown): number | null => {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) ? number : null
}

export function fromRow(row: Row): Book {
  return {
    id: text(row.id),
    // Le righe salvate prima che esistesse la wishlist non hanno lo stato: sono libri letti.
    status: row.status === 'wishlist' ? 'wishlist' : 'read',
    title: text(row.title),
    subtitle: optionalText(row.subtitle),
    authors: text(row.authors),
    publisher: optionalText(row.publisher),
    publishedDate: optionalText(row.published_date),
    isbn: optionalText(row.isbn),
    pageCount: typeof row.page_count === 'number' ? row.page_count : null,
    language: optionalText(row.language),
    googleVolumeId: optionalText(row.google_volume_id),
    categories: optionalText(row.categories),
    dimensions: optionalText(row.dimensions),
    series: optionalText(row.series),
    translator: optionalText(row.translator),
    description: text(row.description),
    note: text(row.note),
    readDate: optionalText(row.read_date),
    readPrecision: (text(row.read_precision) || 'day') as ReadPrecision,
    coverUrl: optionalText(row.cover_url),
    coverPath: optionalText(row.cover_path),
    price: optionalNumber(row.price),
    whereToBuy: optionalText(row.where_to_buy),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

// Le funzioni qui sotto rilanciano l'errore di Supabase con il suo stato HTTP:
// a classificarlo per l'utente pensa errors.ts.

export async function listBooks(): Promise<Book[]> {
  const { data, error, status } = await getSupabase()
    .from('books')
    .select('*')
    .order('read_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
  if (error) throw withStatus(error, status)
  return (data ?? []).map(fromRow)
}

export async function getBook(id: string): Promise<Book | null> {
  const { data, error, status } = await getSupabase().from('books').select('*').eq('id', id).maybeSingle()
  if (error) throw withStatus(error, status)
  return data ? fromRow(data) : null
}

export async function createBook(draft: BookDraft): Promise<Book> {
  const { data, error, status } = await getSupabase().from('books').insert(toRow(draft)).select().single()
  if (error) throw withStatus(error, status)
  return fromRow(data)
}

export async function updateBook(id: string, draft: BookDraft): Promise<Book> {
  const { data, error, status } = await getSupabase()
    .from('books')
    .update({ ...toRow(draft), updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw withStatus(error, status)
  return fromRow(data)
}

export async function deleteBook(id: string): Promise<void> {
  const supabase = getSupabase()
  const book = await getBook(id)
  const { error, status } = await supabase.from('books').delete().eq('id', id)
  if (error) throw withStatus(error, status)
  // La foto si toglie dopo: se questo passo fallisce resta un file orfano, non un libro rotto.
  if (book?.coverPath) await supabase.storage.from(COVERS_BUCKET).remove([book.coverPath])
}
