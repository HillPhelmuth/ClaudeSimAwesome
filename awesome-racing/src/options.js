// Settings that survive a reload. Unknown or damaged saved data falls back to the defaults.
import { DEFAULTS } from './input/input.js'

const KEY = 'awesome-racing'
export const BASE_OPTIONS = { quality: 'medium', volume: 0.8, units: 'km/h', view: 'chase', hud: true, blur: 0.8, damage: 1, rumble: 1, steerSpeed: 1, steerHelp: 1, padCurve: 1.5, assist: { abs: true, tc: true, esc: true, auto: true, lane: true, slow: true, help: 'light' }, tune: 2, line: true, keys: { ...DEFAULTS }, headMove: 1, best: {}, garage: null, car: 'supercar', event: { track: 'laguna', laps: 3, rivals: 7, level: 0.915, grid: 8, weather: 'clear', hour: 16.5, clock: 12, tyre: 'auto', rivalCars: 'same' } }
export function loadOptions() { try { const s = JSON.parse(localStorage.getItem(KEY)) ?? {}; if (s.assist && s.tune !== 2) { delete s.assist.esc; s.tune = 2 } /* stability control used to be off from the start; switch it on once, then leave the choice alone */ return { ...structuredClone(BASE_OPTIONS), ...s, event: { ...BASE_OPTIONS.event, ...s.event }, assist: { ...BASE_OPTIONS.assist, ...s.assist }, keys: { ...DEFAULTS, ...s.keys } } } catch { return structuredClone(BASE_OPTIONS) } }
export function saveOptions(o) { try { localStorage.setItem(KEY, JSON.stringify(o)) } catch { /* private windows may refuse storage; the game still runs */ } }
