import {
  Bone, BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Matrix4, Mesh, MeshPhysicalMaterial,
  Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3,
} from 'three'
import { POSES, type Arm, type Pose, type PoseName } from './poses'

const HIPS = 0.62, CHEST = 0.76, NECK = 1.44
const SHOULDER = new Vector3(0.35, 1.24, 0)
const UPPER = 0.37, FORE = 0.34, PALM = 0.15, KNUCKLE = 0.12
const TILT_AT = 1.1

export const MATERIALS = {
  yellow: new MeshPhysicalMaterial({ color: '#ffc800', roughness: 0.6, specularIntensity: 0.45 }),
  orange: new MeshPhysicalMaterial({ color: '#ff6a00', roughness: 0.45, specularIntensity: 0.6, clearcoat: 0.18, clearcoatRoughness: 0.4 }),
  glass: new MeshPhysicalMaterial({ color: '#07080c', roughness: 0.07, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 }),
  teal: new MeshPhysicalMaterial({ color: '#0b98a3', roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
  tealdark: new MeshPhysicalMaterial({ color: '#067480', roughness: 0.6 }),
  black: new MeshPhysicalMaterial({ color: '#17181d', roughness: 0.42, clearcoat: 0.3 }),
  gold: new MeshPhysicalMaterial({ color: '#ffb000', roughness: 0.25, metalness: 0.55 }),
  red: new MeshPhysicalMaterial({ color: '#cf1328', roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
}
const LOOK: Record<string, keyof typeof MATERIALS> = {
  Head: 'yellow', Brows: 'orange', Glasses: 'glass', BillTop: 'orange', BillLow: 'orange', Torso: 'teal', Shorts: 'tealdark',
  Belt: 'black', Buckle: 'gold', Collar: 'red', Leg: 'yellow', Boot: 'red', Sole: 'black', Arm: 'yellow',
}

/** Copies a glTF mesh into plain floats, moved by `m`; mirrors across x when asked. */
export function bake(src: Mesh, m = new Matrix4(), mirror = false) {
  const g = src.geometry, out = new BufferGeometry()
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal')
  const p = new Float32Array(pos.count * 3), n = new Float32Array(pos.count * 3), v = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m); p.set([mirror ? -v.x : v.x, v.y, v.z], i * 3)
    v.fromBufferAttribute(nor, i).normalize(); n.set([mirror ? -v.x : v.x, v.y, v.z], i * 3)
  }
  out.setAttribute('position', new BufferAttribute(p, 3)); out.setAttribute('normal', new BufferAttribute(n, 3))
  const idx = Array.from(g.index!.array)
  if (mirror) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
  out.setIndex(idx)
  return out
}

const ss = MathUtils.smoothstep
const X = new Vector3(1, 0, 0)

class ArmRig {
  bones = Array.from({ length: 5 }, () => new Bone())
  private side: number
  constructor(src: Mesh, parent: Object3D, side: 1 | -1) {
    this.side = side
    // shoulder, elbow, wrist, two finger joints: weights only depend on how far along the arm a vertex sits
    const g = bake(src, new Matrix4().makeTranslation(-SHOULDER.x, -SHOULDER.y, 0).multiply(src.matrixWorld), side < 0)
    const pos = g.getAttribute('position'), si: number[] = [], sw: number[] = []
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)), thumb = 1 - ss(pos.getZ(i), 0.13, 0.2)
      const e = ss(x, UPPER - 0.12, UPPER + 0.12), w = ss(x, UPPER + FORE - 0.08, UPPER + FORE + 0.08)
      const f = ss(x, UPPER + FORE + PALM - 0.05, UPPER + FORE + PALM + 0.05) * thumb, k = ss(x, UPPER + FORE + PALM + KNUCKLE - 0.05, UPPER + FORE + PALM + KNUCKLE + 0.05) * thumb
      const all = [1 - e, e * (1 - w), w * (1 - f), f * (1 - k), f * k]
      const top = all.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = top.reduce((s, t) => s + t[0], 0)
      top.forEach(([v, j]) => { si.push(j); sw.push(v / sum) })
    }
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(si), 4)); g.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4))
    const at = [0, UPPER, FORE, PALM, KNUCKLE]
    this.bones.forEach((b, i) => { b.position.x = at[i] * side; if (i) this.bones[i - 1].add(b) })
    const mesh = new SkinnedMesh(g, MATERIALS.yellow)
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
    mesh.position.set(SHOULDER.x * side, SHOULDER.y - CHEST, 0); mesh.add(this.bones[0]); parent.add(mesh); mesh.updateMatrixWorld(true)
    mesh.bind(new Skeleton(this.bones))
  }
  private q = [new Quaternion(), new Quaternion(), new Quaternion()]
  private t = Array.from({ length: 9 }, () => new Vector3())
  private m = new Matrix4()
  private basis(q: Quaternion, x: Vector3, z: Vector3) {
    const y = this.t[7].crossVectors(z, x).normalize(), z2 = this.t[8].crossVectors(x, y)
    q.setFromRotationMatrix(this.m.makeBasis(x, y, z2))
  }
  /** Two-bone reach to a wrist target. Solved on the +x side, then mirrored. */
  solve(a: Float32Array) {
    const [dir, perp, el, fore, fing, z, palm] = this.t
    dir.set(a[0], a[1], a[2]).sub(SHOULDER)
    const d = MathUtils.clamp(dir.length(), 0.14, UPPER + FORE - 0.004); dir.normalize()
    perp.set(a[3], a[4], a[5]).addScaledVector(dir, -(a[3] * dir.x + a[4] * dir.y + a[5] * dir.z)).normalize()
    const along = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d), h = Math.sqrt(Math.max(UPPER * UPPER - along * along, 0))
    el.copy(dir).multiplyScalar(along).addScaledVector(perp, h)
    fore.copy(dir).multiplyScalar(d).sub(el).normalize(); el.normalize()
    this.basis(this.q[0], el, z.copy(perp).negate())
    fing.set(a[6], a[7], a[8]).normalize(); palm.set(a[9], a[10], a[11])
    const hand = this.q[2]; this.basis(hand, fing, z.crossVectors(fing, palm.negate()).normalize())
    // share the wrist twist with the forearm so the skin never wrings
    this.basis(this.q[1], fore, z.copy(perp).negate())
    const rel = this.q[1].clone().invert().multiply(hand), tw = 2 * Math.atan2(rel.x, rel.w)
    this.q[1].multiply(new Quaternion().setFromAxisAngle(X, MathUtils.euclideanModulo(tw + Math.PI, Math.PI * 2) * 0.5 - Math.PI * 0.5))
    const local = [this.q[0].clone(), this.q[0].clone().invert().multiply(this.q[1]), this.q[1].clone().invert().multiply(hand)]
    local.forEach((q, i) => { if (this.side < 0) q.set(q.x, -q.y, -q.z, q.w); this.bones[i].quaternion.copy(q) })
    this.bones[3].rotation.z = -a[12] * this.side; this.bones[4].rotation.z = -a[12] * 0.9 * this.side
  }
}

const flatArm = (a: Arm) => [...a.wrist, ...a.pole, ...a.fingers, ...a.palm, a.curl]
const flat = (p: Pose) => [...flatArm(p.l), ...flatArm(p.r), ...p.body.head, ...p.body.chest, p.body.tilt, ...p.body.legs, p.body.splay, p.body.toes, p.body.crouch]
const FLAT = Object.fromEntries(Object.entries(POSES).map(([k, p]) => [k, new Float32Array(flat(p))])) as Record<PoseName, Float32Array>
const N = FLAT.hero.length

export class DuckRig {
  root = new Group()
  tilt = new Group()
  hips = new Group()
  chest = new Group()
  head = new Group()
  legs: Group[] = []
  feet: Group[] = []
  arms: ArmRig[] = []
  pose: PoseName = 'hero'
  look = { x: 0, y: 0 }
  /** extra vertical squash, 1 = none */
  squash = 1
  private cur = FLAT.hero.slice()
  private vel = new Float32Array(N)
  private lookNow = { x: 0, y: 0 }
  private time = 0

  constructor(scene: Object3D) {
    scene.updateMatrixWorld(true)
    const get = (n: string) => scene.getObjectByName(n) as Mesh
    const put = (n: string, parent: Object3D, at: Vector3, mirror = false) => {
      const src = get(n), m = new Mesh(bake(src, new Matrix4().makeTranslation(-at.x, -at.y, -at.z).multiply(src.matrixWorld), mirror), MATERIALS[LOOK[n]])
      m.name = n; m.castShadow = m.receiveShadow = true; parent.add(m); return m
    }
    this.root.add(this.tilt); this.tilt.position.y = TILT_AT
    this.tilt.add(this.hips); this.hips.position.y = HIPS - TILT_AT
    this.hips.add(this.chest); this.chest.position.y = CHEST - HIPS
    this.chest.add(this.head); this.head.position.set(0, NECK - CHEST, -0.02)
    const h = new Vector3(0, HIPS, 0), c = new Vector3(0, CHEST, 0), n = new Vector3(0, NECK, -0.02)
    ;['Shorts', 'Belt', 'Buckle'].forEach((k) => put(k, this.hips, h))
    ;['Torso', 'Collar'].forEach((k) => put(k, this.chest, c))
    ;['Head', 'Brows', 'Glasses', 'BillTop', 'BillLow'].forEach((k) => put(k, this.head, n))
    for (const side of [-1, 1] as const) {
      const leg = new Group(), foot = new Group(), at = new Vector3(0.178, 0.52, 0), ankle = new Vector3(0.181, 0.27, 0)
      leg.position.set(at.x * side, at.y - HIPS, 0); foot.position.set(0.003 * side, ankle.y - at.y, 0)
      put('Leg', leg, at, side < 0); put('Boot', foot, ankle, side < 0); put('Sole', foot, ankle, side < 0)
      leg.add(foot); this.hips.add(leg); this.legs.push(leg); this.feet.push(foot)
      this.arms.push(new ArmRig(get('Arm'), this.chest, side))
    }
    this.apply(0)
  }

  snap(p: PoseName) { this.pose = p; this.cur.set(FLAT[p]); this.vel.fill(0) }

  update(dt: number, still = false) {
    this.time += still ? 0 : dt
    const t = this.time, target = FLAT[this.pose], cur = this.cur, vel = this.vel
    // a slightly underdamped spring gives overshoot and follow-through for free
    for (let s = 0, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; s < n; s++)
      for (let i = 0; i < N; i++) { vel[i] += ((target[i] - cur[i]) * 95 - vel[i] * 14.5) * h; cur[i] += vel[i] * h }
    const k = 1 - Math.exp(-dt * 6)
    this.lookNow.x += (this.look.x - this.lookNow.x) * k; this.lookNow.y += (this.look.y - this.lookNow.y) * k
    this.apply(t)
  }

  private arm = new Float32Array(13)
  private apply(t: number) {
    const c = this.cur, o = 26, fly = MathUtils.clamp(c[o + 6], 0, 1), breath = Math.sin(t * 2.1)
    for (const s of [0, 1]) {
      const a = this.arm; for (let i = 0; i < 13; i++) a[i] = c[s * 13 + i]
      a[1] += breath * 0.008; a[2] += Math.sin(t * 1.3 + s) * 0.006
      if (s === 1 && this.pose === 'wave') { const w = Math.sin(t * 9); a[0] += w * 0.07; a[6] += w * 0.45 }
      if (this.pose === 'flex') { const w = Math.max(0, Math.sin(t * 5)); a[1] += w * 0.035; a[0] -= w * 0.03 }
      this.arms[s].solve(a)
    }
    this.head.rotation.set(c[o] + this.lookNow.y * 0.28 * (1 - fly * 0.6) + breath * 0.012, c[o + 1] + this.lookNow.x * 0.55, c[o + 2] + Math.sin(t * 0.9) * 0.015 - this.lookNow.x * 0.06, 'YXZ')
    this.chest.rotation.set(c[o + 3] + breath * 0.012, c[o + 4] + this.lookNow.x * 0.12, c[o + 5])
    this.chest.scale.set(1 + breath * 0.006, 1 + breath * 0.004, 1 + breath * 0.012)
    this.tilt.rotation.x = c[o + 6]
    this.hips.position.y = HIPS - TILT_AT - c[o + 11]
    this.legs[0].rotation.set(c[o + 7] + fly * Math.sin(t * 3) * 0.08, 0, -c[o + 9]); this.legs[1].rotation.set(c[o + 8] - fly * Math.sin(t * 3) * 0.08, 0, c[o + 9])
    this.feet.forEach((f, i) => f.rotation.set(c[o + 10] - (1 - fly) * c[o + 7 + i], 0, (i ? -1 : 1) * c[o + 9]))
    const q = this.squash; this.root.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)).multiplyScalar(this.scale)
  }
  scale = 1
}
