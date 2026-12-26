import { beforeEach, expect, test } from 'vitest'
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) }
const { IDS } = await import('../src/data/roster.js'), { QUOTES, RIVAL, STORY, quote } = await import('../src/data/story.js'), { Arcade, Crowd, Survival, plan } = await import('../src/modes/ladder.js'), { Bonus, PROPS } = await import('../src/modes/bonus.js'), { LOOKS } = await import('../src/render/looks/index.js'), { byId } = await import('../src/data/roster.js'), { F, FB } = await import('../src/sim/state.js'), fs = await import('node:fs')
const world = (over = {}) => { const s = new Int32Array(4000); return { s, c: [{ stats: { hp: 1000 } }, { stats: { hp: 1000 } }], ...over } }
// a stand-in for the game: remembers what it was asked to do
function game() {
  let ui = { screen: 'menu' }; const face = { style: {} }, side = { face, name: {}, tag: {} }; return { o: { level: 5, rounds: 2, time: 99 }, started: [], ui: { get: () => ui, set: (p) => { ui = { ...ui, ...p } } }, sound: { say() {}, bell() {}, ui() {}, music: { play() {} } }, hud: { shout() {}, S: [side, { ...side, name: {}, tag: {} }] }, view: { actors: [{}, {}], shatter() { this.broke = (this.broke ?? 0) + 1 }, landed() {} }, input: { read: () => 0, padList: () => [] }, toast() {}, jumped() {}, human: () => () => 0, cpu: () => () => 0, quit(s) { ui = { ...ui, screen: s } }, start(c) { this.started.push(c); ui = { ...ui, screen: 'fight' } } }
}
const toward = ({ w: { s } }) => (s[FB(0) + F.x] < s[FB(1) + F.x] ? 8 : 4)
beforeEach(() => mem.clear())
test('every fighter has a whole story, a rival who agrees, and a line for everybody', () => {
  for (const id of IDS) {
    expect(RIVAL[RIVAL[id]]).toBe(id); for (const part of ['open', 'rival', 'boss', 'end']) { const P = STORY[id][part]; expect(P.length, `${id} ${part}`).toBeGreaterThanOrEqual(2); for (const q of P) { expect(!!q.cap !== !!q.say, `${id} ${part}: one of cap or say`).toBe(true); expect(q.art.length).toBeGreaterThan(0); for (const [who, pose, o] of q.art) { expect(IDS).toContain(who); expect(byId[who].anims[pose], `${who} ${pose}`).toBeTruthy(); if (o?.e) expect(['calm', 'smirk', 'grit', 'shout', 'hurt', 'daze', 'out']).toContain(o.e) } if (q.say) expect(q.art.map((a) => a[0])).toContain(q.say[0]) } }
    for (const other of IDS) expect(quote(id, other).length, `${id} to ${other}`).toBeGreaterThan(5); expect(Object.keys(QUOTES[id])).toContain('any'); expect(LOOKS[id]).toBeTruthy()
  }
})
test('the ladder meets everyone once, the rival second to last and the shadow last', () => {
  for (const id of IDS) for (const base of [1, 5, 9]) { const r = plan(id, base), f = r.filter((q) => q.k !== 'bonus'); expect(f.length).toBe(6); expect(new Set(f.slice(0, 5).map((q) => q.id)).size).toBe(5); expect(f[4]).toMatchObject({ k: 'rival', id: RIVAL[id] }); expect(f[5]).toMatchObject({ k: 'boss', id }); expect(r.some((q) => q.k === 'bonus')).toBe(true); for (const q of f) { expect(q.lv).toBeGreaterThanOrEqual(1); expect(q.lv).toBeLessThanOrEqual(9) } }
})
test('a whole climb: win, fall, get up easier, finish, keep the best score', () => {
  const g = game(), A = new Arcade(g, { ids: ['zuzu'], pals: [2] }), scr = () => g.ui.get().screen; expect(scr()).toBe('scene'); A.next(); expect(scr()).toBe('ladder'); let fell = false
  for (let n = 0; n < 20 && scr() !== 'cleared'; n++) { if (scr() === 'scene') { A.next(); continue } if (scr() === 'ladder') { A.go(); continue } if (scr() === 'fallen') { const lv = A.rungs.at(-1).lv; A.retry(true); expect(A.rungs.at(-1).lv).toBe(lv - 1); expect(g.o.level).toBe(5); continue } const c = g.started.at(-1); if (c.label === 'Bonus stage') { c.onDone({ points: 1000 }); continue } const w = !fell && A.at === 1 ? 1 : 0; if (w) fell = true; c.onDone(w, { w: world(), stats: [{ best: 4 }] }) }
  for (let n = 0; n < 6 && scr() !== 'cleared'; n++) { if (scr() === 'fight') g.started.at(-1).onDone(0, { w: world(), stats: [{ best: 4 }] }); else if (scr() === 'ladder') A.go(); else A.next() }
  expect(scr()).toBe('cleared'); expect(A.falls).toBe(1); expect(g.started.at(-1)).toMatchObject({ ghost: true, song: 'shadow', stage: 'clock' }); expect(JSON.parse(mem.get('awesome-fighter:arcade')).zuzu.score).toBe(A.score)
})
test('survival carries your health and meter from fight to fight', () => {
  const g = game(), S = new Survival(g, { ids: ['wick'], pals: [0] }), w = world(); w.s[FB(0) + F.hp] = 300; w.s[FB(0) + F.meter] = 150; expect(g.started[0].hp).toEqual([100, 100]); g.started[0].onDone(0, { w, cfg: g.started[0], stats: [] }); expect(g.started[1].hp).toEqual([44, 100]); expect(g.started[1].meter).toEqual([150, 0]); expect(g.started[1].ids[1]).not.toBe(g.started[0].ids[1]); g.started[1].onDone(1, { w, cfg: g.started[1], stats: [] }); expect(g.ui.get().screen).toBe('result'); expect(S.wins).toBe(1); expect(JSON.parse(mem.get('awesome-fighter:survival')).wick).toBe(1)
})
test('winner stays on: the winner keeps their side and everyone gets a turn', () => {
  const g = game(), C = new Crowd(g, IDS.map((id, i) => ({ name: `P${i}`, id, pal: 0 }))), seen = new Set(C.seat); for (let n = 0; n < 5; n++) { C.play(); const was = [...C.seat]; g.started.at(-1).onDone(1); expect(C.seat[1]).toBe(was[1]); expect(C.seat[0]).not.toBe(was[0]); C.seat.forEach((x) => seen.add(x)) } expect(seen.size).toBe(6); expect(C.streak).toBe(5); C.play(); g.started.at(-1).onDone(2); expect(C.streak).toBe(5); expect(new Set([...C.seat, ...C.q]).size).toBe(6)
})
test('the bonus stage can be cleared with ordinary combos, by everyone, and ends itself', () => {
  for (const id of IDS) { const g = game(); let done = null; const S = new Bonus(g, { ids: [id, 'mako'], pals: [0, 0], onDone: (x) => { done = x } }); g.session = S; S.ready(); let t = 0; S.me = () => { const q = ++t % 74; return q === 1 ? 16 : q === 12 ? 32 : q === 26 ? 64 : q === 44 ? 128 : q > 58 || q === 0 ? toward(S) : 0 }; for (let i = 0; i < 2200 && !done; i++) S.tick(); expect(done, id).toBeTruthy(); expect(S.broken, `${id} broke`).toBeGreaterThanOrEqual(3); expect(g.view.broke).toBe(S.broken); expect(S.points).toBeGreaterThan(0) } expect(PROPS.length).toBe(8)
})
test('every announcer line the game asks for has a clip', () => {
  const map = JSON.parse(fs.readFileSync('public/voice/lines.json', 'utf8')), need = ['title', 'versus', 'round1', 'round2', 'round3', 'round4', 'round5', 'final', 'fight', 'ko', 'double', 'time', 'draw', 'wins', 'perfect', 'counter', 'parry', 'break', 'super', 'shadow', 'bonus', 'champion', 'next', ...IDS.map((i) => `name_${i}`)]; for (const k of need) { expect(map[k], k).toBeTruthy(); expect(fs.statSync(`public/voice/${map[k]}`).size, k).toBeGreaterThan(4000) }
})
