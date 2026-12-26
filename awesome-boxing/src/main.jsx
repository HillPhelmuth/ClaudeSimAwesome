import './index.css'

const root = document.getElementById('root')
const q = new URLSearchParams(location.search)
if (q.has('bake')) import('./bake.js').then((m) => m.startBake(root))
else if (q.has('lab')) import('./lab.js').then((m) => m.startLab(root))
else import('./ui/App.jsx').then((m) => m.mount(root))
