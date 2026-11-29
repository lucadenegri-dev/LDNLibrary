import { parseIsbn } from './isbn'
import { parsePrice } from './price'
import { getSupabase } from './supabase'
import type { Edition } from './types'

// Legge i dati di un libro dalla pagina di un editore o di una libreria online.
// La pagina arriva tramite la funzione `book-page` su Supabase (un sito nel browser non può
// leggere le pagine di un altro sito); qui se ne ricavano i dati. Il documento viene solo
// analizzato, mai inserito nella pagina dell'app.

export type BookPageErrorKind = 'unavailable' | 'unreadable' | 'not-a-book'

export class BookPageError extends Error {
  kind: BookPageErrorKind

  constructor(kind: BookPageErrorKind) {
    super(`Pagina del libro: ${kind}`)
    this.name = 'BookPageError'
    this.kind = kind
  }
}

/** La pagina del libro sul sito dell'editore, quando l'ISBN basta a trovarla. Per ora solo Adelphi. */
export function publisherPageUrl(isbn13: string): string | null {
  return isbn13.startsWith('97888459') ? `https://www.adelphi.it/libro/${isbn13}` : null
}

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null
const clean = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.replace(/\s+/g, ' ').trim() : null

/** Un nome scritto come testo, come { name } o come elenco di uno dei due. */
function names(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(names)
  if (isObject(value)) return names(value.name)
  const text = clean(value)
  return text ? [text] : []
}

const isBook = (node: Json) => {
  const type = node['@type']
  return (Array.isArray(type) ? type : [type]).includes('Book') || 'isbn' in node
}

/** Cerca, anche in profondità, la descrizione schema.org del libro tra i dati strutturati della pagina. */
function findBook(doc: Document): Json | null {
  const search = (node: unknown, depth: number): Json | null => {
    if (depth > 6) return null
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = search(item, depth + 1)
        if (found) return found
      }
      return null
    }
    if (!isObject(node)) return null
    if (isBook(node)) return node
    for (const value of Object.values(node)) {
      const found = search(value, depth + 1)
      if (found) return found
    }
    return null
  }

  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const found = search(JSON.parse(script.textContent ?? ''), 0)
      if (found) return found
    } catch {
      // Un blocco di dati rovinato non impedisce di leggere il resto della pagina.
    }
  }
  return null
}

function webUrl(value: unknown, pageUrl: string): string | null {
  const raw = Array.isArray(value) ? value[0] : isObject(value) ? value.url : value
  const text = clean(raw)
  if (!text) return null
  try {
    const url = new URL(text, pageUrl)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

function amount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null
  const text = clean(value)
  const match = text?.match(/\d+(?:[.,]\d+)?/)
  const parsed = match ? parsePrice(match[0]) : null
  return typeof parsed === 'number' ? parsed : null
}

export function parseBookPage(html: string, pageUrl: string): Edition | null {
  if (html.trim() === '') return null
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const book = findBook(doc) ?? {}
  const meta = (name: string) =>
    clean(doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content'))
  const textOf = (selector: string) => clean(doc.querySelector(selector)?.textContent)

  // Dettagli della scheda sul sito Adelphi; sugli altri siti questi selettori non trovano nulla.
  const impressum = doc.querySelector('.book-impressum-data')
  const impressumLines = (impressum?.innerHTML ?? '')
    .split(/<br\s*\/?>|<div/i)
    .map((fragment) => {
      const holder = doc.createElement('div')
      holder.innerHTML = fragment
      return { text: clean(holder.textContent), hasLink: holder.querySelector('a') !== null }
    })
    .filter((line): line is { text: string; hasLink: boolean } => line.text !== null)
  const translatorLine = impressumLines.find((line) => /^traduzione di /i.test(line.text))
  // Capoversi della sinossi; dentro un capoverso anche gli a capo (<br>) contano.
  const synopsis = [...doc.querySelectorAll('.book-gui-abstract .box-body p')]
    .filter((p) => p.querySelector('p') === null)
    .flatMap((p) => p.innerHTML.split(/<br\s*\/?>/i))
    .map((fragment) => {
      const holder = doc.createElement('div')
      holder.innerHTML = fragment
      return clean(holder.textContent)
    })
    .filter((text): text is string => text !== null)

  const title = textOf('.he-book-title h1') ?? clean(book.name) ?? meta('og:title')
  if (!title) return null

  const offers = Array.isArray(book.offers) ? book.offers[0] : book.offers
  const pages = Number(book.numberOfPages)
  const isbnText = clean(book.isbn) ?? clean(book.gtin13) ?? pageUrl.match(/97[89]\d{10}/)?.[0] ?? ''
  const isAdelphi = (() => {
    try {
      return new URL(pageUrl).hostname.endsWith('adelphi.it')
    } catch {
      return false
    }
  })()

  return {
    googleVolumeId: '',
    title,
    subtitle: textOf('.he-book-subtitle'),
    authors: (names(book.author).length > 0 ? names(book.author) : names(textOf('.he-book-author'))).join(', '),
    publisher: isAdelphi ? 'Adelphi' : (names(book.publisher)[0] ?? null),
    publishedDate: clean(book.datePublished),
    isbn: parseIsbn(isbnText)?.isbn13 ?? null,
    pageCount: Number.isFinite(pages) && pages > 0 ? pages : null,
    language: clean(book.inLanguage)?.slice(0, 2).toLowerCase() ?? null,
    description: synopsis.length > 0 ? synopsis.join('\n') : (clean(book.description) ?? meta('og:description') ?? ''),
    categories: null,
    dimensions: null,
    coverUrl: webUrl(book.image, pageUrl) ?? webUrl(meta('og:image'), pageUrl),
    series: impressumLines.find((line) => line.hasLink)?.text ?? null,
    translator: translatorLine
      ? translatorLine.text.replace(/^traduzione di /i, '')
      : (names(book.translator)[0] ?? null),
    // Il prezzo di copertina (barrato quando il sito applica uno sconto), altrimenti quello dell'offerta.
    price: amount(textOf('.price-strike')) ?? amount(isObject(offers) ? offers.price : null),
    pageUrl: webUrl(pageUrl, pageUrl),
  }
}

/** Chiede la pagina alla funzione su Supabase e ne ricava i dati del libro. */
export async function readBookPage(url: string): Promise<Edition> {
  let data: unknown
  let error: unknown
  try {
    ;({ data, error } = await getSupabase().functions.invoke('book-page', { body: { url } }))
  } catch {
    throw new BookPageError('unavailable')
  }
  if (error) {
    const info = isObject(error) ? error : {}
    const status = isObject(info.context) ? info.context.status : undefined
    // 404: la funzione non è installata. 401/403: non accetta la sessione. Senza stato: rete o servizio.
    const missing = info.name !== 'FunctionsHttpError' || status === 404 || status === 401 || status === 403
    throw new BookPageError(missing ? 'unavailable' : 'unreadable')
  }
  const page = isObject(data) ? data : {}
  const html = typeof page.html === 'string' ? page.html : ''
  const finalUrl = typeof page.url === 'string' ? page.url : url
  const edition = parseBookPage(html, finalUrl)
  if (!edition) throw new BookPageError('not-a-book')
  return edition
}
