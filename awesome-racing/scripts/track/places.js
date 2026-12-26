// The real places in the game, and where their public survey data comes from.
// Everything is worked out in UTM zone 10N (EPSG:26910), in metres, then shifted so `origin` is 0,0.
export const PLACES = {
  laguna: {
    name: 'Laguna Seca',
    epsg: 26910,
    // lon/lat box: west, south, east, north
    box: [-121.7655, 36.5755, -121.7425, 36.5945],
    lidar: 'CA_AZ_FEMA_R9_Lidar_2017_D18',
    lidarBox: [-121.760, 36.579, -121.746, 36.591], // the circuit itself: 4 tiles, about 160 MB
    lidarMax: 170,
    osm: '["highway"="raceway"]',
    photo: 0.6,
    loop: true,
    start: 2985, // metres along the baked line: the painted line by the pits
  },
  bigsur: {
    name: 'Big Sur',
    epsg: 26910,
    box: [-121.9120, 36.3050, -121.8800, 36.3850],
    lidar: 'CA_AZ_FEMA_R9_Lidar_2017_D18',
    lidarBox: [-121.9120, 36.3050, -121.8800, 36.3850],
    lidarMax: 1200,
    corridor: 40, // metres either side of the road that the lidar must cover
    dem: 2,
    osm: '["highway"~"^(primary|trunk)$"]',
    photo: 1.0,
    photoSize: [2048, 5120],
    lane: 3.9,
    widths: [3.75, 5.6],
    scrub: 1.1,
    sea: 0.9, // mean sea level here, in the survey's own height system
    tallest: 45,
    loop: false,
    // Rocky Creek to Point Sur, southbound, with the ocean on the right
    from: [-121.9001, 36.3839], to: [-121.8865, 36.3101],
    bridges: { 'Rocky Creek Bridge': { kind: 'arch', span: 73, rise: 24 }, 'Bixby Creek Bridge': { kind: 'arch', span: 97.5, rise: 36.6 }, 'Cabrillo Highway': { kind: 'girder', span: 15 } },
  },
}

// WGS84/GRS80 lon, lat in degrees to UTM metres. Good to a few millimetres inside the zone.
export function utm(lon, lat, zone = 10) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), rad = Math.PI / 180
  const phi = lat * rad, dl = (lon - (zone * 6 - 183)) * rad
  const s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi)
  const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = dl * c
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi
    - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi)
    - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi))
  return [
    500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120),
    k0 * (M + N * t * (A * A / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720)),
  ]
}

// Lambert conformal conic back to lon, lat. Constants come from the lidar file's own coordinate note.
export function lambert({ lat0, lon0, sp1, sp2, fe, fn, unit }) {
  const rad = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, e = Math.sqrt(f * (2 - f))
  const m = (p) => Math.cos(p) / Math.sqrt(1 - (e * Math.sin(p)) ** 2)
  const t = (p) => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2)
  const p1 = sp1 * rad, p2 = sp2 * rad, n = (Math.log(m(p1)) - Math.log(m(p2))) / (Math.log(t(p1)) - Math.log(t(p2)))
  const F = m(p1) / (n * t(p1) ** n), r0 = a * F * t(lat0 * rad) ** n
  return (X, Y) => {
    const x = (X - fe) * unit, y = r0 - (Y - fn) * unit, r = Math.sign(n) * Math.hypot(x, y), T = (r / (a * F)) ** (1 / n)
    let p = Math.PI / 2 - 2 * Math.atan(T)
    for (let i = 0; i < 6; i++) p = Math.PI / 2 - 2 * Math.atan(T * ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2))
    return [Math.atan2(x, y) / n / rad + lon0, p / rad]
  }
}

export function utmBox([w, s, e, n]) {
  const p = [utm(w, s), utm(e, s), utm(w, n), utm(e, n)]
  const x = p.map((q) => q[0]), y = p.map((q) => q[1])
  const snap = (v, up) => (up ? Math.ceil(v / 16) : Math.floor(v / 16)) * 16
  return [snap(Math.min(...x)), snap(Math.min(...y)), snap(Math.max(...x), true), snap(Math.max(...y), true)]
}
