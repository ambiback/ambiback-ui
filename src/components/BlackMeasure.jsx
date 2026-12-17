import { useEffect, useRef, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import Notice from './Notice.jsx'

// /blackmeasure states of the phone app
const BLACK = { IDLE: 0, RUNNING: 1, DONE: 2, TOO_BRIGHT: 3, NO_CORNERS: 4 }
const POLL_MS = 1000
// The level the phone measures by itself is read again this often
const LEVEL_MS = 5000
// The phone waits up to a minute for a dark picture, then measures ten seconds
const LIMIT_MS = 80000

/**
 * Phone: the black level the phone measures by itself (`auto`), and "Measure
 * the black level now" from a black picture on the TV, offered only while the
 * light runs (`running`), like the app. The phone holds the exposure from the
 * tap (best during a bright film scene) and keeps its lamps dark while it waits
 * for the black picture; a picture that stays too bright answers state 3 with
 * the level it gave. Hidden when the phone's app has no /blackmeasure (404).
 */
export default function BlackMeasure({ auto = false, running = true }) {
  const { api, refresh } = useDevice()
  const { t } = usePrefs()
  const [supported, setSupported] = useState(null)
  const [level, setLevel] = useState(null)
  const [run, setRun] = useState(null) // { state, level }
  const timer = useRef(null)
  const busy = run && run.state === BLACK.RUNNING

  useEffect(() => {
    let alive = true
    const c = api.client()
    if (!c) return undefined
    c.blackMeasure(false)
      .then((r) => {
        if (!alive) return
        setSupported(r !== null)
        if (r && r.level != null) setLevel(Number(r.level))
      })
      .catch(() => { if (alive) setSupported(false) })
    return () => {
      alive = false
      clearTimeout(timer.current)
    }
  }, [api])

  // While the phone measures by itself its level moves: read it now and then
  useEffect(() => {
    if (!auto || !supported || busy) return undefined
    const id = setInterval(() => {
      const c = api.client()
      if (!c || document.visibilityState !== 'visible') return
      c.blackMeasure(false).then((r) => {
        if (r && r.state !== BLACK.RUNNING && r.level != null) setLevel(Number(r.level))
      }, () => {})
    }, LEVEL_MS)
    return () => clearInterval(id)
  }, [api, auto, supported, busy])

  const finish = (r) => {
    setRun(r)
    if (r && r.state === BLACK.DONE && r.level != null) setLevel(Number(r.level))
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
  return (
    <div className="detect" data-param="blackmeasure">
      {auto && level != null && (
        <p data-testid="black-measured">{t(running ? 'black.measured' : 'black.measuredOff', { n: level })}</p>
      )}
      {running && (
        <>
          <p className="hint">{t('black.hint')}</p>
          <button type="button" className="btn" onClick={start} disabled={busy}>
            {busy ? t('black.running') : t('black.start')}
          </button>
        </>
      )}
      <div role="status" aria-live="polite">
        {busy && <Notice>{t('black.runningHint')}</Notice>}
        {run && run.state === BLACK.DONE && <Notice>{t('black.done', { n: run.level })}</Notice>}
        {run && run.state === BLACK.TOO_BRIGHT && <Notice error>{t('black.bright', { n: run.level })}</Notice>}
        {run && run.state === BLACK.NO_CORNERS && <Notice error>{t('black.corners')}</Notice>}
        {run && run.state === -1 && <Notice error>{t('black.failed', { message: run.message })}</Notice>}
      </div>
    </div>
  )
}
