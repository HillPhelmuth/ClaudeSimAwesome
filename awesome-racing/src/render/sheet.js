// A livery drawn on a canvas and handed to the paint shader. Edges stay clean because colour is stored premultiplied.
import * as THREE from 'three'
import { SHEET, draw } from '../cars/livery.js'

export class Sheet {
  constructor() { this.c = document.createElement('canvas'); this.g = this.c.getContext('2d'); const t = document.createElement('canvas'); t.width = 512; t.height = 128; this.tmp = t.getContext('2d'); const x = (this.tex = new THREE.CanvasTexture(this.c)); x.flipY = false; x.premultiplyAlpha = true; x.colorSpace = THREE.NoColorSpace; x.minFilter = THREE.LinearMipmapLinearFilter; x.anisotropy = 8 }
  // `scale` 0.5 is quick enough to follow a drag; 1 is the finished picture
  paint(layers, scale = 1) { const w = SHEET[0] * scale; if (this.c.width !== w || this.c.height !== SHEET[1] * scale) { this.c.width = w; this.c.height = SHEET[1] * scale; this.tex.dispose() } draw(this.g, layers, scale, this.tmp); this.tex.needsUpdate = true; return this }
  dispose() { this.tex.dispose() }
}
