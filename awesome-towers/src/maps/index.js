import cistern from './cistern.js'
import clockwork from './clockwork.js'
import gate from './gate.js'

export const MAPS = [gate, cistern, clockwork]
export const mapById = (id) => MAPS.find((m) => m.id === id)
