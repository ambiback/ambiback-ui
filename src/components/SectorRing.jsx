// The colours a phone sends right now, as a ring around a small TV: one
// segment per colour sector, in the firmware's order (see sectorSides).

const W = 176
const H = 108
const T = 10 // thickness of the ring
const G = 2 // gap between ring and screen

function segments(colors, side) {
  const n = colors.length
  if (!n) return []
  const horizontal = side === 'top' || side === 'bottom'
  const from = T + G
  const len = (horizontal ? W : H) - 2 * from
  return colors.map((c, i) => {
    const a = from + (len * i) / n
    const b = from + (len * (i + 1)) / n
    const w = b - a
    if (side === 'top') return { x: a, y: 0, w, h: T, c }
    if (side === 'bottom') return { x: a, y: H - T, w, h: T, c }
    if (side === 'left') return { x: 0, y: a, w: T, h: w, c }
    return { x: W - T, y: a, w: T, h: w, c }
  })
}

/** sides: { top, right, bottom, left } lists of '#rrggbb'. */
export default function SectorRing({ sides, label }) {
  if (!sides) return null
  const all = ['top', 'right', 'bottom', 'left'].flatMap((s) => segments(sides[s] || [], s))
  return (
    <svg className="sector-ring" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} data-testid="sector-ring" data-count={all.length}>
      {all.map((r, i) => (
        // A hair wider than the slot, so no seam shows between two segments
        <rect key={i} x={r.x} y={r.y} width={r.w + 0.4} height={r.h + 0.4} fill={r.c} />
      ))}
      <rect className="sector-ring-screen" x={T + G} y={T + G} width={W - 2 * (T + G)} height={H - 2 * (T + G)} rx="4" />
    </svg>
  )
}
