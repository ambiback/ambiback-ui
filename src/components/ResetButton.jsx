import { useState } from 'react'
import { paramDef, RESETS } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import Dialog from './Dialog.jsx'
import SaveNote from './SaveNote.jsx'

/** "Reset to standard" for one group, with a confirmation that lists what changes. */
export default function ResetButton({ id }) {
  const { api } = useDevice()
  const { t } = usePrefs()
  const [ask, setAsk] = useState(false)
  const list = RESETS[id]
  if (!list) return null

  const lines = list.map(([kind, key, v]) => {
    const def = paramDef(key)
    const shown = kind === 'preset' ? t(`${key}.${v}`) : `${v}${def && def.unit ? ` ${def.unit}` : ''}`
    return `${t(`param.${key}`)}: ${shown}`
  })

  return (
    <div className="reset">
      <button type="button" className="btn" onClick={() => setAsk(true)}>{t('reset.button')}</button>
      <SaveNote k={`reset:${id}`} />
      {ask && (
        <Dialog
          title={t('reset.title')}
          confirmLabel={t('reset.confirm')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false)
            api.reset(id, list)
          }}
        >
          <p>{t('reset.text')}</p>
          <ul className="reset-list">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </Dialog>
      )}
    </div>
  )
}
