// Arrow keys and a gamepad move through any menu.
import { useEffect } from 'react'
const list = () => [...document.querySelectorAll('.screen button:not(:disabled), .screen input, .screen select')].filter((e) => e.offsetParent)
function move(d) { const L = list(); if (!L.length) return; const i = L.indexOf(document.activeElement); const n = L[(i + d + L.length) % L.length] ?? L[0]; n.focus(); n.scrollIntoView({ block: 'nearest' }) }
export function useNav(game) {
  useEffect(() => {
    const menu = () => !['loading', 'ride', 'replay'].includes(game.ui.get().screen)
    const key = (e) => { if (!menu() || game.input?.capture) return; const range = e.target?.type === 'range', text = e.target?.type === 'text'; if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { if (text) return; e.preventDefault(); move(e.code === 'ArrowDown' ? 1 : -1) } else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !range && !text) { e.preventDefault(); move(e.code === 'ArrowRight' ? 1 : -1) } }
    let raf, was = [], held = 0; const pad = () => {
      raf = requestAnimationFrame(pad); const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard'); if (!p) return; const b = p.buttons.map((q) => q.pressed), y = p.axes[1]; b[12] ||= y < -0.6; b[13] ||= y > 0.6; const hit = (i) => b[i] && !was[i]
      if (menu()) { if (b[12] || b[13]) { if (hit(12) || hit(13) || ++held > 22) { move(b[13] ? 1 : -1); if (held > 22) held = 15 } } else held = 0; const a = document.activeElement; if (a?.type === 'range' && (hit(14) || hit(15))) { if (hit(15)) a.stepUp(2); else a.stepDown(2); a.dispatchEvent(new Event('input', { bubbles: true })) } if (hit(0)) { if (a?.tagName === 'BUTTON') a.click(); else move(1) } if (hit(1)) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })) } was = b
    }
    window.addEventListener('keydown', key); raf = requestAnimationFrame(pad); return () => { window.removeEventListener('keydown', key); cancelAnimationFrame(raf) }
  }, [game])
}
