const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches
export const reduced = media('(prefers-reduced-motion: reduce)')
/** Phones and tablets get a lighter duck, simpler materials and fewer pixels. The look stays, the work drops. */
export const lite = media('(hover: none) and (pointer: coarse)')
