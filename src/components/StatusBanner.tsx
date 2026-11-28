import { problemMessage, type ProblemKind } from '../lib/errors'

/** Avviso in cima alla schermata quando manca la rete o il database non risponde. */
export default function StatusBanner({ kind }: { kind: ProblemKind | null }) {
  if (!kind) return null
  return (
    <p role="status" className="banner">
      {problemMessage(kind)}
    </p>
  )
}
