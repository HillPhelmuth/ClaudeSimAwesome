// Crosshair, hit marks, hurt arrows and the hook marker change every frame, so they skip React.
const CROSS = [null, '<circle r="2.2"/><path d="M-13-1.2h7v2.4h-7zM6-1.2h7v2.4H6zM-1.2 6h2.4v7h-2.4z"/>', '<path d="M-26-10a28 28 0 0 0 0 20l3.4-1.4a24 24 0 0 1 0-17.2zM26-10a28 28 0 0 1 0 20l-3.4-1.4a24 24 0 0 0 0-17.2z"/><circle r="2"/>', '<path d="M-1.3-20h2.6v10h-2.6zM-1.3 10h2.6v10h-2.6zM-20-1.3h10v2.6h-10zM10-1.3h10v2.6H10z"/><circle r="1.8"/>', '<path d="M-14-14h9v2.6h-6.4v6.4H-14zM14-14H5v2.6h6.4v6.4H14zM-1.3 6h2.6v5h-2.6zM-1.3 14h2.6v5h-2.6z"/><circle r="1.8"/>', '<path d="M0-13L13 0 0 13-13 0zM0-9.6L-9.6 0 0 9.6 9.6 0z" fill-rule="evenodd"/><circle r="1.7"/>', '<path d="M0-22a22 22 0 1 0 .1 0zM0-19a19 19 0 1 1-.1 0z" fill-rule="evenodd"/><circle r="2.4"/>']
export function overlay(root) {
  root.innerHTML = '<svg class="cross" viewBox="-40 -40 80 80"><g class="x"></g><circle class="chg" r="17" pathLength="1"/></svg><svg class="hit" viewBox="-20 -20 40 40"><path d="M-14-14l8 8M14-14l-8 8M-14 14l8-8M14 14l-8-8"/></svg><div class="hookm"></div>' + '<div class="hurt"><i></i></div>'.repeat(6)
  const [cross, hit, hook] = root.children, hurts = [...root.querySelectorAll('.hurt')], x = cross.querySelector('.x'), chg = cross.querySelector('.chg')
  let cur = 0
  return (g, dt) => {
    const p = g.w.player, m = g.mark, off = g.w.phase !== 'play'
    if (p.cur !== cur) { cur = p.cur; x.innerHTML = CROSS[cur] }
    cross.style.opacity = off ? 0 : 1; const cd = Math.max(0, p.cd[p.cur]); cross.style.transform = `translate(-50%,-50%) scale(${1 + Math.min(0.35, cd * 0.5)})`
    chg.style.strokeDasharray = `${p.charge} 1`; chg.style.opacity = p.charge > 0 ? 1 : 0
    if (m) { m.t -= dt; const k = Math.max(0, m.t / (m.kill ? 0.3 : 0.16)); hit.style.opacity = Math.min(1, k * 2); hit.style.transform = `translate(-50%,-50%) scale(${(m.kill ? 1.5 : 1) * (0.85 + k * 0.35)}) rotate(${m.kill ? 45 * 0 : 0}deg)`; hit.style.color = m.kill ? '#ff3b2a' : m.plate ? '#8fb6ff' : m.big ? '#ffd21f' : '#fff'; if (m.t <= 0) g.mark = null }
    const a = !off && g.aim && !p.hook ? g.r.project(g.aim.pos) : null
    hook.style.opacity = a ? (p.hookCd > 0 ? 0.3 : 1) : 0
    if (a) hook.style.transform = `translate(${a[0] * root.clientWidth}px,${a[1] * root.clientHeight}px) translate(-50%,-50%) rotate(45deg)`
    g.hurts = g.hurts.filter((h) => (h.t -= dt * 1.1) > 0)
    hurts.forEach((el, i) => { const h = g.hurts[i]; if (!h || off) { el.style.opacity = 0; return } const ang = Math.atan2(h.from[0] - p.pos[0], -(h.from[2] - p.pos[2])) + g.look.yaw; el.style.opacity = Math.min(1, h.t * 1.6); el.style.transform = `translate(-50%,-50%) rotate(${ang}rad)` })
  }
}
