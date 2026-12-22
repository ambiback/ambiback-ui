import { useEffect, useRef, useState } from 'react'
import { createMjpegReader } from '../lib/mjpeg.js'

const RETRY_MS = 2000
const NONE = { picture: '', failed: false, at: null }

// One connection per address, shared by everything on the page that shows it:
// a camera controller sends one video at a time and ends the older one.
const sources = new Map()

function openSource(url) {
  const listeners = new Set()
  let state = NONE
  let alive = true
  let reader = null
  let retry = null
  let ctl = null
  // The previous picture stays until the next one is shown; then it goes.
  let shown = []
  let pictures = 0

  const publish = (next) => {
    state = { ...state, ...next }
    listeners.forEach((l) => l.onState(state))
  }

  const show = (bytes, type) => {
    if (!alive) return
    const next = URL.createObjectURL(new Blob([bytes], { type }))
    shown.push(next)
    while (shown.length > 2) URL.revokeObjectURL(shown.shift())
    pictures++
    publish({ picture: next, failed: false, at: new Date() })
  }

  const open = () => {
    if (!alive) return
    // AbortController is missing in the old WebViews (Chrome 64) the app supports.
    ctl = typeof AbortController === 'function' ? new AbortController() : null
    fetch(url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then((r) => {
        if (r.status === 403 && alive) {
          // One question for the key is enough
          const asking = [...listeners].find((l) => l.onRefused)
          if (asking) asking.onRefused()
        }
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
        // Never a picture: the device has no video now (light off, too warm, too many)
        if (!pictures) publish({ failed: true })
        retry = setTimeout(open, RETRY_MS)
      })
  }
  open()

  return {
    listeners,
    current: () => state,
    close: () => {
      alive = false
      clearTimeout(retry)
      if (ctl) ctl.abort()
      if (reader) reader.cancel().catch(() => {})
      shown.forEach((u) => URL.revokeObjectURL(u))
      shown = []
    },
  }
}

/**
 * The live camera video of a device (/cam.mjpeg), as an object URL that
 * changes with every picture. Read with fetch(), not <img src>: an app that
 * shows this UI from an https page blocks http pictures, but lets fetch()
 * through. A phone ends a video after a few minutes; it is opened again.
 *
 * url: the address of the video, or '' to show none.
 * onRefused: called on HTTP 403 (the phone wants its device key).
 * Returns { picture, failed, at }: failed once the first try found no video
 * (then show single pictures instead), at the time of the last picture.
 */
export function useCamVideo(url, onRefused) {
  const [state, setState] = useState(NONE)
  const refused = useRef(onRefused)
  useEffect(() => { refused.current = onRefused })

  useEffect(() => {
    if (!url) return undefined
    let source = sources.get(url)
    if (!source) {
      source = openSource(url)
      sources.set(url, source)
    }
    const listener = {
      onState: setState,
      onRefused: onRefused ? () => refused.current && refused.current() : null,
    }
    source.listeners.add(listener)
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- joins a video that is already running */
    setState(source.current())
    return () => {
      source.listeners.delete(listener)
      if (!source.listeners.size) {
        source.close()
        sources.delete(url)
      }
      setState(NONE)
    }
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps -- onRefused only matters when the fetch answers

  return state
}
