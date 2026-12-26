import { ENEMIES } from '../content/enemies.js'
import { TOWERS } from '../content/towers.js'
import { spawnEnemy } from '../sim/enemies.js'
import { makeTower } from '../sim/towers.js'
import { TICK } from '../sim/world.js'

// Development only (window.__stage): put things in front of the camera without playing up to them.
export const stage = (g) => ({
  cam(pos, look, fov) { g.view.view.orbit = pos ? { pos, look, fov } : null },
  tower(type, pos, n = [0, 1, 0], yaw = 0) { return makeTower(g.w, { type, pos, n, yaw }) },
  enemy(type, pos, yaw = 0, freeze = true) { const e = spawnEnemy(g.w, type, g.w.map.spawns[0].id, pos ? { pos } : {}); e.yaw = yaw; e.spawnT = 0; if (freeze) e.st.root = 99; return e },
  towers(x, y, z, gap = 4, cols = 6) { Object.keys(TOWERS).forEach((k, i) => this.tower(k, [x + (i % cols) * gap, y, z + Math.floor(i / cols) * gap])) },
  enemies(x, y, z, gap = 2.4) { Object.keys(ENEMIES).filter((k) => !ENEMIES[k].boss).forEach((k, i) => this.enemy(k, [x + i * gap, y, z], Math.PI)) },
  // Step the real game loop by hand, for when the page is hidden and gets no frames. act(i) runs before each frame.
  run(sec, act) { cancelAnimationFrame(g.raf); for (let i = 0; i < sec * 60; i++) { act?.(i); g.tick(g.last + 1000 / 60) } g.view.r.getContext().finish(); return this.see() },
  live() { cancelAnimationFrame(g.raf); g.last = performance.now(); g.raf = requestAnimationFrame(g.loop) },
  key(code, sec = 0.1) { window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); const r = this.run(sec); window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); return r },
  click(button = 0, sec = 0.1) { const o = { button, bubbles: true }; g.canvas.dispatchEvent(new MouseEvent('mousedown', o)); const r = this.run(sec); g.canvas.dispatchEvent(new MouseEvent('mouseup', o)); return r },
  aim(p) { const h = g.w.heroes[0], d = [p[0] - h.pos[0], p[1] - h.pos[1] - 1.6, p[2] - h.pos[2]]; g.yaw = Math.atan2(-d[0], -d[2]); g.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) },
  see() { const w = g.w, h = w.heroes[0]; return { mode: g.mode, phase: w.phase, wave: w.wave, pos: h.pos.map((v) => +v.toFixed(1)), hp: Math.round(h.hp), towers: w.towers.map((t) => t.type), scrap: Math.round(w.scrap), foes: w.enemies.length, core: Math.round(w.core.hp) } },
  // Let the headless bot play in the real game: hand its input to the loop instead of the keyboard's.
  bot(b) { g.gather0 ??= g.gather; g.gather = b ? () => b(g.w) : g.gather0 },
  // Run the sim forward without waiting for the clock.
  skip(sec, input = {}) { const h = g.w.heroes[0]; for (let i = 0; i < sec / TICK; i++) { g.w.step([{ mx: 0, mz: 0, yaw: h.yaw, pitch: h.pitch, ...input }]); g.drain() } },
})
