import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BarcodeScanner from './BarcodeScanner'

const detect = vi.fn()
vi.mock('barcode-detector/ponyfill', () => ({
  BarcodeDetector: class {
    formats: string[]
    constructor(options: { formats: string[] }) {
      this.formats = options.formats
      detectorOptions.push(options)
    }
    detect = detect
  },
  prepareZXingModule: vi.fn(),
}))
const detectorOptions: { formats: string[] }[] = []

const stop = vi.fn()
const getUserMedia = vi.fn()

beforeEach(() => {
  detect.mockReset()
  stop.mockReset()
  getUserMedia.mockReset()
  detectorOptions.length = 0
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] })
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  // jsdom non riproduce video: si finge che il fotogramma sia pronto.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
})

test('chiede la fotocamera posteriore e cerca solo codici EAN-13', async () => {
  detect.mockResolvedValue([])
  render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  await waitFor(() => expect(detect).toHaveBeenCalled())
  expect(getUserMedia).toHaveBeenCalledWith({
    video: { facingMode: { ideal: 'environment' } },
    audio: false,
  })
  expect(detectorOptions[0]).toEqual({ formats: ['ean_13'] })
})

test('al primo codice chiama onDetected una sola volta e spegne la fotocamera', async () => {
  detect.mockResolvedValue([{ rawValue: '9788845207051' }])
  const onDetected = vi.fn()
  render(<BarcodeScanner onDetected={onDetected} onClose={vi.fn()} />)
  await waitFor(() => expect(onDetected).toHaveBeenCalledWith('9788845207051'))
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(onDetected).toHaveBeenCalledTimes(1)
  expect(stop).toHaveBeenCalled()
})

test('continua a cercare finché non trova un codice', async () => {
  detect.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValue([{ rawValue: '9788845207051' }])
  const onDetected = vi.fn()
  render(<BarcodeScanner onDetected={onDetected} onClose={vi.fn()} />)
  await waitFor(() => expect(onDetected).toHaveBeenCalledTimes(1), { timeout: 2000 })
  expect(detect.mock.calls.length).toBeGreaterThanOrEqual(3)
})

test('permesso negato mostra il messaggio', async () => {
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
  render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    "Non posso usare la fotocamera. Controlla i permessi del browser oppure digita l'ISBN.",
  )
})

test('browser senza fotocamera mostra lo stesso messaggio', async () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Non posso usare la fotocamera.')
})

test('allo smontaggio ferma le tracce', async () => {
  detect.mockResolvedValue([])
  const { unmount } = render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  await waitFor(() => expect(detect).toHaveBeenCalled())
  unmount()
  expect(stop).toHaveBeenCalled()
})

test('se si chiude prima che la fotocamera risponda, la spegne appena arriva', async () => {
  let grant: (stream: unknown) => void = () => {}
  getUserMedia.mockReturnValue(new Promise((resolve) => (grant = resolve)))
  const { unmount } = render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  unmount()
  grant({ getTracks: () => [{ stop }] })
  await waitFor(() => expect(stop).toHaveBeenCalled())
})

test('il bottone Chiudi chiama onClose', async () => {
  detect.mockResolvedValue([])
  const onClose = vi.fn()
  render(<BarcodeScanner onDetected={vi.fn()} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Chiudi' }))
  expect(onClose).toHaveBeenCalled()
})

test('se il lettore non riesce a leggere nessun fotogramma lo dice invece di restare muto', async () => {
  detect.mockRejectedValue(new Error('wasm non caricato'))
  render(<BarcodeScanner onDetected={vi.fn()} onClose={vi.fn()} />)
  expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
    'Non posso usare la fotocamera.',
  )
  expect(stop).toHaveBeenCalled()
})
