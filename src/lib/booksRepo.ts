import { withStatus } from './dbError'
import { COVERS_BUCKET, getSupabase } from './supabase'
import type { Book, BookDraft, Edition, ReadPrecision } from './types'

type Row = Record<string, unknown>

export function emptyDraft(today: string): BookDraft {
  return {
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
    description: '',
    note: '',
    readDate: today,
    readPrecision: 'day',
    coverUrl: null,
    coverPath: null,
  }
}

export function draftFromEdition(edition: Edition, today: string): BookDraft {
  return {
    ...emptyDraft(today),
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
    description: edition.description,
    coverUrl: edition.coverUrl,
  }
}

/** Solo le colonne che l'utente scrive: id, user_id e date tecniche le gestisce il database. */
export function toRow(draft: BookDraft): Row {
  return {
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
    description: draft.description,
    note: draft.note,
    read_date: draft.readDate,
    read_precision: draft.readPrecision,
    cover_url: draft.coverUrl,
    cover_path: draft.coverPath,
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const optionalText = (value: unknown): string | null => (typeof value === 'string' ? value : null)

export function fromRow(row: Row): Book {
  return {
    id: text(row.id),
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
    description: text(row.description),
    note: text(row.note),
    readDate: text(row.read_date),
    readPrecision: (text(row.read_precision) || 'day') as ReadPrecision,
    coverUrl: optionalText(row.cover_url),
    coverPath: optionalText(row.cover_path),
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
    .order('read_date', { ascending: false })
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
