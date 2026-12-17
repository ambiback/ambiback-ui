import { paramDef, PRESET_CUSTOM, visibleParams } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'
import ParamField from './ParamField.jsx'
import Toggle from './Toggle.jsx'

/** Choice for a preset parameter; shows "custom" only when it is set. `subFor(o)`: a second line per option. */
export function PresetChoice({ k, presets, labelKey, hintKey, subFor }) {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  const v = value(k)
  const opts = [...presets]
  if (String(v) === String(PRESET_CUSTOM)) opts.push(PRESET_CUSTOM)
  else if (v != null && !opts.map(String).includes(String(v))) opts.push(Number(v))
  return (
    <Choice
      label={t(labelKey)}
      hint={hintKey ? t(hintKey) : undefined}
      value={v}
      options={opts.map((o) => ({ value: o, label: o === PRESET_CUSTOM ? t('preset.custom') : t(`${k}.${o}`), sub: subFor ? subFor(o) : undefined }))}
      onChange={(o) => api.setParam(paramDef(k), o)}
      saveKey={k}
    />
  )
}

export function BoolParam({ k, labelKey, hintKey }) {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  return (
    <Toggle
      label={t(labelKey)}
      hint={hintKey ? t(hintKey) : undefined}
      checked={String(value(k)) === '1'}
      onChange={(on) => api.setParam(paramDef(k), on ? 1 : 0)}
      saveKey={k}
    />
  )
}

/** The parameters of one page and section from the list, each with its hint text (`param.<key>.hint`) when there is one. */
export function ListedParams({ page, section }) {
  const { caps, params } = useDevice()
  const { t, advanced } = usePrefs()
  return visibleParams({ page, section, advanced, caps, params }).map((d) => {
    const hintKey = `param.${d.key}.hint`
    const hint = t(hintKey)
    return <ParamField key={d.key} def={d} hint={hint === hintKey ? undefined : hint} />
  })
}

export function Advanced({ titleKey, children }) {
  const { advanced, t } = usePrefs()
  if (!advanced) return null
  return (
    <details className="advanced">
      <summary>{t(titleKey)}</summary>
      <div className="advanced-body">{children}</div>
    </details>
  )
}
