import { useEffect, useState } from 'react'

type Props = {
  src: string | null
  title: string
  authors: string
  /** 'eager' per la copertina grande della scheda, 'lazy' nella griglia. */
  loading?: 'eager' | 'lazy'
}

/** La copertina di un libro; se manca o non si carica, un riquadro con titolo e autore. */
export default function Cover({ src, title, authors, loading = 'lazy' }: Props) {
  const [failed, setFailed] = useState(false)

  // Un nuovo indirizzo (per esempio un link firmato appena arrivato) merita un nuovo tentativo.
  useEffect(() => setFailed(false), [src])

  if (!src || failed) {
    return (
      <div className="cover cover-missing">
        <span className="cover-title">{title}</span>
        {authors && <span className="cover-authors">{authors}</span>}
      </div>
    )
  }

  return (
    <div className="cover">
      <img
        src={src}
        alt={`Copertina di ${title}`}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </div>
  )
}
