import { draftFromEdition, emptyDraft, fromRow, toRow } from './booksRepo'
import type { BookDraft, Edition } from './types'

const draft: BookDraft = {
  status: 'read',
  price: null,
  whereToBuy: null,
  series: 'Piccola Biblioteca, 12',
  translator: 'Traduttore Esempio',
  title: 'Il nome della rosa',
  subtitle: 'Romanzo',
  categories: 'Fiction / Classics',
  dimensions: '21 × 13,5 × 3,2 cm',
  authors: 'Umberto Eco',
  publisher: 'Bompiani',
  publishedDate: '1989',
  isbn: '9788845207051',
  pageCount: 503,
  language: 'it',
  googleVolumeId: 'abc123',
  description: 'Un’abbazia, sette morti.',
  note: 'Letto in montagna.',
  readDate: '2026-11-28',
  readPrecision: 'day',
  coverUrl: 'https://books.google.com/books/content?id=abc123',
  coverPath: 'u1/b1.jpg',
}

const edition: Edition = {
  googleVolumeId: 'abc123',
  title: 'Il nome della rosa',
  subtitle: 'Romanzo',
  categories: 'Fiction / Classics',
  dimensions: '21 × 13,5 × 3,2 cm',
  authors: 'Umberto Eco',
  publisher: 'Bompiani',
  publishedDate: '1989',
  isbn: '9788845207051',
  pageCount: 503,
  language: 'it',
  description: 'Un’abbazia, sette morti.',
  coverUrl: 'https://books.google.com/books/content?id=abc123',
}

test('toRow usa i nomi delle colonne', () => {
  expect(toRow(draft)).toEqual({
    status: 'read',
    price: null,
    where_to_buy: null,
    series: 'Piccola Biblioteca, 12',
    translator: 'Traduttore Esempio',
    title: draft.title,
    subtitle: draft.subtitle,
    categories: draft.categories,
    dimensions: draft.dimensions,
    authors: draft.authors,
    publisher: draft.publisher,
    published_date: draft.publishedDate,
    isbn: draft.isbn,
    page_count: draft.pageCount,
    language: draft.language,
    google_volume_id: draft.googleVolumeId,
    description: draft.description,
    note: draft.note,
    read_date: draft.readDate,
    read_precision: draft.readPrecision,
    cover_url: draft.coverUrl,
    cover_path: draft.coverPath,
  })
})

test('toRow non contiene id né user_id', () => {
  const row = toRow({ ...draft, id: 'b1', userId: 'u1' } as BookDraft)
  expect(row).not.toHaveProperty('id')
  expect(row).not.toHaveProperty('user_id')
  expect(row).not.toHaveProperty('userId')
})

test('fromRow ricostruisce il libro salvato', () => {
  const row = {
    ...toRow(draft),
    id: 'b1',
    user_id: 'u1',
    created_at: '2026-11-28T10:00:00+00:00',
    updated_at: '2026-11-28T11:00:00+00:00',
  }
  expect(fromRow(row)).toEqual({
    ...draft,
    id: 'b1',
    createdAt: '2026-11-28T10:00:00+00:00',
    updatedAt: '2026-11-28T11:00:00+00:00',
  })
})

test('fromRow con colonne facoltative a null', () => {
  const book = fromRow({
    id: 'b2',
    title: 'Solo titolo',
    authors: '',
    publisher: null,
    published_date: null,
    isbn: null,
    page_count: null,
    language: null,
    google_volume_id: null,
    description: '',
    note: '',
    read_date: '2008-01-01',
    read_precision: 'year',
    cover_url: null,
    cover_path: null,
    created_at: 'c',
    updated_at: 'u',
  })
  expect(book).toMatchObject({
    title: 'Solo titolo',
    publisher: null,
    pageCount: null,
    readPrecision: 'year',
    coverUrl: null,
    coverPath: null,
  })
})

test('draftFromEdition porta i dati dell’edizione e la data di oggi', () => {
  expect(draftFromEdition(edition, '2026-11-28')).toEqual({
    status: 'read',
    price: null,
    whereToBuy: null,
    series: null,
    translator: null,
    title: edition.title,
    subtitle: edition.subtitle,
    categories: edition.categories,
    dimensions: edition.dimensions,
    authors: edition.authors,
    publisher: edition.publisher,
    publishedDate: edition.publishedDate,
    isbn: edition.isbn,
    pageCount: edition.pageCount,
    language: edition.language,
    googleVolumeId: edition.googleVolumeId,
    description: edition.description,
    note: '',
    readDate: '2026-11-28',
    readPrecision: 'day',
    coverUrl: edition.coverUrl,
    coverPath: null,
  })
})

test('emptyDraft è una scheda vuota con la data di oggi', () => {
  expect(emptyDraft('2026-11-28')).toEqual({
    status: 'read',
    price: null,
    whereToBuy: null,
    series: null,
    translator: null,
    title: '',
    subtitle: null,
    categories: null,
    dimensions: null,
    authors: '',
    publisher: null,
    publishedDate: null,
    isbn: null,
    pageCount: null,
    language: null,
    googleVolumeId: null,
    description: '',
    note: '',
    readDate: '2026-11-28',
    readPrecision: 'day',
    coverUrl: null,
    coverPath: null,
  })
})

test('un libro salvato prima che esistessero i dati aggiuntivi si legge senza errori', () => {
  const book = fromRow({ id: 'b3', title: 'Vecchio', read_date: '2020-01-01', read_precision: 'year' })
  expect(book).toMatchObject({ subtitle: null, categories: null, dimensions: null })
})

describe('wishlist', () => {
  test('nessuna data di lettura, né nella scheda vuota né nella riga salvata', () => {
    expect(emptyDraft('2026-11-29', 'wishlist')).toMatchObject({ status: 'wishlist', readDate: null })
    expect(draftFromEdition(edition, '2026-11-29', 'wishlist')).toMatchObject({
      status: 'wishlist',
      readDate: null,
      title: edition.title,
    })
    expect(toRow({ ...draft, status: 'wishlist', readDate: '2026-11-29' })).toMatchObject({
      status: 'wishlist',
      read_date: null,
    })
  })

  test('prezzo e dove comprarlo vanno e tornano dal database', () => {
    const wished: BookDraft = { ...draft, status: 'wishlist', readDate: null, price: 12.5, whereToBuy: 'Libreria sotto casa' }
    const row = toRow(wished)
    expect(row).toMatchObject({ price: 12.5, where_to_buy: 'Libreria sotto casa' })
    expect(fromRow({ ...row, id: 'b9', created_at: 'c', updated_at: 'u' })).toMatchObject({
      status: 'wishlist',
      readDate: null,
      price: 12.5,
      whereToBuy: 'Libreria sotto casa',
    })
  })

  test('il prezzo arriva dal database anche come testo', () => {
    expect(fromRow({ id: 'b', title: 'T', price: '12.50' }).price).toBe(12.5)
    expect(fromRow({ id: 'b', title: 'T', price: null }).price).toBeNull()
  })

  test('una riga senza status vale come libro letto', () => {
    expect(fromRow({ id: 'b', title: 'T', read_date: '2020-01-01' }).status).toBe('read')
    expect(fromRow({ id: 'b', title: 'T', status: 'boh', read_date: '2020-01-01' }).status).toBe('read')
  })
})

test('un’edizione letta dalla pagina dell’editore porta collana, traduzione e prezzo', () => {
  const fromPage: Edition = { ...edition, series: 'Piccola Biblioteca, 12', translator: 'Traduttore Esempio', price: 13 }
  expect(draftFromEdition(fromPage, '2026-11-29', 'wishlist')).toMatchObject({
    series: 'Piccola Biblioteca, 12',
    translator: 'Traduttore Esempio',
    price: 13,
    status: 'wishlist',
  })
  expect(fromRow({ id: 'b', title: 'T', series: 'S', translator: 'X' })).toMatchObject({ series: 'S', translator: 'X' })
})

test('la pagina da cui arrivano i dati diventa il "dove comprarlo"', () => {
  const fromPage: Edition = { ...edition, pageUrl: 'https://www.adelphi.it/libro/9788845901843' }
  expect(draftFromEdition(fromPage, '2026-11-29', 'wishlist').whereToBuy).toBe(
    'https://www.adelphi.it/libro/9788845901843',
  )
  expect(draftFromEdition(edition, '2026-11-29', 'wishlist').whereToBuy).toBeNull()
})
