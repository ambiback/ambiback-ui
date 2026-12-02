import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createThrottle } from '../lib/throttle.js'
import SaveNote from './SaveNote.jsx'

/**
 * Range control that sends at most every 150 ms while dragging and once more
 * on release. `toDevice`/`fromDevice` map between shown and device values.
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
}) {
  const id = useId()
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

  return (
    <div className="field">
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
          <output htmlFor={id} className="field-value">{format(shown)}</output>
        )}
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown === '' ? min : shown}
        disabled={disabled}
        aria-valuetext={format(shown)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={onChange}
        onPointerUp={release}
        onKeyUp={release}
        onBlur={() => setLocal(null)}
      />
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}
