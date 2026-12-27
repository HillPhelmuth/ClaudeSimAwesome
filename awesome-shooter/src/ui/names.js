import { PAD, keyName } from '../input.js'

// The control the player is really using right now.
export const bindName = (game, a) => (game.input.usingPad ? PAD[a] : keyName(game.save.opt.binds[a]?.[0]))
export const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
