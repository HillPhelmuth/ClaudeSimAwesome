// Helpers for the menus: clock text, and moving focus with arrow keys or a controller
export const clock = (h) => { const m = Math.round((h % 24) * 60), a = Math.floor(m / 60) % 24; return `${String(a).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

// Move focus to the nearest control in a direction, so a controller can reach everything on the screen.
export function moveFocus(dx, dy) {
  const all = [...document.querySelectorAll('[data-nav]')].filter((e) => !e.disabled && e.offsetParent !== null), a = document.activeElement; if (!all.length) return
  if (!all.includes(a)) { (all.find((e) => e.dataset.nav === 'first') ?? all[0]).focus(); return }
  if (dx && a.type === 'range') { const v = +a.value + dx * Math.max(+a.step, (a.max - a.min) / 24); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(a, v); a.dispatchEvent(new Event('input', { bubbles: true })); return }
  const r = a.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best = null, bs = 1e9
  for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.x + q.width / 2 - cx, ey = q.y + q.height / 2 - cy, along = ex * dx + ey * dy; if (along < 4) continue; const gap = dy ? Math.max(0, Math.abs(ex) - (q.width + r.width) / 2) : Math.abs(ey), s = along + gap * 4 + (dy ? Math.abs(ex) * 0.12 : 0); if (s < bs) { bs = s; best = e } }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
}
