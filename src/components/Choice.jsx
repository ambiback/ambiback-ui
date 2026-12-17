import { useId } from 'react'
import SaveNote from './SaveNote.jsx'

/** A row of choice chips (radio group). Wraps on small screens. `hideLabel`: the card's heading says it already. */
export default function Choice({ label, value, options, onChange, saveKey, param, hint, list, hideLabel }) {
  const id = useId()
  return (
    <fieldset className="field choice" data-param={param || saveKey}>
      <legend id={id} className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
      <div className={`chips ${list ? 'chips-list' : ''}`} role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <label key={o.value} className={`chip ${String(value) === String(o.value) ? 'is-on' : ''}`}>
            <input
              type="radio"
              name={id}
              value={o.value}
              checked={String(value) === String(o.value)}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}{o.sub && <>{' '}<span className="chip-sub">{o.sub}</span></>}</span>
          </label>
        ))}
      </div>
      {hint && <p className="hint">{hint}</p>}
      {saveKey && <SaveNote k={saveKey} />}
    </fieldset>
  )
}
