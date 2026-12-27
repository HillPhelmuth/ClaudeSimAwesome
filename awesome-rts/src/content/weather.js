// What the sky can do. temp in degrees, sight as a share of normal, wind as strength.
export const WEATHER = {
  clear: { name: 'Clear', temp: -6, sight: 1, wind: 0.35, snow: 0, desc: 'Cold, but nobody freezes.' },
  snow: { name: 'Snowfall', temp: -10, sight: 0.9, wind: 0.5, snow: 2, desc: 'Snow piles up. Skis and sleds love it, boots do not.' },
  blizzard: { name: 'Blizzard', temp: -23, sight: 0.55, wind: 1, snow: 4, desc: 'Nobody sees far and everybody away from heat loses warmth. Huddle, or get to a fire.' },
  freeze: { name: 'Deep freeze', temp: -35, sight: 1, wind: 0.2, snow: 0, desc: 'Rivers turn to roads. Vehicles burn fuel three times as fast.' },
  thaw: { name: 'Thaw', temp: 7, sight: 1, wind: 0.4, snow: -4, desc: 'Ice breaks, snow walls melt, sleds bog down and the Bloom surges.' },
}
// how soon a change is announced
export const NOTICE = 90
