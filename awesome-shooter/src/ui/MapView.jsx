import { useEffect, useRef } from 'react'
import { nextGoal } from '../sim/goals.js'
import { bindName } from './names.js'
import { drawPlan } from './plan.js'

export default function MapView({ game }) {
  const ref = useRef(null)
  useEffect(() => {
    let id; const c = ref.current, goal = nextGoal(game.w)
    const draw = (t) => { id = requestAnimationFrame(draw); if (!game.w || !game.mapV) return; const k = Math.min(1.5, devicePixelRatio || 1), W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H } drawPlan(c, game.w, { ...game.mapV, s: game.mapV.s * k }, goal, t / 1000) }
    id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [game])
  const pad = game.input.usingPad
  return (
    <div className="map">
      <canvas ref={ref} />
      <p><b>{game.w.def.name}</b><span><i className="you" /> You</span><span><i className="next" /> Next</span><span><i className="lock" /> Shut</span><span>{pad ? 'Left stick' : ['forward', 'left', 'back', 'right'].map((a) => bindName(game, a)).join(' ')} to look around, {pad ? 'right stick' : 'wheel'} to zoom</span><span><kbd>{bindName(game, 'map')}</kbd> closes</span></p>
    </div>
  )
}
