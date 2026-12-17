import { useId } from 'react'
import { clampParam, PRESET_CUSTOM, resolveParam, toShown } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'
import SaveNote from './SaveNote.jsx'
import Slider from './Slider.jsx'
import TextField from './TextField.jsx'
import Toggle from './Toggle.jsx'

function optionLabel(def, o, t) {
  if (o === PRESET_CUSTOM) return t('preset.custom')
  if (def.labels && def.labels[o] != null) return def.labels[o]
  if (def.unit) return `${o} ${def.unit}`
  return t(`${def.key}.${o}`)
}

/** A long option list as a native select. */
function SelectField({ def, label, value, onChange }) {
  const id = useId()
  const { t } = usePrefs()
  const known = def.options.map(String).includes(String(value))
  return (
    <div className="field" data-param={def.key}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={known ? String(value) : ''} onChange={(e) => onChange(Number(e.target.value))}>
        {!known && <option value="" disabled>{value == null || value === '' ? t('unknown') : String(value)}</option>}
        {def.options.map((o) => <option key={o} value={String(o)}>{optionLabel(def, o, t)}</option>)}
      </select>
      <SaveNote k={def.key} />
    </div>
  )
}

/**
 * Renders one parameter from the schema with its raw value (Advanced).
 * Write-only parameters (the firmware does not report them) show no current state.
 */
export default function ParamField({ def: listed, hint, label: labelIn, stepButtons }) {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  // A range can come from the device (e.g. the exposure steps of a phone camera).
  const def = resolveParam(listed, value)
  const raw = value(def.key)
  const v = toShown(def, raw)
  const label = labelIn || t(`param.${def.key}`)
  const send = (n) => api.setParam(def, n)

  if (def.type === 'text' || def.type === 'number') {
    return (
      <TextField
        label={label}
        hint={def.writeOnly ? t('param.writeOnlyText') : hint}
        value={def.writeOnly ? '' : raw}
        type={def.type}
        min={def.min}
        max={def.max}
        secret={def.writeOnly}
        onSend={send}
        saveKey={def.key}
      />
    )
  }

  if (def.writeOnly) {
    const options = def.type === 'bool'
      ? [{ value: 1, label: t('state.on') }, { value: 0, label: t('state.off') }]
      : def.options.map((o) => ({ value: o, label: optionLabel(def, o, t) }))
    return (
      <div data-param={def.key}>
        <Choice label={label} value={undefined} options={options} onChange={send} saveKey={def.key} />
        <p className="hint">{t('param.writeOnly')}</p>
      </div>
    )
  }

  if (def.type === 'bool') {
    return (
      <div data-param={def.key}>
        <Toggle label={label} hint={hint} checked={String(raw) === '1'} onChange={(on) => send(on ? 1 : 0)} saveKey={def.key} />
      </div>
    )
  }

  if (def.type === 'select') {
    const opts = def.options.filter((o) => o !== PRESET_CUSTOM || String(v) === String(PRESET_CUSTOM) || def.via === 'preset')
    if (opts.length > 6) return <SelectField def={def} label={label} value={v} onChange={send} />
    const options = opts.map((o) => ({ value: o, label: optionLabel(def, o, t) }))
    if (v != null && v !== '' && !opts.map(String).includes(String(v))) {
      options.push({ value: Number(v), label: optionLabel(def, Number(v), t) })
    }
    return (
      <div data-param={def.key}>
        <Choice label={label} value={v} options={options} onChange={send} saveKey={def.key} />
        {hint && <p className="hint">{hint}</p>}
      </div>
    )
  }

  return (
    <div data-param={def.key}>
      <Slider
        label={label}
        value={v}
        min={def.min}
        max={def.max}
        step={def.step}
        format={def.format}
        // A value written in its own way (zoom "1.5x") is shown as text, not as a number field
        showNumber={!def.format}
        hint={hint}
        saveKey={def.key}
        stepButtons={stepButtons}
        def={def.def}
        boost={def.boost}
        onSend={(n) => send(clampParam(def, n))}
      />
    </div>
  )
}
