// How each run is graded on the signs, the map and the speed disc.
export const RUNS = { backbone: 'red', longway: 'blue', lantern: 'blue', parkway: 'park', parkout: 'blue', corvane: 'free', westface: 'free', eastspine: 'free', hush: 'free' }
export const SPOT_GRADE = { longway: 'blue', corvane: 'free', westface: 'free', eastspine: 'free', top: 'red', hush: 'free', mid: 'blue', park: 'park', village: 'street', base: 'blue' }
const ZONES = { Backbone: 'red', 'The Long Way': 'blue', 'Lantern Run': 'blue', Parkway: 'park', 'Park Exit': 'blue', 'Terrain Park': 'park', Village: 'street' }
export const zoneGrade = (z) => ZONES[z] ?? 'free'
export const SNOW = { groomed: 'Corduroy', powder: 'Fresh powder', ice: 'Ice', slush: 'Slush', rock: 'Rock', hard: 'Wind-packed' }
const PAD = { left: 'Left stick', right: 'Left stick', point: 'Left stick up', brake: 'Left stick down', pop: 'RT', grabF: 'LB', grabB: 'RB', interact: 'A', camera: 'Y', retry: 'B', mark: 'X', replay: 'D-pad down', map: 'View', look: 'LT + right stick', wave: 'D-pad up', horn: 'D-pad right', body: 'Right stick' }
export const padName = (a) => PAD[a] ?? a
