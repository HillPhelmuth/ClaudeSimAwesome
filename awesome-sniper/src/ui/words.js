export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
export const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`
