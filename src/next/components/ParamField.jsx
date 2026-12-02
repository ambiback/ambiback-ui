import { clampParam, PRESET_CUSTOM } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'
import Slider from './Slider.jsx'

/** Renders one parameter from the schema with its raw value (Advanced). */
export default function ParamField({ def, hint }) {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  const v = value(def.key)
  const label = t(`param.${def.key}`)

  if (def.type === 'select') {
    const options = def.options
      .filter((o) => o !== PRESET_CUSTOM || String(v) === String(PRESET_CUSTOM) || def.via === 'preset')
      .map((o) => ({ value: o, label: o === PRESET_CUSTOM ? t('preset.custom') : def.unit ? `${o} ${def.unit}` : t(`${def.key}.${o}`) }))
    return <Choice label={label} value={v} options={options} onChange={(o) => api.setParam(def, o)} saveKey={def.key} />
  }

  return (
    <Slider
      label={label}
      value={v}
      min={def.min}
      max={def.max}
      step={def.step}
      showNumber
      hint={hint}
      saveKey={def.key}
      onSend={(n) => api.setParam(def, clampParam(def, n))}
    />
  )
}
