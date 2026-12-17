import { useEffect, useRef, useState } from 'react'
import { addSample, historySamples, withRate } from '../lib/live.js'
import { useDevice } from './context.js'

// History per device, kept while the app is open, so leaving the page and
// coming back does not start the charts from nothing.
const store = new Map()
// Devices whose history (/getlivehistory) was asked for already.
const historyAsked = new Set()

/**
 * Polls /getstatusasjson every `seconds` while the page is shown and the tab is
 * visible. Returns the samples [{ t, s }] of the last minutes; a failed poll
 * adds { s: null } so the charts show a gap. A phone (`phone`) fills the
 * charts once from its own history (/getlivehistory), so they show the last
 * minutes at once.
 */
export default function useLiveStatus(paused, seconds, phone = false) {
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
      if (phone && !historyAsked.has(id)) {
        historyAsked.add(id)
        try {
          const h = await c.getLiveHistory()
          const at = Date.now()
          const have = store.get(id) || []
          // Only what is older than the first own sample, so nothing comes twice
          const first = have.length ? have[0].t : at
          if (alive && h) store.set(id, [...historySamples(h, at).filter((x) => x.t < first), ...have])
        } catch {
          // No history: the charts start empty
        }
      }
      let s = null
      try {
        s = await c.getStatus()
      } catch {
        s = null
      }
      busy.current = false
      if (!alive) return
      const t = Date.now()
      const prev = store.get(id) || []
      const next = addSample(prev, t, withRate(prev, t, s))
      store.set(id, next)
      setTick((n) => n + 1)
    }
    tick()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [api, id, paused, seconds, phone])

  return store.get(id) || []
}
