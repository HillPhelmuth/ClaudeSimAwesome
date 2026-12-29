import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App.jsx'
import { Game } from './game.js'
import { loadSave } from './save.js'
import './ui/style.css'

const canvas = document.getElementById('view'), game = (window.game = new Game(canvas, loadSave()))
createRoot(document.getElementById('root')).render(<StrictMode><App game={game} /></StrictMode>)
