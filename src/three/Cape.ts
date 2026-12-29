import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Mesh, MeshPhysicalMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three'

const W = 15, H = 17, LEN = 1.12
/** A real cloth: verlet points in world space, pinned to the collar, pushed out of the body and the floor. */
export class Cape {
  mesh: Mesh
  wind = new Vector3()
  floor = -Infinity
  private p = new Float32Array(W * H * 3)
  private o = new Float32Array(W * H * 3)
  private links: [number, number, number][] = []
  private pins: Vector3[] = []
  private chest: Object3D
  private hips: Object3D
  private geo = new BufferGeometry()
  private last = new Vector3()
  private acc = 0
  private time = 0
  private fresh = true
  private scale = 1

  constructor(chest: Object3D, hips: Object3D) {
    this.chest = chest; this.hips = hips
    const rest: Vector3[] = []
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / (W - 1) - 0.5, v = j / (H - 1), a = u * 3.5, wide = 1 + v * 0.75
      rest.push(new Vector3(Math.sin(a) * 0.315 * wide, 0.625 - v * LEN, -0.03 - Math.cos(a) * 0.27 * (1 + v * 0.35)))
    }
    this.pins = rest.slice(0, W).map((v) => v.clone()); this.rest = rest
    const at = (i: number, j: number) => j * W + i, link = (a: number, b: number) => this.links.push([a, b, rest[a].distanceTo(rest[b])])
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (i < W - 1) link(at(i, j), at(i + 1, j))
      if (j < H - 1) link(at(i, j), at(i, j + 1))
      if (i < W - 1 && j < H - 1) { link(at(i, j), at(i + 1, j + 1)); link(at(i + 1, j), at(i, j + 1)) }
      if (i < W - 2) link(at(i, j), at(i + 2, j))
      if (j < H - 2) link(at(i, j), at(i, j + 2))
    }
    const idx: number[] = [], uv = new Float32Array(W * H * 2)
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      uv.set([i / (W - 1), j / (H - 1)], at(i, j) * 2)
      if (i < W - 1 && j < H - 1) idx.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
    }
    this.geo.setAttribute('position', new BufferAttribute(this.p, 3)); this.geo.setAttribute('uv', new BufferAttribute(uv, 2)); this.geo.setIndex(idx)
    // red cloth with the yellow piping from the cartoon
    const c = document.createElement('canvas'); c.width = 256; c.height = 256
    const x = c.getContext('2d')!; x.fillStyle = '#ffb703'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#c40f24'; x.fillRect(8, 0, 240, 247)
    const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.flipY = false; map.anisotropy = 4
    this.mesh = new Mesh(this.geo, new MeshPhysicalMaterial({ map, side: DoubleSide, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5 }))
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
  }
  private rest: Vector3[]
  reset() { this.fresh = true }

  private v = new Vector3()
  update(dt: number, scale: number) {
    this.chest.updateWorldMatrix(true, false); this.hips.updateWorldMatrix(true, false)
    const p = this.p, o = this.o, v = this.v, here = new Vector3().setFromMatrixPosition(this.chest.matrixWorld)
    if (this.fresh || Math.abs(scale - this.scale) > 0.2) {
      this.rest.forEach((r, i) => { v.copy(r).applyMatrix4(this.chest.matrixWorld); p.set([v.x, v.y, v.z], i * 3) }); o.set(p); this.last.copy(here); this.fresh = false
    }
    // carry most of the body's travel so quick scrolling swings the cape instead of tearing it
    const dx = here.x - this.last.x, dy = here.y - this.last.y, dz = here.z - this.last.z, far = Math.hypot(dx, dy, dz) > 0.35 ? 1 : 0.72
    for (let i = 0; i < p.length; i += 3) { p[i] += dx * far; p[i + 1] += dy * far; p[i + 2] += dz * far; o[i] += dx * far; o[i + 1] += dy * far; o[i + 2] += dz * far }
    this.last.copy(here); this.scale = scale
    this.acc = Math.min(this.acc + dt, 0.05)
    const h = 1 / 90
    while (this.acc >= h) { this.acc -= h; this.step(h, scale) }
    this.geo.getAttribute('position').needsUpdate = true; this.geo.computeVertexNormals()
  }

  private balls = [
    { on: 0, c: new Vector3(0, 0.42, 0.01), r: [0.41, 0.3, 0.3] }, { on: 0, c: new Vector3(0, 0.1, 0), r: [0.36, 0.34, 0.32] },
    { on: 1, c: new Vector3(0, 0.06, -0.02), r: [0.38, 0.3, 0.34] }, { on: 1, c: new Vector3(0, -0.35, 0.02), r: [0.36, 0.3, 0.2] },
  ]
  private step(h: number, scale: number) {
    this.time += h
    const { p, o, v, wind } = this, t = this.time, speed = wind.length()
    for (let i = W * 3, n = p.length; i < n; i += 3) {
      const gust = 0.5 + 0.5 * Math.sin(t * (2 + speed * 0.5) + p[i] * 5 + p[i + 1] * 4.5), flutter = Math.sin(t * (6 + speed * 0.7) - p[i + 1] * 7 + p[i] * 3) * speed * 0.42
      const ax = wind.x * (0.6 + gust * 0.6) + flutter * 0.5, ay = -7.5 * scale + wind.y * (0.7 + gust * 0.5) + flutter * 0.35, az = wind.z * (0.6 + gust * 0.6) + flutter
      for (let k = 0; k < 3; k++) { const c = p[i + k], a = k === 0 ? ax : k === 1 ? ay : az; p[i + k] = c + (c - o[i + k]) * 0.978 + a * h * h; o[i + k] = c }
    }
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < W; i++) { v.copy(this.pins[i]).applyMatrix4(this.chest.matrixWorld); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z }
      for (const [a, b, r0] of this.links) {
        const i = a * 3, j = b * 3, r = r0 * scale, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const pa = a < W ? 0 : 1, pb = b < W ? 0 : 1, w = pa + pb; if (!w) continue
        const f = (d - r) / d / w; p[i] += dx * f * pa; p[i + 1] += dy * f * pa; p[i + 2] += dz * f * pa; p[j] -= dx * f * pb; p[j + 1] -= dy * f * pb; p[j + 2] -= dz * f * pb
      }
    }
    for (const b of this.balls) {
      const m = b.on ? this.hips : this.chest, inv = (this.inv[b.on] ??= m.matrixWorld.clone()); inv.copy(m.matrixWorld).invert()
      for (let i = W * 3; i < p.length; i += 3) {
        v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(inv).sub(b.c); const d = Math.hypot(v.x / b.r[0], v.y / b.r[1], v.z / b.r[2])
        if (d < 1) { v.multiplyScalar(1 / Math.max(d, 0.05)).add(b.c).applyMatrix4(m.matrixWorld); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z }
      }
    }
    for (let i = W * 3 + 1; i < p.length; i += 3) if (p[i] < this.floor + 0.015) { p[i] = this.floor + 0.015; o[i - 1] = p[i - 1]; o[i + 1] = p[i + 1] }
  }
  private inv: import('three').Matrix4[] = []
}
