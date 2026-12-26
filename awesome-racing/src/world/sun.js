// Where the sun stands over Monterey, California: local clock time, 36.6 degrees north. +x is east and +z is south.
export function sunAt(hour, day = 285) {
  const lat = 0.6385, dec = -0.4093 * Math.cos((2 * Math.PI * (day + 10)) / 365), ha = ((hour - 12.87) / 12) * Math.PI
  const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)
  const west = Math.cos(dec) * Math.sin(ha), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha)
  const l = Math.hypot(west, up, north) || 1
  return [-west / l, up / l, -north / l]
}
