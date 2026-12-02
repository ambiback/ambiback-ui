import { useId, useState } from 'react'
import { hostOf } from '../api/device.js'
import { useDevice, usePrefs } from '../state/context.js'
import { getRecent } from '../state/storage.js'

/** Address entry. The address is used only when confirmed, not on every key press. */
export default function ConnectForm() {
  const { connect, base, error, conn } = useDevice()
  const { t } = usePrefs()
  const id = useId()
  const [addr, setAddr] = useState(() => (base ? hostOf(base) : ''))
  const recent = getRecent()

  const failed = conn === 'offline' || conn === 'retrying'
  const blocked = failed && error && error.kind === 'blocked'
  const deviceUi = base ? `http://${hostOf(base)}/ui` : ''

  return (
    <div className="connect">
      <form
        className="connect-form"
        onSubmit={(e) => {
          e.preventDefault()
          connect(addr)
        }}
      >
        <label htmlFor={id}>{t('connect.address')}</label>
        <div className="connect-row">
          <input
            id={id}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            placeholder={t('connect.placeholder')}
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!addr.trim()}>{t('connect.submit')}</button>
        </div>
      </form>

      {blocked && (
        <div className="notice notice-error" role="alert">
          <strong>{t('connect.blocked.title')}</strong>
          <p>{t('connect.blocked.text')} <a href={deviceUi}>{deviceUi}</a></p>
        </div>
      )}
      {failed && !blocked && error && (
        <div className="notice notice-error" role="alert">
          <p>{t(error.kind === 'timeout' ? 'connect.timeout' : 'connect.failed')}</p>
        </div>
      )}

      {recent.length > 0 && (
        <div className="recent">
          <h3 className="sub-h">{t('connect.recent')}</h3>
          <ul>
            {recent.map((r) => (
              <li key={r}>
                <button type="button" className="btn btn-plain" onClick={() => { setAddr(hostOf(r)); connect(r) }}>{hostOf(r)}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
