import fs from 'node:fs'
import { Track } from '../src/world/track.js'
import { CARS, DEFAULT, buildSpec } from '../src/cars/specs.js'
import { CarSim } from '../src/sim/car.js'
import { flat } from '../src/cars/bench.js'

export const load = (id) => { const b = fs.readFileSync(`public/assets/${id}.bin`); return new Track(JSON.parse(fs.readFileSync(`public/assets/${id}.json`)), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
export const body = (id) => { const f = `public/assets/cars/${CARS[id].model}.json`; return JSON.parse(fs.readFileSync(fs.existsSync(f) ? f : 'public/assets/cars/supercar.json')) }
export const spec = (id = 'supercar', o = {}) => buildSpec({ ...DEFAULT(id), ...o }, body(id))
export { flat }
export const onFlat = (o = {}, env = {}, id) => { const c = new CarSim(spec(id, o), flat, env); c.place(0, 0); for (const w of c.wheels) w.temp = w.core = c.spec.tyre.best; return c }
