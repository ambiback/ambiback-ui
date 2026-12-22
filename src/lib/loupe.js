// Where the enlarged view sits while a TV corner is moved; same sizes and
// rules as the corner editor of the app AmbiBack Cam.

export const LOUPE = 112 // px
export const LOUPE_ZOOM = 2.5
const GAP = 36

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

/**
 * Above the corner, or beside it when there is no room above in the part of
 * the picture that is on screen.
 * at: the corner in px; frame: { w, h } of the picture and { top, bottom } of
 * its visible part, all in px of the picture.
 */
export function loupePosition(at, { w, h, top = 0, bottom = h }) {
  const maxX = Math.max(0, w - LOUPE)
  const minY = clamp(top, 0, Math.max(0, h - LOUPE))
  const maxY = Math.max(minY, Math.min(h, bottom) - LOUPE)
  const above = at.y - GAP - LOUPE
  if (above >= minY) return { x: clamp(at.x - LOUPE / 2, 0, maxX), y: above }
  // No room above, and the hand is below: to the side that has room
  const right = at.x + GAP
  return { x: clamp(right <= maxX ? right : at.x - GAP - LOUPE, 0, maxX), y: clamp(at.y - LOUPE / 2, minY, maxY) }
}
