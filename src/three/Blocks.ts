import { Body, Box, Material, Plane, Sphere, Vec3, World } from 'cannon-es'
import { CanvasTexture, Group, Mesh, SRGBColorSpace } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { lite } from '../lib/device'
import { surface } from './material'

const SET: [string, string][] = [['#fff3dc', '#c8102e'], ['#c8102e', '#fff3dc'], ['#07808a', '#fff3dc'], ['#ffc21a', '#1b1206'], ['#1b1206', '#ffc21a']]

/** The skill names as heavy toy blocks. They fall in, pile up around the duck, and can be shoved with the cursor. */
export class Blocks {
  group = new Group()
  started = false
  ready = false
  resting = false
  private age = 0 // seconds since the pile was last disturbed
  private still = 0 // seconds since anything in it last moved
  private world = new World({ gravity: new Vec3(0, -15, 0), allowSleep: true })
  private items: { mesh: Mesh<RoundedBoxGeometry, ReturnType<typeof surface>>; body: Body }[] = []
  private duck = new Body({ mass: 0, type: Body.KINEMATIC })
  private hand = new Body({ mass: 0, type: Body.KINEMATIC, shape: new Sphere(0.34) })
  private walls: Body[] = []
  // on a narrow screen long blocks get caught between the edge and the duck, so there both are slippery
  private grip = lite ? new Material({ friction: 0.59, restitution: 0.47 }) : null
  private half = 0
  constructor(private names: string[]) {
    const m = new Material({ friction: 0.35, restitution: 0.22 }); this.world.defaultContactMaterial.friction = 0.35; this.world.defaultContactMaterial.restitution = 0.22
    const plane = (x: number, y: number, z: number, rx: number, ry: number) => { const b = new Body({ mass: 0, shape: new Plane(), material: m }); b.position.set(x, y, z); b.quaternion.setFromEuler(rx, ry, 0); this.world.addBody(b); return b }
    plane(0, 0, 0, -Math.PI / 2, 0); plane(0, 0, -1.25, 0, 0); plane(0, 0, 1.55, Math.PI, 0)
    if (this.grip) this.world.bodies.forEach((b) => (b.material = this.grip))
    this.walls = [plane(-4, 0, 0, 0, Math.PI / 2), plane(4, 0, 0, 0, -Math.PI / 2)]
    if (this.grip) for (const b of [...this.walls, this.duck]) b.material = new Material({ friction: 0, restitution: 0.47 })
    this.hand.position.set(0, -20, 0); this.world.addBody(this.duck); this.world.addBody(this.hand)
  }
  /** False while the blocks still have to be made for this screen width. */
  fits(half: number) { return Math.abs(half - this.half) < 0.02 }
  /** Makes the blocks one per step, so the page never has to wait for all of them. */
  *build(half: number, scale: number, duck = 1) {
    for (const s of [...this.duck.shapes]) this.duck.removeShape(s)
    this.duck.addShape(new Box(new Vec3(0.44 * duck, 0.72 * duck, 0.36 * duck)), new Vec3(0, 0.72 * duck, 0)); this.duck.addShape(new Sphere((duck < 1 ? 0.52 : 0.58) * duck), new Vec3(0, 1.86 * duck, 0))
    this.ready = false; this.half = half; this.walls[0].position.x = -half; this.walls[1].position.x = half
    this.items.forEach(({ mesh, body }) => { this.group.remove(mesh); mesh.geometry.dispose(); mesh.material.map!.dispose(); mesh.material.dispose(); this.world.removeBody(body) }); this.items = []
    const px = lite ? 0.5 : 1
    for (const [i, name] of this.names.entries()) {
      const [bg, fg] = SET[i % SET.length], c = document.createElement('canvas'), x = c.getContext('2d')!, font = '800 104px "Heavy Signs", "Phudu Variable", sans-serif'
      x.font = font; const tw = x.measureText(name).width, h = 0.46 * scale, w = ((tw + 84) / 160) * h, d = 0.44 * scale
      c.width = (tw + 84) * px; c.height = 160 * px; x.scale(px, px); x.fillStyle = bg; x.fillRect(0, 0, tw + 84, 160); x.font = font; x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(name, (tw + 84) / 2, 86)
      const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = lite ? 2 : 8
      // the two ends have no lettering: point them at a plain corner of the same picture, and the block is a single draw
      const geo = new RoundedBoxGeometry(w, h, d, lite ? 2 : 4, 0.075 * scale), uv = geo.getAttribute('uv'), ends = uv.count / 3
      for (let k = 0; k < ends; k++) uv.setXY(k, 0.02, 0.05); geo.clearGroups()
      const mesh = new Mesh(geo, surface({ map, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.35 })); mesh.castShadow = mesh.receiveShadow = true
      const body = new Body({ mass: w * 2, shape: new Box(new Vec3(w / 2, h / 2, d / 2)), angularDamping: 0.25, linearDamping: 0.02, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.6 }); body.material = this.grip
      this.items.push({ mesh, body }); this.group.add(mesh); this.world.addBody(body); yield map
    }
    this.park()
  }
  private put(b: Body, x: number, y: number, z: number) { b.position.set(x, y, z); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position) }
  private park() {
    this.age = this.still = 0; this.resting = false
    this.items.forEach(({ body }, i) => {
      const lane = (i * 0.618) % 1; this.put(body, (lane - 0.5) * this.half * 1.5, 4.6 + i * 0.55, -0.35 + ((i * 0.37) % 1) * 1.1)
      body.quaternion.setFromEuler((i % 3) * 0.3 - 0.3, ((i * 0.71) % 1) * 0.8 - 0.4, ((i * 0.43) % 1) * 1.2 - 0.6); body.previousQuaternion.copy(body.quaternion); body.velocity.setZero(); body.angularVelocity.set(0, 0, (i % 2 ? 1 : -1) * 1.5); body.wakeUp()
    })
  }
  restart() { this.started = false; this.park() }
  update(dt: number, duck: { x: number; y: number; s: number }, hand: { x: number; y: number } | null) {
    if (!this.started) return
    const move = (b: Body, x: number, y: number, z: number) => {
      const vx = (x - b.position.x) / dt, vy = (y - b.position.y) / dt, far = Math.abs(vx) + Math.abs(vy) > 40
      b.velocity.set(far ? 0 : vx, far ? 0 : vy, 0); if (far) b.position.set(x, y, z); return Math.abs(vx) + Math.abs(vy) > 0.4
    }
    const a = move(this.duck, duck.x, duck.y, 0), b = move(this.hand, hand ? hand.x : 0, hand ? Math.max(hand.y, 0.2) : -20, 0.5)
    if (a || b) { this.items.forEach((i) => i.body.wakeUp()); this.age = Math.min(this.age, 1.2); this.still = 0; this.resting = false }
    if (this.resting) return
    // Wedged between the walls and the duck, the blocks would push at each other for ever. So after the fall the air thickens around every block
    // that has come to a stop, and once all of them have, the pile lies still. A block that is still on its way down is left alone.
    this.age += dt; const calm = Math.min(1, Math.max(0, (this.age - 2.2) / 1.6)); let moving = false
    for (const { body } of this.items) {
      const falls = body.velocity.length() > 0.9, thick = falls ? 1 : 10 ** (-4 * calm); moving ||= falls
      body.linearDamping = 1 - 0.98 * thick; body.angularDamping = 1 - 0.75 * thick
    }
    this.still = moving || calm < 1 ? 0 : this.still + dt
    if (this.still > 0.5 || this.age > 10) { this.resting = true; this.items.forEach(({ body }) => body.sleep()); return }
    this.world.step(1 / 60, dt, 4)
    for (const { mesh, body } of this.items) {
      if (body.position.y < -3 || Math.abs(body.position.x) > this.half + 2) { this.put(body, 0, 5, 0.6); body.velocity.setZero() }
      // in between two steps of the physics, so it stays even on 90 and 120 Hz screens
      mesh.position.copy(body.interpolatedPosition as never); mesh.quaternion.copy(body.interpolatedQuaternion as never)
    }
  }
}
