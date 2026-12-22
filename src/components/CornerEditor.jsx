import { useEffect, useRef, useState } from 'react'
import { CORNERS, readCorners } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { useCamVideo } from '../state/useCamVideo.js'
import CamLiveSwitch from './CamLiveSwitch.jsx'
import CornerLoupe from './CornerLoupe.jsx'
import SaveNote from './SaveNote.jsx'

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)))

function timeText(date, lang) {
  try {
    return date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return date.toTimeString().slice(0, 8)
  }
}

/**
 * Camera picture with the four TV corners. Drag a corner, or focus it and use
 * the arrow keys (1 %, with Shift 5 %); an enlarged view shows the corner that
 * moves. A phone with a live video shows it, a camera controller when the user
 * switches it on; otherwise the picture only reloads on request.
 */
export default function CornerEditor({ reloadKey = 0 }) {
  const { params, api, caps, askKey } = useDevice()
  const { t, lang, camLive } = usePrefs()
  const [stamp, setStamp] = useState(() => Date.now())
  const [loaded, setLoaded] = useState(null)
  const [failed, setFailed] = useState(false)
  const [drag, setDrag] = useState(null) // { key, x, y }
  const [local, setLocal] = useState({})
  // The corner that moves with the keys, and the size of the picture for the enlarged view
  const [keyed, setKeyed] = useState('')
  const [frame, setFrame] = useState(null)
  const boxRef = useRef(null)
  const [picture, setPicture] = useState('')
  // Height / width of the picture. A phone standing upright sends it upright.
  const [ratio, setRatio] = useState(0.75)
  const measure = (e) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget
    if (w > 0 && h > 0) setRatio(Math.round((h / w) * 1000) / 1000)
  }

  const device = readCorners(params)

  // A detection or wizard step can ask for a fresh picture.
  useEffect(() => {
    if (reloadKey) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- reload on request */
      setStamp(Date.now())
      // Corners set from outside (reset, detection): the device's positions count again
      setLocal({})
    }
  }, [reloadKey])

  // The picture is fetched, not loaded by <img src>: an app that shows this UI
  // from an https page blocks http pictures, but lets fetch() through.
  const camClient = api.client()
  const wanted = caps.camVideo || (caps.camVideoChoice && camLive)
  const video = useCamVideo(wanted && camClient ? camClient.camVideoUrl() : '', caps.keyOnAll ? askKey : null)
  // Single pictures where there is no video, or while the phone sends none
  const live = wanted && !video.failed
  const camSrc = camClient && !live ? camClient.camUrl(stamp) : ''
  useEffect(() => {
    if (!camSrc) return undefined
    let url = ''
    let alive = true
    // AbortController is missing in the old WebViews (Chrome 64) the app supports.
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = setTimeout(() => {
      if (ctl) ctl.abort()
      else if (alive) setFailed(true)
    }, 15000)
    fetch(camSrc, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then((r) => {
        // A phone with a device key refuses the picture without the right key:
        // ask for it. The key is part of camSrc, so the picture loads again.
        if (r.status === 403 && caps.keyOnAll && alive) askKey()
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.blob()
      })
      .then((b) => {
        if (!alive) return
        url = URL.createObjectURL(b)
        setPicture(url)
        setFailed(false)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
      .finally(() => clearTimeout(timer))
    return () => {
      alive = false
      if (ctl) ctl.abort()
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [camSrc]) // eslint-disable-line react-hooks/exhaustive-deps -- caps and askKey only matter when the fetch answers

  // Forget local positions once the device reports them.
  useEffect(() => {
    if (!device) return
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- sync with device */
    setLocal((l) => {
      const next = { ...l }
      let changed = false
      for (const k of Object.keys(l)) {
        if (device[k] && device[k].x === l[k].x && device[k].y === l[k].y) {
          delete next[k]
          changed = true
        }
      }
      return changed ? next : l
    })
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!device) return null
  const pos = (k) => (drag && drag.key === k ? drag : local[k] || device[k])

  const commit = (k, p) => {
    setLocal((l) => ({ ...l, [k]: { x: p.x, y: p.y } }))
    api.setCorner(CORNERS.indexOf(k), p.x, p.y)
  }

  const measureFrame = () => {
    const r = boxRef.current.getBoundingClientRect()
    setFrame({ w: r.width, h: r.height, top: Math.max(0, -r.top), bottom: Math.min(r.height, window.innerHeight - r.top) })
  }

  const fromEvent = (e) => {
    const r = boxRef.current.getBoundingClientRect()
    return { x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) }
  }

  const pts = ['tl', 'tr', 'br', 'bl'].map((k) => `${pos(k).x},${pos(k).y * ratio}`).join(' ')
  const zoomed = drag ? drag.key : keyed
  const shownPicture = live ? video.picture : (failed ? '' : picture)
  // The box takes the shape of the picture; an upright one is only as high as the box is wide.
  const boxStyle = {
    aspectRatio: `1000 / ${Math.round(ratio * 1000)}`,
    '--picture-pad': `${ratio * 100}%`,
    ...(ratio > 1 ? { maxWidth: `${100 / ratio}%`, margin: '0 auto' } : {}),
  }

  return (
    <div className="corners" data-param="camerapoint">
      <div className="corners-box" ref={boxRef} style={boxStyle}>
        {live && video.picture && <img src={video.picture} alt={t('cam.alt')} onLoad={measure} draggable="false" />}
        {live && !video.picture && <div className="corners-missing">{t('cam.loading')}</div>}
        {!live && !failed && picture && (
          <img
            src={picture}
            alt={t('cam.alt')}
            onLoad={(e) => { measure(e); setLoaded(new Date()); setFailed(false) }}
            onError={() => setFailed(true)}
            draggable="false"
          />
        )}
        {!live && failed && <div className="corners-missing">{t('cam.noPicture')}</div>}
        <svg className="corners-area" viewBox={`0 0 100 ${ratio * 100}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon points={pts} />
        </svg>
        {CORNERS.map((k) => {
          const p = pos(k)
          return (
            <button
              key={k}
              type="button"
              className={`corner-handle ${drag && drag.key === k ? 'is-drag' : ''}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={t('cam.corner', { corner: t(`corner.${k}`), x: p.x, y: p.y })}
              onPointerDown={(e) => {
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                measureFrame()
                setKeyed('')
                setDrag({ key: k, ...p })
              }}
              onPointerMove={(e) => {
                if (drag && drag.key === k) setDrag({ key: k, ...fromEvent(e) })
              }}
              onPointerUp={() => {
                if (drag && drag.key === k) commit(k, drag)
                setDrag(null)
              }}
              onPointerCancel={() => setDrag(null)}
              onBlur={() => setKeyed('')}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 5 : 1
                const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
                if (!d) return
                e.preventDefault()
                measureFrame()
                setKeyed(k)
                commit(k, { x: clamp(p.x + d[0]), y: clamp(p.y + d[1]) })
              }}
            />
          )
        })}
        {zoomed && frame && shownPicture && <CornerLoupe at={pos(zoomed)} src={shownPicture} points={pts} ratio={ratio} frame={frame} />}
      </div>
      {live ? (
        <div className="corners-bar">
          <span className="hint live-hint">{t('cam.live')}</span>
        </div>
      ) : (
        <div className="corners-bar">
          <span className="hint">
            {loaded ? t('cam.takenAt', { time: timeText(loaded, lang) }) : t('cam.loading')}
          </span>
          <button type="button" className="btn" onClick={() => { setFailed(false); setStamp(Date.now()) }}>{t('cam.newPicture')}</button>
        </div>
      )}
      <CamLiveSwitch />
      <p className="hint">{t('cam.cornerHelp')}</p>
      {CORNERS.map((k, i) => <SaveNote key={k} k={`corner${i}`} />)}
    </div>
  )
}
