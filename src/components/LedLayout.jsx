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
 * The TV as an input: tap a side to switch its LEDs on or off, tap a corner
 * to make it the start; a choice sets the direction.
 */
export default function LedLayout() {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  const { corner, cw } = decodeDirection(value('direction'))
  const on = (s) => String(value(`side${s}`)) !== '0'
  const arrow = arrowPath(corner, cw)
  const dirDef = paramDef('direction')

  return (
    <div className="ledlayout">
      <div className="ledtv" role="group" aria-label={t('leds.layout')}>
        <div className="ledtv-screen" aria-hidden="true" />
        {SIDES.map((s) => (
          <button
            key={s}
            type="button"
            className={`ledtv-side ledtv-side-${s} ${on(s) ? 'is-on' : ''}`}
            aria-pressed={on(s)}
            aria-label={t('leds.side', { side: t(`side.${s}`), state: t(on(s) ? 'leds.on' : 'leds.off') })}
            onClick={() => api.setParam(paramDef(`side${s}`), on(s) ? 0 : 1)}
          >
            <span>{t(`side.${s}`)}</span>
          </button>
        ))}
        {CORNERS.map((c) => (
          <button
            key={c}
            type="button"
            className={`ledtv-corner ledtv-corner-${c} ${corner === c ? 'is-start' : ''}`}
            aria-pressed={corner === c}
            aria-label={t('leds.startAt', { corner: t(`corner.${c}`) })}
            onClick={() => api.setParam(dirDef, encodeDirection(c, cw))}
          />
        ))}
        <svg className="ledtv-arrow" viewBox="0 0 100 62.5" aria-hidden="true">
          <defs>
            <marker id="ledtv-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" />
            </marker>
          </defs>
          <path d={arrow.d} markerEnd="url(#ledtv-head)" />
        </svg>
      </div>
      <p className="ledtv-summary" aria-live="polite">
        {t('leds.summary', { corner: t(`corner.${corner}`), dir: t(cw ? 'leds.cw' : 'leds.ccw') })}
      </p>
      <SaveNote k="direction" />
      {SIDES.map((s) => <SaveNote key={s} k={`side${s}`} />)}
      <Choice
        label={t('leds.direction')}
        value={cw ? 'cw' : 'ccw'}
        options={[{ value: 'cw', label: t('leds.cw') }, { value: 'ccw', label: t('leds.ccw') }]}
        onChange={(v) => api.setParam(dirDef, encodeDirection(corner, v === 'cw'))}
      />
    </div>
  )
}
