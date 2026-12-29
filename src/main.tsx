import { createRoot, hydrateRoot } from 'react-dom/client'
import '@fontsource-variable/phudu/wght.css'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/600.css'
import './styles.css'
import App from './App'

// The build writes the finished page into index.html, so there is something to read before any script arrives.
const root = document.getElementById('root')!
if (root.firstElementChild) hydrateRoot(root, <App />); else createRoot(root).render(<App />)
