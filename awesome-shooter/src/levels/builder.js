import { carve } from './carve.js'

// A level is written as code: dig rooms out of rock, put things back in, then place what lives there.
// Boxes are [x0, y0, z0, x1, y1, z1] in metres, y up. Everything solid is axis-aligned, so collision is exact.
const order = (b) => [Math.min(b[0], b[3]), Math.min(b[1], b[4]), Math.min(b[2], b[5]), Math.max(b[0], b[3]), Math.max(b[1], b[4]), Math.max(b[2], b[5])]
export const inBox = (b, p, pad = 0) => p[0] > b[0] - pad && p[0] < b[3] + pad && p[1] > b[1] - pad && p[1] < b[4] + pad && p[2] > b[2] - pad && p[2] < b[5] + pad

export const STYLES = {
  nave: { floor: 'tile', wall: 'brick', ceil: 'vault' }, crypt: { floor: 'cobble', wall: 'stone', ceil: 'stone' }, foundry: { floor: 'plate', wall: 'riveted', ceil: 'riveted' },
  shaft: { floor: 'plate', wall: 'brick', ceil: 'vault' }, bone: { floor: 'cobble', wall: 'bone', ceil: 'stone' }, glass: { floor: 'tile', wall: 'tile', ceil: 'vault' }, engine: { floor: 'grate', wall: 'riveted', ceil: 'riveted' },
  open: { floor: 'cobble', wall: 'brick', ceil: 'sky' }, sky: { floor: 'cobble', wall: 'none', ceil: 'sky' }, yard: { floor: 'plate', wall: 'riveted', ceil: 'sky' },
}

export class Level {
  constructor(id, name, blurb) {
    Object.assign(this, { id, name, blurb, ops: [], ramps: [], doors: [], arenas: [], foes: [], items: [], secrets: [], movers: [], hazards: [], pads: [], rings: [], levers: [], hints: [], decor: [], lights: [], kegs: [], cracks: [], triggers: [], checkpoints: [], goals: [], killY: -30, par: 420, theme: {} })
  }
  // --- space
  dig(box, style = 'crypt') { this.ops.push({ dig: true, box: order(box), style: typeof style === 'string' ? STYLES[style] : style }); return this }
  fill(box, mat = 'stone', props = null) { this.ops.push({ dig: false, box: order(box), mat, props }); return this }
  // A room with the trimmings: pilasters on the walls, ribs under the ceiling, hanging lamps that light it.
  room(box, style, { ribs = 0, pil = 0, lamps = null, lamp = 1, drop = 0 } = {}) {
    const b = order(box)
    this.dig(b, style)
    if (pil) this.decor.push({ type: 'pilasters', box: b, step: pil })
    if (ribs) this.decor.push({ type: 'ribs', box: b, step: ribs })
    for (const [x, z] of lamps ?? []) this.lamp([x, b[4], z], { len: drop || Math.max(1.5, (b[4] - b[1]) * 0.38), k: lamp * Math.max(1, (b[4] - b[1]) / 9) })
    return this
  }
  // An opening between two rooms, with a pointed arch drawn on both of its faces.
  gate(box, axis, style = 'crypt') { const b = order(box); this.dig(b, style); this.decor.push({ type: 'arch', box: b, axis }); return this }
  ramp(box, axis, dir, mat = 'stone') { this.ramps.push({ box: order(box), axis: axis === 'x' ? 0 : 2, dir, mat }); return this }
  stairs(box, axis, dir, mat = 'stone') {
    const b = order(box), a = axis === 'x' ? 0 : 2, H = b[4] - b[1], n = Math.ceil(H / 0.36), L = b[a + 3] - b[a]
    for (let i = 0; i < n; i++) { const c = [...b]; c[4] = b[1] + H * (i + 1) / n; if (dir > 0) c[a] = b[a] + L * i / n; else c[a + 3] = b[a + 3] - L * i / n; this.fill(c, mat) }
    return this
  }
  // --- doors and ways through. dir: which way the slab slides ('up' by default).
  door(id, box, o = {}) { const b = order(box); this.doors.push({ id, box: b, axis: b[3] - b[0] < b[5] - b[2] ? 0 : 2, ...o }); return this }
  crack(id, box, o = {}) { this.cracks.push({ id, box: order(box), hp: 60, ...o }); return this }
  lever(id, pos, n, o) { this.levers.push({ id, pos, n, ...o }); return this }
  mover(id, boxes, o) { this.movers.push({ id, boxes: boxes.map(order), wait: 1, speed: 6, mat: 'plate', mode: 'loop', ...o }); return this }
  pad(pos, to, apex = 3) { const g = 32, gu = 25, up = Math.max(to[1] - pos[1], 0) + apex, vy = Math.sqrt(2 * gu * up), t = vy / gu + Math.sqrt(2 * (up - (to[1] - pos[1])) / g); this.pads.push({ id: 'pad' + this.pads.length, pos, to, t, vel: [(to[0] - pos[0]) / t, vy, (to[2] - pos[2]) / t] }); return this }
  ring(...p) { this.rings.push({ pos: p }); return this }
  // --- people and things
  start(pos, yaw) { this.spawn = { pos, yaw }; return this }
  exit(box, o = {}) { this.exitBox = order(box); Object.assign(this, { exitOpts: o }); return this }
  foe(type, pos, yaw = 0, o = {}) { this.foes.push({ type, pos, yaw, ...o }); return this }
  item(kind, ...at) { for (const pos of at) this.items.push({ kind, pos }); return this }
  keg(...at) { for (const pos of at) this.kegs.push({ pos }); return this }
  secret(id, box, name) { this.secrets.push({ id, box: order(box), name }); return this }
  // waves: [[type, x, y, z], ...] lists. Doors in `locks` stay shut until the last wave is dead.
  arena(id, box, o) { this.arenas.push({ id, box: order(box), locks: [], waves: [], ...o }); return this }
  checkpoint(box, pos, yaw) { this.checkpoints.push({ box: order(box), pos, yaw }); return this }
  hint(box, text) { this.hints.push({ box: order(box), text }); return this }
  trigger(box, act) { this.triggers.push({ box: order(box), ...act }); return this }
  hazard(type, o) { this.hazards.push({ type, ...o, ...(o.box ? { box: order(o.box) } : {}) }); return this }
  // Molten metal: a glowing surface over a dug channel, lit from below.
  lava(box, o = {}) { const b = order(box); this.hazard('lava', { box: b, dmg: 10, ...o }); const nx = Math.max(1, Math.round((b[3] - b[0]) / 11)), nz = Math.max(1, Math.round((b[5] - b[2]) / 11)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) this.light([b[0] + (i + 0.5) * (b[3] - b[0]) / nx, b[4] + (o.glow ?? 3.2), b[2] + (k + 0.5) * (b[5] - b[2]) / nz], '#ff9048', 1.35, 18); return this }
  // Order in which a player (and the test bot) has to do things.
  goal(...g) { this.goals.push(...g); return this }
  // Open air above y: the walls stop there and the sky begins, though nobody can walk off the edge.
  sky(box, y, wall = 'open') { const b = order(box); return this.dig([b[0], b[1], b[2], b[3], y, b[5]], wall).dig([b[0], y, b[2], b[3], b[4], b[5]], 'sky') }
  // --- looks
  light(pos, color = '#ffe2b0', k = 1, r = 18) { this.lights.push({ pos, color, k, r }); return this }
  lamp(pos, { len = 3, k = 1, color = this.theme.lamp ?? '#ffdca0', r = 20 } = {}) { this.decor.push({ type: 'lamp', pos, len }); return this.light([pos[0], pos[1] - len - 0.3, pos[2]], color, k * 1.15, r) }
  sconce(...list) { for (const [x, y, z, n] of list) { const N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[n]; this.decor.push({ type: 'sconce', pos: [x, y, z], n }); this.light([x + N[0] * 0.9, y + 0.7, z + N[1] * 0.9], this.theme.sconce ?? this.theme.lamp ?? '#ffcf90', 0.9, 13) } return this }
  window(pos, n, w = 3, h = 7, color = this.theme.glass ?? '#ff5a4a', k = 1.1) { const N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[n]; this.decor.push({ type: 'window', pos, n, w, h, color }); return this.light([pos[0] + N[0] * 1.6, pos[1] + h * 0.5, pos[2] + N[1] * 1.6], this.theme.glassLight ?? color, k, 16) }
  deco(type, o) { this.decor.push({ type, ...o }); return this }

  done() {
    const all = this.ops.filter((o) => o.dig).map((o) => o.box)
    this.bounds = { min: [0, 1, 2].map((a) => Math.min(...all.map((b) => b[a])) - 2), max: [0, 1, 2].map((a) => Math.max(...all.map((b) => b[a + 3])) + 2) }
    return this
  }
  carved() { return (this._c ??= carve(this.ops, this.bounds)) }
}
