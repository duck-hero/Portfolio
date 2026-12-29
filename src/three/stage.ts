import {
  Box3, Color, CubeCamera, DirectionalLight, DoubleSide, Group, HalfFloatType, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, ShadowMaterial,
  Texture, Vector2, Vector3, WebGLCubeRenderTarget, WebGLRenderer, type Object3D, type WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { skills } from '../content'
import { lite, reduced } from '../lib/device'
import { clamp, ease, mix, page, pinned } from '../lib/page'
import type { Blocks } from './Blocks'
import { Cape } from './Cape'
import { DuckRig } from './DuckRig'
import type { PoseName } from './poses'
import { parcel, printer, reel } from './props'
import { buildDocks, buildKeys, DIST, FLOOR, FOV, isPortrait, sample, VIEW_H, type Dock } from './shots'

const EYE = new Vector3(0, 0.75, DIST), AIM = new Vector3(0, 0, 0)
const TRICKS: PoseName[] = ['flex', 'wave', 'soar']
/** Sharpness steps. The stage starts at the first and moves down only when the device cannot keep up. */
const SHARP = lite ? [1.5, 1.2, 1, 0.8] : [1.75, 1.3, 1]

/** The studio the duck is reflected in: a grey room with four soft boxes, filmed once. */
function studio(renderer: WebGLRenderer) {
  const room = new Scene(), to = new WebGLCubeRenderTarget(lite ? 128 : 256, { type: HalfFloatType }); room.background = new Color('#5b6068')
  const box = (intensity: number, at: [number, number, number], w: number, h: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color('white').multiplyScalar(intensity), toneMapped: false, side: DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); room.add(m)
  }
  box(5, [-3.5, 3.2, 4], 3.4, 1.5); box(2.4, [4.5, 1.5, 3], 0.7, 4); box(3, [0, 6, -1], 7, 4); box(1.6, [0, 1, -6], 8, 3)
  new CubeCamera(0.1, 1000, to).update(renderer, room)
  room.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return to.texture
}

/** Puts the duck on the page. Resolves once it is standing there; call the result to take it away again. */
export async function start(host: HTMLElement) {
  const html = document.documentElement, file = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(lite ? '/models/duck-lite.glb' : '/models/duck.glb')
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }), off: (() => void)[] = []
  renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
  const listen = <T extends Event>(on: EventTarget, type: string, fn: (e: T) => void) => { on.addEventListener(type, fn as EventListener); off.push(() => on.removeEventListener(type, fn as EventListener)) }

  // --- the set ---------------------------------------------------------------
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 0.03, 40); camera.position.copy(EYE)
  const hemi = new HemisphereLight('#ffffff', '#ffc21a', 0.8), key = new DirectionalLight('#ffffff', 1.75), rim = new DirectionalLight('#ffffff', 1.8), shade = new ShadowMaterial({ transparent: true, depthWrite: false, opacity: 0.3 }), floor = new Group()
  key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 512 : 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = lite ? 4 : 7
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 18 }); key.shadow.camera.updateProjectionMatrix(); rim.position.set(3.5, 3.5, -5)
  const ground0 = new Mesh(new PlaneGeometry(40, 14), shade); ground0.rotation.x = -Math.PI / 2; ground0.receiveShadow = true; floor.add(ground0)
  scene.add(hemi, key, key.target, rim, floor); scene.environment = studio(renderer); scene.environmentIntensity = 0.68

  const size = { w: 1, h: 1 }; let level = 0
  const fit = () => { size.w = host.clientWidth || 1; size.h = host.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio, SHARP[level])); renderer.setSize(size.w, size.h); camera.aspect = size.w / size.h; camera.updateProjectionMatrix() }
  fit(); const watch = new ResizeObserver(fit); watch.observe(host); off.push(() => watch.disconnect())

  // --- the cast ---------------------------------------------------------------
  const rig = new DuckRig((await file).scene), cape = new Cape(rig.chest, rig.hips, rig.head)
  const props = [reel(), parcel(), printer()].map((p) => { const g = new Group(); g.add(p); g.visible = false; p.userData.tick?.(2.75, 0); return { g, p, box: new Box3().setFromObject(p) } })
  const reelCam = new PerspectiveCamera(34, 0.5, 0.1, 20), reelTo = props[0].p.userData.live as WebGLRenderTarget
  let blocks: Blocks | null = null, built = false
  scene.add(rig.root, cape.mesh, ...props.map((p) => p.g))
  // On a phone a picture of the duck is already standing there, so the real one takes its place and then hops.
  const poster = lite && isPortrait(), s = { keys: [] as ReturnType<typeof buildKeys>, docks: [] as Dock[], dock: undefined as Dock | undefined, version: -1, seg: -1, clock: 0, landed: reduced || poster, squashV: 0, trick: '' as PoseName | '', trickT: 0, trickN: 0, spin: 0, fonts: false, roll: 0, film: 0, calm: 0, lens: false, drawn: true }
  const tmp = { v: new Vector3(), w: new Vector3(), c: new Color(), c2: new Color(), ray: new Raycaster(), p2: new Vector2(), plane: new Plane(new Vector3(0, 0, 1), -0.5), wind: new Vector3(), up: new Vector3(0, 1, 0), lens: new Vector3(), aim: new Vector3() }
  const landed = () => { if (!html.classList.contains('duck-landed')) html.classList.add('duck-landed') }
  if (!s.landed) rig.snap('soar')

  // --- pointer ----------------------------------------------------------------
  const hit = (e: PointerEvent | MouseEvent) => {
    if ((e.target as Element).closest?.('a,button')) return false
    tmp.p2.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY - (s.dock ? s.dock.at - scrollY : 0)) / size.h) * 2 + 1); tmp.ray.setFromCamera(tmp.p2, camera)
    const at = rig.root.position, k = rig.scale; tmp.v.set(at.x, at.y + 1.45 * k, at.z); return tmp.ray.ray.distanceToPoint(tmp.v) < 0.85 * k
  }
  listen<PointerEvent>(window, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    page.pointer.x = (e.clientX / innerWidth) * 2 - 1; page.pointer.y = (e.clientY / innerHeight) * 2 - 1; page.pointer.active = true; html.classList.toggle('on-duck', hit(e))
  })
  listen<MouseEvent>(window, 'click', (e) => { if (s.landed && !s.trick && hit(e)) { s.trick = TRICKS[s.trickN++ % TRICKS.length]; s.trickT = 0 } })
  // a phone may take the graphics chip away while the tab is in the background; the studio has to be filmed again after that
  listen(renderer.domElement, 'webglcontextrestored', () => { scene.environment = studio(renderer) })
  listen(document, 'pointerleave', () => { page.pointer.active = false; page.pointer.x = page.pointer.y = 0 })

  // --- getting things ready behind the scenes ------------------------------------
  // Shaders, textures and shapes reach the graphics chip on first use, which shows up as a freeze mid-scroll.
  // So everything is used once ahead of time, in a single corner pixel, one small job per frame.
  const jobs: (() => void)[] = [], warm = new Set<Object3D>()
  const rehearse = (g: Object3D) => {
    const kids = scene.children.filter((o) => o !== g && !(o as DirectionalLight).isLight), was = kids.map((o) => o.visible), old = g.visible, culled: Object3D[] = []
    kids.forEach((o) => (o.visible = false)); g.visible = true; g.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) } })
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, camera); renderer.setScissorTest(false)
    kids.forEach((o, i) => (o.visible = was[i])); g.visible = old; culled.forEach((o) => (o.frustumCulled = true)); warm.add(g)
  }
  const pictures = (g: Object3D) => { const all = new Set<Texture>(); g.traverse((o) => { const m = (o as Mesh).material as MeshBasicMaterial | undefined; if (m?.map && !(m.map as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) all.add(m.map) }); return [...all] }
  const compile = (g: Object3D) => { const old = g.visible; g.visible = true; const done = renderer.compileAsync(g, camera, scene); g.visible = old; return done.catch(() => {}) }
  const film = (yaw: number) => {
    const hide = props.map(({ g }) => g.visible), old = renderer.getClearColor(tmp.c).clone(), alpha = renderer.getClearAlpha()
    rig.head.updateWorldMatrix(true, false); tmp.lens.set(0, 0.3, 0); rig.head.localToWorld(tmp.lens); tmp.w.set(-0.4, 0.05, 3.7 * rig.scale).applyAxisAngle(tmp.up, yaw * 0.75).add(tmp.lens); tmp.lens.y -= 0.3 * rig.scale
    reelCam.position.copy(tmp.w); reelCam.lookAt(tmp.lens)
    props.forEach(({ g }) => (g.visible = false)); renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(reelTo); renderer.setClearColor('#ffc21a', 1); renderer.render(scene, reelCam); renderer.setRenderTarget(null)
    renderer.setClearColor(old, alpha); renderer.shadowMap.autoUpdate = true; props.forEach(({ g }, n) => (g.visible = hide[n]))
  }
  const makeBlocks = () => {
    if (!blocks) return
    built = false; const half = (VIEW_H / 2) * (size.w / size.h), make = blocks.build(half * 0.97, isPortrait() ? 0.56 : 1, isPortrait() ? 0.77 : 1), b = blocks
    const next = () => { const r = make.next(); if (!r.done) { renderer.initTexture(r.value); jobs.unshift(next); return } jobs.unshift(() => { rehearse(b.group); b.ready = true; built = true }) }
    jobs.unshift(next)
  }
  const prepare = async () => {
    if (!lite) { renderer.setRenderTarget(reelTo); const second = renderer.compileAsync(scene, reelCam); renderer.setRenderTarget(null); await second.catch(() => {}) }
    jobs.push(() => film(0))
    for (const { g } of props) { await compile(g); pictures(g).forEach((t) => jobs.push(() => { if (t.image) renderer.initTexture(t) })); jobs.push(() => rehearse(g)) }
    const [{ Blocks }] = await Promise.all([import('./Blocks'), document.fonts.load('800 104px "Phudu Variable"', 'Aệ'), document.fonts.load('800 104px "Heavy Signs"', '#').catch(() => {})])
    if (!alive) return
    jobs.push(() => { blocks = new Blocks(skills.flatMap((k) => k.items)); scene.add(blocks.group); blocks.group.visible = false; makeBlocks() })
  }

  // --- keeping up -------------------------------------------------------------------
  // If frames come late, draw fewer pixels. If that does not help, the phone is saving power: go back to sharp and leave it.
  let sum = 0, count = 0, late = 0, before = 0, settled = false
  const govern = (raw: number) => {
    if (settled || jobs.length || raw > 0.25) return
    sum += raw; if (++count < 40) return
    const ms = (sum / count) * 1000; sum = count = 0
    if (before && ms > before * 0.9) { settled = true; level--; fit(); return }
    before = 0; late = ms > 20 ? late + 1 : 0
    if (late > 1 && level < SHARP.length - 1) { before = ms; late = 0; level++; fit() } // twice in a row, so one busy moment does not count
  }

  const cover = document.querySelector<HTMLElement>('.cover')!, words = document.querySelector<HTMLElement>('.dive p')!, shown = new Map<HTMLElement, string>()
  const put = (el: HTMLElement, v: number) => { const t = v.toFixed(3); if (shown.get(el) !== t) { shown.set(el, t); el.style.opacity = t } }

  let alive = true, last = 0, id = 0
  const frame = (now: number) => {
    id = requestAnimationFrame(frame); const raw = last ? (now - last) / 1000 : 0; last = now
    if (!page.ready) return
    const dt = Math.min(raw, 0.05), cam = camera; govern(raw)
    if (jobs.length && s.landed && s.clock > (poster ? 0.2 : 1.6) && !s.trick) jobs.shift()!()
    if (s.version !== page.version) { s.keys = buildKeys(); s.docks = buildDocks(); s.version = page.version }
    s.clock += dt
    const real = scrollY, dock = s.docks.find((d) => real >= d.from && real < d.to), moved = dock !== s.dock
    if (moved) { s.dock = dock; host.style.position = dock ? 'absolute' : ''; host.style.top = dock ? `${dock.at}px` : '' }
    const y = (page.y = dock ? dock.at : real), portrait = isPortrait(), half = (VIEW_H / 2) * (size.w / size.h), perPx = VIEW_H / page.vh
    const { a, b, t, raw: rawT, i } = sample(s.keys, y), lead = rawT > 0.5 || (b.pose === 'fly' && rawT > 0.25) ? b : a
    const dive = pinned('dive'), work = pinned('work')

    // --- where the duck is -------------------------------------------------
    rig.scale = mix(a.s, b.s, t)
    let px = mix(a.x, b.x, t) * half, py = mix(a.y, b.y, t), yaw = mix(a.yaw, b.yaw, t), pose = dock?.late && real > (dock.from + dock.to) / 2 ? dock.late : lead.pose, ground = mix(a.ground, b.ground, t)
    const facing = yaw // the head looks from here, so it turns with the body when a trick spins it
    const travel = Math.sin(rawT * Math.PI) * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 0.3 && !b.linear ? 1 : 0)
    if (a.ground && b.ground && travel && !b.linear) { py += travel * 0.55; if (rawT > 0.2 && rawT < 0.8) pose = 'soar'; ground *= 1 - travel * 0.5 }
    let fall = 1
    if (!s.landed) {
      const k = clamp((s.clock - 0.25) / 0.62); fall = k * k; py += (1 - fall) * 5.2; pose = 'soar'; ground *= fall
      if (y > page.vh * 0.5) { s.landed = true } else if (k >= 1) { s.landed = true; s.squashV = -7.5; s.trick = 'land'; s.trickT = 0; landed() }
    }
    if (s.trick) {
      s.trickT += dt; pose = s.trick
      const jump = s.trick === 'soar', len = s.trick === 'land' ? 0.62 : jump ? 0.85 : 1.7
      if (jump) { const k = clamp(s.trickT / 0.72); py += Math.sin(k * Math.PI) * 0.95; yaw += ease(k) * Math.PI * 2; if (k >= 1 && s.spin === 0) { s.squashV = -5; s.spin = 1; landed() } if (k >= 1) pose = lead.pose }
      if (s.trickT > len) { s.trick = ''; s.spin = 0 }
    }
    s.squashV += ((1 - rig.squash) * 260 - s.squashV * 13) * dt; rig.squash = clamp(rig.squash + s.squashV * dt, 0.6, 1.3)

    // --- flying: hover, bank, and one barrel roll between projects ----------
    const flying = pose === 'fly' ? 1 : 0, phase = work * 3, spins = ease(phase, 0.72, 1.28) + ease(phase, 1.72, 2.28)
    if (lead.pose === 'fly' || a.pose === 'fly') { py += Math.sin(s.clock * 1.7) * 0.09; px += Math.sin(s.clock * 1.1) * 0.05 - Math.sin(clamp(phase - 0.72, 0, 0.56) / 0.56 * Math.PI) * 0.4 - Math.sin(clamp(phase - 1.72, 0, 0.56) / 0.56 * Math.PI) * 0.4 }
    s.roll = spins * Math.PI * 2 * (lead.pose === 'fly' ? 1 : 0)
    rig.hips.rotation.y = s.roll + (flying ? Math.sin(s.clock * 1.3) * 0.12 : 0)

    if ((s.seg !== i && (s.keys[i].cut || b.cut)) || (moved && Math.hypot(px - rig.root.position.x, py - rig.root.position.y) > 1)) cape.reset()
    s.seg = i
    rig.root.position.set(px, py, 0); rig.root.rotation.y = yaw
    rig.pose = pose
    const fr = page.pointer, toX = clamp(fr.x - px / half, -1, 1)
    rig.look.x = fr.active ? toX - facing * 0.9 : -facing * 0.55; rig.look.y = fr.active ? fr.y + 0.15 : 0
    if (dive > 0.02 && dive < 0.9) { rig.look.x *= 1 - ease(dive, 0, 0.2); rig.look.y *= 1 - ease(dive, 0, 0.2) }
    rig.update(dt, reduced)

    // --- cape --------------------------------------------------------------
    const w = mix(a.wind, b.wind, t); rig.root.updateMatrixWorld(true)
    tmp.wind.set(0, -1, 0).applyQuaternion(rig.tilt.getWorldQuaternion(new (rig.tilt.quaternion.constructor as typeof import('three').Quaternion)())).multiplyScalar(flying || w > 4 ? w * 1.7 : 0)
    tmp.wind.x += Math.sin(s.clock * 0.7) * 0.5 * (reduced ? 0 : 1); tmp.wind.z -= w > 4 ? 0 : 0.9; if (flying) tmp.wind.y += 7
    cape.wind.lerp(tmp.wind, 1 - Math.exp(-dt * 5)); cape.floor = ground > 0.9 ? py : -99; cape.update(dt, rig.scale)

    // --- camera: still, until it falls into the sunglasses -------------------
    const zoom = dive < 0.9 && y > page.box.dive.top - page.vh ? ease(dive, 0.08, 0.86) : 0, sway = reduced ? 0 : 1
    tmp.v.copy(EYE); tmp.v.x += fr.x * 0.22 * sway * (1 - zoom); tmp.v.y -= fr.y * 0.1 * sway * (1 - zoom); tmp.aim.copy(AIM)
    if (zoom > 0) {
      rig.head.updateWorldMatrix(true, false); tmp.lens.set(0.27, 0.41, 0.5); rig.head.localToWorld(tmp.lens)
      const far = tmp.v.distanceTo(tmp.lens), d = far * Math.pow(0.16 / far, zoom), k = d / far
      tmp.w.set(0.3, 0.02, 1).normalize().multiplyScalar(0.16).add(tmp.lens); tmp.v.lerpVectors(tmp.w, tmp.v, (d - 0.16) / (far - 0.16)); tmp.aim.lerp(tmp.lens, 1 - Math.pow(k, 0.55))
    }
    cam.position.lerp(tmp.v, zoom > 0 || s.clock < 0.1 ? 1 : 1 - Math.exp(-dt * 5)); cam.lookAt(tmp.aim)
    if (cam.fov !== FOV) { cam.fov = FOV; cam.near = 0.03; cam.updateProjectionMatrix() }

    // --- light takes the colour of the set -----------------------------------
    tmp.c.set(a.tint).lerp(tmp.c2.set(b.tint), t); hemi.groundColor.copy(tmp.c); rim.color.copy(tmp.c).lerp(tmp.c2.set('#ffffff'), 0.55)
    const night = lead.tint === '#10131c' ? 1 : 0
    rim.intensity = mix(rim.intensity, night ? 6 : 2.2, 0.1); hemi.intensity = mix(hemi.intensity, night ? 0.25 : 1.05, 0.1); key.intensity = mix(key.intensity, night ? 1.2 : 2.25, 0.1)
    key.position.set(px - 3.2, py + 6.5, 5.2); key.target.position.set(px * 0.7, py + 1, 0); key.target.updateMatrixWorld()
    shade.color.copy(tmp.c).multiplyScalar(0.12); shade.opacity = night ? 0 : 0.34 * ease(ground, 0.45, 1)

    // --- props of the project on show ----------------------------------------
    const inWork = clamp((y - page.box.work.top + page.vh * 0.6) / (page.vh * 0.6)), outWork = clamp((y - (page.box.work.top + page.box.work.h - page.vh)) / (page.vh * 0.8))
    props.forEach(({ g: p, p: prop, box }, n) => {
      const d = phase - (n + 0.5), e = n === 0 && d < 0 ? 1 - ease(inWork, 0.3, 1) : n === 2 && d > 0 ? outWork : ease(Math.abs(d), 0.3, 0.62), before = d < 0
      p.visible = warm.has(p) && e < 0.995 && inWork > 0.2 && outWork < 0.99; if (!p.visible) return
      let ps = 0.9, bx = 0.3 * half, by = -0.62
      if (portrait) { // stay between the top of the screen and the first line of text
        const near = DIST / (DIST - 1 - box.max.z * 0.6), at = (px: number) => (VIEW_H / 2 - px * perPx) / near, low = at((page.text[n] ?? page.vh / 2) - 8) + 0.09, high = at(page.short ? 18 : 104) - 0.06 // room for the bobbing and for the near corner
        ps = Math.min(prop.userData.small ?? 0.54, (high - low) / (box.max.y - box.min.y)); bx = -0.1 * half; by = Math.max(prop.userData.lift ?? 0.62, low - box.min.y * ps)
      }
      ps *= 1 - e * 0.35
      p.position.set(bx + (before ? e * half * 1.5 : -e * half * 0.5), by + (before ? -e * 0.6 : e * 3) + Math.sin(s.clock * 1.4 + n) * 0.06, 1.0)
      p.scale.setScalar(ps); const wob = Math.sin(s.clock * 0.6 + n) * 0.22
      p.rotation.set(fr.y * 0.12 * sway, prop.userData.yaw + wob * prop.userData.wobble + (before ? e * 2.4 : -e * 1.6) + fr.x * 0.15 * sway, before ? -e * 0.4 : e * 0.5)
      prop.userData.tick?.(reduced ? 2.75 : s.clock, dt)
    })

    // --- the reel on the phone is the duck itself, filmed by a second camera ----
    if (props[0].g.visible && ++s.film % (lite ? 4 : 2) === 0) film(yaw)

    // --- skill blocks --------------------------------------------------------
    const sk = page.box.skills, off = (y - (sk.top + sk.h - page.vh)) * perPx, near = Math.abs(off) < VIEW_H * 1.15
    if (blocks) {
      if (built && !blocks.fits(half * 0.97)) makeBlocks()
      blocks.group.visible = near && blocks.ready; blocks.group.position.y = FLOOR + off
      if (near && blocks.ready) {
        if (!blocks.started && (real - (sk.top + sk.h - page.vh)) * perPx > -VIEW_H * 0.45) blocks.started = true
        let hand = null
        if (fr.active) { tmp.p2.set(fr.x, -fr.y); tmp.ray.setFromCamera(tmp.p2, cam); if (tmp.ray.ray.intersectPlane(tmp.plane, tmp.v)) hand = { x: tmp.v.x, y: tmp.v.y - FLOOR - off } }
        blocks.update(dt, { x: px, y: py - FLOOR - off, s: rig.scale }, hand)
      } else if (!lite && blocks.started && Math.abs(off) > VIEW_H * 2.5) blocks.restart() // on a phone the pile stays as it fell
    }
    const piled = !!blocks?.started
    floor.position.y = Math.abs(off) < VIEW_H && piled ? FLOOR + off : ground > 0.3 && !a.linear ? Math.min(py, mix(a.y, b.y, t)) : mix(a.y, b.y, t)
    if (piled && Math.abs(off) < VIEW_H) shade.opacity = 0.34

    // --- hand the dive back to the page --------------------------------------
    put(cover, dive >= 1 || y < page.box.dive.top ? 0 : dive < 0.9 ? ease(dive, 0.7, 0.86) : 1 - ease(dive, 0.93, 1)); put(words, 1 - ease(dive, 0.1, 0.24))
    if (s.lens !== dive > 0.87) html.classList.toggle('in-lens', (s.lens = dive > 0.87))

    // nothing of the set on screen: leave the canvas empty and let the phone rest
    const seen = (py < VIEW_H / 2 + 0.6 && py + 3.2 * rig.scale > -VIEW_H / 2) || !!blocks?.group.visible || props.some(({ g }) => g.visible)
    // the pile lies still and the canvas scrolls with the page: every other frame is plenty, and leaves the phone free to scroll
    const calm = dock && near && blocks?.resting && !s.trick && ++s.calm % 2
    if ((seen || s.drawn) && !calm) renderer.render(scene, cam)
    s.drawn = seen
  }

  await renderer.compileAsync(scene, camera).catch(() => {})
  if (page.ready) frame(performance.now())
  else id = requestAnimationFrame(frame)
  html.classList.add('duck-ready')
  if (s.landed) { if (poster && scrollY < page.vh * 0.3 && !reduced) setTimeout(() => { if (alive && !s.trick && scrollY < page.vh * 0.3) { s.trick = 'soar'; s.trickT = 0 } else landed() }, 450); else landed() }
  prepare()
  off.push(() => { alive = false; cancelAnimationFrame(id); renderer.dispose(); renderer.domElement.remove() }); host.append(renderer.domElement)
  return () => off.forEach((f) => f())
}
