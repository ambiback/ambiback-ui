import { LOUPE, LOUPE_ZOOM, loupePosition } from '../lib/loupe.js'

/**
 * The finger covers the corner it moves: a round, enlarged view of the picture
 * around the corner, like in the app AmbiBack Cam.
 * at: the corner in percent; points: the outline of the TV as SVG points in a
 * box of 100 x ratio * 100; frame: size of the picture and its visible part.
 */
export default function CornerLoupe({ at, src, points, ratio, frame }) {
  const x = (at.x / 100) * frame.w
  const y = (at.y / 100) * frame.h
  const pos = loupePosition({ x, y }, frame)
  const inner = {
    width: `${frame.w * LOUPE_ZOOM}px`,
    height: `${frame.h * LOUPE_ZOOM}px`,
    transform: `translate(${LOUPE / 2 - x * LOUPE_ZOOM}px, ${LOUPE / 2 - y * LOUPE_ZOOM}px)`,
  }
  return (
    <div className="corner-loupe" data-testid="corner-loupe" aria-hidden="true" style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${LOUPE}px`, height: `${LOUPE}px` }}>
      <div className="corner-loupe-view" style={inner}>
        {src && <img src={src} alt="" draggable="false" />}
        <svg viewBox={`0 0 100 ${ratio * 100}`} preserveAspectRatio="none"><polygon points={points} /></svg>
      </div>
    </div>
  )
}
