import harbour from './harbour.js'
import opera from './opera.js'
import marsh from './marsh.js'
import rink from './rink.js'
import court from './court.js'
import clock from './clock.js'
export const STAGES = { harbour, opera, marsh, rink, court, clock }
export const STAGE_IDS = Object.keys(STAGES)
export const homeOf = (id) => STAGE_IDS.find((s) => STAGES[s].by === id) ?? STAGE_IDS[0]
