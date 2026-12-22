import { useEffect, useRef, useState } from 'react'
import { fetchCamStill } from '../lib/camStill.js'

/**
 * Single camera pictures (/cam.jpg) that renew themselves, as an object URL:
 * a picture of the camera without the cost of its live video. Pauses while
 * the page is hidden; the last picture stays when one does not arrive.
 *
 * client: the API client, or null to show none. every: ms between two pictures.
 */
export function useCamStill(client, every) {
  const [picture, setPicture] = useState('')
  const latest = useRef(client)
  useEffect(() => { latest.current = client })
  const address = client ? client.camUrl(0) : ''

  useEffect(() => {
    if (!address) return undefined
    let alive = true
    let timer = null
    let shown = ''
    // AbortController is missing in the old WebViews (Chrome 64) the app supports.
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    const load = async () => {
      if (!document.hidden) {
        try {
          const b = await fetchCamStill(latest.current.camUrl(Date.now()), { signal: ctl ? ctl.signal : undefined })
          if (!alive) return
          const old = shown
          shown = URL.createObjectURL(b)
          setPicture(shown)
          if (old) setTimeout(() => URL.revokeObjectURL(old), 1000)
        } catch {
          // the next one may arrive
        }
      }
      if (alive) timer = setTimeout(load, every)
    }
    load()
    return () => {
      alive = false
      clearTimeout(timer)
      if (ctl) ctl.abort()
      if (shown) URL.revokeObjectURL(shown)
      setPicture('')
    }
  }, [address, every])

  return picture
}
