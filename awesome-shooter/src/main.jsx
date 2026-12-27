import { createRoot } from 'react-dom/client'
import { Game } from './game.js'
import { loadSave } from './save.js'
import { sparring } from './spar.js'
import App from './ui/App.jsx'
import { menuKeys } from './ui/focus.js'
import './ui/style.css'

const save = loadSave(), game = (window.game = new Game(document.getElementById('view'), save)), q = new URLSearchParams(location.search)
createRoot(document.getElementById('root')).render(<App game={game} />)
// ?level=yard opens a level straight away. Handy for trying one thing, and used by the test scripts.
game.onLevel = (d) => { const p = game.w.player, yard = d.id === 'yard' && !q.has('still'); game.spar = yard ? sparring(['penitent', 'penitent', 'cantor', 'ratchet', 'martyr', 'censer', 'deacon', 'bellringer']) : null; if (yard) { p.owned = [1, 2]; p.cur = 2; p.ammo[2] = 24 } }
if (q.has('level') && game.state.mode !== 'fail') game.start(q.get('level'))
else if (game.state.mode !== 'fail') game.menu()
menuKeys(game)
if (import.meta.hot) import.meta.hot.accept(() => location.reload())
