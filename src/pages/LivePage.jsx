import { useEffect, useId, useRef, useState } from 'react'
import LiveChart from '../components/LiveChart.jsx'
import { averageColor, colorStrip, dropShare, duration, fmt, headline, isLivePhone, LIVE_INTERVALS, liveInterval, METRICS, phoneFacts, phoneRows, sectorSides, series, smoothed, stats, WINDOW_S, yRange } from '../lib/live.js'
import { useDevice, usePrefs } from '../state/context.js'
import { KEYS, read, write } from '../state/storage.js'
import useLiveStatus from '../state/useLiveStatus.js'
import Notice from '../components/Notice.jsx'
import SectorRing from '../components/SectorRing.jsx'

const GROUPS = ['frames', 'phone', 'system', 'camera']

/** A status word from the firmware ('connected') in the UI language, or as it is. */
function word(t, v) {
  const k = `live.state.${String(v || '').toLowerCase()}`
  const s = t(k)
  return s === k ? v : s
}

function signal(t, v) {
  if (v == null || v === 0) return null
  if (v >= -60) return t('signal.good')
  if (v >= -72) return t('signal.ok')
  return t('signal.weak')
}

function MetricCard({ metric, list, now, latest, bridge, span, step }) {
  const { t } = usePrefs()
  const points = series(list.filter((x) => x.t > now - span * 1000), metric)
  const st = stats(points)
  const unit = metric.unit === 'fps' ? t('live.unit.fps') : metric.unit
  const name = t(bridge && metric.key === 'ledfps' ? 'live.m.outfps' : `live.m.${metric.key}`)
  const cur = latest ? points[points.length - 1].v : null
  const dk = `live.d.${bridge && metric.key === 'ledfps' ? 'outfps' : metric.key}`
  const desc = t(dk)
  const ago = (s) => (s < 1 ? t('live.now') : t('live.ago', { s }))
  const summary = st
    ? t('live.summary', { name, cur: fmt(cur), unit, min: fmt(st.min), avg: fmt(st.avg), max: fmt(st.max), m: span / 60 })
    : `${name}: ${t('live.nodata')}`

  let note = null
  if (metric.key === 'wifirssi') note = signal(t, cur)
  if (metric.key === 'netdrpfps') {
    const share = dropShare(list)
    if (share != null) note = t('live.dropShare', { p: fmt(share) })
  }

  return (
    <section className="card live-card" data-metric={metric.key} data-points={st ? st.n : 0} aria-label={name}>
      <div className="live-head">
        <h3 className="live-name">{name}</h3>
        <p className="live-value">
          <span className="live-num" data-testid={`live-${metric.key}`}>{fmt(cur)}</span>
          {unit && <span className="live-unit">{unit}</span>}
        </p>
      </div>
      {desc !== dk && <p className="hint live-desc">{desc}</p>}
      <LiveChart points={points} range={yRange(metric, st)} now={now} spanMs={span * 1000} stepMs={step * 1000} label={summary} unit={unit} ago={ago} />
      <div className="live-x" aria-hidden="true">
        <span>{t('live.minutesAgo', { m: span / 60 })}</span>
        <span>{t('live.now')}</span>
      </div>
      <p className="live-stats">
        {st ? (
          <>
            <span>{t('live.min')} <b>{fmt(st.min)}</b></span>
            <span>{t('live.avg')} <b>{fmt(st.avg)}</b></span>
            <span>{t('live.max')} <b>{fmt(st.max)}</b></span>
            {note && <span className="live-note">{note}</span>}
          </>
        ) : t('live.nodata')}
      </p>
    </section>
  )
}

export default function LivePage() {
  const { caps } = useDevice()
  const { t, advanced } = usePrefs()
  const [paused, setPaused] = useState(false)
  const [span, setSpan] = useState(60)
  const rangeId = useId()
  const everyId = useId()
  const [seconds, setSeconds] = useState(() => liveInterval(read(KEYS.livePoll)))
  const list = useLiveStatus(paused, seconds, caps.phone)
  const last = list[list.length - 1]
  const s = last ? last.s : null
  // The newest answer that worked decides which metrics this device has.
  const known = [...list].reverse().find((x) => x.s)
  const shape = known ? known.s : null
  const now = last ? last.t : 0
  const head = list.length ? headline(smoothed(list, Math.max(1, Math.round(5 / seconds))), caps) : { key: 'live.head.waiting', tone: 'idle' }

  const livePhone = caps.phone && isLivePhone(shape)
  const ring = useSectorColors(caps.phone && !paused, last)

  const metrics = shape ? METRICS.filter((m) => m.show(shape, caps) && (!m.advanced || advanced)) : []
  const facts = livePhone
    // A phone of app 0.9: battery and licence here, the rest in its rows
    ? phoneFacts(shape).filter(([k]) => k !== 'live.f.tv').map(([k, text, vars]) => [k, t(text, vars)])
    : shape
    ? [
        ['live.f.mode', shape.modestatus],
        !caps.camera ? ['live.f.video', word(t, shape.videostatus)] : null,
        shape.hueenabled === '1' ? ['live.f.hue', word(t, shape.huestatus)] : null,
        'dreamscreenstatus' in shape ? ['live.f.dreamscreen', word(t, shape.dreamscreenstatus)] : null,
        ['live.f.wifi', shape.wifinetwork],
        Number(shape.blkscnds) > 0 ? ['live.f.black', t(duration(shape.blkscnds).key, duration(shape.blkscnds).vars)] : null,
        advanced && shape.cpufreq ? ['live.f.cpu', `${shape.cpufreq} MHz · ${t('live.tasks', { n: shape.cpunumtasks })}`] : null,
        ...(caps.phone ? phoneFacts(shape).map(([k, text, vars]) => [k, t(text, vars)]) : []),
      ].filter((f) => f && f[1])
    : []

  return (
    <div className="page page-live">
      <div className="live-top">
        <h1>{t('live.title')}</h1>
        <div className="chips live-range" role="radiogroup" aria-label={t('live.range')}>
          {[60, WINDOW_S].map((v) => (
            <label key={v} className={`chip ${span === v ? 'is-on' : ''}`}>
              <input type="radio" name={rangeId} checked={span === v} onChange={() => setSpan(v)} />
              <span>{t('live.minutes', { m: v / 60 })}</span>
            </label>
          ))}
        </div>
        <label className="visually-hidden" htmlFor={everyId}>{t('live.interval')}</label>
        <select id={everyId} className="live-every" value={seconds} onChange={(e) => { const v = liveInterval(e.target.value); setSeconds(v); write(KEYS.livePoll, String(v)) }}>
          {LIVE_INTERVALS.map((v) => <option key={v} value={v}>{t('live.everyOption', { s: v })}</option>)}
        </select>
        <button type="button" className="btn" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
          {paused ? t('live.resume') : t('live.pause')}
        </button>
      </div>

      {/* A phone, like its app: the state beside the charts on a wide screen */}
      <div className={caps.phone ? 'live-split' : 'live-stack'}>
        <section className={`card live-hero tone-${head.tone}`} aria-live="polite">
          <p className="live-pulse">
            <span className={`live-badge ${paused ? 'is-paused' : ''}`} aria-hidden="true" />
            {paused ? t('live.paused') : t('live.every', { s: seconds })}
          </p>
          <p className="live-headline" data-testid="live-headline">{t(head.key, head.vars)}</p>
          {hueError(shape) && <Notice error>{shape.hueerror}</Notice>}
          {ring && <SectorRing sides={ring} label={t('live.ring')} />}
          {livePhone && <PhoneStatus s={shape} />}
          {facts.length > 0 && (
            <dl className="live-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <div className="live-charts">
          {GROUPS.map((g) => {
            const ms = metrics.filter((m) => m.group === g)
            if (!ms.length) return null
            return (
              <section key={g} className="live-group" aria-labelledby={`live-g-${g}`}>
                <h2 id={`live-g-${g}`} className="live-group-h">{t(`live.g.${g}`)}</h2>
                <div className="live-grid">
                  {ms.map((m) => <MetricCard key={m.key} metric={m} list={list} now={now} latest={Boolean(s)} bridge={caps.bridge} span={span} step={seconds} />)}
                </div>
              </section>
            )
          })}
          {caps.phone && <ColorStrip list={list} now={now} span={span} step={seconds} />}
        </div>
      </div>
    </div>
  )
}

/**
 * The colours a phone sends, asked for again with every new sample. Stops
 * asking when the phone has no /getsectorcolors (older app). Their average is
 * kept on the sample as the colour of the picture (`color`, for the strip;
 * the history brings its own).
 */
function useSectorColors(on, sample) {
  const { api } = useDevice()
  const [sides, setSides] = useState(null)
  const missing = useRef(false)
  useEffect(() => {
    if (!on || !sample || missing.current) return undefined
    const c = api.client()
    if (!c) return undefined
    let alive = true
    c.getSectorColors().then((d) => {
      if (!alive) return
      if (d == null) missing.current = true
      const sides = sectorSides(d)
      const c = averageColor(sides)
      if (c) sample.color = c
      setSides(sides)
    }).catch(() => {})
    return () => { alive = false }
  }, [api, on, sample])
  return on ? sides : null
}

/** The colour of the picture over the span, like the strip of the app. */
function ColorStrip({ list, now, span, step }) {
  const { t } = usePrefs()
  const parts = colorStrip(list, now, span * 1000, (x) => (x.s && x.s.phonecolor) || x.color || null, step * 2500)
  if (!parts.length) return null
  return (
    <section className="live-group" aria-labelledby="live-g-color">
      <h2 id="live-g-color" className="live-group-h">{t('live.color')}</h2>
      <div className="card live-strip-card">
        <svg className="live-strip" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={t('live.colorLabel', { m: span / 60 })} data-testid="live-color-strip" data-count={parts.length}>
          {parts.map((p, i) => <rect key={i} x={p.x} y="0" width={p.w + 0.05} height="10" fill={p.color} />)}
        </svg>
        <div className="live-x" aria-hidden="true">
          <span>{t('live.minutesAgo', { m: span / 60 })}</span>
          <span>{t('live.now')}</span>
        </div>
      </div>
    </section>
  )
}

/** A phone's live status as rows, with notices for what needs the user. */
function PhoneStatus({ s }) {
  const { t, lang } = usePrefs()
  const rows = phoneRows(s, t, lang)
  const st = s.phonestate
  return (
    <>
      {(st === 'stalled' || st === 'cooling') && <Notice error data-testid="phone-state-notice">{t(`live.notice.${st}`)}</Notice>}
      {st === 'standby' && <Notice data-testid="phone-state-notice">{t('live.notice.standby')}</Notice>}
      {(s.phonecorners === 'moved' || s.phonecorners === 'invalid') && (
        <Notice error data-testid="phone-corners-notice">
          {t(`live.notice.corners.${s.phonecorners}`)} <a href="#/camera">{t('live.notice.cornersLink')}</a>
        </Notice>
      )}
      <dl className="live-rows">
        {rows.map(([k, v, note]) => (
          <div key={k} data-row={k}>
            <dt>{t(k)}</dt>
            <dd>
              {v}
              {note && <span className="live-row-note">{t(note)}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function hueError(s) {
  return s && s.hueenabled === '1' && s.hueerror
}
