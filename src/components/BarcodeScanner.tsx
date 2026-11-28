import { useEffect, useRef, useState } from 'react'
// Il file WASM del lettore viene servito dal sito stesso, non da un CDN di terzi.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

type Props = {
  onDetected: (code: string) => void
  onClose: () => void
}

const SCAN_INTERVAL_MS = 200
const MAX_FAILED_FRAMES = 10

/** Apre la fotocamera posteriore e legge il codice a barre EAN-13 sul retro di un libro. */
export default function BarcodeScanner({ onDetected, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onDetectedRef = useRef(onDetected)
  onDetectedRef.current = onDetected
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    let timer: number | undefined

    const stopCamera = () => {
      stream?.getTracks().forEach((track) => track.stop())
      stream = null
    }

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('fotocamera non disponibile')
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (cancelled) {
          // Chiuso mentre il browser chiedeva il permesso: la fotocamera si spegne subito.
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        const video = videoRef.current
        if (!video) return
        video.srcObject = media
        await video.play()

        // Su iPhone il lettore del browser non esiste: si usa sempre quello della libreria.
        const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
        prepareZXingModule({
          overrides: {
            locateFile: (path: string, prefix: string) =>
              path.endsWith('.wasm') ? wasmUrl : prefix + path,
          },
        })
        const detector = new BarcodeDetector({ formats: ['ean_13'] })

        let failedFrames = 0
        const tick = async () => {
          if (cancelled) return
          try {
            if (video.readyState >= 2) {
              const codes = await detector.detect(video)
              if (cancelled) return
              failedFrames = 0
              const code = codes[0]?.rawValue
              if (code) {
                cancelled = true
                stopCamera()
                onDetectedRef.current(code)
                return
              }
            }
          } catch {
            // Un fotogramma illeggibile capita; tanti di fila significano che il lettore non funziona.
            failedFrames += 1
            if (failedFrames >= MAX_FAILED_FRAMES) {
              stopCamera()
              setFailed(true)
              return
            }
          }
          timer = window.setTimeout(tick, SCAN_INTERVAL_MS)
        }
        void tick()
      } catch {
        if (!cancelled) {
          stopCamera()
          setFailed(true)
        }
      }
    }

    void start()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      stopCamera()
    }
  }, [])

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="Inquadra il codice a barre">
      {failed ? (
        <p role="alert" className="message message-error">
          Non posso usare la fotocamera. Controlla i permessi del browser oppure digita l'ISBN.
        </p>
      ) : (
        <>
          <video ref={videoRef} className="scanner-video" muted playsInline />
          <p className="scanner-hint">Inquadra il codice a barre sul retro del libro.</p>
        </>
      )}
      <button type="button" className="button" onClick={onClose}>
        Chiudi
      </button>
    </div>
  )
}
