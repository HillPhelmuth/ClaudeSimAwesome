// What the player chose, kept in the browser. Keys are stored by position on the keyboard (KeyQ is the key left of W).
export const KEYS = {
  cards: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB'],
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', home: 'Backspace', alert: 'Space', hero: 'F1', army: 'F2', idle: 'F3', doctrine: 'KeyP', economy: 'KeyO', next: 'Tab', pause: 'F9', bars: 'KeyH',
}
export const KEY_NAMES = { up: 'Camera up', down: 'Camera down', left: 'Camera left', right: 'Camera right', home: 'Go to main building', alert: 'Go to last alarm', hero: 'Select commander', army: 'Select all fighting units', idle: 'Next idle worker', doctrine: 'Doctrines', economy: 'Economy', next: 'Next kind in selection', pause: 'Pause (alone)', bars: 'Show all health bars' }
export const DEFAULTS = { quality: 'medium', master: 0.8, music: 0.5, effects: 0.8, voices: 0.7, edge: true, scroll: 1, bars: 'auto', calm: false, tips: true, size: 1, keys: KEYS, name: '', faction: 'foundry' }
const AT = 'coldfront:'
export const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(AT + k)); return v === null ? d : v && typeof d === 'object' && d && !Array.isArray(d) ? { ...d, ...v } : v } catch { return d } }
export const save = (k, v) => { try { localStorage.setItem(AT + k, JSON.stringify(v)); return true } catch { return false } }
export const drop = (k) => { try { localStorage.removeItem(AT + k) } catch { /* nothing to remove */ } }
export const loadSettings = () => { const s = load('settings', DEFAULTS); return { ...DEFAULTS, ...s, keys: { ...KEYS, ...s.keys, cards: KEYS.cards.map((k, i) => s.keys?.cards?.[i] ?? k) } } }
export const keyLabel = (c) => (!c ? '' : c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Backspace: '⌫', Escape: 'Esc', Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' }[c] ?? c)
