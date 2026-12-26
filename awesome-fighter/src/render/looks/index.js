import mako, { shots as makoShots } from './mako.js'
import bruna from './bruna.js'
import wick, { shots as wickShots } from './wick.js'
import zuzu from './zuzu.js'
import sable, { shots as sableShots } from './sable.js'
import tock, { shots as tockShots } from './tock.js'
export const LOOKS = { mako, bruna, wick, zuzu, sable, tock }
export const SHOTS = { mako: makoShots, wick: wickShots, sable: sableShots, tock: tockShots }
