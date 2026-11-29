import { fireEvent, render, screen } from '@testing-library/react'
import Cover from './Cover'

test('con un’immagine la mostra', () => {
  render(<Cover src="https://example.com/c.jpg" title="Il nome della rosa" authors="Umberto Eco" />)
  expect(screen.getByRole('img', { name: 'Copertina di Il nome della rosa' })).toHaveAttribute(
    'src',
    'https://example.com/c.jpg',
  )
})

test('senza immagine mostra titolo e autore', () => {
  render(<Cover src={null} title="Il nome della rosa" authors="Umberto Eco" />)
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.getByText('Il nome della rosa')).toBeInTheDocument()
  expect(screen.getByText('Umberto Eco')).toBeInTheDocument()
})

test('se l’immagine non si carica passa al riquadro con titolo e autore', () => {
  render(<Cover src="https://example.com/rotta.jpg" title="Il nome della rosa" authors="Umberto Eco" />)
  fireEvent.error(screen.getByRole('img'))
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.getByText('Il nome della rosa')).toBeInTheDocument()
})

test('se arriva un nuovo indirizzo riprova a mostrare l’immagine', () => {
  const { rerender } = render(<Cover src="https://example.com/rotta.jpg" title="T" authors="A" />)
  fireEvent.error(screen.getByRole('img'))
  rerender(<Cover src="https://example.com/buona.jpg" title="T" authors="A" />)
  expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/buona.jpg')
})

test('il riquadro senza copertina ha una tinta stabile, scelta dal titolo', () => {
  const first = render(<Cover src={null} title="Lessico famigliare" authors="" />)
  const tint = first.container.querySelector('.cover-missing')?.getAttribute('data-tint')
  expect(tint).toMatch(/^[0-4]$/)
  first.unmount()
  const again = render(<Cover src={null} title="Lessico famigliare" authors="" />)
  expect(again.container.querySelector('.cover-missing')).toHaveAttribute('data-tint', tint!)
})

describe('copertine di Google Books', () => {
  const google = 'https://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=1&source=gbs_api'

  test('chiede una versione più grande della miniatura', () => {
    render(<Cover src={google} title="T" authors="A" />)
    expect(screen.getByRole('img')).toHaveAttribute('src', `${google}&fife=w400`)
  })

  test('nella scheda chiede la larghezza indicata', () => {
    render(<Cover src={google} title="T" authors="A" width={800} />)
    expect(screen.getByRole('img')).toHaveAttribute('src', `${google}&fife=w800`)
  })

  test('se la versione grande non si carica torna alla miniatura, e solo dopo al riquadro', () => {
    render(<Cover src={google} title="Titolo" authors="A" />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByRole('img')).toHaveAttribute('src', google)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Titolo')).toBeInTheDocument()
  })
})

test('miniatura senza copertina: solo il riquadro colorato, senza ripetere titolo e autore', () => {
  const { container } = render(<Cover src={null} title="Il nome della rosa" authors="Umberto Eco" bare />)
  expect(container.querySelector('.cover-missing')).toBeInTheDocument()
  expect(screen.queryByText('Il nome della rosa')).not.toBeInTheDocument()
  expect(screen.queryByText('Umberto Eco')).not.toBeInTheDocument()
})
