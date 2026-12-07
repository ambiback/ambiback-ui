import { useEffect, useState } from 'react'
import { createMjpegReader } from '../lib/mjpeg.js'

const RETRY_MS = 2000

/**
 * The live camera video of a phone (/cam.mjpeg), as an object URL that
 * changes with every picture. Read with fetch(), not <img src>: an app that
 * shows this UI from an https page blocks http pictures, but lets fetch()
 * through. The phone ends a video after a few minutes; it is opened again.
 *
 * url: the address of the video, or '' to show none.
 * onRefused: called on HTTP 403 (the phone wants its device key).
 * Returns { picture, failed, at }: failed once the first try found no video
 * (then show single pictures instead), at the time of the last picture.
 */
export function useCamVideo(url, onRefused) {
  const [picture, setPicture] = useState('')
  const [failed, setFailed] = useState(false)
  const [at, setAt] = useState(null)

  useEffect(() => {
    if (!url) return undefined
    let alive = true
    let reader = null
    let retry = null
    let ctl = null
    // The previous picture stays until the next one is shown; then it goes.
    let shown = []
    let pictures = 0

    const show = (bytes, type) => {
      const next = URL.createObjectURL(new Blob([bytes], { type }))
      shown.push(next)
      while (shown.length > 2) URL.revokeObjectURL(shown.shift())
      pictures++
      setPicture(next)
      setFailed(false)
      setAt(new Date())
    }

    const open = () => {
      if (!alive) return
      // AbortController is missing in the old WebViews (Chrome 64) the app supports.
      ctl = typeof AbortController === 'function' ? new AbortController() : null
      fetch(url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
        .then((r) => {
          if (r.status === 403 && alive && onRefused) onRefused()
          if (!r.ok || !r.body || !r.body.getReader) throw new Error(`HTTP ${r.status}`)
          reader = r.body.getReader()
          const push = createMjpegReader(show)
          const step = () => reader.read().then(({ done, value }) => {
            if (done || !alive) return
            push(value)
            return step()
          })
          return step()
        })
        .catch(() => {})
        .finally(() => {
          if (!alive) return
          // Never a picture: the phone has no video now (light off, too warm, too many)
          if (!pictures) setFailed(true)
          retry = setTimeout(open, RETRY_MS)
        })
    }
    open()

    return () => {
      alive = false
      clearTimeout(retry)
      if (ctl) ctl.abort()
      if (reader) reader.cancel().catch(() => {})
      shown.forEach((u) => URL.revokeObjectURL(u))
      shown = []
      setPicture('')
    }
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps -- onRefused only matters when the fetch answers

  return { picture, failed, at }
}
