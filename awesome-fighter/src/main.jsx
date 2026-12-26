import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

if (import.meta.env.DEV && location.search.includes('lab')) import('./lab.js').then((m) => { window.lab = m })
else createRoot(document.getElementById('root')).render(<App />)
