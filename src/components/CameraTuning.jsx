import { useEffect, useState } from 'react'
import { CAMERA_SECTIONS, paramDef, visibleParams } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { fetchCamStill } from '../lib/camStill.js'
import { useCamVideo } from '../state/useCamVideo.js'
import ParamField from './ParamField.jsx'
import ResetButton from './ResetButton.jsx'

function timeText(date, lang) {
  try {
    return date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return ''
  }
}

/** Small camera picture that stays in view while tuning (sticky on wide screens). */
function CamPreview() {
  const { api, caps, askKey } = useDevice()
  const { t, lang, camLive } = usePrefs()
  const [stamp, setStamp] = useState(() => Date.now())
  const [still, setStill] = useState(null) // { src, at }
  const [failed, setFailed] = useState(false)
  const c = api.client()
  const wanted = caps.camVideo || (caps.camVideoChoice && camLive)
  const video = useCamVideo(wanted && c ? c.camVideoUrl() : '', caps.keyOnAll ? askKey : null)
  const live = wanted && !video.failed
  const camSrc = c && !live ? c.camUrl(stamp) : ''
  useEffect(() => {
    if (!camSrc) return undefined
    let url = ''
    let alive = true
    // AbortController is missing in the old WebViews (Chrome 64) the app supports.
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    fetchCamStill(camSrc, { signal: ctl ? ctl.signal : undefined })
      .then((b) => {
        if (!alive) return
        url = URL.createObjectURL(b)
        setStill({ src: url, at: new Date() })
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
      if (ctl) ctl.abort()
      if (url) URL.revokeObjectURL(url)
      setStill(null)
      setFailed(false)
    }
  }, [camSrc])

  if (live) {
    // Exposure and the other values show at once in the live video
    return (
      <aside className="tuning-preview" aria-label={t('cam.alt')}>
        {video.picture ? <img src={video.picture} alt={t('cam.alt')} /> : <p className="hint">{t('cam.loading')}</p>}
        <div className="corners-bar"><span className="hint live-hint">{t('cam.live')}</span></div>
      </aside>
    )
  }
  return (
    <aside className="tuning-preview" aria-label={t('cam.alt')}>
      {still && <img src={still.src} alt={t('cam.alt')} />}
      <div className="corners-bar">
        <span className="hint">{still ? t('cam.takenAt', { time: timeText(still.at, lang) }) : t(failed ? 'cam.noPicture' : 'cam.loading')}</span>
        <button type="button" className="btn" onClick={() => setStamp(Date.now())}>{t('cam.newPicture')}</button>
      </div>
    </aside>
  )
}

/** All camera values in topic groups (Advanced), next to a live picture. */
export default function CameraTuning() {
  const { caps, params, value, api } = useDevice()
  const { t } = usePrefs()
  const all = visibleParams({ page: 'camera', advanced: true, caps, params: null })
    .filter((d) => d.level === 'advanced' && d.section.startsWith('cam-'))
    .filter((d) => d.writeOnly || d.source === 'status' || (params && Object.prototype.hasOwnProperty.call(params, d.key)))

  return (
    <section className="card" aria-labelledby="tuning-h">
      <h2 id="tuning-h">{t('tuning.title')}</h2>
      <p className="hint">{t('tuning.intro')}</p>
      <div className="tuning">
        <CamPreview />
        <div className="tuning-groups">
          {CAMERA_SECTIONS.map((sec) => {
            const defs = all.filter((d) => d.section === sec.id)
            if (!defs.length) return null
            return (
              <details key={sec.id} className={`advanced group ${sec.warn ? 'group-warn' : ''}`}>
                <summary>{t(`section.${sec.id}`)}</summary>
                <div className="advanced-body">
                  {sec.warn && <p className="notice-warn">{t('section.warn')}</p>}
                  {sec.id === 'cam-expert' && String(value('camresolution')) === '1' && (
                    <div className="notice notice-error" role="alert">
                      <p>{t('cam.res1')}</p>
                      <button type="button" className="btn" onClick={() => api.setParam(paramDef('camresolution'), 4)}>{t('cam.res1.fix')}</button>
                    </div>
                  )}
                  {defs.map((d) => <ParamField key={d.key} def={d} />)}
                  {sec.id === 'cam-area' ? <ResetButton id="tv:cam-area" /> : <p className="hint">{t('reset.none')}</p>}
                </div>
              </details>
            )
          })}
        </div>
      </div>
    </section>
  )
}
