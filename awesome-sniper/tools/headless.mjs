// The whole valley without pictures, for tests and simulated players. setup() reads the baked files once.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { decodeWorld, Terrain } from '../src/sim/terrain.js'
import { Woods } from '../src/sim/woods.js'
import { buildAll, stamp } from '../src/world/build.js'
import { settle } from '../src/world/nests.js'
import { Body, Motion } from '../src/sim/body.js'
import { GUNS } from '../src/render/guns.js'
import { World } from '../src/sim/world.js'

const root = fileURLToPath(new URL('../public/assets/', import.meta.url)), raw = (f) => { const b = fs.readFileSync(root + f), u = b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b; return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) }, json = (b, off = 0) => JSON.parse(new TextDecoder().decode(off ? new Uint8Array(b, 4, new DataView(b).getUint32(0, true)) : new Uint8Array(b)))
let S = null
export function setup() { if (S) return S; const T = new Terrain(decodeWorld(raw('world.bin'))), plots = buildAll(T); stamp(T, plots); settle(T, plots); const woods = new Woods(T, T.head.hides.map((h) => [...h.at, 4])), motion = new Motion(json(raw('people/motion.bin'))), bodies = { a: new Body(json(raw('people/a.bin'), 1), motion), b: new Body(json(raw('people/b.bin'), 1), motion) }, guns = Object.fromEntries(Object.entries(GUNS).map(([k, f]) => [k, f()])); return (S = { T, woods, plots, bodies, guns }) }
export const world = (o = {}) => new World({ ...setup(), ...o })
// turn the player's sights onto a point, allowing for nothing but sway
export function sight(w, p) { const P = w.player, e = P.eye(), d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]]; return { dyaw: Math.atan2(d[0], -d[2]) - P.S.yaw, dpitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) - P.S.pitch, d: Math.hypot(...d) } }
export function run(w, secs, input = () => ({})) { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) { w.tickWorld(input(w, i)); w.log?.push(...w.events); w.events.length = 0 } }
// dial the scope for a point as a perfect marksman would, from the true range, angle and wind
export function dial(w, p) { const P = w.player, G = P.G, e = P.eye(), d = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]), look = Math.asin((p[1] - e[1]) / d), flat = d * Math.cos(look), rows = G.card(w.env, (e[1] + p[1]) / 2, 1500), i = rows.findIndex((r) => r.range >= flat); if (i < 0) return null; const b = rows[i], a = rows[Math.max(0, i - 1)], u = a === b ? 0 : (flat - a.range) / (b.range - a.range), up = a.up + (b.up - a.up) * u, wd = a.wind + (b.wind - a.wind) * u, dr = a.drift + (b.drift - a.drift) * u, s = sight(w, p); P.S.yaw += s.dyaw; P.S.pitch += s.dpitch; const x = w.meanWind(e, p, P.frame().r), n = 0.001 / G.scope.click; G.up = Math.round(up * n); G.side = -Math.round((wd * x + dr) * n); G.focus = d; return { d, up, wind: x } }
