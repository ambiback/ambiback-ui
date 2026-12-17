import { useEffect, useRef, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'

// /blackmeasure states of the phone app
const BLACK = { IDLE: 0, RUNNING: 1, DONE: 2, TOO_BRIGHT: 3, NO_CORNERS: 4 }
const POLL_MS = 1000
// The phone waits up to a minute for a dark picture, then measures ten seconds
const LIMIT_MS = 80000

/**
 * Phone: "Measure the black level now" from a black picture on the TV. The
 * phone holds the exposure from the tap (best during a bright film scene) and
 * keeps its lamps dark while it waits for the black picture; a picture that
 * stays too bright answers state 3 with the level it gave. Hidden when the
 * phone's app has no /blackmeasure (404).
 */
export default function BlackMeasure() {
  const { api, refresh } = useDevice()
  const { t } = usePrefs()
  const [supported, setSupported] = useState(null)
  const [run, setRun] = useState(null) // { state, level }
  const timer = useRef(null)

  useEffect(() => {
    let alive = true
    const c = api.client()
    if (!c) return undefined
    c.blackMeasure(false)
      .then((r) => { if (alive) setSupported(r !== null) })
      .catch(() => { if (alive) setSupported(false) })
    return () => {
      alive = false
      clearTimeout(timer.current)
    }
  }, [api])

  const finish = (r) => {
    setRun(r)
    refresh()
  }

  const start = async () => {
    const c = api.client()
    if (!c) return
    clearTimeout(timer.current)
    setRun({ state: BLACK.RUNNING, level: 0 })
    const began = Date.now()
    try {
      const r = await c.blackMeasure(true)
      if (r === null) {
        setSupported(false)
        return
      }
      const poll = async () => {
        try {
          const s = await c.blackMeasure(false)
          if (s && s.state !== BLACK.RUNNING) return finish(s)
        } catch {
          // keep asking
        }
        if (Date.now() - began > LIMIT_MS) return finish({ state: BLACK.IDLE, level: 0 })
        timer.current = setTimeout(poll, POLL_MS)
      }
      timer.current = setTimeout(poll, POLL_MS)
    } catch (err) {
      setRun({ state: -1, message: err.message })
    }
  }

  if (!supported) return null
  const busy = run && run.state === BLACK.RUNNING
  return (
    <div className="detect" data-param="blackmeasure">
      <p className="hint">{t('black.hint')}</p>
      <button type="button" className="btn" onClick={start} disabled={busy}>
        {busy ? t('black.running') : t('black.start')}
      </button>
      <div role="status" aria-live="polite">
        {busy && <p className="hint">{t('black.runningHint')}</p>}
        {run && run.state === BLACK.DONE && <p className="note-ok">{t('black.done', { n: run.level })}</p>}
        {run && run.state === BLACK.TOO_BRIGHT && <p className="note-error">{t('black.bright', { n: run.level })}</p>}
        {run && run.state === BLACK.NO_CORNERS && <p className="note-error">{t('black.corners')}</p>}
        {run && run.state === -1 && <p className="note-error">{t('black.failed', { message: run.message })}</p>}
      </div>
    </div>
  )
}
