// The air a bullet flies through: density and speed of sound from temperature, pressure, humidity and height.
export const ICAO = { tempC: 15, hPa: 1013.25, humidity: 0 }
export function vapour(tC) { return 6.1121 * Math.exp(((18.678 - tC / 234.5) * tC) / (257.14 + tC)) } // saturation pressure, hPa
export function density({ tempC, hPa, humidity = 0 }) {
  const T = tempC + 273.15, pv = humidity * vapour(tempC), pd = hPa - pv
  return (pd * 100) / (287.058 * T) + (pv * 100) / (461.495 * T)
}
export function soundSpeed({ tempC, hPa, humidity = 0 }) {
  const x = (humidity * vapour(tempC)) / hPa // vapour is lighter, so damp air is a touch faster
  return 331.3 * Math.sqrt(1 + tempC / 273.15) * (1 + 0.16 * x)
}
// pressure at height `alt` when the sea-level reading is hPa
export const pressureAt = (alt, hPa = 1013.25, tempC = 15) => hPa * Math.pow(1 - (0.0065 * alt) / (tempC + 273.15 + 0.0065 * alt), 5.257)
export function airAt(weather, alt = 0) { const a = { tempC: weather.tempC, hPa: pressureAt(alt, weather.seaHPa ?? 1013.25, weather.tempC), humidity: weather.humidity ?? 0.6 }; return { ...a, rho: density(a), c: soundSpeed(a) } }
