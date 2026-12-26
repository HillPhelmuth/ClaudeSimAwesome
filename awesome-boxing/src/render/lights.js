// The fight-night rig: a square truss of hard overhead spots, a cool rim from the far side, and light bounced off the canvas.
import * as THREE from 'three'

export const CANVAS_Y = 0 // boxers stand at y = 0; the arena floor sits below
export function buildLights(scene, quality) {
  const spots = [], S = quality.shadow
  const add = (x, y, z, color, intensity, angle, shadow, tx = 0, tz = 0) => {
    const l = new THREE.SpotLight(color, intensity, 0, angle, 0.55, 2)
    l.position.set(x, y, z); l.target.position.set(tx, 0.4, tz)
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(S, S); l.shadow.camera.near = 2.5; l.shadow.camera.far = 11; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; l.shadow.radius = 2.2 }
    scene.add(l, l.target); spots.push(l)
    return l
  }
  add(1.9, 6.3, 3.1, 0xfff1de, 350, 0.62, true, 0.1, -0.2)
  add(-2.7, 6.3, -1.9, 0xdfeaff, 250, 0.62, quality.shadows > 1, -0.1, 0.2)
  add(-2.9, 6.4, 2.7, 0xffead2, 110, 0.66, false)
  add(3.0, 6.4, -2.7, 0xe3ecff, 150, 0.66, false)
  const bounce = new THREE.HemisphereLight(0x32405c, 0xcfd6e2, 0.62); scene.add(bounce)
  return { spots, bounce, base: spots.map((s) => s.intensity) }
}
// Reflections: a dark hall with the same bright panels, so wet skin and leather pick up the real light layout.
export function arenaEnvironment(renderer) {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(), g = new THREE.Group(); s.add(g)
  const em = (w, h, d, x, y, z, c, k) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.scale.set(w, h, d); m.position.set(x, y, z); g.add(m) }
  em(40, 0.2, 40, 0, -1.2, 0, 0x0a0c12, 1)
  em(6.2, 0.05, 6.2, 0, -1.05, 0, 0xb9c4d6, 0.5)
  em(40, 14, 0.2, 0, 5, -16, 0x0a0f1c, 1.2); em(40, 14, 0.2, 0, 5, 16, 0x0a0f1c, 1.2); em(0.2, 14, 40, -16, 5, 0, 0x090d18, 1.2); em(0.2, 14, 40, 16, 5, 0, 0x090d18, 1.2)
  for (const [x, z, c] of [[1.9, 3.1, 0xfff1de], [-2.7, -1.9, 0xdfeaff], [-2.9, 2.7, 0xffead2], [3, -2.7, 0xe3ecff]]) em(1.5, 0.12, 1.1, x, 5.4, z, c, 26)
  for (const x of [-3.4, 3.4]) em(0.12, 0.12, 6.8, x, 5.5, 0, 0xcfe0ff, 5)
  for (const z of [-3.4, 3.4]) em(6.8, 0.12, 0.12, 0, 5.5, z, 0xcfe0ff, 5)
  em(8, 1.6, 0.1, 0, 7.5, -13, 0x2f62d8, 1.4); em(8, 1.6, 0.1, 0, 7.5, 13, 0xc23a2a, 1.1)
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.015, 0.1, 60)
  pm.dispose(); return rt.texture
}
