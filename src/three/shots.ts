import { lite } from '../lib/device'
import { page } from '../lib/page'
import type { PoseName } from './poses'

export const FOV = 26, DIST = 9.5, FLOOR = -1.78
export const VIEW_H = 2 * DIST * Math.tan((FOV * Math.PI) / 360)

export type Shot = {
  x: number // share of half the screen width, -1..1
  y: number // where the duck's feet are, in world units
  yaw: number
  s: number // size
  pose: PoseName
  ground: number // 1 = standing on the floor with a shadow
  wind: number
  tint: string // colour bouncing up from the set
}
type Key = Shot & { at: number; linear?: boolean; cut?: boolean }

const Y = '#ffc21a', T = '#07808a', R = '#d4162f', O = '#ff7a1a', P = '#fff0d2', K = '#10131c'
const base: Shot = { x: 0, y: FLOOR, yaw: 0, s: 1, pose: 'hero', ground: 1, wind: 0.6, tint: Y }

export const isPortrait = () => page.vw / page.vh < 0.85

export function buildKeys(): Key[] {
  const { vh: V, box: b } = page, keys: Key[] = [], up = (px: number) => (px / V) * VIEW_H
  const add = (at: number, s: Partial<Key>) => keys.push({ ...base, ...s, at })
  const end = (id: keyof typeof b) => b[id].top + b[id].h
  if (!isPortrait()) {
    add(0, { x: page.gap }); add(V * 0.12, { x: page.gap })
    const about: Partial<Key> = { x: 0.5, yaw: -0.38, tint: T, pose: 'present' }
    add(b.about.top - V * 0.12, about); add(b.about.top + V * 0.3, about)
    const jobs: Partial<Key> = { ...about, x: 0.54, yaw: -0.5, pose: 'flex' }
    add(b.about.top + V * 0.75, jobs); add(end('about') - V * 0.95, jobs)
    const fly: Partial<Key> = { x: 0.62, y: -0.55, yaw: -0.85, s: 0.92, pose: 'fly', ground: 0, wind: 9, tint: R }
    add(b.work.top - V * 0.2, fly); add(end('work') - V, { ...fly })
    const skills: Partial<Key> = { x: 0.42, s: 0.86, yaw: -0.2, tint: O, pose: 'hero' }
    add(end('skills') - V * 1.15, skills); add(end('skills') - V * 0.95, skills)
    const peek: Partial<Key> = { x: 0.62, y: -3.5, yaw: -0.5, s: 1.08, pose: 'peek', ground: 0, tint: P }
    add(b.writing.top - V * 0.05, peek); add(end('writing') - V * 0.9, peek)
    add(b.dive.top, { tint: P, x: page.gap2 }); add(b.dive.top + (b.dive.h - V) * 0.9, { tint: P, x: page.gap2 })
    add(b.dive.top + (b.dive.h - V) * 0.9 + 1, { x: 0.5, y: -6, yaw: -0.5, pose: 'soar', ground: 0, wind: 5, tint: K, cut: true })
    add(b.contact.top - V * 0.02, { x: 0.52, yaw: -0.42, pose: 'wave', tint: K }); add(end('contact'), { x: 0.52, yaw: -0.42, pose: 'wave', tint: K })
  } else {
    // On phones the duck gets its own stretch of each section and scrolls away with it, so text stays clear.
    // On the first screen it fills the box that .poster leaves between the name and the buttons.
    const top = 0.02, hero: Partial<Key> = { s: 0.76, y: -1.42 }, k = page.spot.h / (V * 0.50987)
    if (k > 0) { hero.s = 0.76 * k; hero.y = VIEW_H / 2 - up(page.spot.bottom - V * 0.0096 * k) }
    add(0, hero); add(V * 0.1, hero)
    const a: Partial<Key> = { s: 0.78, y: top, tint: T, pose: 'present', x: 0.1 }
    add(b.about.top - V * 0.05, a); add(b.about.top + V * 0.72, { ...a, pose: 'flex', y: top + up(V * 0.77), linear: true })
    add(b.about.top + V * 0.72 + 1, { ...a, y: 5, cut: true })
    const fly: Partial<Key> = { x: 0.36, y: 0.6, yaw: -0.8, s: 0.52, pose: 'fly', ground: 0, wind: 9, tint: R }
    add(b.work.top - V * 0.7, { ...fly, y: 4, x: 0.9 }); add(b.work.top - V * 0.05, fly); add(end('work') - V, fly)
    add(end('work') - V * 0.35, { ...fly, y: 4, x: -0.6 })
    const skills: Partial<Key> = { x: 0, s: 0.66, tint: O }
    add(end('skills') - V * 1.9, { ...skills, y: FLOOR - up(V * 0.9), cut: true }); add(end('skills') - V, { ...skills, linear: true })
    add(end('skills') - V * 0.1, { ...skills, y: FLOOR + up(V * 0.9), linear: true })
    const peek: Partial<Key> = { x: 0.42, y: -3.02, yaw: -0.4, s: 0.7, pose: 'peek', ground: 0, tint: P }
    add(end('skills') - V * 0.1 + 1, { ...peek, y: -5, cut: true }); add(end('writing') - V * 1.08, { ...peek, y: -4.4 }); add(end('writing') - V, peek)
    const dive: Partial<Key> = { tint: P, s: 0.8, y: -1.62 }
    add(b.dive.top, dive); add(b.dive.top + (b.dive.h - V) * 0.9, dive)
    const bye: Partial<Key> = { pose: 'wave', tint: K, s: 0.62, y: -1.98, x: 0.1 }
    add(b.dive.top + (b.dive.h - V) * 0.9 + 1, { ...bye, y: -6, pose: 'soar', ground: 0, wind: 5, cut: true })
    add(b.contact.top - V * 0.02, bye); add(end('contact'), bye)
  }
  // guard against very short sections producing out-of-order keys
  for (let i = 1; i < keys.length; i++) keys[i].at = Math.max(keys[i].at, keys[i - 1].at + 1)
  return keys
}

/** A stretch of the page that the canvas is fastened to: from `from` to `to` it lies with its top at `at` and scrolls along like a picture. */
export type Dock = { from: number; to: number; at: number; late?: PoseName }

/** Phones scroll the page by themselves, a step ahead of anything a script draws, so a duck that is redrawn to follow the text trembles against it.
    Wherever it stands still on the page (About, and the blocks in Skills) the whole canvas travels with the page instead. */
export function buildDocks(): Dock[] {
  if (!lite || !isPortrait()) return []
  const { vh: V, box: b } = page, end = (id: keyof typeof b) => b[id].top + b[id].h, about = Math.ceil(b.about.top - V * 0.05), skills = Math.round(end('skills') - V)
  return [
    { at: about, from: about, to: b.about.top + V * 0.72, late: 'flex' },
    // changes over while the duck has flown off and the pile is still below the screen, and back once the pile has left at the top
    { at: skills, from: Math.max(end('work') - V * 0.5, skills - V * 1.15), to: Math.max(skills + V, end('writing') - V * 1.08) },
  ]
}

export function sample(keys: Key[], y: number) {
  let i = 0; while (i < keys.length - 2 && y >= keys[i + 1].at) i++
  const a = keys[i], b = keys[i + 1], raw = Math.min(1, Math.max(0, (y - a.at) / (b.at - a.at))), t = b.linear ? raw : raw * raw * (3 - 2 * raw)
  return { a, b, t, i, raw }
}
