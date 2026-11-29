import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource-variable/instrument-sans/index.css'
import './styles.css'

// Quando viene pubblicata una versione nuova l'app la installa e si ricarica da sola:
// senza questo, il telefono continuerebbe a usare la versione vecchia fino al riavvio successivo.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
