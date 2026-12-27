// Six short lessons. Each is a real match on a real map without rules for winning, and a list of steps: what to do, where,
// and how the game notices that it was done. [name] in a text becomes the key that is set for it.
import { BUILDINGS } from '../content/buildings.js'
import { UNITS } from '../content/units.js'
import { canPlace, setupBuilding } from '../sim/build.js'
import { plan, tickHeat } from '../sim/cells.js'
import { run } from '../sim/commands.js'
import { makeUnit } from '../sim/units.js'

const my = (w, t) => w.s.units.filter((u) => u.team === 0 && !u.dead && (!t || u.t === t)), foes = (w) => w.s.units.filter((u) => u.team === 1 && !u.dead), blds = (w, t) => w.s.blds.filter((b) => b.team === 0 && b.t === t && b.done && !b.dead)
const dist = (a, x, z) => Math.sqrt((a.x - x) ** 2 + (a.z - z) ** 2)
const put = (w, team, list, x, z, hd = 0) => { let i = 0; const out = []; for (const t in list) for (let k = 0; k < list[t]; k++, i++) out.push(makeUnit(w, t, team, x + ((i % 4) - 1.5) * 4, z + Math.floor(i / 4) * 4, { hd })); return out }
const order = (w, team, units, c) => run(w, { p: team, ids: units.map((u) => u.id), ...c })
const has = (g, f) => [...g.sel].some((id) => { const e = g.w.ent(id); return e && f(e) })
const sky = (w, k, wait, dur) => { w.s.wx.list = []; plan(w, k, wait, dur) }
// whatever an earlier step should have built, in case it was skipped: finished, on the nearest free place
function need(w, t, x, z) {
  if (blds(w, t).length) return; const d = BUILDINGS[t]; for (const e of w.s.blds) if (e.team === 0 && e.t === t && !e.done) return; let best = null, bd = 1e9; const X = x / 2 - d.w / 2, Z = z / 2 - d.h / 2
  for (let j = -16; j <= 16; j++) for (let i = -16; i <= 16; i++) w.s.g.seen[w.g.cell(x + i * 2, z + j * 2)] |= 1
  for (let cz = Math.round(Z) - 14; cz <= Z + 14; cz++) for (let cx = Math.round(X) - 14; cx <= X + 14; cx++) { const D = (cx - X) ** 2 + (cz - Z) ** 2; if (D < bd && canPlace(w, 0, t, cx, cz) === true) { bd = D; best = [cx, cz] } }
  if (best) { const b = setupBuilding(w, t, 0, best[0], best[1], 0, true); if (d.trap) b.hid = 1; tickHeat(w) }
}
// was an order like this given since the step began?
const did = (g, L, f) => g.match.log.some(([t, c]) => t > L.tick && c.some((q) => q.p === 0 && f(q)))
const world = (f, more = {}, foe = 'foundry') => ({ map: 'bridge', seed: 11, mode: { k: 'yard', calm: 1 }, teams: [{ f, ally: 0, ...more }, { f: foe, ally: 1, empty: 1, hero: null, name: 'Raiders' }] })

const lodge = (w) => { need(w, 'lodge', 60, 130) }

export const LESSONS = [
  { id: 'first', name: 'First steps', desc: 'Camera, selecting, moving and attacking', opts: world('foundry', { empty: 1, hero: null }), at: [96, 70],
    setup(w) { put(w, 0, { rifles: 4, shield: 2 }, 96, 70) },
    end: 'That is the whole grammar: select, right-click, attack-move. Everything else is knowing when.',
    steps: [
      { say: 'Look around first. Move the camera with [up] [left] [down] [right], by pushing the pointer against the edge of the window, or by dragging with the middle mouse button.', begin(w, g, L) { L.x = g.scene.to.x; L.z = g.scene.to.z }, done: (w, g, L) => dist(g.scene.to, L.x, L.z) > 22 },
      { say: 'Turn the mouse wheel to come closer or see more.', begin(w, g, L) { L.d = g.scene.to.dist }, done: (w, g, L) => Math.abs(g.scene.to.dist - L.d) > 9 },
      { say: 'Your six squads stand at the mark. Click one of them.', at: () => [96, 72], done: (w, g) => g.sel.size > 0 },
      { say: 'Now hold the left button down and draw a box around all six.', at: () => [96, 72], done: (w, g) => g.sel.size >= 6 },
      { say: 'Send them to the mark with a right click. They arrive in formation: shields in front, rifles behind.', at: () => [86, 26], done: (w) => my(w).filter((u) => dist(u, 86, 26) < 13).length >= 5 },
      { say: 'Hold the right button and drag to decide how wide the line is and which way it faces. That matters: hits from the side and from behind hurt more.', done: (w, g, L) => did(g, L, (c) => c.k === 'move' && c.wide > 0) },
      { say: 'Press [Ctrl]+[1] to remember this group. From then on [1] selects it, and pressing it twice jumps there.', done: (w, g) => g.groups[1].length > 1 },
      { say: 'Raiders at the mark. Press the button Attack-move at the bottom right, then click beyond them: your people stop and fight whatever they meet. A plain right click would just walk.', at: () => [34, 84], begin(w) { put(w, 1, { axe: 2, skier: 1 }, 34, 84, 1.5) }, done: (w) => !foes(w).length },
    ] },
  { id: 'foundry', name: 'The Foundry', desc: 'A furnace that must never go out', opts: world('foundry', { hero: null }), at: [44, 146],
    setup(w) { Object.assign(w.s.teams[0], { res: [1100, 700], want: 8 }) },
    end: 'Trucks are your weak spot, and everybody knows it. Give the road a tower, a wall or a patrol. If the furnace runs out of coal, the heat ring shrinks to half.',
    steps: [
      { say: 'Your Stokers already mine by themselves. Open the Economy panel with [economy]: here you set how many you want and how much coal they bring. The furnace burns coal all the time.', done: (w, g) => g.store.get().panel === 'economy' },
      { say: 'Everything must stand inside the heat ring. Build a Heat Relay at the mark to carry the heat up the hill. The nearest workers go and do it.', at: () => [70, 142], done: (w) => blds(w, 'relay').length > 0 },
      { say: 'There is a second iron vein on the hill. It is too far to carry, so build a Depot next to it.', begin: (w) => need(w, 'relay', 70, 142), at: () => [90, 132], done: (w) => blds(w, 'depot').length > 0 },
      { say: 'Select a few Stokers and right-click the iron at the mark. They will drop it at the Depot.', begin: (w) => need(w, 'depot', 90, 132), at: () => [96, 124], done: (w) => blds(w, 'depot').some((b) => b.store[0] > 0) },
      { say: 'Iron in a Depot is worth nothing yet. Select the Depot and train a Fuel Truck: it drives the load to the furnace, back and forth, by itself.', begin(w) { need(w, 'depot', 90, 132); const b = blds(w, 'depot')[0]; if (b && !b.store[0]) b.store[0] = 60 }, at: (w) => blds(w, 'depot')[0], done: (w) => my(w, 'truck').length > 0 },
      { say: 'Wait for the first delivery, and meanwhile build a Barracks anywhere in the heat ring.', begin(w) { if (!my(w, 'truck').length) put(w, 0, { truck: 1 }, 60, 146) }, done: (w) => w.s.teams[0].stat.supply > 0 && blds(w, 'barracks').length > 0 },
      { say: 'Select the Barracks and train Rifles. Repeat keeps them coming for as long as you can pay and have room; a Bunkhouse makes room for 12 more.', begin: (w) => need(w, 'barracks', 50, 158), at: (w) => blds(w, 'barracks')[0], done: (w) => my(w, 'rifles').length > 0 },
      { say: 'Drag out a Plate Wall of at least five pieces, still inside the heat ring.', done: (w) => blds(w, 'steelwall').length >= 5 },
      { say: 'Click one finished piece and turn it into a Gate: it opens for you and nobody else. A Firing Step or Heat Pipe goes in the same way. Double-click selects the whole wall.', begin: (w) => need(w, 'steelwall', 58, 158), at: (w) => blds(w, 'steelwall')[0], done: (w) => blds(w, 'steelwall').some((b) => b.mod) },
    ] },
  { id: 'command', name: 'Fighting well', desc: 'Your commander, flanks, bracing and vents', opts: world('foundry', { hero: 'voss' }), at: [58, 112],
    setup(w) { const T = w.s.teams[0]; T.res = [900, 500]; T.pts = 1; put(w, 0, { shield: 2, rifles: 5, mortar: 1 }, 58, 110, 2.4); const h = w.ent(T.hero.id); h.x = 62; h.z = 104 },
    end: 'Your commander gains experience from every fight nearby. A fallen commander comes back at the main building after a while, so spend her courage, but not for nothing.',
    steps: [
      { say: 'This is Marshal Voss, your commander. Select her with [hero].', at: (w) => w.ent(w.s.teams[0].hero.id), done: (w, g) => has(g, (e) => UNITS[e.t]?.hero) },
      { say: 'Every level brings a point for one of three doctrines. Open them with [doctrine] and take the first step of whichever you like.', done: (w) => w.s.teams[0].doc.some((d) => d > 0) },
      { say: 'Raiders have camped at the mark. Select Voss, press Creeping Barrage and click on them: the shells walk forward in a line. Then finish them off.', at: () => [96, 84], begin(w) { put(w, 1, { axe: 3 }, 96, 84, -2) }, done: (w, g, L) => did(g, L, (c) => c.k === 'cast') && !foes(w).length },
      { say: 'Shieldbearers. From the front almost nothing gets through. Leave a few people in front of them and walk the others around: hits from the side and behind count in full.', at: () => [100, 62], begin(w) { order(w, 1, put(w, 1, { shield: 3 }, 100, 62, -0.6), { k: 'hold' }) }, done: (w) => !foes(w).length },
      { say: 'Riders! They come from the mark, and a charge breaks a loose line. Face them, select your Rifles and press Brace when they are close.', at: () => [40, 60], begin(w, g, L) { if (my(w, 'rifles').length < 3) put(w, 0, { rifles: 4 }, 92, 66, -1.6); L.n = put(w, 1, { lancer: 3 }, 26, 52, 1.6); const m = my(w, 'rifles')[0]; order(w, 1, L.n, { k: 'amove', x: m.x, z: m.z }) }, tick(w) { if (w.s.tick % 60 === 0) { const f = foes(w).filter((u) => !u.o), m = my(w, 'rifles')[0] ?? my(w)[0]; if (f.length && m) order(w, 1, f, { k: 'amove', x: m.x, z: m.z }) } }, done: (w) => !foes(w).length },
      { say: 'The mark is a heat vent. Whoever holds more of them wears down the other side’s resolve, and that alone can win a match. Stand on it until it is yours.', at: () => [100, 44], done: (w) => w.s.vents[1].own === 0 },
      { say: 'Plans change. In the doctrine panel [doctrine], Pivot gives every point back for a price, so you can spend them on something else. Try it.', done: (w) => w.s.teams[0].pivot > 0 },
    ] },
  { id: 'winter', name: 'The winter', desc: 'Storms, ice, fire, traps and bridges', opts: world('foundry', { empty: 1, hero: null }), at: [112, 152],
    setup(w) { w.s.teams[0].res = [600, 300]; w.s.nodes.forEach((n) => { n.amt = Math.min(n.amt, 1) }); put(w, 0, { rifles: 4, flamer: 2, engineer: 2 }, 104, 190); setupBuilding(w, 'brazier', 0, 55, 88, 0, true) },
    end: 'The forecast at the top is the most important thing on the screen. Whoever plans for the next storm wins the one after it.',
    steps: [
      { say: 'The bar at the top shows the weather to come. A blizzard is on its way. Bring everyone to the Brazier at the mark and stay there: near a fire nobody freezes, and people who stand close together keep warm longer.', at: () => [111, 177], begin(w) { sky(w, 'blizzard', 30, 40) }, done: (w) => w.s.wx.k === 'blizzard' && my(w).every((u) => dist(u, 111, 177) < 12) },
      { say: 'The storm passes and a deep freeze follows. The river turns into a road. Cross it at the mark. People can walk on ice long before machines can.', at: () => [168, 200], begin(w) { sky(w, 'freeze', 1, 900); w.s.wx.k = 'clear'; const { ice } = w.s.g; for (let i = 0; i < ice.length; i++) if (w.m.kind[i] === 1) ice[i] = 58 }, done: (w) => my(w).filter((u) => u.x > 164).length >= 6 },
      { say: 'Somebody is hiding in that forest. Select the Flame Crews, press Firebreak and click on the trees. Fire runs with the wind and drives everyone out, so keep your own people back.', at: () => [186, 88], begin(w, g, L) { L.trees = trees(w); order(w, 1, put(w, 1, { axe: 2 }, 184, 86), { k: 'hold' }) }, done: (w, g, L) => trees(w) < L.trees - 6 && !foes(w).length },
      { say: 'More of them will come down this road. Select the Engineers, open Build and bury a Mine right at the mark.', at: () => [200, 124], done: (w) => blds(w, 'mine').length > 0 },
      { say: 'Stand back and watch. Nobody sees a trap unless they bring scouts or engineers.', at: () => [200, 124], begin(w, g, L) { need(w, 'mine', 200, 124); const m = blds(w, 'mine')[0]; L.m = m.id; order(w, 1, put(w, 1, { axe: 2 }, m.x + 34, m.z - 4, -1.6), { k: 'move', x: m.x, z: m.z }) }, tick(w, g, L) { const m = w.ent(L.m); if (m && w.s.tick % 80 === 0) order(w, 1, foes(w), { k: 'move', x: m.x, z: m.z }) }, done: (w, g, L) => !w.ent(L.m) },
      { say: 'Now cut the road behind you. Select an Engineer, press Demolition Charge and click on the bridge. It blows after four seconds, so do not stand on it. Workers can rebuild it later.', at: () => [150, 144], done: (w) => w.s.bridges[0].hp <= 0 },
    ] },
  { id: 'drift', name: 'The Drift Clans', desc: 'Nothing has to stay where it is', opts: world('drift', { hero: null }), at: [44, 146],
    setup(w) { w.s.teams[0].res = [1300, 500]; setupBuilding(w, 'tradesled', 0, 26, 58, 0, true) },
    end: 'Loot, veterans and storms carry the Clans. Never fight for ground: pack up, be somewhere else, and come back with the next blizzard.',
    steps: [
      { say: 'Your herds graze by themselves. Every building arrives as a sled: select the Hearth and order a War Lodge.', at: () => [40, 144], done: (w) => w.s.units.some((u) => u.team === 0 && u.pack?.t === 'lodge') || blds(w, 'lodge').length > 0 },
      { say: 'The sled is ready. Select it, press Set up the War Lodge and choose a place. Anywhere you like, not only at home.', begin(w) { if (!my(w).some((u) => u.pack) && !blds(w, 'lodge').length) put(w, 0, { sled: 1 }, 52, 146)[0].pack = { t: 'lodge', hp: 1 } }, at: (w) => my(w).find((u) => u.pack), done: (w) => blds(w, 'lodge').length > 0 },
      { say: 'Goods come from trade. Select the Trade Sled at the mark and train a Caravan. It finds its way to the town and back, and longer roads pay more.', at: (w) => blds(w, 'tradesled')[0], done: (w) => my(w, 'caravan').some((u) => u.load > 0) },
      { say: 'Meanwhile the War Lodge can gather raiders. Train two groups of Skiers.', begin: lodge, at: (w) => blds(w, 'lodge')[0], done: (w) => my(w, 'skier').length >= 2 },
      { say: 'When the grass is gone or the enemy is near, you move. Select the War Lodge and press Pack up.', begin: lodge, at: (w) => blds(w, 'lodge')[0], done: (w) => my(w).some((u) => u.pack?.t === 'lodge') },
      { say: 'These lancers are yours. Riflemen stand at the mark: send the lancers in with an attack, and press Charge when they are close. Hit them from the side.', at: () => [92, 74], begin(w) { put(w, 0, { lancer: 4 }, 60, 104, 2.2); order(w, 1, put(w, 1, { rifles: 2 }, 92, 74, 0.6), { k: 'hold' }) }, tick(w) { if (!my(w, 'lancer').length) put(w, 0, { lancer: 4 }, 60, 104, 2.2) }, done: (w, g, L) => !foes(w).length && did(g, L, (c) => c.k === 'cast') },
    ] },
  { id: 'bloom', name: 'The Bloom', desc: 'No workers, no roads, only ground', opts: world('bloom', { hero: null }), at: [44, 146],
    setup(w) { w.s.teams[0].res = [1100, 300]; put(w, 1, { axe: 3 }, 74, 118).forEach((u) => { u.hp = 1 }) },
    end: 'Cut a vein, and everything beyond it withers. That goes for you too: lay two veins to anything you want to keep, and warm them with an Ember Sac when it freezes.',
    steps: [
      { say: 'Biomass comes from the ground you cover. Build a Root Node at the edge of your growth. No worker is needed, it simply grows.', at: () => [56, 146], done: (w) => blds(w, 'node').length > 0 },
      { say: 'Buildings grow anywhere on living growth. Place a Brood Pod.', at: () => [46, 134], done: (w) => blds(w, 'pod').length > 0 },
      { say: 'Select the Pod and choose Nibblers. It will hatch them without stopping until you choose something else.', begin: (w) => need(w, 'pod', 46, 134), at: (w) => blds(w, 'pod')[0], done: (w) => blds(w, 'pod').some((b) => b.strain === 'nibblers') },
      { say: 'Four broods will do. Set a meeting place for them: with the Pod selected, right-click anywhere.', done: (w) => my(w, 'nibblers').length >= 4 && blds(w, 'pod').some((b) => b.rally) },
      { say: 'Wounded raiders rest at the mark. Send the Nibblers with Attack-move. What they leave behind is food.', at: () => [74, 118], done: (w) => !foes(w).length },
      { say: 'Essence comes from the dead, from wrecks and from forests. Grow a Digester; it dissolves whatever lies near it, trees too.', done: (w) => blds(w, 'digester').length > 0 },
      { say: 'Keep spreading: cover twice as much ground as you began with. Creepers can walk ahead and take root wherever they stand.', begin(w, g, L) { L.c = Math.max(L.c0 * 2, 0) }, done: (w, g, L) => w.s.teams[0].cover >= L.c },
    ] },
]
const trees = (w) => { let n = 0; for (let z = 36; z < 52; z++) for (let x = 84; x < 100; x++) if (w.s.g.tree[z * w.m.W + x]) n++; return n }

export class Lesson {
  constructor(id, w) { this.def = LESSONS.find((l) => l.id === id); this.i = -1; this.tick = 0; this.wait = 0; this.over = false; this.def.setup(w); this.c0 = Math.max(200, w.s.teams[0].cover) }
  get step() { return this.def.steps[this.i] }
  where(w) { const p = this.step?.at?.(w); return p ? (Array.isArray(p) ? p : [p.x, p.z]) : null }
  next(g) { this.i++; this.tick = g.w.s.tick; if (this.step) this.step.begin?.(g.w, g, this); else this.over = true }
  // returns true when a step has just been finished
  look(g) { const w = g.w; if (this.i < 0) { this.next(g); return true } if (this.over) return false; this.step.tick?.(w, g, this); if (!this.step.done(w, g, this)) return false; this.next(g); return true }
}

