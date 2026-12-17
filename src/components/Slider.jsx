import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createThrottle } from '../lib/throttle.js'
import { usePrefs } from '../state/context.js'
import SaveNote from './SaveNote.jsx'

/**
 * Range control that sends at most every 150 ms while dragging and once more
 * on release. `toDevice`/`fromDevice` map between shown and device values.
 * `def`: default (shown units); a small ↺ beside the value sets it again.
 * `boost` ({ from, strong }): values above `from` amplify; the track turns the
 * warn colour there, from `strong` on the error colour, with a tick at `from`
 * and "boosted" beside the value (not colour alone).
 */
export default function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onSend,
  saveKey,
  format = (v) => String(v),
  showNumber = false,
  hint,
  disabled = false,
  param,
  // Labels of "−" and "+" buttons beside the slider ({ less, more }), one step each, like the zoom of the app
  stepButtons,
  def,
  boost,
}) {
  const id = useId()
  const { t } = usePrefs()
  const [local, setLocal] = useState(null)
  const sendRef = useRef(onSend)
  useEffect(() => {
    sendRef.current = onSend
  }, [onSend])
  const throttle = useMemo(() => createThrottle((v) => sendRef.current(v), 150), [])
  useEffect(() => () => throttle.cancel(), [throttle])

  const shown = local ?? (Number.isFinite(Number(value)) ? Number(value) : min)

  const release = () => {
    throttle.flush()
    setLocal(null)
  }

  const onChange = (e) => {
    const v = Number(e.target.value)
    setLocal(v)
    throttle.push(v)
  }

  const nudge = (dir) => {
    const v = Math.min(max, Math.max(min, Math.round((Number(shown) + dir * step) * 1000) / 1000))
    setLocal(null)
    if (v !== Number(shown)) onSend(v)
  }

  const n = Number(shown)
  const boosted = boost && shown !== '' && n > boost.from
  const strong = boosted && boost.strong != null && n >= boost.strong
  const valueText = (v) => (boosted ? `${format(v)} · ${t('slider.boosted')}` : format(v))
  const hasDef = def != null && Number.isFinite(Number(def)) && Number(def) >= min && Number(def) <= max
  const showReset = hasDef && !disabled && shown !== '' && Math.abs(n - Number(def)) > 1e-9
  const resetLabel = hasDef ? t('slider.reset', { label, value: format(Number(def)) }) : ''
  const reset = () => {
    throttle.cancel()
    setLocal(null)
    onSend(Number(def))
  }
  const pct = (v) => (max > min ? Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) : 0)
  const boostStyle = boost ? { '--range-pct': `${pct(shown === '' ? min : n)}%` } : undefined

  let range = (
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={shown === '' ? min : shown}
      disabled={disabled}
      className={boost ? `range-boost${boosted ? ' is-boost' : ''}${strong ? ' is-boost-strong' : ''}` : undefined}
      style={boostStyle}
      aria-valuetext={valueText(shown)}
      aria-describedby={hint ? `${id}-hint` : undefined}
      onChange={onChange}
      onPointerUp={release}
      onKeyUp={release}
      onBlur={() => setLocal(null)}
    />
  )
  if (boost) {
    range = (
      <div className="range-wrap">
        <span className="range-tick" style={{ '--tick-pct': pct(boost.from) / 100 }} aria-hidden="true" />
        {range}
      </div>
    )
  }

  return (
    <div className="field" data-param={param || saveKey}>
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {saveKey && <SaveNote k={saveKey} />}
        {showNumber ? (
          <input
            className="number"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            value={shown}
            disabled={disabled}
            aria-label={label}
            onChange={(e) => setLocal(e.target.value === '' ? '' : Number(e.target.value))}
            onBlur={(e) => {
              if (local !== null && e.target.value !== '') {
                const v = Math.min(max, Math.max(min, Number(e.target.value)))
                if (Number.isFinite(v)) onSend(v)
              }
              setLocal(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        ) : (
          <output htmlFor={id} className={`field-value${boosted ? ' is-boost' : ''}${strong ? ' is-boost-strong' : ''}`} data-testid="slider-value">{valueText(shown)}</output>
        )}
        {showNumber && boosted && <span className={`boost-tag${strong ? ' is-boost-strong' : ''}`}>{t('slider.boosted')}</span>}
        {showReset && (
          <button type="button" className="icon-btn reset-btn" aria-label={resetLabel} title={resetLabel} onClick={reset}>
            <span aria-hidden="true">↺</span>
          </button>
        )}
      </div>
      {stepButtons ? (
        <div className="range-steps">
          <button type="button" className="icon-btn step-btn" aria-label={stepButtons.less} title={stepButtons.less} disabled={disabled || Number(shown) <= min} onClick={() => nudge(-1)}>−</button>
          {range}
          <button type="button" className="icon-btn step-btn" aria-label={stepButtons.more} title={stepButtons.more} disabled={disabled || Number(shown) >= max} onClick={() => nudge(1)}>+</button>
        </div>
      ) : range}
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}
