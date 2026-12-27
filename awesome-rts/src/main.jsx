import { createRoot } from 'react-dom/client'
import { Game } from './game.js'
import { App } from './ui/App.jsx'
import { makeThumbs } from './ui/thumbs.js'
import './ui/style.css'

const root = document.getElementById('root'); root.innerHTML = '<canvas id="view" tabindex="0"></canvas><canvas id="map"></canvas><div id="ui"></div>'
const ui = createRoot(document.getElementById('ui'))
try {
  const g = (window.game = new Game(document.getElementById('view'), document.getElementById('map'))); ui.render(<App g={g} />)
  await makeThumbs((k) => g.store.set({ busy: `Building the models ${Math.round(k * 100)}%` })); g.store.set({ ready: true, busy: '' }); g.ready = true; g.demo(); g.online()
} catch (e) { console.error(e); ui.render(<div className="load"><h1>Coldfront</h1><p>This browser could not start 3D graphics (WebGL 2). {String(e.message ?? e)}</p></div>) }
