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
