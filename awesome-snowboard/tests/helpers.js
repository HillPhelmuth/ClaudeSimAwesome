import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'
import { decodeWorld } from '../src/sim/terrain.js'
import { World } from '../src/sim/world.js'
let data
export function loadWorld() { if (!data) { const b = zlib.gunzipSync(fs.readFileSync(path.resolve(import.meta.dirname, '../public/assets/world.bin'))); data = decodeWorld(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) } return new World(data, { trackCap: 20000 }) }
// an endless, perfectly even slope of one snow type, for measuring
export function lab(kind = 'groomed', grade = 0.25) {
  const w = loadWorld(), T = w.terrain, set = { groomed: [0.02, 1, 0, 0], ice: [0, 0, 1, 0], powder: [1.6, 0, 0, 0], slush: [0.05, 0, 0, 0] }[kind]
  const n = [0, 1 / Math.hypot(1, grade), grade / Math.hypot(1, grade)]
  T.height = (x, z) => 100 - z * grade; T.normal = (x, z, o) => { o[0] = n[0]; o[1] = n[1]; o[2] = n[2]; return o }; T.mats = (x, z, o = T.m) => { o.depth = set[0]; o.groomed = set[1]; o.ice = set[2]; o.rock = set[3]; return o }
  w.solid = () => null; w.rails.near = () => null; w.env.warm = kind === 'slush' ? 2 : 0; w.env.wind = [0, 0, 0]; return w
}
export const run = (w, r, secs, input) => { const n = Math.round(secs * 240); for (let i = 0; i < n; i++) { if (typeof input === 'function') Object.assign(r.input, input(i / 240, r)); else if (input) Object.assign(r.input, input); w.tick() } }
