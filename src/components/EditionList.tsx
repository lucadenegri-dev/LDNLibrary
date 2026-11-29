import type { Edition } from '../lib/types'
import Cover from './Cover'

type Props = { editions: Edition[]; onPick: (edition: Edition) => void }

const yearOf = (edition: Edition) => edition.publishedDate?.slice(0, 4) ?? null

/** Le edizioni trovate: copertina, editore e anno aiutano a riconoscere quella che si ha in mano. */
export default function EditionList({ editions, onPick }: Props) {
  return (
    <ul className="editions">
      {editions.map((edition, index) => {
        const details = [edition.publisher, yearOf(edition)].filter(Boolean).join(', ')
        return (
          <li key={`${edition.googleVolumeId}-${index}`}>
            <button
              type="button"
              className="edition"
              aria-label={[edition.title, details].filter(Boolean).join(', ')}
              onClick={() => onPick(edition)}
            >
              <Cover src={edition.coverUrl} title={edition.title} authors="" width={200} bare />
              <span className="edition-text">
                <strong>{edition.title}</strong>
                {edition.authors && <span>{edition.authors}</span>}
                <span className="muted">{details || 'Editore e anno non indicati'}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
