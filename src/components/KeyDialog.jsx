import { useEffect, useId, useRef, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import Notice from './Notice.jsx'

/**
 * Asks for the device key when a claimed device refuses a protected change.
 * The key is stored for this device only and the change is repeated.
 * A phone asks for it on every request and checks it before it is stored.
 */
export default function KeyDialog() {
  const { keyPrompt, submitKey, params, caps } = useDevice()
  const { t } = usePrefs()
  const [key, setKey] = useState('')
  const id = useId()
  const inputRef = useRef(null)

  useEffect(() => {
    if (!keyPrompt) return undefined
    inputRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') submitKey('')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [keyPrompt, submitKey])

  if (!keyPrompt) return null
  const name = (params && params.devicename) || ''

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onSubmit={(e) => {
          e.preventDefault()
          submitKey(key)
          setKey('')
        }}
      >
        <h2 id={`${id}-t`}>{t('key.title')}</h2>
        <p>{t(caps.keyOnAll ? 'key.textPhone' : 'key.text', { name })}</p>
        <div className="field">
          <label htmlFor={id}>{t('key.label')}</label>
          <input id={id} ref={inputRef} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        </div>
        {keyPrompt.error && <Notice error role="alert">{keyPrompt.error === 'wrong' ? t('key.wrong') : keyPrompt.error}</Notice>}
        <p className="hint">{t('key.hint')}</p>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => { setKey(''); submitKey('') }}>{t('pulse.cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={!key.trim() || keyPrompt.checking}>{t(keyPrompt.checking ? 'key.checking' : 'key.submit')}</button>
        </div>
      </form>
    </div>
  )
}
