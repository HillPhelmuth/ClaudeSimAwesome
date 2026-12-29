// Two sharp shadow pictures seen from the sun: one tight, one wide. They can be laid round the player or round whatever the scope looks at.
import * as THREE from 'three'
export class Shadow {
  constructor(r, size) {
    this.r = r; this.size = size; this.rev = r.capabilities.reversedDepthBuffer; this.maps = [0, 1].map(() => { const d = new THREE.DepthTexture(size, size, THREE.FloatType); d.compareFunction = this.rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; const t = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d, generateMipmaps: false }); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); return { t, d, cam, m: new THREE.Matrix4(), r: 1, c: new THREE.Vector3(1e9, 0, 0), age: 99 } })
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, this.rev ? 1 : 0.5, this.rev ? 0 : 0.5, 0, 0, 0, 1); this.k = new THREE.Vector4(); this.v = new THREE.Vector3(); this.q = new THREE.Matrix4()
  }
  // lay picture i round a point; steps of whole texels keep edges from crawling
  fit(i, c, r, L) {
    const m = this.maps[i], cam = m.cam, D = 160 + r * 2; cam.up.set(0, 0, Math.abs(L.y) > 0.98 ? 1 : 0); if (Math.abs(L.y) <= 0.98) cam.up.set(0, 1, 0); cam.position.set(0, 0, 0); cam.lookAt(-L.x, -L.y, -L.z); cam.updateMatrixWorld(); const v = this.v.copy(c).applyMatrix4(cam.matrixWorldInverse), t = (2 * r) / this.size; v.x = Math.round(v.x / t) * t; v.y = Math.round(v.y / t) * t; v.applyMatrix4(cam.matrixWorld)
    cam.position.copy(v).addScaledVector(L, D * 0.6); cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0; cam.far = D * 1.2; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); m.r = r; m.c.copy(v); m.D = D * 1.2
  }
  draw(i, scene) { const m = this.maps[i], r = this.r, o = r.getRenderTarget(); r.setRenderTarget(m.t); r.clear(true, true, false); r.render(scene, m.cam); r.setRenderTarget(o); m.m.copy(this.bias).multiply(m.cam.projectionMatrix).multiply(m.cam.matrixWorldInverse); m.age = 0 }
  apply(u) { const [a, b] = this.maps; u.tShA.value = a.d; u.tShB.value = b.d; u.uShA.value.copy(a.m); u.uShB.value.copy(b.m); u.uShK.value.set((2 * a.r) / this.size, (2 * b.r) / this.size, (this.rev ? 1 : -1) * 0.00035, 1) }
}
