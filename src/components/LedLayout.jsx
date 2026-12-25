import { useId } from 'react'
import { decodeDirection, encodeDirection, paramDef } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'
import SaveNote from './SaveNote.jsx'

const SIDES = ['top', 'right', 'bottom', 'left']
const CORNERS = ['tl', 'tr', 'br', 'bl']

// First stretch of the LED run from the start corner, drawn inside the screen (viewBox 0 0 100 62.5).
const EDGE = { tl: [24, 17], tr: [76, 17], br: [76, 45.5], bl: [24, 45.5] }
const NEXT_CW = { tl: 'tr', tr: 'br', br: 'bl', bl: 'tl' }
const NEXT_CCW = { tl: 'bl', bl: 'br', br: 'tr', tr: 'tl' }

function arrowPath(corner, cw) {
  const [x1, y1] = EDGE[corner]
  const [x2, y2] = EDGE[(cw ? NEXT_CW : NEXT_CCW)[corner]]
  const x = x1 + (x2 - x1) * 0.45
  const y = y1 + (y2 - y1) * 0.45
  return { d: `M ${x1} ${y1} L ${x} ${y}` }
}

/**
 * The TV as a drawing: the sides with LEDs, the start corner and the
 * direction. `onSide(side)` makes the sides buttons (the device's own LEDs);
 * without it the sides are only drawn (a lamp of a phone), all lit unless `on` says otherwise.
 * `onCorner(corner)` and `onDirection(cw)` set where and which way it runs;
 * without them the start and the direction are left out (a lamp with one colour).
 */
export function LedLayoutView({ corner, cw, on = () => true, onSide, onCorner, onDirection, label, saveKeys = [] }) {
  const { t } = usePrefs()
  const markerId = `ledtv-head-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const arrow = arrowPath(corner, cw)
  return (
    <div className="ledlayout">
      <div className="ledtv" role="group" aria-label={label || t('leds.layout')}>
        <div className="ledtv-screen" aria-hidden="true" />
        {SIDES.map((s) => (onSide ? (
          <button
            key={s}
            type="button"
            className={`ledtv-side ledtv-side-${s} ${on(s) ? 'is-on' : ''}`}
            aria-pressed={on(s)}
            aria-label={t('leds.side', { side: t(`side.${s}`), state: t(on(s) ? 'leds.on' : 'leds.off') })}
            onClick={() => onSide(s)}
          >
            <span>{t(`side.${s}`)}</span>
          </button>
        ) : (
          <span key={s} className={`ledtv-side ledtv-side-${s} ${on(s) ? 'is-on' : ''} is-static`} aria-hidden="true"><span>{t(`side.${s}`)}</span></span>
        )))}
        {onCorner && CORNERS.map((c) => (
          <button
            key={c}
            type="button"
            className={`ledtv-corner ledtv-corner-${c} ${corner === c ? 'is-start' : ''}`}
            aria-pressed={corner === c}
            aria-label={t('leds.startAt', { corner: t(`corner.${c}`) })}
            onClick={() => onCorner(c)}
          />
        ))}
        {onDirection && <svg className="ledtv-arrow" viewBox="0 0 100 62.5" aria-hidden="true">
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" />
            </marker>
          </defs>
          <path d={arrow.d} markerEnd={`url(#${markerId})`} />
        </svg>}
      </div>
      {onDirection && <p className="ledtv-summary" aria-live="polite">
        {t('leds.summary', { corner: t(`corner.${corner}`), dir: t(cw ? 'leds.cw' : 'leds.ccw') })}
      </p>}
      {saveKeys.map((k) => <SaveNote key={k} k={k} />)}
      {onDirection && <Choice
        label={t('leds.direction')}
        value={cw ? 'cw' : 'ccw'}
        options={[{ value: 'cw', label: t('leds.cw') }, { value: 'ccw', label: t('leds.ccw') }]}
        onChange={(v) => onDirection(v === 'cw')}
      />}
    </div>
  )
}

/** The device's own LEDs: sides on and off, start corner and direction (/setparam). */
export default function LedLayout() {
  const { value, api } = useDevice()
  const { corner, cw } = decodeDirection(value('direction'))
  const dirDef = paramDef('direction')
  return (
    <LedLayoutView
      corner={corner}
      cw={cw}
      on={(s) => String(value(`side${s}`)) !== '0'}
      onSide={(s) => api.setParam(paramDef(`side${s}`), String(value(`side${s}`)) !== '0' ? 0 : 1)}
      onCorner={(c) => api.setParam(dirDef, encodeDirection(c, cw))}
      onDirection={(v) => api.setParam(dirDef, encodeDirection(corner, v))}
      saveKeys={['direction', ...SIDES.map((s) => `side${s}`)]}
    />
  )
}
