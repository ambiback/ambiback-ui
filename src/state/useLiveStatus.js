import { useEffect, useRef, useState } from 'react'
import { addSample } from '../lib/live.js'
import { useDevice } from './context.js'

// History per device, kept while the app is open, so leaving the page and
// coming back does not start the charts from nothing.
const store = new Map()

/**
 * Polls /getstatusasjson every `seconds` while the page is shown and the tab is
 * visible. Returns the samples [{ t, s }] of the last minutes; a failed poll
 * adds { s: null } so the charts show a gap.
 */
export default function useLiveStatus(paused, seconds) {
  const { api, base } = useDevice()
  const id = base || ''
  // Bumped after every sample; the list itself lives in the store.
  const [, setTick] = useState(0)
  const busy = useRef(false)

  useEffect(() => {
    if (paused) return undefined
    let alive = true
    let timer = null
    const tick = async () => {
      timer = setTimeout(tick, seconds * 1000)
      if (busy.current || document.visibilityState !== 'visible') return
      const c = api.client()
      if (!c) return
      busy.current = true
      let s = null
      try {
        s = await c.getStatus()
      } catch {
        s = null
      }
      busy.current = false
      if (!alive) return
      const next = addSample(store.get(id) || [], Date.now(), s)
      store.set(id, next)
      setTick((n) => n + 1)
    }
    tick()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [api, id, paused, seconds])

  return store.get(id) || []
}
