import { useId, useState } from 'react'
import { fmt } from '../lib/live.js'

const W = 300
const H = 80

/**
 * A line chart of one metric over the last minutes, newest on the right.
 * points: [{ t, v }], range: [lo, hi], now and spanMs place the time axis.
 * Hover or drag shows the value at that moment.
 */
export default function LiveChart({ points, range, now, spanMs, stepMs, label, unit, ago }) {
  // More than this between samples (failed poll, paused, hidden tab) breaks the line.
  const gapMs = stepMs * 2.5
  const [hover, setHover] = useState(null)
  const gid = useId()
  const [lo, hi] = range
  const x = (t) => W - ((now - t) / spanMs) * W
  const y = (v) => H - ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo || 1)) * H

  // Line segments between gaps (failed polls, paused, hidden tab).
  const segs = []
  let cur = null
  let prevT = null
  for (const p of points) {
    if (p.v == null || (prevT != null && p.t - prevT > gapMs)) cur = null
    if (p.v != null) {
      if (!cur) segs.push((cur = []))
      cur.push([x(p.t), y(p.v)])
    }
    prevT = p.t
  }
  const line = segs.map((s) => `M${s.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join('L')}`).join('')
  const area = segs
    .filter((s) => s.length > 1)
    .map((s) => `M${s[0][0].toFixed(1)},${H}L${s.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join('L')}L${s[s.length - 1][0].toFixed(1)},${H}Z`)
    .join('')
  const last = [...points].reverse().find((p) => p.v != null)
  const lastFresh = last && now - last.t < gapMs

  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = now - (1 - (e.clientX - r.left) / r.width) * spanMs
    let best = null
    for (const p of points) if (p.v != null && (!best || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p
    setHover(best && Math.abs(best.t - t) < Math.max(4000, stepMs * 1.5) ? best : null)
  }

  const pct = (p) => ({ left: `${(x(p.t) / W) * 100}%`, top: `${(y(p.v) / H) * 100}%` })

  return (
    <div
      className="live-plot"
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={() => setHover(null)}
      role="img"
      aria-label={label}
    >
      <span className="live-axis live-axis-top" aria-hidden="true">{fmt(hi)}{unit ? ` ${unit}` : ''}</span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line className="live-grid-line" x1="0" x2={W} y1="0.5" y2="0.5" vectorEffect="non-scaling-stroke" />
        <line className="live-grid-line" x1="0" x2={W} y1={H / 2} y2={H / 2} vectorEffect="non-scaling-stroke" />
        <line className="live-base-line" x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} vectorEffect="non-scaling-stroke" />
        {area && <path d={area} fill={`url(#${gid})`} />}
        {line && <path d={line} className="live-line" vectorEffect="non-scaling-stroke" />}
      </svg>
      {lastFresh && !hover && <span className="live-dot live-dot-now" style={pct(last)} aria-hidden="true" />}
      {hover && (
        <>
          <span className="live-cursor" style={{ left: pct(hover).left }} aria-hidden="true" />
          <span className="live-dot" style={pct(hover)} aria-hidden="true" />
          <span className={`live-tip ${x(hover.t) > W * 0.6 ? 'is-left' : ''}`} style={{ left: pct(hover).left }} aria-hidden="true">
            <strong>{fmt(hover.v)}{unit ? ` ${unit}` : ''}</strong> {ago(Math.round((now - hover.t) / 1000))}
          </span>
        </>
      )}
    </div>
  )
}
