// The first visit to the range, one thing at a time. A step passes when it has been done, however it was done.
const goal = (id) => (g, P, w, m) => m.goals.find((q) => q.id === id).done, low = (P) => (P.stance === 'prone' ? '' : 'Lie down first with {prone}: standing, nobody can hold it still. ')
const unit = (G) => (G.scope.unit === 'mil' ? { k: 1, name: 'mils', per: 10 } : { k: 3.43775, name: 'minutes', per: 4 })
// where the last three went, and what is left to turn
function correct(g, P, w, m) {
  const G = P.G, U = unit(G), q = m.fix, off = (v, a, b) => (Math.abs(v) < 0.05 ? '' : `${Math.abs(v * U.k).toFixed(1)} ${U.name} ${v > 0 ? a : b}`); if (!q) return `${low(P)}Fire three at the red dot.`
  const up = q.knob - G.up, side = q.side - G.side, turn = [up && `${up > 0 ? '{up} up' : '{down} down'} ${Math.abs(up)}`, side && `${side > 0 ? '{wright} right' : '{wleft} left'} ${Math.abs(side)}`].filter(Boolean).join(', '), where = [off(q.right, 'right', 'left'), off(q.up, 'high', 'low')].filter(Boolean).join(' and ')
  return turn ? `Your three landed ${where} of the red dot. The rings are 1 and 2 mils from it, like the numbers in the scope. Move your shots back with the knobs, ${U.per} clicks to ${U.k > 1 ? 'a minute' : 'a mil'}. Clicks still to turn: ${turn}.` : `${low(P)}The knobs are right now and the old holes are pasted over. Fire three more at the red dot.`
}
const lead = (g, P) => { const r = P.G.card(g.w.env, P.p[1], 350).find((q) => q.range === 300), t = r?.t ?? 0.4, U = unit(P.G); return `The orange man to the left, at 300 metres, walks on a rail, 1.4 metres a second. Your bullet needs ${t.toFixed(1)} seconds, so he gets ${(1.4 * t).toFixed(1)} metres further: ${((1.4 * t * U.k) / 0.3).toFixed(1)} ${U.name}. Dial ${((r?.up ?? 0) * U.k).toFixed(1)} up, aim that far ahead of his chest, and hit him while he walks.` }
const STEPS = [
  { text: 'Press {prone} to lie down. The lower you are, the steadier the rifle.', ok: (g, P) => P.stance === 'prone' && P.busy <= 0 },
  { text: 'Press {scope} to look through the scope, and again to look over it. {knob1} and the wheel change the power.', ok: (g, P) => P.scoped && P.raise > 0.9 },
  { text: 'Hold {run} to hold your breath. The sight settles for a few seconds, then gets worse than before.', ok: (g, P) => P.S.holding && P.S.hold > 1.2 },
  { text: 'Find the paper man a little to the left, 100 metres out. He is blurred, because the scope is focused further away. Press {knob4} and turn the wheel until he is sharp: Focus will read about 100.', ok: (g, P) => P.scoped && P.G.focus > 82 && P.G.focus < 122 },
  { text: (g, P) => `${low(P)}Put the centre of the cross on the red dot on his chest and press {fire}. Fire three. Every hit leaves a yellow mark.`, ok: (g, P, w, m) => !!m.fix || goal('zero')(g, P, w, m) },
  { text: correct, ok: goal('zero') },
  { text: 'That is centred. Press {zero} to call these knob settings zero.', ok: (g, P) => P.G.up === 0 && P.G.side === 0 },
  { text: 'Now the pale steel man at 400 metres, to the right. He is 1.8 m tall and measures 4.5 mils from heel to crown: 1.8 × 1000 ÷ 4.5 = 400. Check it with the laser, {laser} then {fire}.', ok: (g) => g.reading && / m$/.test(g.reading.text) },
  { text: (g, P) => `${low(P)}Put the laser away and look through the scope. He is blurred now: {knob4} and the wheel until he is sharp. Hold {card} for your data card, turn the elevation to the number beside 400, and hit him. He falls, and gets up again.`, ok: goal('mil') },
  { text: lead, ok: goal('walk') },
  { text: 'Point at the pale man at 600 metres and press {ask}. Your spotter gives distance and wind. Dial the height, then aim into the wind by the card’s wind number times the wind.', ok: goal('wind') },
  { text: 'The quarry blasts about once a minute. Fire at any man while it still rolls. Down there, nobody would hear you.', ok: goal('mask') },
]
export function lessonOf(g) {
  if (g.lesson < 0 || g.mission?.id !== 'range') return null; const P = g.w.player, m = g.mission; while (g.lesson < STEPS.length && STEPS[g.lesson].ok(g, P, g.w, m)) g.lesson++
  if (g.lesson >= STEPS.length) { g.lesson = -1; g.save.taught = true; g.setOpt({}); g.tell('That is all the range can teach. The orange men at 200, 500, 700 and 900 metres are yours to practise on.'); return null } const t = STEPS[g.lesson].text; return { i: g.lesson, n: STEPS.length, text: typeof t === 'function' ? t(g, P, g.w, m) : t }
}
