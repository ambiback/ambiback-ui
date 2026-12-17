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
        <div className="tv-screen" aria-hidden={children ? undefined : 'true'}>
          {children}
          {area && (
            <div className="tv-area" data-testid="tv-area" data-depth={`${Math.round(area.x * 100)},${Math.round(area.y * 100)}`} aria-hidden="true">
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
