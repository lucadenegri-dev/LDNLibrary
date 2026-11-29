export type ReadPrecision = 'day' | 'month' | 'year'

/** Un'edizione come la restituisce il catalogo, già ripulita. */
export type Edition = {
  googleVolumeId: string
  title: string
  subtitle: string | null
  /** Nomi uniti da ", "; stringa vuota se mancano. */
  authors: string
  publisher: string | null
  /** Come arriva dal catalogo: '1989', '2018-02' oppure '2018-02-13'. */
  publishedDate: string | null
  /** Sempre in forma ISBN-13, oppure null. */
  isbn: string | null
  pageCount: number | null
  language: string | null
  /** Testo senza HTML; stringa vuota se manca. */
  description: string
  /** Categorie del catalogo unite da ", ". */
  categories: string | null
  /** Già pronte da leggere: 'altezza 18 cm' oppure '21 × 13,5 × 3,2 cm' (altezza × larghezza × spessore). */
  dimensions: string | null
  coverUrl: string | null
  /** Solo quando i dati vengono dalla pagina dell'editore. */
  series?: string | null
  translator?: string | null
  /** Prezzo di copertina in euro. */
  price?: number | null
  /** L'indirizzo della pagina da cui arrivano i dati: diventa il "dove comprarlo". */
  pageUrl?: string | null
}

/** In quale delle due liste sta il libro. */
export type BookStatus = 'read' | 'wishlist'

/** I dati di un libro che l'utente può scrivere. */
export type BookDraft = {
  status: BookStatus
  title: string
  subtitle: string | null
  authors: string
  publisher: string | null
  publishedDate: string | null
  isbn: string | null
  pageCount: number | null
  language: string | null
  googleVolumeId: string | null
  categories: string | null
  dimensions: string | null
  /** Collana, con l'eventuale numero: 'Piccola Biblioteca Adelphi, 32'. */
  series: string | null
  /** Chi ha tradotto il libro. */
  translator: string | null
  description: string
  note: string
  /** 'AAAA-MM-GG'; con precisione mese o anno le parti mancanti valgono 01. Null per i libri in wishlist. */
  readDate: string | null
  readPrecision: ReadPrecision
  /** Link alla copertina di Google Books. */
  coverUrl: string | null
  /** Percorso della foto caricata dall'utente; se presente ha la precedenza su coverUrl. */
  coverPath: string | null
  /** In euro. Si usa per i libri in wishlist. */
  price: number | null
  /** Testo libero: una libreria oppure un indirizzo web. Si usa per i libri in wishlist. */
  whereToBuy: string | null
}

export type Book = BookDraft & { id: string; createdAt: string; updatedAt: string }
