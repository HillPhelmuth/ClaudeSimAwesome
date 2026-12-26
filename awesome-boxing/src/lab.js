// Developer page (?lab): the real stage, stepped by hand for screenshots.
import * as THREE from 'three'
import { Stage } from './game/stage.js'
import { Fight, TICK } from './sim/fight.js'
import { Cpu, LEVELS } from './sim/ai.js'

export async function startLab(root) {
  const s = new Stage(root, 'high'); await s.load()
  const lab = { s, THREE, paused: true, inputs: [{}, {}],
    start(seed = 1, cpu = false) { lab.fight = new Fight({ seed }); lab.fight.startRound(); lab.fight.drain(); lab.cpu = cpu ? [new Cpu(LEVELS.champion, seed), new Cpu(LEVELS.champion, seed + 9)] : null; s.actors.forEach((a) => a.reset()); s.arena.clean(); return lab.fight },
    sim(dt) { const f = lab.fight, n = Math.round(dt / TICK), log = []; for (let i = 0; i < n; i++) f.step(lab.cpu ? lab.cpu.map((c, k) => c.think(f, k, TICK)) : lab.inputs); const e = f.drain(); log.push(...e); s.consume(e, f); s.hype = f.hype; s.update(dt, f.f); return log },
    frame(dt = 1 / 60) { const e = lab.fight ? lab.sim(dt) : []; s.render(dt); return e }, look: (...a) => s.look(...a) }
  window.lab = lab; const loop = () => { if (!lab.paused) lab.frame(); requestAnimationFrame(loop) }; loop()
}
