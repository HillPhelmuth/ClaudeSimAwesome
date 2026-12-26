// The four heroes. Mobility, slam, grapple and glider are shared; weapon, element, abilities and exclusive towers differ.
export const CLASSES = {
  ranger: { name: 'Ranger', who: 'Wren', color: '#6fd08c', hp: 110, blurb: 'Snipes from spires and arches. Deadlier the higher you stand.',
    kit: { lmb: 'Bow: hold to charge', rmb: 'Scope: high-ground sniping', q: 'Pinning Arrow', r: 'Updraft' }, cdQ: 8, cdR: 12, towers: ['ballista', 'net'] },
  warden: { name: 'Warden', who: 'Brakk', color: '#f0a24b', hp: 180, blurb: 'Hammer first. Detonates totems, shatters ice, holds the line.',
    kit: { lmb: 'Hammer combo: third hit is heavy', rmb: 'Throw hammer: it comes back', q: 'Reflecting Bubble', r: 'Chain Pull' }, cdQ: 11, cdR: 9, towers: ['cannon', 'thorn'] },
  alchemist: { name: 'Alchemist', who: 'Sable', color: '#ff6b4a', hp: 120, blurb: 'Oil, then fire. Wakes up broken towers with a thrown flask.',
    kit: { lmb: 'Ember bolts', rmb: 'Oil flask', q: 'Fire Burst', r: 'Overclock Flask' }, cdQ: 7, cdR: 12, towers: ['oil', 'brazier'] },
  storm: { name: 'Stormcaller', who: 'Ilse', color: '#62b6ff', hp: 110, blurb: 'Soaks, freezes and electrifies whole lanes.',
    kit: { lmb: 'Frost shards', rmb: 'Chain lightning', q: 'Flash Freeze', r: 'Rain' }, cdQ: 9, cdR: 14, towers: ['frost', 'tesla'] },
}
export const CLASS_IDS = Object.keys(CLASSES)
