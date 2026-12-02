import { useId } from 'react'
import SaveNote from './SaveNote.jsx'

/** On/off switch with a real label. */
export default function Toggle({ label, hint, checked, onChange, saveKey, disabled = false, param }) {
  const id = useId()
  return (
    <div className="field" data-param={param || saveKey}>
      <div className="switch-row">
        <label htmlFor={id}>
          {label}
          {hint && <span className="hint">{hint}</span>}
        </label>
        <input id={id} type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      </div>
      {saveKey && <SaveNote k={saveKey} />}
    </div>
  )
}
