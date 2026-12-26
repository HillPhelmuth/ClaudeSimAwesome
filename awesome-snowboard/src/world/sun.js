// Where the sun stands: hour 0 to 24 at 46.5 degrees north, late winter by default. +x is east and +z is south.
export function sunAt(hour, day = 66) {
  const lat = 0.8116, dec = -0.4093 * Math.cos((2 * Math.PI * (day + 10)) / 365), ha = ((hour - 12.4) / 12) * Math.PI, sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha), e = Math.cos(dec) * Math.sin(ha), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha), l = Math.hypot(e, sy, n) || 1
  return [-e / l, sy / l, -n / l]
}
