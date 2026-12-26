// Gear changes rules, never percentages. `for` limits an item to one class; everything else affects towers.
export const ITEMS = {
  mirrorwall: { name: 'Mirror Plating', slot: 'tower', icon: 'mirror', text: 'Barricades and Repulsor Walls bounce enemy shots back at four times the force.' },
  gravitycannon: { name: 'Singularity Shot', slot: 'tower', icon: 'well', text: 'Cannon and Quake shells open a gravity well that drags enemies in, then bursts.' },
  spidermount: { name: 'Spider Mounts', slot: 'tower', icon: 'spider', text: 'Any tower can be built on any floor, wall or ceiling.' },
  twinsoul: { name: 'Twin Soul Keystone', slot: 'tower', icon: 'twin', text: 'Fused towers also keep both of their original attacks.' },
  fence: { name: 'Fencepost Coils', slot: 'tower', icon: 'fence', text: 'Coils that can see each other string a live wire between them.' },
  nomad: { name: "Nomad's Harness", slot: 'tower', icon: 'pack', text: 'Carry one tower on your back (V on a tower). It keeps firing.' },
  coldfire: { name: 'Coldfire Coals', slot: 'tower', icon: 'coldfire', text: 'Braziers throw freezing flame instead of burning flame.' },
  martyr: { name: "Martyr's Fuse", slot: 'tower', icon: 'fuse', text: 'A destroyed tower explodes and drops its whole cost as scrap.' },
  echototem: { name: 'Echo Drum', slot: 'tower', icon: 'echo', text: 'Detonating a Shock Totem sets off every other totem nearby, one after another.' },
  chromatic: { name: 'Chromatic Prism', slot: 'tower', icon: 'chroma', text: 'Prisms turn your split shots into fire, frost and lightning.' },
  springnet: { name: 'Spring Nets', slot: 'tower', icon: 'spring', text: 'Drop Nets fling enemies at the ceiling instead of pinning them.' },
  thornbloom: { name: 'Thornbloom', slot: 'tower', icon: 'bloom', text: 'Enemies that die on thorns grow a flower that shoots.' },

  ricochet: { name: 'Glasswing Arrows', slot: 'hero', for: 'ranger', icon: 'ricochet', text: 'Arrows that hit a frozen enemy ricochet to the next one.' },
  windwake: { name: 'Windwake Quiver', slot: 'hero', for: 'ranger', icon: 'wind', text: 'Fully charged arrows raise an updraft where they land. Ride it, or throw enemies with it.' },
  decoy: { name: 'Decoy Fletching', slot: 'hero', for: 'ranger', icon: 'decoy', text: 'Pinning Arrow plants a lure that enemies stop to attack.' },
  orbithammer: { name: 'Moon-Bound Hammer', slot: 'hero', for: 'warden', icon: 'orbit', text: 'A second hammer orbits you. It counts as a heavy hit on anything, totems included.' },
  quakestep: { name: 'Quakestep Greaves', slot: 'hero', icon: 'quake', text: 'Your slams crack open an updraft.' },
  aegis: { name: 'Aegis of Return', slot: 'hero', for: 'warden', icon: 'aegis', text: 'Reflecting Bubble stores what it blocks and releases it as a shockwave.' },
  leakyglider: { name: 'Leaky Glider', slot: 'hero', for: 'alchemist', icon: 'leak', text: 'Gliding drips oil on everything below.' },
  volatile: { name: 'Volatile Mixture', slot: 'hero', for: 'alchemist', icon: 'mine', text: 'Oil flasks leave a charge that blows up when fire reaches it.' },
  livingember: { name: 'Living Ember', slot: 'hero', icon: 'ember', text: 'Enemies that die burning explode and pass the fire on.' },
  hailwalker: { name: 'Hailwalker Boots', slot: 'hero', for: 'storm', icon: 'ice', text: 'Dashing leaves a trail of ice. Knocked enemies slide a long way on it.' },
  thunderhead: { name: 'Thunderhead', slot: 'hero', for: 'storm', icon: 'cloud', text: 'Your Rain also calls down lightning.' },
  shatterstep: { name: 'Shatterstep', slot: 'hero', for: 'storm', icon: 'step', text: 'Flash Freeze first blinks you to where you aim.' },
}
export const ITEM_IDS = Object.keys(ITEMS)
