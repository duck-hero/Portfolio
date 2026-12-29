// Poses are targets, not keyframes: DuckRig springs from one to the next, so any pose can follow any other.
// Arm values are for the duck's own side (x points outward), in model units measured from the floor.

export type Arm = { wrist: V3; pole: V3; fingers: V3; palm: V3; curl: number }
export type V3 = [number, number, number]
export type Body = {
  head: V3 // pitch, yaw, roll
  chest: V3
  tilt: number // whole body forward, for flying
  legs: [number, number] // swing of left and right leg
  splay: number
  toes: number
  crouch: number
}
export type Pose = { l: Arm; r: Arm; body: Body }

const onHip: Arm = { wrist: [0.53, 0.84, 0.07], pole: [1, 0.15, -0.55], fingers: [-0.62, -0.45, 0.62], palm: [-0.75, -0.1, -0.7], curl: 0.45 }
const down: Arm = { wrist: [0.6, 0.66, 0.08], pole: [0.8, 0, -1], fingers: [0.18, -1, 0.15], palm: [-1, -0.15, 0], curl: 0.4 }
const back: Arm = { wrist: [0.72, 0.72, -0.22], pole: [1, 0.2, -0.6], fingers: [0.35, -1, -0.3], palm: [-0.4, 0, -1], curl: 0.25 }
const fist: Arm = { wrist: [0.68, 1.8, 0.2], pole: [1, -0.5, 0.1], fingers: [0.05, 1, 0.1], palm: [0, -0.1, 1], curl: 1.75 }
const stand: Body = { head: [0, 0, 0], chest: [0, 0, 0], tilt: 0, legs: [0, 0], splay: 0.05, toes: 0, crouch: 0 }

export const POSES = {
  hero: { l: onHip, r: onHip, body: { ...stand, head: [-0.05, 0, 0], chest: [-0.06, 0, 0], splay: 0.12 } },
  wave: {
    l: onHip,
    r: { wrist: [0.93, 1.5, 0.12], pole: [0.6, -1, 0], fingers: [0.35, 1, 0.05], palm: [0, -0.1, 1], curl: 0.1 },
    body: { ...stand, head: [-0.04, 0, -0.1], chest: [0, 0, 0.05], splay: 0.1 },
  },
  flex: {
    l: { wrist: [0.84, 1.56, 0.06], pole: [0.8, -1, 0], fingers: [-0.3, 1, 0.05], palm: [-1, -0.3, 0.1], curl: 1.8 },
    r: { wrist: [0.84, 1.56, 0.06], pole: [0.8, -1, 0], fingers: [-0.3, 1, 0.05], palm: [-1, -0.3, 0.1], curl: 1.8 },
    body: { ...stand, head: [-0.08, 0, 0], chest: [-0.12, 0, 0], splay: 0.18 },
  },
  present: {
    r: onHip,
    l: { wrist: [0.96, 1.2, 0.26], pole: [0.3, -1, -0.2], fingers: [1, 0.25, 0.25], palm: [0.1, 1, 0.35], curl: 0.15 },
    body: { ...stand, head: [0, -0.05, 0.08], chest: [0, 0.12, -0.03], splay: 0.08 },
  },
  fly: { l: fist, r: back, body: { ...stand, head: [-0.85, 0, 0], chest: [-0.1, 0.14, 0], tilt: 1.12, legs: [0.22, 0.06], splay: 0.03, toes: 0.7 } },
  soar: { l: fist, r: fist, body: { ...stand, head: [-0.35, 0, 0], tilt: 0.25, legs: [0.25, -0.15], toes: 0.6 } },
  land: {
    l: back,
    r: { wrist: [0.44, 0.66, 0.42], pole: [1, 0.1, -0.4], fingers: [-0.1, -1, 0.1], palm: [0, 0, -1], curl: 1.8 },
    body: { ...stand, head: [0.12, 0, 0], chest: [0.5, 0, 0], legs: [-0.45, 0.5], splay: 0.22, crouch: 0.2 },
  },
  peek: { l: down, r: down, body: { ...stand, head: [-0.05, -0.1, 0.12] } },
} satisfies Record<string, Pose>

export type PoseName = keyof typeof POSES
