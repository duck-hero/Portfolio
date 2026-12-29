import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Mesh, Matrix4, Object3D, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import { lite } from '../lib/device'
import { surface } from './material'

const W = lite ? 11 : 15, H = lite ? 12 : 17, LEN = 1.12, CHEST_UP = 0.14, NONE = new Quaternion()
/** A real cloth: verlet points in world space, pinned to the collar, pushed out of the body and the floor, and never allowed round to the chest. */
export class Cape {
  mesh: Mesh
  wind = new Vector3()
  floor = -Infinity
  private p = new Float32Array(W * H * 3)
  private o = new Float32Array(W * H * 3)
  private links: [number, number, number][] = []
  private pins: Vector3[] = []
  private tether: number[] = []
  private chest: Object3D
  private bodies: Object3D[]
  private geo = new BufferGeometry()
  private last = new Vector3()
  private turn = new Quaternion()
  private acc = 0
  private time = 0
  private fresh = true
  private scale = 1

  constructor(chest: Object3D, hips: Object3D, head: Object3D) {
    this.chest = chest; this.bodies = [chest, hips, head]
    const rest: Vector3[] = []
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / (W - 1) - 0.5, v = j / (H - 1), a = u * 3.5, wide = 1 + v * 0.75
      rest.push(new Vector3(Math.sin(a) * 0.315 * wide, 0.625 - v * LEN, -0.03 - Math.cos(a) * 0.27 * (1 + v * 0.35)))
    }
    // below the collar, the cut follows the back instead of running through it
    rest.slice(W).forEach((v) => { this.clear(v, this.shells[0]); v.y += CHEST_UP; this.clear(v, this.shells[1]); v.y -= CHEST_UP })
    this.pins = rest.slice(0, W).map((v) => v.clone()); this.rest = rest; this.tether = rest.map((v, i) => v.distanceTo(rest[i % W]) * 1.12)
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
    this.mesh = new Mesh(this.geo, surface({ map, side: DoubleSide, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5 }))
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
  }
  private rest: Vector3[]
  reset() { this.fresh = true }

  private v = new Vector3()
  private q = new Quaternion()
  private dq = new Quaternion()
  private here = new Vector3()
  private move = new Vector3()
  update(dt: number, scale: number) {
    this.bodies.forEach((b) => b.updateWorldMatrix(true, false))
    const { p, o, v, q, dq, here, move } = this
    here.setFromMatrixPosition(this.chest.matrixWorld); this.chest.getWorldQuaternion(q)
    if (this.fresh || Math.abs(scale - this.scale) > 0.2) {
      this.rest.forEach((r, i) => { v.copy(r).applyMatrix4(this.chest.matrixWorld); p.set([v.x, v.y, v.z], i * 3) }); o.set(p); this.last.copy(here); this.turn.copy(q); this.fresh = false
    }
    // Carry the cloth along with the body, turns included, and leave only a little behind so it swings.
    // What stays behind is capped per second: a fast spin or scroll must not wrap the cape round the front.
    move.subVectors(here, this.last); const far = move.length(); if (far > 0) move.multiplyScalar(1 - Math.min(0.28, (4.5 * dt) / far))
    dq.copy(this.turn).invert().premultiply(q); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w)
    const angle = 2 * Math.acos(Math.min(1, dq.w)); if (angle > 1e-5) dq.slerp(NONE, Math.min(0.28, (2.5 * dt) / angle))
    for (const a of [p, o]) for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).sub(this.last).applyQuaternion(dq).add(this.last).add(move); a[i] = v.x; a[i + 1] = v.y; a[i + 2] = v.z }
    this.last.copy(here); this.turn.copy(q); this.scale = scale
    this.acc = Math.min(this.acc + dt, 0.05)
    const h = 1 / 90
    while (this.acc >= h) { this.acc -= h; this.step(h, scale) }
    this.geo.getAttribute('position').needsUpdate = true; this.geo.computeVertexNormals()
  }

  /** The duck's back as measured from the model, plus a little air: height, half width, depth. First the chest, then the hips. */
  private shells = [
    [[-0.08, 0.36, 0.3], [0, 0.38, 0.32], [0.16, 0.43, 0.335], [0.3, 0.48, 0.335], [0.48, 0.53, 0.34], [0.56, 0.5, 0.38], [0.76, 0.48, 0.38]],
    [[-0.62, 0.34, 0.16], [-0.3, 0.38, 0.18], [-0.2, 0.42, 0.21], [-0.08, 0.41, 0.33], [0.02, 0.43, 0.37], [0.18, 0.46, 0.39]],
  ]
  private step(h: number, scale: number) {
    this.time += h
    const { p, o, v, wind, inv } = this, t = this.time, speed = wind.length(), top = 0.12 * scale
    for (let i = W * 3, n = p.length; i < n; i += 3) {
      const gust = 0.5 + 0.5 * Math.sin(t * (2 + speed * 0.5) + p[i] * 5 + p[i + 1] * 4.5), flutter = Math.sin(t * (6 + speed * 0.7) - p[i + 1] * 7 + p[i] * 3) * speed * 0.42
      const ax = wind.x * (0.6 + gust * 0.6) + flutter * 0.5, ay = -7.5 * scale + wind.y * (0.7 + gust * 0.5) + flutter * 0.35, az = wind.z * (0.6 + gust * 0.6) + flutter
      for (let k = 0; k < 3; k++) { const c = p[i + k], a = k === 0 ? ax : k === 1 ? ay : az; p[i + k] = c + Math.max(-top, Math.min(top, (c - o[i + k]) * 0.978)) + a * h * h; o[i + k] = c }
    }
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < W; i++) { v.copy(this.pins[i]).applyMatrix4(this.chest.matrixWorld); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z }
      for (const [a, b, r0] of this.links) {
        const i = a * 3, j = b * 3, r = r0 * scale, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const pa = a < W ? 0 : 1, pb = b < W ? 0 : 1, w = pa + pb; if (!w) continue
        const f = (d - r) / d / w; p[i] += dx * f * pa; p[i + 1] += dy * f * pa; p[i + 2] += dz * f * pa; p[j] -= dx * f * pb; p[j + 1] -= dy * f * pb; p[j + 2] -= dz * f * pb
      }
      // no point may hang further from its own pin than the cloth is long
      for (let i = W; i < W * H; i++) {
        const a = i * 3, b = (i % W) * 3, dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = this.tether[i] * scale
        if (d > r) { const f = r / d; p[a] = p[b] + dx * f; p[a + 1] = p[b + 1] + dy * f; p[a + 2] = p[b + 2] + dz * f }
      }
    }
    this.bodies.forEach((m, k) => inv[k].copy(m.matrixWorld).invert())
    for (let n = W; n < W * H; n++) {
      const i = n * 3, r = this.rest[n], down = Math.floor(n / W) / (H - 1)
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(inv[0])
      // a leash to where this point belongs behind the back: room to fly and flutter, none to knot or wrap round to the chest
      const lx = v.x - r.x, ly = v.y - r.y, lz = v.z - r.z, e = Math.hypot(lx / (0.18 + 0.3 * down), Math.hypot(ly, lz) / (0.2 + 0.6 * down))
      if (e > 1) v.set(r.x + lx / e, r.y + ly / e, r.z + lz / e)
      v.z = Math.min(v.z, 0.08); this.clear(v, this.shells[0])
      v.applyMatrix4(this.chest.matrixWorld).applyMatrix4(inv[1]); this.clear(v, this.shells[1])
      v.applyMatrix4(this.bodies[1].matrixWorld).applyMatrix4(inv[2]); v.y -= 0.42
      const d = Math.hypot(v.x / 0.5, v.y / 0.4, v.z / 0.46); if (d < 1) { v.z = Math.min(v.z, -0.02); v.multiplyScalar(1 / Math.max(0.05, Math.hypot(v.x / 0.5, v.y / 0.4, v.z / 0.46))) }
      v.y += 0.42; v.applyMatrix4(this.bodies[2].matrixWorld); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z
    }
    for (let i = W * 3 + 1; i < p.length; i += 3) if (p[i] < this.floor + 0.015) { p[i] = this.floor + 0.015; o[i - 1] = p[i - 1]; o[i + 1] = p[i + 1] }
  }
  /** Moves a point that is inside the body straight out through the back or the side. */
  private clear(v: Vector3, shell: number[][]) {
    if (v.y < shell[0][0] || v.y > shell[shell.length - 1][0]) return
    let k = 1; while (v.y > shell[k][0]) k++
    const a = shell[k - 1], b = shell[k], t = (v.y - a[0]) / (b[0] - a[0]), rx = a[1] + (b[1] - a[1]) * t, rz = a[2] + (b[2] - a[2]) * t
    if (Math.hypot(v.x / rx, v.z / rz) >= 1) return
    v.z = Math.min(v.z, -0.02); const d = Math.hypot(v.x / rx, v.z / rz); v.x /= d; v.z /= d
  }
  private inv = [new Matrix4(), new Matrix4(), new Matrix4()]
}
