import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, ExtrudeGeometry, Group, HalfFloatType, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, Shape, SRGBColorSpace, TextureLoader, WebGLRenderTarget,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { lite } from '../lib/device'
import { surface } from './material'

/** One prop per project, in the same order as `projects` in content.ts. */
export type Prop = Group & { userData: { yaw: number; wobble: number; small?: number; lift?: number; tick?: (t: number, dt: number) => void } }

const mat = (color: string, o: object = {}) => surface({ color, roughness: 0.5, ...o })
const add = (g: Object3D, geo: ConstructorParameters<typeof Mesh>[0], m: Mesh['material'], x = 0, y = 0, z = 0) => {
  const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o
}
const BIG = '"Phudu Variable", sans-serif', SMALL = '"Be Vietnam Pro", sans-serif'
const paint = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = lite ? 2 : 8
  const go = () => { x.save(); x.clearRect(0, 0, w, h); draw(x); x.restore(); t.needsUpdate = true }
  go(); Promise.all([document.fonts.load(`800 40px ${BIG}`), document.fonts.load(`600 30px ${SMALL}`)]).then(go) // again once the fonts are in
  return t
}
const round = (x: CanvasRenderingContext2D, fill: string, ...r: [number, number, number, number, number]) => { x.fillStyle = fill; x.beginPath(); x.roundRect(...r); x.fill() }

function heart(s: number) {
  const p = new Shape(); p.moveTo(0, -0.5); p.bezierCurveTo(-0.95, 0.12, -0.52, 0.72, 0, 0.3); p.bezierCurveTo(0.52, 0.72, 0.95, 0.12, 0, -0.5)
  const g = new ExtrudeGeometry(p, { depth: 0.16, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 6, curveSegments: 20 }); g.translate(0, 0, -0.08); g.scale(s, s, s); return g
}

/** ReelPik: a phone playing a shoppable reel. What it plays is the duck, live, from a second camera. */
export function reel() {
  const g = new Group() as Prop, live = lite ? new WebGLRenderTarget(180, 360, { colorSpace: SRGBColorSpace }) : new WebGLRenderTarget(360, 720, { type: HalfFloatType, samples: 4 })
  // On phones the reel is filmed with the very shaders the page already uses, which saves compiling a second set.
  if (lite) (live as { isXRRenderTarget?: boolean }).isXRRenderTarget = true
  add(g, new RoundedBoxGeometry(1.02, 1.98, 0.13, 6, 0.06), mat('#14161d', { roughness: 0.25, clearcoat: 1 }))
  add(g, new RoundedBoxGeometry(0.03, 0.26, 0.06, 3, 0.012), mat('#ffb703', { roughness: 0.3, clearcoat: 0.6 }), 0.515, 0.34, 0)
  add(g, new PlaneGeometry(0.92, 1.84), lite ? new ShaderMaterial({ uniforms: { map: { value: live.texture } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }' }) : new MeshBasicMaterial({ map: live.texture, toneMapped: false }), 0, 0, 0.068).castShadow = false
  const ui = paint(460, 920, (x) => {
    round(x, 'rgba(255,255,255,.45)', 28, 26, 404, 8, 4); round(x, '#fff', 28, 26, 250, 8, 4)
    round(x, '#fffaf0', 24, 742, 412, 150, 30); round(x, '#ffc21a', 40, 758, 118, 118, 20)
    x.fillStyle = '#14161d'; x.beginPath(); x.roundRect(54, 796, 90, 38, [12, 12, 22, 22]); x.fill(); round(x, 'rgba(255,255,255,.55)', 66, 804, 22, 7, 4) // the sunglasses
    x.fillStyle = '#14161d'; x.font = `800 38px ${BIG}`; x.fillText('Hero shades', 178, 800); round(x, '#c8102e', 178, 818, 238, 54, 18)
    x.fillStyle = '#fff'; x.font = `600 25px ${SMALL}`; x.textAlign = 'center'; x.fillText('Add to cart', 297, 854)
  })
  const over = add(g, new PlaneGeometry(0.92, 1.84), new MeshBasicMaterial({ map: ui, transparent: true, depthWrite: false, toneMapped: false }), 0, 0, 0.08); over.renderOrder = 2; over.castShadow = false; over.receiveShadow = false
  const red = mat('#e01530', { roughness: 0.22, clearcoat: 0.9 }), hearts = [0.3, 0.22, 0.36].map((s) => add(g, heart(s), red, 0, 0, 0.3))
  g.userData = {
    yaw: 0.2, wobble: 0.7, small: 0.47, lift: 0.7, live,
    tick: (t: number) => hearts.forEach((h, i) => { // they pop off the like button and float away
      const k = (t * 0.32 + i / 3) % 1; h.position.set(0.56 + Math.sin(t * 1.6 + i * 2.1) * 0.07 * k + i * 0.05, -0.2 + k * 1.5, 0.22 + k * 0.1)
      h.scale.setScalar(Math.min(1, k * 7) * Math.min(1, (1 - k) * 5) + 0.001); h.rotation.set(0, Math.sin(t * 1.9 + i) * 0.7, Math.sin(t * 1.3 + i * 2) * 0.25)
    }),
  } as Prop['userData']
  return g
}

/** ArgusCam: a parcel with a label that really scans, and the phone that films it. */
export function parcel() {
  const g = new Group() as Prop, box = mat('#c98f52', { roughness: 0.85 }), tape = mat('#f6e3bd', { roughness: 0.3, clearcoat: 0.5 })
  add(g, new RoundedBoxGeometry(1.3, 1.16, 1.1, 4, 0.045), box)
  add(g, new BoxGeometry(0.2, 1.172, 1.112), tape)
  const label = mat('#ffffff', { roughness: 0.55, map: new TextureLoader().load('/img/qr-arguscam.png', (t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 8 }) })
  add(g, new RoundedBoxGeometry(0.82, 0.82, 0.02, 2, 0.01), mat('#fffaf0'), 0, 0, 0.565)
  add(g, new PlaneGeometry(0.76, 0.76), label, 0, 0, 0.5765).castShadow = false
  const phone = new Group(); add(phone, new RoundedBoxGeometry(0.62, 1.2, 0.09, 5, 0.044), mat('#14161d', { roughness: 0.25, clearcoat: 1 }))
  const screen = paint(270, 550, (x) => {
    x.fillStyle = '#0b98a3'; x.fillRect(0, 0, 270, 550)
    round(x, '#c98f52', 57, 190, 156, 140, 10); x.fillStyle = '#f6e3bd'; x.fillRect(122, 190, 26, 140); round(x, '#fffaf0', 87, 212, 96, 96, 8) // the parcel in the viewfinder
    x.fillStyle = '#14161d'; for (let i = 0; i < 15; i++) if (i % 4 !== 3) x.fillRect(96 + i * 5.4, 226, i % 3 ? 2.6 : 4.4, 68)
    x.strokeStyle = '#ffc21a'; x.lineWidth = 11; x.lineCap = x.lineJoin = 'round'
    for (const [px, py, sx, sy] of [[34, 164, 1, 1], [236, 164, -1, 1], [34, 356, 1, -1], [236, 356, -1, -1]]) { x.beginPath(); x.moveTo(px + 36 * sx, py); x.lineTo(px, py); x.lineTo(px, py + 36 * sy); x.stroke() }
    x.fillStyle = '#fffaf0'; x.font = `600 29px ${SMALL}`; x.fillText('REC', 66, 62)
    x.font = `600 25px ${SMALL}`; x.textAlign = 'center'; x.fillText('DUCK-0001', 135, 412)
    x.lineWidth = 8; x.strokeStyle = '#fffaf0'; x.beginPath(); x.arc(135, 482, 35, 0, 7); x.stroke(); round(x, '#e01530', 118, 465, 34, 34, 8)
  })
  add(phone, new PlaneGeometry(0.54, 1.1), mat('#ffffff', { map: screen, roughness: 0.15, emissive: '#ffffff', emissiveMap: screen, emissiveIntensity: 0.35 }), 0, 0, 0.047).castShadow = false
  const dot = add(phone, new CapsuleGeometry(0.02, 0.0001, 6, 16), new MeshBasicMaterial({ color: '#ff2440', toneMapped: false }), -0.177, 0.446, 0.05); dot.scale.z = 0.2; dot.castShadow = false
  phone.position.set(-1.0, 0.18, 0.42); phone.rotation.set(0.05, 0.5, 0.12); g.add(phone); g.rotation.set(0.12, 0, 0)
  g.userData = { yaw: 0.12, wobble: 0.7, tick: (t: number) => { phone.position.y = 0.18 + Math.sin(t * 1.9) * 0.05; dot.visible = t % 1 < 0.6 } }
  return g
}

/** Fordeer Invoice: a toy printer that never runs out of paper. */
export function printer() {
  const g = new Group() as Prop, cream = mat('#fff3dc', { roughness: 0.4, clearcoat: 0.35 }), teal = mat('#0b98a3', { roughness: 0.3, clearcoat: 0.6 }), dark = mat('#17181d', { roughness: 0.4 }), yolk = mat('#ffb703', { roughness: 0.28, clearcoat: 0.7 })
  add(g, new RoundedBoxGeometry(1.62, 0.66, 1.05, 6, 0.13), cream, 0, -0.42, 0)
  add(g, new RoundedBoxGeometry(1.5, 0.3, 0.84, 6, 0.11), teal, 0, -0.06, -0.06)
  add(g, new RoundedBoxGeometry(1.16, 0.05, 0.12, 3, 0.02), dark, 0, 0.085, 0.02)
  add(g, new RoundedBoxGeometry(1.1, 0.13, 0.06, 4, 0.028), dark, 0, -0.52, 0.51)
  const tray = add(g, new RoundedBoxGeometry(1.02, 0.05, 0.5, 4, 0.022), teal, 0, -0.62, 0.68); tray.rotation.x = 0.12
  const go = add(g, new CapsuleGeometry(0.062, 0.1, 8, 20), yolk, 0.58, -0.28, 0.52); go.rotation.z = Math.PI / 2
  const lamp = add(g, new CapsuleGeometry(0.032, 0.001, 8, 16), mat('#7ee081', { emissive: '#4fd457', emissiveIntensity: 1.2 }), 0.36, -0.28, 0.52)
  const bill = paint(520, 680, (x) => {
    x.fillStyle = '#fffdf7'; x.fillRect(0, 0, 520, 680); x.fillStyle = '#c8102e'; x.font = `800 82px ${BIG}`; x.fillText('Invoice', 40, 104)
    round(x, '#0b98a3', 388, 44, 92, 66, 16)
    const row = (y: number, a: string, b: string, w = 600) => { x.font = `${w} 30px ${SMALL}`; x.fillStyle = '#17181d'; x.textAlign = 'left'; x.fillText(a, 40, y); x.textAlign = 'right'; x.fillText(b, 480, y); x.textAlign = 'left' }
    x.fillStyle = '#17181d'; x.fillRect(40, 142, 440, 5); row(204, 'Hero shades', '1'); row(262, 'Red cape', '1'); row(320, 'Red boots', '2'); x.fillStyle = '#17181d'; x.fillRect(40, 352, 440, 5)
    x.font = `800 54px ${BIG}`; x.fillText('Total', 40, 428); x.textAlign = 'right'; x.fillText('4 items', 480, 428); x.textAlign = 'left'
    x.save(); x.translate(330, 548); x.rotate(-0.16); x.strokeStyle = x.fillStyle = '#c8102e'; x.lineWidth = 9; x.beginPath(); x.roundRect(-128, -58, 256, 112, 20); x.stroke(); x.font = `800 84px ${BIG}`; x.textAlign = 'center'; x.fillText('Paid', 0, 27); x.restore()
  })
  const H = 1.13, geo = new PlaneGeometry(0.87, H, 1, 18), base = geo.attributes.position.clone(); add(g, geo, mat('#ffffff', { map: bill, roughness: 0.7, side: 2, shadowSide: 2 }), 0, 0.09, 0.02)
  g.position.set(-0.24, -0.26, 0); g.rotation.x = 0.14; g.scale.setScalar(0.94)
  g.userData = {
    yaw: -0.36, wobble: 0.8, small: 0.5, lift: 0.72,
    tick: (t: number) => { // feeds in steps, waits so you can read it, then drops back for the next one
      const k = (t % 5.2) / 5.2, up = k < 0.42 ? (Math.floor((k / 0.42) * 7) + Math.min(1, ((k / 0.42) * 7 % 1) * 2.2)) / 7 : k < 0.9 ? 1 : 1 - ((k - 0.9) / 0.1) ** 2
      const p = geo.attributes.position; lamp.visible = k > 0.42 || t % 0.4 < 0.22
      for (let i = 0; i < p.count; i++) { const y = base.getY(i) + H / 2 - H * (1 - up), q = Math.max(0, y); p.setXYZ(i, base.getX(i), Math.max(-0.2, y), -0.2 * q * q + Math.sin(t * 2.2 + q * 2.4) * 0.018 * q) }
      p.needsUpdate = true; geo.computeVertexNormals()
    },
  }
  return g
}
