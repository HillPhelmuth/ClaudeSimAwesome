import { planner, raid } from './raid.js'
import { skirmish } from './skirmish.js'
import { survival } from './survival.js'

const yard = {} // no rules: tests and the practice yard
export const MODE = { skirmish, survival, raid, plan: planner, yard }
