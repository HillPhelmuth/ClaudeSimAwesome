import { norm } from '../sim/vec.js'

// Maps are written as code. Boxes are [x0, y0, z0, x1, y1, z1]; everything is axis-aligned so collision is exact.
export class B {
  constructor(id, name) { Object.assign(this, { id, name, boxes: [], movers: [], hazards: [], pads: [], anchors: [], spawns: [], climb: [], air: [], decor: [], layouts: {}, plan: [], waves: [], loot: [], du: 40, scrap: 300, killY: -12, bossPath: null, bossSpots: null, water: undefined, endless: {} }) }
  static b(c, mat = 'stone', props = {}) { return { min: [Math.min(c[0], c[3]), Math.min(c[1], c[4]), Math.min(c[2], c[5])], max: [Math.max(c[0], c[3]), Math.max(c[1], c[4]), Math.max(c[2], c[5])], mat, props } }
  box(c, mat, props) { this.boxes.push(B.b(c, mat, props)); return this }
  // Walkable slope over the box, rising towards +dir on the axis ('x' or 'z').
  ramp(c, axis, dir, mat = 'stone') { return this.box(c, mat, { kind: 'ramp', axis: axis === 'x' ? 0 : 2, dir }) }
  mover(id, boxes, states, start, look = 'slab') { this.movers.push({ id, boxes: boxes.map((x) => (Array.isArray(x) ? B.b(x, 'metal') : x)), states, start, look }); return this }
  bridge(id, boxes, o) { this.hazards.push({ id, type: 'bridge', boxes: boxes.map((x) => B.b(x, 'wood')), ...o }); return this }
  hazard(id, type, o) { this.hazards.push({ id, type, ...o }); return this }
  // Launch pad aimed at a landing point.
  pad(pos, to, apex = 3) { const g = 32, gu = 25, up = Math.max(to[1] - pos[1], 0) + apex, vy = Math.sqrt(2 * gu * up), t = vy / gu + Math.sqrt(2 * (up - (to[1] - pos[1])) / g); this.pads.push({ id: 'pad' + this.pads.length, pos, to, vel: [(to[0] - pos[0]) / t, vy, (to[2] - pos[2]) / t] }); return this }
  anchor(...p) { this.anchors.push(p); return this }
  spawn(id, pos, yaw, w = 1.6, kind = 'gate') { this.spawns.push({ id, pos, yaw, w, kind }); return this }
  // Climb route: [x, y, z, normal]. Normals: 'u' floor, 'd' ceiling, 'n' -z, 's' +z, 'e' +x, 'w' -x.
  route(pts) { const N = { u: [0, 1, 0], d: [0, -1, 0], n: [0, 0, -1], s: [0, 0, 1], e: [1, 0, 0], w: [-1, 0, 0] }; return pts.map((p) => ({ p: [p[0], p[1], p[2]], n: typeof p[3] === 'string' ? N[p[3]] : norm(p[3]) })) }
  climber(spawn, pts) { this.climb.push({ spawn, pts: this.route(pts) }); return this }
  flight(spawn, ...pts) { this.air.push({ spawn, pts }); return this }
  deco(type, ...a) { this.decor.push([type, ...a]); return this }
}
