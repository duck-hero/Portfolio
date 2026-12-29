import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, useGLTF } from '@react-three/drei'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Color, DirectionalLight, Group, HemisphereLight, NeutralToneMapping, PerspectiveCamera, Plane, Raycaster, ShadowMaterial, Vector2, Vector3, type WebGLRenderTarget } from 'three'
import { skills } from '../content'
import { clamp, ease, mix, page, pinned, reduced } from '../lib/page'
import { Blocks } from './Blocks'
import { Cape } from './Cape'
import { DuckRig } from './DuckRig'
import type { PoseName } from './poses'
import { parcel, printer, reel } from './props'
import { buildKeys, DIST, FLOOR, FOV, isPortrait, sample, VIEW_H } from './shots'

useGLTF.preload('/models/duck.glb')
const EYE = new Vector3(0, 0.75, DIST), AIM = new Vector3(0, 0, 0)
const TRICKS: PoseName[] = ['flex', 'wave', 'soar']

function Director() {
  const duckFile = useGLTF('/models/duck.glb')
  const { camera, scene, size, gl } = useThree()
  const rig = useMemo(() => new DuckRig(duckFile.scene), [duckFile])
  const cape = useMemo(() => new Cape(rig.chest, rig.hips, rig.head), [rig])
  const props = useMemo(() => [reel(), parcel(), printer()].map((p) => { const g = new Group(); g.add(p); g.visible = false; return { g, p } }), [])
  const selfie = useMemo(() => ({ cam: new PerspectiveCamera(34, 0.5, 0.1, 20), to: props[0].p.userData.live as WebGLRenderTarget, odd: false }), [props])
  const blocks = useMemo(() => new Blocks(skills.flatMap((s) => s.items)), [])
  const key = useRef<DirectionalLight>(null!), hemi = useRef<HemisphereLight>(null!), rim = useRef<DirectionalLight>(null!), shade = useRef<ShadowMaterial>(null!), floor = useRef<Group>(null!)
  const st = useRef({ keys: [] as ReturnType<typeof buildKeys>, version: -1, seg: -1, clock: 0, landed: reduced, squashV: 0, trick: '' as PoseName | '', trickT: 0, trickN: 0, spin: 0, over: false, roll: 0, fonts: false })
  const tmp = useMemo(() => ({ v: new Vector3(), w: new Vector3(), c: new Color(), c2: new Color(), ray: new Raycaster(), p2: new Vector2(), plane: new Plane(new Vector3(0, 0, 1), -0.5), wind: new Vector3(), up: new Vector3(0, 1, 0), lens: new Vector3(), aim: new Vector3() }), [])

  useEffect(() => {
    const sets = props.map((p) => p.g); scene.add(rig.root, cape.mesh, blocks.group, ...sets)
    if (!reduced) rig.snap('soar')
    Promise.all([document.fonts.load('800 104px "Phudu Variable"', 'Aệ'), document.fonts.load('800 104px "Heavy Signs"', '#')]).finally(() => { st.current.fonts = true })
    // compile everything up front so the first scroll into a new section does not hitch
    sets.forEach((p) => (p.visible = true))
    gl.setRenderTarget(selfie.to); const second = gl.compileAsync(scene, selfie.cam); gl.setRenderTarget(null)
    Promise.all([gl.compileAsync(scene, camera), second]).catch(() => {}).finally(() => document.documentElement.classList.add('duck-ready'))
    return () => { scene.remove(rig.root, cape.mesh, blocks.group, ...sets) }
  }, [rig, cape, blocks, props, selfie, scene, gl, camera])

  useEffect(() => {
    const hit = (e: PointerEvent) => {
      if ((e.target as Element).closest?.('a,button')) return false
      tmp.p2.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); tmp.ray.setFromCamera(tmp.p2, camera)
      const at = rig.root.position, s = rig.scale; tmp.v.set(at.x, at.y + 1.45 * s, at.z); return tmp.ray.ray.distanceToPoint(tmp.v) < 0.85 * s
    }
    const move = (e: PointerEvent) => {
      page.pointer.x = (e.clientX / innerWidth) * 2 - 1; page.pointer.y = (e.clientY / innerHeight) * 2 - 1; page.pointer.active = e.pointerType === 'mouse'
      document.documentElement.classList.toggle('on-duck', e.pointerType === 'mouse' && hit(e))
    }
    const click = (e: PointerEvent) => { const s = st.current; if (s.landed && !s.trick && hit(e)) { s.trick = TRICKS[s.trickN++ % TRICKS.length]; s.trickT = 0 } }
    const leave = () => { page.pointer.active = false; page.pointer.x = page.pointer.y = 0 }
    addEventListener('pointermove', move); addEventListener('click', click as EventListener); document.addEventListener('pointerleave', leave)
    return () => { removeEventListener('pointermove', move); removeEventListener('click', click as EventListener); document.removeEventListener('pointerleave', leave) }
  }, [rig, camera, tmp])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), s = st.current, cam = camera as PerspectiveCamera
    if (!page.ready) return
    if (s.version !== page.version) { s.keys = buildKeys(); s.version = page.version }
    s.clock += dt
    const y = page.y, portrait = isPortrait(), half = (VIEW_H / 2) * (size.width / size.height), perPx = VIEW_H / page.vh
    const { a, b, t, raw: rawT, i } = sample(s.keys, y), lead = rawT > 0.5 || (b.pose === 'fly' && rawT > 0.25) ? b : a
    const dive = pinned('dive'), work = pinned('work')

    // --- where the duck is -------------------------------------------------
    rig.scale = mix(a.s, b.s, t)
    let px = mix(a.x, b.x, t) * half, py = mix(a.y, b.y, t), yaw = mix(a.yaw, b.yaw, t), pose = lead.pose, ground = mix(a.ground, b.ground, t)
    const facing = yaw // the head looks from here, so it turns with the body when a trick spins it
    const travel = Math.sin(rawT * Math.PI) * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 0.3 && !b.linear ? 1 : 0)
    if (a.ground && b.ground && travel && !b.linear) { py += travel * 0.55; if (rawT > 0.2 && rawT < 0.8) pose = 'soar'; ground *= 1 - travel * 0.5 }
    let fall = 1
    if (!s.landed) {
      const k = clamp((s.clock - 0.25) / 0.62); fall = k * k; py += (1 - fall) * 5.2; pose = 'soar'; ground *= fall
      if (y > page.vh * 0.5) { s.landed = true } else if (k >= 1) { s.landed = true; s.squashV = -7.5; s.trick = 'land'; s.trickT = 0; document.documentElement.classList.add('duck-landed'); dispatchEvent(new Event('duck:land')) }
    }
    if (s.trick) {
      s.trickT += dt; pose = s.trick
      const jump = s.trick === 'soar', len = s.trick === 'land' ? 0.62 : jump ? 0.85 : 1.7
      if (jump) { const k = clamp(s.trickT / 0.72); py += Math.sin(k * Math.PI) * 0.95; yaw += ease(k) * Math.PI * 2; if (k >= 1 && s.spin === 0) { s.squashV = -5; s.spin = 1 } if (k >= 1) pose = lead.pose }
      if (s.trickT > len) { s.trick = ''; s.spin = 0 }
    }
    s.squashV += ((1 - rig.squash) * 260 - s.squashV * 13) * dt; rig.squash = clamp(rig.squash + s.squashV * dt, 0.6, 1.3)

    // --- flying: hover, bank, and one barrel roll between projects ----------
    const flying = pose === 'fly' ? 1 : 0, phase = work * 3, spins = ease(phase, 0.72, 1.28) + ease(phase, 1.72, 2.28)
    if (lead.pose === 'fly' || a.pose === 'fly') { py += Math.sin(s.clock * 1.7) * 0.09; px += Math.sin(s.clock * 1.1) * 0.05 - Math.sin(clamp(phase - 0.72, 0, 0.56) / 0.56 * Math.PI) * 0.4 - Math.sin(clamp(phase - 1.72, 0, 0.56) / 0.56 * Math.PI) * 0.4 }
    s.roll = spins * Math.PI * 2 * (lead.pose === 'fly' ? 1 : 0)
    rig.hips.rotation.y = s.roll + (flying ? Math.sin(s.clock * 1.3) * 0.12 : 0)

    if (s.seg !== i && (s.keys[i].cut || b.cut)) cape.reset()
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
    tmp.c.set(a.tint).lerp(tmp.c2.set(b.tint), t); hemi.current.groundColor.copy(tmp.c); rim.current.color.copy(tmp.c).lerp(tmp.c2.set('#ffffff'), 0.55)
    const night = lead.tint === '#10131c' ? 1 : 0
    rim.current.intensity = mix(rim.current.intensity, night ? 6 : 2.2, 0.1); hemi.current.intensity = mix(hemi.current.intensity, night ? 0.25 : 1.05, 0.1); key.current.intensity = mix(key.current.intensity, night ? 1.2 : 2.25, 0.1)
    key.current.position.set(px - 3.2, py + 6.5, 5.2); key.current.target.position.set(px * 0.7, py + 1, 0); key.current.target.updateMatrixWorld()
    shade.current.color.copy(tmp.c).multiplyScalar(0.12); shade.current.opacity = night ? 0 : 0.34 * ease(ground, 0.45, 1)

    // --- props of the project on show ----------------------------------------
    const inWork = clamp((y - page.box.work.top + page.vh * 0.6) / (page.vh * 0.6)), outWork = clamp((y - (page.box.work.top + page.box.work.h - page.vh)) / (page.vh * 0.8))
    props.forEach(({ g: p, p: prop }, n) => {
      const d = phase - (n + 0.5), e = n === 0 && d < 0 ? 1 - ease(inWork, 0.3, 1) : n === 2 && d > 0 ? outWork : ease(Math.abs(d), 0.3, 0.62), before = d < 0
      p.visible = e < 0.995 && inWork > 0.2 && outWork < 0.99; if (!p.visible) return
      const ps = (portrait ? prop.userData.small ?? 0.54 : 0.9) * (1 - e * 0.35), bx = portrait ? -0.1 * half : 0.3 * half, by = portrait ? prop.userData.lift ?? 0.62 : -0.62
      p.position.set(bx + (before ? e * half * 1.5 : -e * half * 0.5), by + (before ? -e * 0.6 : e * 3) + Math.sin(s.clock * 1.4 + n) * 0.06, 1.0)
      p.scale.setScalar(ps); const wob = Math.sin(s.clock * 0.6 + n) * 0.22
      p.rotation.set(fr.y * 0.12 * sway, prop.userData.yaw + wob * prop.userData.wobble + (before ? e * 2.4 : -e * 1.6) + fr.x * 0.15 * sway, before ? -e * 0.4 : e * 0.5)
      prop.userData.tick?.(reduced ? 2.75 : s.clock, dt)
    })

    // --- the reel on the phone is the duck itself, filmed by a second camera ----
    if (props[0].g.visible && (selfie.odd = !selfie.odd)) {
      const film = selfie.cam, hide = props.map(({ g }) => g.visible), old = gl.getClearColor(tmp.c), alpha = gl.getClearAlpha()
      rig.head.updateWorldMatrix(true, false); tmp.lens.set(0, 0.3, 0); rig.head.localToWorld(tmp.lens); tmp.w.set(-0.4, 0.05, 3.7 * rig.scale).applyAxisAngle(tmp.up, yaw * 0.75).add(tmp.lens); tmp.lens.y -= 0.3 * rig.scale
      film.position.copy(tmp.w); film.lookAt(tmp.lens)
      props.forEach(({ g }) => (g.visible = false)); gl.shadowMap.autoUpdate = false
      gl.setClearColor('#ffc21a', 1); gl.setRenderTarget(selfie.to); gl.render(scene, film); gl.setRenderTarget(null)
      gl.setClearColor(old, alpha); gl.shadowMap.autoUpdate = true; props.forEach(({ g }, n) => (g.visible = hide[n]))
    }

    // --- skill blocks --------------------------------------------------------
    const sk = page.box.skills, off = (y - (sk.top + sk.h - page.vh)) * perPx, near = Math.abs(off) < VIEW_H * 1.15
    blocks.group.visible = near && s.fonts
    if (near && s.fonts) {
      blocks.layout(half * 0.97, portrait ? 0.56 : 1); blocks.group.position.y = FLOOR + off
      if (!blocks.started && off > -VIEW_H * 0.45) blocks.started = true
      let hand = null
      if (fr.active) { tmp.p2.set(fr.x, -fr.y); tmp.ray.setFromCamera(tmp.p2, cam); if (tmp.ray.ray.intersectPlane(tmp.plane, tmp.v)) hand = { x: tmp.v.x, y: tmp.v.y - FLOOR - off } }
      blocks.update(dt, { x: px, y: py - FLOOR - off, s: rig.scale }, hand)
    } else if (blocks.started && Math.abs(off) > VIEW_H * 2.5) blocks.restart()
    floor.current.position.y = Math.abs(off) < VIEW_H && blocks.started ? FLOOR + off : ground > 0.3 && !a.linear ? Math.min(py, mix(a.y, b.y, t)) : mix(a.y, b.y, t)
    if (blocks.started && Math.abs(off) < VIEW_H) shade.current.opacity = 0.34

    // --- hand the dive back to the page --------------------------------------
    const root = document.documentElement.style; root.setProperty('--cover', dive >= 1 || y < page.box.dive.top ? '0' : String(dive < 0.9 ? ease(dive, 0.7, 0.86) : 1 - ease(dive, 0.93, 1)))
    root.setProperty('--words', String(1 - ease(dive, 0.1, 0.24)))
    document.documentElement.classList.toggle('in-lens', dive > 0.87)
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#ffc21a', 0.8]} />
      <directionalLight ref={key} intensity={1.75} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.025} shadow-radius={7} shadow-camera-left={-4.5} shadow-camera-right={4.5} shadow-camera-top={4.5} shadow-camera-bottom={-4.5} shadow-camera-near={1} shadow-camera-far={18} />
      <directionalLight ref={rim} position={[3.5, 3.5, -5]} intensity={1.8} />
      <group ref={floor}><mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[40, 14]} /><shadowMaterial ref={shade} transparent depthWrite={false} opacity={0.3} /></mesh></group>
      <Environment resolution={256} frames={1} environmentIntensity={0.68}>
        <color attach="background" args={['#5b6068']} />
        <Lightformer form="rect" intensity={5} position={[-3.5, 3.2, 4]} scale={[3.4, 1.5, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.4} position={[4.5, 1.5, 3]} scale={[0.7, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, -1]} scale={[7, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} position={[0, 1, -6]} scale={[8, 3, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  )
}

export default function Stage() {
  return (
    <div className="stage" aria-hidden="true">
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ fov: FOV, position: EYE.toArray(), near: 0.03, far: 40 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}>
        <Suspense fallback={null}><Director /></Suspense>
      </Canvas>
    </div>
  )
}
