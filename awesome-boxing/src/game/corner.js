// The minute on the stool: the boxer gets his breath back, listens, nods, and minds what is being done to his face.
// The trainer crouches beside him, talks with a free hand, and leans in to work.
import * as THREE from 'three'
const V = THREE.Vector3, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), pulse = (t, at, w) => Math.exp(-(((t - at) / w) ** 2))
export const CROUCH = 0.36
// what holds his attention, in order: [seconds, 'floor' | 'trainer' | 'ring', nods]
const BEATS = [[2.4, 'floor', 0], [3.6, 'trainer', 1], [1.8, 'ring', 0], [4.2, 'trainer', 2], [2.6, 'floor', 0], [2.2, 'ring', 0], [3.4, 'trainer', 1], [3, 'ring', 0]]
export class Corner {
  constructor() { this.start() }
  start() { this.i = 0; this.t = 0; this.talk = 0; this.clock = 0; this.eyes = null; this.press = 0 }
  // `mate` is the trainer's head, `at` the point being treated (or null)
  boxer(dt, actor, seat, yaw, mate, tool, at, side) {
    this.clock += dt; this.t += dt; if (this.t > BEATS[this.i][0]) { this.t = 0; this.i = (this.i + 1) % BEATS.length } const [len, who, nods] = BEATS[this.i], s = Math.sin(yaw), c = Math.cos(yaw), H = actor.rig.P[actor.rig.ix.head]
    const ahead = new V(seat.x + s * 2.4, 1.24, seat.z + c * 2.4), floor = new V(seat.x + s * 1.5, 0.72, seat.z + c * 1.5), to = at ? ahead : who === 'trainer' ? mate : who === 'floor' ? floor : ahead
    // the eyes go all the way to what he is looking at; the head only part of it, and holds still under the trainer's hand
    const turn = ahead.clone().lerp(to, who === 'trainer' ? 0.42 : 0.55); if (at) turn.copy(ahead); let nod = 0; if (!at) for (let k = 0; k < nods; k++) nod += pulse(this.t, len * 0.45 + k * 0.62, 0.13) * 0.16
    turn.y -= nod * 2.4; actor.rig.pose.lookAt = turn; this.eyes ??= to.clone(); this.eyes.lerp(to, 1 - Math.exp(-dt * 16)); actor.watch = this.eyes.clone().setY(this.eyes.y - nod * 0.4)
    // he shuts the eye they are working on, winces a little at cold steel, and opens his mouth for the sponge
    const E = actor.rig.eye, near = at ? clamp(1.35 - Math.hypot(at.x - E.x, at.y - E.y, at.z - E.z) / 0.085) : 0; actor.face.tend = at ? { side, near, sting: tool === 'vaseline' ? 0.5 : tool === 'enswell' ? 0.35 : 0.12, drink: tool === 'water' && at.y < E.y - 0.045 ? 1 : 0 } : null; void H
  }
  // Where the trainer's free hand is while he talks: low, with an occasional short jab of the fingers to make a point.
  hand(dt, busy) { this.talk += dt; const t = this.talk % 7.4, up = busy ? 0 : clamp(pulse(t, 1.7, 0.6) + pulse(t, 2.7, 0.5) + pulse(t, 5.3, 0.55)), chop = Math.sin(t * 9.5) * 0.028 * up; return [0.17 - 0.05 * up, 0.98 + 0.27 * up + chop, 0.27 + 0.13 * up + chop] }
}
