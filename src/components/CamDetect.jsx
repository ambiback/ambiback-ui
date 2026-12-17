import { useEffect, useRef, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'
import Notice from './Notice.jsx'

// /camdetect states (firmware camdetect.h)
const DETECT = { IDLE: 0, RUNNING: 1, OK: 2, FAILED: 3 }
const POLL_MS = 1000
const LIMIT_MS = 90000

/**
 * "Find corners automatically". Hidden behind a note when the firmware has no
 * /camdetect (404). Calls onDone(ok) when the run ends.
 */
export default function CamDetect({ onDone }) {
  const { api, refresh, caps } = useDevice()
  const { t } = usePrefs()
  const [supported, setSupported] = useState(null)
  // A phone finds the TV by its brightness or by the film it shows; it needs to know which
  const [content, setContent] = useState('moving')
  const [run, setRun] = useState(null) // { state, message }
  const timer = useRef(null)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    let alive = true
    const c = api.client()
    if (!c) return undefined
    c.camDetect(false)
      .then((r) => { if (alive) setSupported(r !== null) })
      .catch(() => { if (alive) setSupported(true) })
    return () => {
      alive = false
      clearTimeout(timer.current)
    }
  }, [api])

  const finish = (r, ok) => {
    setRun(r)
    refresh()
    if (doneRef.current) doneRef.current(ok)
  }

  const start = async () => {
    const c = api.client()
    if (!c) return
    clearTimeout(timer.current)
    setRun({ state: DETECT.RUNNING, message: '' })
    const began = Date.now()
    try {
      const r = await c.camDetect(true, caps && caps.phone ? content : '')
      if (r === null) {
        setSupported(false)
        setRun(null)
        return
      }
      const poll = async () => {
        try {
          const s = await c.camDetect(false)
          if (s && s.state === DETECT.OK) return finish(s, true)
          if (s && s.state === DETECT.FAILED) return finish(s, false)
        } catch {
          // keep polling; the device may be busy while the LEDs flash
        }
        if (Date.now() - began > LIMIT_MS) return finish({ state: DETECT.FAILED, message: t('detect.timeout') }, false)
        timer.current = setTimeout(poll, POLL_MS)
      }
      if (r.state === DETECT.FAILED) return finish(r, false)
      timer.current = setTimeout(poll, POLL_MS)
    } catch (err) {
      finish({ state: DETECT.FAILED, message: err.message }, false)
    }
  }

  if (supported === false) return <p className="hint">{t('detect.unsupported')}</p>
  const busy = run && run.state === DETECT.RUNNING

  return (
    <div className="detect" data-param="camdetect">
      {caps && caps.phone && (
        <Choice
          label={t('detect.ask')}
          value={content}
          options={['moving', 'still', 'off'].map((v) => ({ value: v, label: t(`detect.ask.${v}`) }))}
          onChange={(v) => { if (!busy) setContent(v) }}
          param="detectcontent"
          list
        />
      )}
      {caps && caps.phone && content === 'off' ? <p className="hint">{t('detect.ask.offHint')}</p> : (
      <button type="button" className="btn btn-primary" onClick={start} disabled={busy || supported === null}>
        {busy ? t('detect.running') : t('detect.start')}
      </button>
      )}
      <div role="status" aria-live="polite">
        {busy && <p className="hint">{t(caps && caps.phone ? (content === 'moving' ? 'detect.runningHintFilm' : 'detect.runningHintPhone') : 'detect.runningHint')}</p>}
        {run && run.state === DETECT.OK && <Notice>{t('detect.ok')}{run.message && /estimated/i.test(run.message) ? ` ${t('detect.estimated')}` : ''}</Notice>}
        {run && run.state === DETECT.FAILED && (
          <Notice error>{t('detect.failed')}{run.message ? ` (${run.message})` : ''} {t('detect.manual')}</Notice>
        )}
      </div>
    </div>
  )
}
