// The first visit to the range, one thing at a time. A step passes when it has been done, however it was done.
const STEPS = [
  { text: 'Press {prone} to lie down. The lower you are, the steadier the rifle.', ok: (g, P) => P.stance === 'prone' && P.busy <= 0 },
  { text: 'Press {scope} to look through the scope, and again to look over it. {knob1} and the wheel change the power.', ok: (g, P) => P.scoped && P.raise > 0.9 },
  { text: 'Hold {run} to hold your breath. The sight settles for a few seconds, then gets worse than before.', ok: (g, P) => P.S.holding && P.S.hold > 1.2 },
  { text: 'Put the centre of the cross on the black of the paper target, 100 metres out, and press {fire}. Fire three.', ok: (g, P, w) => w.shots.filter((s) => s.hits.some((h) => h.part === 'paper')).length >= 3 },
  { text: 'Your shots land off centre. Each number in the scope is 1 mil. Count how many the holes are out, then turn the knobs that far with {up} {down} {wleft} {wright}: ten clicks a mil. Low means up. Fire three more.', ok: (g, P, w, m) => m.goals.find((q) => q.id === 'zero').done },
  { text: 'That is centred. Press {zero} to call these knob settings zero.', ok: (g, P) => P.G.up === 0 && P.G.side === 0 },
  { text: 'Now the steel man on the 400 metre frame. He is 0.76 m tall and measures 1.9 mils: 0.76 × 1000 ÷ 1.9 = 400. Check it with the laser, {laser} then {fire}.', ok: (g) => g.reading && / m$/.test(g.reading.text) },
  { text: 'Hold {card} for your data card. Turn the elevation knob to the number beside 400 metres, set the focus to match with {knob4} and the wheel, and hit him.', ok: (g, P, w, m) => m.goals.find((q) => q.id === 'mil').done },
  { text: 'Point at the 600 metre plate and press {ask}. Your spotter gives distance and wind. Dial the height, then aim into the wind by the card’s wind number times the wind.', ok: (g, P, w, m) => m.goals.find((q) => q.id === 'wind').done },
  { text: 'The quarry blasts about once a minute. Fire at any plate while it still rolls. Down there, nobody would hear you.', ok: (g, P, w, m) => m.goals.find((q) => q.id === 'mask').done },
]
export function lessonOf(g) {
  if (g.lesson < 0 || g.mission?.id !== 'range') return null; const P = g.w.player, m = g.mission; while (g.lesson < STEPS.length && STEPS[g.lesson].ok(g, P, g.w, m)) g.lesson++
  if (g.lesson >= STEPS.length) { g.lesson = -1; g.save.taught = true; g.setOpt({}); g.tell('That is all the range can teach. Leave from the pause menu when you are ready.'); return null } return { i: g.lesson, n: STEPS.length, text: STEPS[g.lesson].text }
}
