// The whole match lives in one Int32Array, so saving, restoring and comparing are plain array work.
// Everything in src/sim is integer maths: no floats kept, no trigonometry, no clock, no Math.random. Rollback depends on it.
export const SUB = 256 // sub-units per world pixel
export const HALF = 640 // stage half-width, px
export const MAXSEP = 700 // the furthest the two fighters may drift apart
export const HP = 1000, BAR = 100, BARS = 3, BREAK = 1000, SECOND = 60, HIST = 32, SHOTS = 14
const layout = (names, base = 0) => Object.fromEntries(names.split(' ').map((n, i) => [n, base + i]))

export const G = layout('frame phase pt timer round w0 w1 seed freeze freezeBy need rules winner wall area seq time0 n0 n1 n2')
const NG = Object.keys(G).length
// one fighter
export const F = layout('ch x y vx vy face st t mv dur hp meter brk stop stun hitN hitD jug wb gb hid con conT stance air inv tinv arm mot auto easy par kd reel vic a b c bL bM bH bS bF bT bD cross hurtT kb pun vm')
export const NF = Object.keys(F).length + HIST
export const HB = Object.keys(F).length // input history starts here
// one projectile
export const P = layout('on own kind x y vx vy t hits stop life face lock a')
export const NP = Object.keys(P).length
export const FB = (i) => NG + i * NF, PB = (i) => NG + 2 * NF + i * NP
export const SIZE = NG + 2 * NF + SHOTS * NP

export const PH = layout('INTRO FIGHT KO OVER DONE')
export const ST = layout('IDLE WALKF WALKB CROUCH PREJ AIR LAND DASH BDASH MOVE GUARD GUARDC REEL REELC JUG DOWN RISE HELD TECH STAG DEAD WIN ADASH FCAN')
export const NEUTRAL = new Set([ST.IDLE, ST.WALKF, ST.WALKB, ST.CROUCH])
export const HURT = new Set([ST.REEL, ST.REELC, ST.JUG, ST.STAG])
export const RULE = { TRAIN: 1, LOWGRAV: 2, ONEHIT: 4, METER: 8, BIGHEAD: 16, NOTIME: 32, BOSS: 64, HEAVY: 128, GIANTSTOP: 256 }
// what a hit does
export const KD = { NONE: 0, SOFT: 1, HARD: 2 }
export const GUARD = { MID: 0, LOW: 1, HIGH: 2, THROW: 3, NONE: 4 }

export const fresh = () => new Int32Array(SIZE)
// FNV-1a over the state; two machines that agree on this agree on everything
export function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ (s[i] & 0xffff), 0x01000193); h = Math.imul(h ^ (s[i] >>> 16), 0x01000193) } return h >>> 0 }
// xorshift, stored in the state
export function rand(s, n) { let x = s[G.seed] | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s[G.seed] = x || 1; return (x >>> 0) % n }
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const idiv = (a, b) => (a / b) | 0
