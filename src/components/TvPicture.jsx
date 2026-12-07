import { useEffect, useRef, useState } from 'react'
import { projection, toMatrix3d } from '../lib/perspective.js'

/**
 * The part of the camera picture between the four TV corners, straightened
 * onto the screen of the TV. corners: { tl, tr, bl, br } in % of the picture.
 */
export default function TvPicture({ src, corners, alt }) {
  const box = useRef(null)
  const [size, setSize] = useState(null)

  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    // ResizeObserver is there from Chrome 64 on; older views only follow the window
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure)
      ro.observe(el)
      return () => ro.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  let transform = null
  if (src && corners && size && size.w > 0 && size.h > 0) {
    const { tl, tr, br, bl } = corners
    // The picture is laid out 100 x 100 px, so a corner in % is its point in px
    const m = projection(
      [[tl.x, tl.y], [tr.x, tr.y], [br.x, br.y], [bl.x, bl.y]],
      [[0, 0], [size.w, 0], [size.w, size.h], [0, size.h]],
    )
    if (m) transform = toMatrix3d(m)
  }

  return (
    <div className="tv-picture" ref={box}>
      {transform && <img src={src} alt={alt} style={{ transform }} draggable="false" />}
    </div>
  )
}
