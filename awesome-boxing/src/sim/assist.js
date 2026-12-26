// Help for a human at the controls. Holding "forward" walks a boxer up to working range and holds him there with room to
// punch; it does not grind him chest to chest, where straight punches have nowhere to go. Ducking still takes him all the way in.
export const WORK = 0.93
export const approach = (mz, dist, duck = false) => (mz > 0 && !duck ? mz * Math.min(1, Math.max(0, (dist - WORK) * 5)) : mz)
