// One or two decimals, only where they matter.
export const num = (v) => String(+v.toFixed(v < 1 ? 2 : v < 10 ? 1 : 0))
