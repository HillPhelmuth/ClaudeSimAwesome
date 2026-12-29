import * as audio from '../audio/audio.js'

// Menus without a mouse: arrow keys and the gamepad move the focus to the nearest control in that direction.
const items = () => { const s = [...document.querySelectorAll('[data-screen]')].at(-1); return s ? [...s.querySelectorAll('button, input')].filter((e) => !e.disabled && e.offsetParent !== null) : [] }
export function moveFocus(dir) {
  const l = items(), cur = document.activeElement
  if (!l.length) return false
  if (!l.includes(cur)) { (l.find((e) => e.dataset.first !== undefined) ?? l[0]).focus(); return true }
  if (cur.type === 'range' && (dir === 'lt' || dir === 'rt')) { slide(cur, dir === 'rt' ? 1 : -1); return true }
  const a = cur.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, bs = Infinity
  for (const e of l) {
    if (e === cur) continue
    const b = e.getBoundingClientRect(), dx = (b.left + b.right) / 2 - ax, dy = (b.top + b.bottom) / 2 - ay, [f, s] = dir === 'up' ? [-dy, dx] : dir === 'dn' ? [dy, dx] : dir === 'lt' ? [-dx, dy] : [dx, dy]
    if (f < 6) continue
    const q = f + Math.abs(s) * 2.2; if (q < bs) { bs = q; best = e }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
  return !!best
}
// React listens to the native setter, so the value has to be put in through it.
function slide(el, d) { const st = +el.step || 1, v = Math.max(+el.min, Math.min(+el.max, +el.value + d * st)); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })) }
export const press = () => { const e = document.activeElement; if (items().includes(e)) { if (e.type !== 'range') e.click() } else moveFocus('dn') }
export const back = () => { const b = [...document.querySelectorAll('[data-back]')].at(-1); if (b) b.click(); return !!b }

const NAV = { ArrowUp: 'up', ArrowDown: 'dn', ArrowLeft: 'lt', ArrowRight: 'rt' }
export function menuKeys(game) {
  const on = (e) => {
    if (game.state.mode === 'play' || game.input.capture || e.defaultPrevented || e.ctrlKey || e.metaKey) return
    if (NAV[e.code]) { if (moveFocus(NAV[e.code])) e.preventDefault() } else if (e.code === 'Escape' && !e.repeat && performance.now() - (game.pausedAt ?? -999) > 250) { if (back()) e.preventDefault() }
  }
  // Browsers only allow sound after the first click or key. In the menus that click may be anywhere.
  const wake = () => { if (game.state.mode !== 'play') audio.resume() }
  window.addEventListener('keydown', on); window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake)
  const hear = (e) => { if (e.target.closest?.('button')) audio.play(e.type === 'click' ? 'pick' : 'move') }
  document.addEventListener('click', hear); document.addEventListener('focusin', hear)
  let held = null, t = 0
  game.onPad = () => {
    const i = game.input
    if (game.state.mode === 'play' || !i.gp) { held = null; return }
    const now = [['up', 'mu'], ['dn', 'md'], ['lt', 'ml'], ['rt', 'mr']].find(([, k]) => i.pad[k])?.[0] ?? null, T = performance.now()
    if (now && (now !== held || T > t)) { moveFocus(now); t = T + (now !== held ? 380 : 110) } held = now
    if (i.take('ok')) press()
    if (i.take('no')) back()
    if (i.take('pause') && game.state.mode === 'pause') game.resume()
  }
  return () => { window.removeEventListener('keydown', on); window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); document.removeEventListener('click', hear); document.removeEventListener('focusin', hear); game.onPad = null }
}
