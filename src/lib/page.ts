// One place that knows where the page is scrolled and where each section starts.
export const SECTIONS = ['hero', 'about', 'work', 'skills', 'writing', 'dive', 'contact'] as const
export type SectionId = (typeof SECTIONS)[number]
export type Box = { top: number; h: number }

export const page = {
  y: 0, vh: 1, vw: 1, ready: false, version: 0,
  box: Object.fromEntries(SECTIONS.map((s) => [s, { top: 0, h: 1 }])) as Record<SectionId, Box>,
  // middle of the space between the two big words, -1..1, so the duck never covers a letter
  gap: 0, gap2: 0,
  pointer: { x: 0, y: 0, active: false },
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

function between(sel: string) {
  const [a, b] = [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect())
  return a && b && b.left > a.right ? (a.right + b.left) / page.vw - 1 : 0
}
export function measure() {
  page.vh = innerHeight; page.vw = document.documentElement.clientWidth; page.y = scrollY
  for (const id of SECTIONS) {
    const el = document.getElementById(id); if (!el) continue
    const r = el.getBoundingClientRect(); page.box[id] = { top: r.top + scrollY, h: r.height }
  }
  page.gap = between('#hero h1 span'); page.gap2 = between('#dive p span')
  page.ready = true; page.version++
}
/** 0..1 through a pinned section */
export const pinned = (id: SectionId) => { const b = page.box[id]; return Math.min(1, Math.max(0, (page.y - b.top) / Math.max(1, b.h - page.vh))) }
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const ease = (v: number, a = 0, b = 1) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
