import { useId } from 'react'
import SaveNote from './SaveNote.jsx'

/** A row of choice chips (radio group). Wraps on small screens. */
export default function Choice({ label, value, options, onChange, saveKey, param }) {
  const id = useId()
  return (
    <fieldset className="field choice" data-param={param || saveKey}>
      <legend id={id}>{label}</legend>
      <div className="chips" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <label key={o.value} className={`chip ${String(value) === String(o.value) ? 'is-on' : ''}`}>
            <input
              type="radio"
              name={id}
              value={o.value}
              checked={String(value) === String(o.value)}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {saveKey && <SaveNote k={saveKey} />}
    </fieldset>
  )
}
