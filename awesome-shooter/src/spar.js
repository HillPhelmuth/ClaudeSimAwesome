// The proving yard keeps sending monsters for as long as you stay in it.
export function sparring(kinds, max = 5) {
  let next = 0
  return (w) => {
    if (w.phase !== 'play' || w.time < next) return
    const alive = w.enemies.filter((e) => !e.dead).length
    if (alive >= max) return
    next = w.time + 0.7
    const p = w.player.pos, at = [[-18, 0, 4], [18, 0, -16], [0, 0, -19], [-6, 0, 20], [12, 0, 20], [-19, 4, -12], [20, 6, 16], [0, 1.2, 0]].filter((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) > 11), q = at[Math.floor(Math.random() * at.length)], k = kinds[Math.floor(Math.random() * kinds.length)]
    w.level.arrive([k, q[0] + Math.random() * 2 - 1, q[1], q[2] + Math.random() * 2 - 1], null)
  }
}
