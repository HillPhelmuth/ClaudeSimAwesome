// Developer page (?bake): photographs each spectator in several poses for the crowd sprite sheet.
import * as THREE from 'three'
import { PersonModel } from './render/people.js'
import { Rig } from './anim/rig.js'
import { loadMotion } from './anim/clips.js'

export async function startBake(root) {
  const W = 192, H = 278, poses = 6, names = Array.from({ length: 12 }, (_, i) => `c${String(i + 1).padStart(2, '0')}`)
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setClearColor(0, 0); r.setPixelRatio(1); r.setSize(W * 12, H * poses); r.toneMapping = THREE.NoToneMapping; root.append(r.domElement)
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.72, 0.72, 2.08, 0, 0.1, 20), motion = await loadMotion()
  // light spilling off the ring in front, a cool touch from the hall behind
  const key = new THREE.DirectionalLight(0xfff2e2, 2.5); key.position.set(0.5, 2.6, 3); const rim = new THREE.DirectionalLight(0x9db8ff, 1.5); rim.position.set(-1.5, 3, -2.5); s.add(key, rim, new THREE.HemisphereLight(0x8fa0c0, 0x55504a, 0.9))
  cam.position.set(0, 0.35, 6); cam.lookAt(0, 0, 0); cam.position.y = 0.35; cam.rotation.set(-0.02, 0, 0); r.autoClear = false; r.setScissorTest(true)
  const P = [
    { sit: 1, L: [0.16, 0.66, 0.5], R: [-0.16, 0.66, 0.5], back: [0.3, 1, 0] }, { sit: 1, L: [0.03, 1.08, 0.44], R: [-0.04, 1.08, 0.44], back: [1, 0.2, 0.2] }, { sit: 1, L: [0.16, 1.04, 0.42], R: [-0.16, 1.04, 0.42], back: [1, 0.2, 0.2] },
    { sit: 0, L: [0.06, 1.38, 0.38], R: [-0.06, 1.38, 0.38], back: [1, 0.2, 0.2] }, { sit: 0, L: [0.33, 1.93, 0.12], R: [-0.33, 1.93, 0.12], back: [0, 0, -1] }, { sit: 0, L: [0.24, 1.08, 0.2], R: [-0.3, 1.92, 0.2], back: [0.2, 0, -1] }]
  let shots = 0
  for (const [i, n] of names.entries()) {
    const m = await PersonModel.load(n, null, '/assets-src/people'); m.group.traverse((o) => { if (o.material) o.material.envMapIntensity = 0 }); s.add(m.group)
    await new Promise((ok) => { const t = setInterval(() => { if (Object.values(m.meshes).every((k) => k.material.map.image?.complete !== false && k.material.map.image)) { clearInterval(t); ok() } }, 30) })
    for (const [k, p] of P.entries()) {
      const rig = new Rig(m, motion, i % 2); rig.pose = { sit: p.sit, blade: 0, walk: p.sit ? 0 : 1, stance: 0, arms: { L: p.L, R: p.R, pole: [0.8, -0.6, -0.4], back: p.back }, armsW: 1, lookAt: new THREE.Vector3(((i * 7) % 5) * 0.4 - 0.8, 1.5, 5) }
      const f = { x: 0, z: 0, vx: 0, vz: 0, yaw: (((i * 5 + k * 3) % 7) - 3) * 0.09, fatigue: 0, stamina: 1 }; for (let a = 0; a < 6; a++) rig.update(0.1, f, null)
      r.setViewport(i * W, H * (poses - 1 - k), W, H); r.setScissor(i * W, H * (poses - 1 - k), W, H); r.clear(); r.render(s, cam); shots++
    }
    s.remove(m.group)
  }
  window.baked = { shots, url: r.domElement.toDataURL('image/png') }
}
