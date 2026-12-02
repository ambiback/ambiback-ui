import { useEffect, useState } from 'react'
import { paramDef } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Choice from './Choice.jsx'

/** Where the colours go: this device's LEDs, or another AmbiBack from /discover. */
export default function TargetPicker() {
  const { value, api, params } = useDevice()
  const { t } = usePrefs()
  const [devices, setDevices] = useState(null)
  const def = paramDef('ambibackrelayto')
  const current = String(value('ambibackrelayto') ?? '')

  useEffect(() => {
    let alive = true
    const c = api.client()
    if (!c) return undefined
    c.discover()
      .then((list) => { if (alive) setDevices(list) })
      .catch(() => { if (alive) setDevices([]) })
    return () => { alive = false }
  }, [api])

  const own = params && params.devicemac
  const list = (devices || []).filter((d) => d && d.DeviceMAC && d.DeviceMAC !== own)
  const options = [
    { value: '', label: t('target.self') },
    ...list
      .slice()
      .sort((a, b) => String(a.DeviceName || a.DeviceIP).localeCompare(String(b.DeviceName || b.DeviceIP)))
      .map((d) => ({ value: d.DeviceMAC, label: t('target.sendTo', { name: d.DeviceName || d.DeviceIP }), sub: d.DeviceName ? d.DeviceIP : undefined })),
  ]
  if (current && !options.some((o) => o.value === current)) {
    options.push({ value: current, label: t('target.saved', { id: current }) })
  }

  return (
    <>
      <Choice label={t('target.title')} value={current} options={options} onChange={(v) => api.setParam(def, v)} saveKey="ambibackrelayto" list />
      {devices === null && <p className="hint">{t('target.searching')}</p>}
      {devices && list.length === 0 && <p className="hint">{t('target.none')}</p>}
    </>
  )
}
