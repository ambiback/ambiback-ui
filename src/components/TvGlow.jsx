import { useEffect, useState } from 'react'

// The signature element: a TV with a glowing edge. It shows which sides have
// LEDs and roughly what they show. The API has no live LED colours, so this
// is a preview, never a mirror.

const RAINBOW = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7ff', '#5856d6', '#ff2d55']
const NEUTRAL = ['#8fb4ff', '#ffd08a', '#8fe8c0', '#ffa8d8']

function sideBackground(colors, vertical) {
  if (colors.length === 1) return colors[0]
  return `linear-gradient(${vertical ? '180deg' : '90deg'}, ${colors.join(', ')})`
}

/**
 * children: shown on the screen (the camera picture of a phone).
 * area: { x, y } depth of the analysed band from the screen edge (fractions);
 * that band, used for the colours, is tinted on all four sides.
 */
// The colours at the two ends of a side: where two sides meet, a corner glow
// blends them, so the ring has no dark gaps at the corners.
const CORNERS = [
  ['tl', 'top', 'left', (c) => [c[0], c[0]]],
  ['tr', 'top', 'right', (c) => [c[c.length - 1], c[0]]],
  ['br', 'bottom', 'right', (c) => [c[c.length - 1], c[c.length - 1]]],
  ['bl', 'bottom', 'left', (c) => [c[0], c[c.length - 1]]],
]

/** Briefly true after the band changed (not when it first shows). */
function useFlash(key) {
  const [seen, setSeen] = useState(key)
  const [flashKey, setFlashKey] = useState(null)
  if (key !== seen) {
    setSeen(key)
    if (seen != null && key != null) setFlashKey(key)
  }
  useEffect(() => {
    if (flashKey == null) return undefined
    const t = setTimeout(() => setFlashKey(null), 1000)
    return () => clearTimeout(t)
  }, [flashKey])
  return flashKey != null && flashKey === key
}

export default function TvGlow({ mode, sides, color, scene, caption, note, area, children }) {
  let colors = null
  let animated = false
  if (mode === 2) colors = scene && scene.length ? scene : [color || '#ffb46b']
  else if (mode === 3 || mode === 1 || mode === 4) {
    colors = NEUTRAL
    animated = true
  } else if (mode === 5) {
    colors = RAINBOW
    animated = true
  }

  const on = (s) => colors && sides[s]
  const depth = area ? `${Math.round(area.x * 100)},${Math.round(area.y * 100)}` : null
  const flash = useFlash(depth)
  return (
    <figure className="tv" aria-label={caption}>
      <div className={`tv-frame ${animated ? 'is-animated' : ''}`}>
        {['top', 'right', 'bottom', 'left'].map((s) => (
          <span
            key={s}
            className={`tv-glow tv-glow-${s}`}
            style={on(s) ? { background: sideBackground(colors, s === 'left' || s === 'right') } : { opacity: 0 }}
            aria-hidden="true"
          />
        ))}
        {CORNERS.map(([id, a, b, ends]) => {
          if (!on(a) || !on(b)) return null
          const [from, to] = ends(colors)
          return <span key={id} className={`tv-glow tv-glow-corner tv-glow-${id}`} style={{ background: from === to ? from : `linear-gradient(135deg, ${from}, ${to})` }} aria-hidden="true" />
        })}
        <div className="tv-screen" aria-hidden={children ? undefined : 'true'}>
          {children}
          {area && (
            <div className={`tv-area${flash ? ' is-flash' : ''}`} data-testid="tv-area" data-depth={depth} aria-hidden="true">
              <span className="tv-area-inner" style={{ top: `${area.y * 100}%`, bottom: `${area.y * 100}%`, left: `${area.x * 100}%`, right: `${area.x * 100}%` }} />
            </div>
          )}
        </div>
      </div>
      <figcaption>
        <span className="tv-caption">{caption}</span>
        {note && <span className="tv-note">{note}</span>}
      </figcaption>
    </figure>
  )
}
