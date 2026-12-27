// A tiny store: the game writes, React reads.
import { useSyncExternalStore } from 'react'
export function makeStore(init) { let s = init; const L = new Set(); return { get: () => s, set(p) { let ch = false; for (const k in p) if (!Object.is(s[k], p[k])) { ch = true; break } if (!ch) return; s = { ...s, ...p }; for (const f of L) f() }, sub(f) { L.add(f); return () => L.delete(f) } } }
export const useStore = (store, pick) => useSyncExternalStore(store.sub, () => pick(store.get()))
