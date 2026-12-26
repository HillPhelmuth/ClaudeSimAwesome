// Arrow keys, WASD and gamepads move through any menu; A or Enter presses, B or Escape goes back.
import { useEffect } from 'react'
const list = () => [...(document.querySelector('.modal') ?? document).querySelectorAll('.nav button:not(:disabled), .nav input, .nav select')].filter((e) => e.offsetParent)
// nearest control in the direction pressed, judged by where things are on screen
export function steer(dx, dy) {
  const L = list(); if (!L.length) return; const a = document.activeElement; if (!L.includes(a)) { (L.find((e) => e.dataset.first != null) ?? L[0]).focus(); return } const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, score = 1e9
  for (const e of L) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.left + q.width / 2 - x, ey = q.top + q.height / 2 - y, go = dx ? ex * dx : ey * dy, off = dx ? Math.max(0, Math.abs(ey) - (q.height + r.height) / 2) : Math.max(0, Math.abs(ex) - (q.width + r.width) / 2); if (go < 4) continue; const s = go + off * 3 + (dx ? Math.abs(ey) : Math.abs(ex)) * 0.15; if (s < score) { score = s; best = e } }
  if (!best && dy) best = dy > 0 ? L[0] : L.at(-1); if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
}
export function useNav(game) {
  useEffect(() => {
    const menu = () => { const u = game.ui.get(); return !game.onPad && !game.input.capture && u.screen !== 'title' && u.screen !== 'card' && (u.screen !== 'fight' || u.paused || u.modal) }, back = () => window.dispatchEvent(new CustomEvent('back'))
    const DIR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }
    const key = (e) => { if (e.repeat && (e.code === 'Enter' || e.code === 'Space') && e.target?.tagName === 'BUTTON') { e.preventDefault(); return } if (e.code === 'Escape') { const u = game.ui.get(); if (u.screen === 'fight' && !u.modal && !u.paused) { game.pause(); return } back(); return } if (!menu()) return; const t = e.target, text = t?.type === 'text', d = DIR[e.code]; if (!d || (text && !e.code.startsWith('Arrow')) || (text && d[0])) return; if ((t?.type === 'range' || t?.tagName === 'SELECT') && d[0]) { if (e.code.startsWith('Key')) { if (t.type === 'range') nudge(t, d[0]) } return } e.preventDefault(); steer(...d) }
    const nudge = (a, d) => { const v = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, n = Math.min(+a.max, Math.max(+a.min, +a.value + d * (+a.step || 1) * 2)); v.call(a, n); a.dispatchEvent(new Event('input', { bubbles: true })) }
    let raf, was = {}, hold = 0, seen = ''; const pad = () => {
      raf = requestAnimationFrame(pad); const p = game.input.padList()[0]; if (!p) return; const b = (i) => p.buttons[i]?.pressed, now = { u: b(12) || p.axes[1] < -0.6, d: b(13) || p.axes[1] > 0.6, l: b(14) || p.axes[0] < -0.6, r: b(15) || p.axes[0] > 0.6, a: b(0), b: b(1) }; const any = now.u || now.d || now.l || now.r, hit = (k) => now[k] && (!was[k] || (hold > 20 && 'udlr'.includes(k))); hold = any ? (hold > 20 ? 14 : hold + 1) : 0
      const at = game.ui.get().screen; if (at !== seen) { seen = at; was = now; return } // the press that opened a screen must not also press something on it
      if (at === 'card' && hit('a')) game.skip?.()
      if (menu()) { const a = document.activeElement; if (hit('u')) steer(0, -1); else if (hit('d')) steer(0, 1); else if (hit('l') || hit('r')) { const d = now.r ? 1 : -1; if (a?.type === 'range') nudge(a, d); else if (a?.tagName === 'SELECT') { a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + d)); a.dispatchEvent(new Event('change', { bubbles: true })) } else steer(d, 0) } if (hit('a')) { if (a && list().includes(a)) a.click(); else steer(0, 1) } if (hit('b')) back() } was = now
    }
    window.addEventListener('keydown', key); raf = requestAnimationFrame(pad); return () => { window.removeEventListener('keydown', key); cancelAnimationFrame(raf) }
  }, [game])
}
export function useBack(f) { useEffect(() => { window.addEventListener('back', f); return () => window.removeEventListener('back', f) }) }
