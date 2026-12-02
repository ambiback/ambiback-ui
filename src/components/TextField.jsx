import { useId, useState } from 'react'
import SaveNote from './SaveNote.jsx'

/**
 * Text or number field that sends only when confirmed (Enter or leaving the
 * field), never on every key press.
 */
export default function TextField({ label, hint, value, onSend, saveKey, type = 'text', min, max, secret = false, param }) {
  const id = useId()
  const [draft, setDraft] = useState(null)
  const shown = draft ?? (value == null ? '' : String(value))

  const commit = () => {
    if (draft === null) return
    let v = draft.trim()
    if (type === 'number') {
      const n = Number(v)
      if (v === '' || !Number.isFinite(n)) {
        setDraft(null)
        return
      }
      v = Math.min(max ?? n, Math.max(min ?? n, Math.round(n)))
    }
    if (String(v) !== String(value ?? '')) onSend(v)
    setDraft(null)
  }

  return (
    <div className="field" data-param={param || saveKey}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={secret ? 'password' : type === 'number' ? 'number' : 'text'}
        inputMode={type === 'number' ? 'numeric' : undefined}
        min={min}
        max={max}
        autoComplete="off"
        spellCheck="false"
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          }
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      {hint && <p className="hint">{hint}</p>}
      {saveKey && <SaveNote k={saveKey} />}
    </div>
  )
}
