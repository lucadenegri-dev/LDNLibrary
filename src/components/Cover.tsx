import { useEffect, useState } from 'react'
import { coverAtWidth } from '../lib/googleBooks'

type Props = {
  src: string | null
  title: string
  authors: string
  /** 'eager' per la copertina grande della scheda, 'lazy' nella griglia. */
  loading?: 'eager' | 'lazy'
  /** Larghezza in pixel da chiedere a Google Books: 400 basta per la griglia, la scheda ne vuole di più. */
  width?: number
  /** Per le miniature: se manca la copertina resta solo il riquadro colorato, senza titolo e autore. */
  bare?: boolean
}

const TINTS = 5

/** Una tinta tra le cinque disponibili, sempre la stessa per lo stesso titolo. */
function tintFor(title: string): number {
  let hash = 0
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973
  return hash % TINTS
}

/** La copertina di un libro; se manca o non si carica, un riquadro colorato con titolo e autore. */
export default function Cover({ src, title, authors, loading = 'lazy', width = 400, bare = false }: Props) {
  // Si prova prima la versione più grande; se non si carica, la miniatura salvata; poi il riquadro.
  const [stage, setStage] = useState<'sized' | 'original' | 'failed'>('sized')

  // Un nuovo indirizzo (per esempio un link firmato appena arrivato) merita un nuovo tentativo.
  useEffect(() => setStage('sized'), [src])

  if (!src || stage === 'failed') {
    return (
      <div className="cover cover-missing" data-tint={tintFor(title)}>
        {!bare && <span className="cover-title">{title}</span>}
        {!bare && authors && <span className="cover-authors">{authors}</span>}
      </div>
    )
  }

  const sized = coverAtWidth(src, width)

  return (
    <div className="cover">
      <img
        src={stage === 'sized' ? sized : src}
        alt={`Copertina di ${title}`}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setStage(stage === 'sized' && sized !== src ? 'original' : 'failed')}
      />
    </div>
  )
}
