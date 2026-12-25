import { useId, useState } from 'react'
import { GOVEE_CLOUD } from '../lib/govee.js'
import { known } from '../lib/lamps.js'
import { usePrefs } from '../state/context.js'
import Dialog from './Dialog.jsx'
import Notice from './Notice.jsx'

/**
 * Optional: the API key of the Govee account, for names and number of segments
 * of the lights. The controller keeps the key and never gives it out again.
 */
export default function GoveeAccount({ cloud, onKey, onAsk }) {
  const { t } = usePrefs()
  const id = useId()
  const [key, setKey] = useState('')
  const [askRemove, setAskRemove] = useState(false)
  const running = cloud.state === GOVEE_CLOUD.RUNNING
  return (
    <details className="card card-fold" data-fold="govee-account" data-param="goveekey">
      <summary>
        <span className="fold-title">{t('govee.account')}</span>
        <span className="hint">{t(cloud.key ? 'govee.account.on' : 'govee.account.off')}</span>
      </summary>
      <div className="fold-body">
        <p className="hint">{t('govee.account.text')}</p>
        {cloud.key ? (
          <div className="row">
            <button type="button" className="btn" disabled={running} onClick={onAsk}>{t('govee.account.ask')}</button>
            <button type="button" className="btn" onClick={() => setAskRemove(true)}>{t('govee.account.remove')}</button>
          </div>
        ) : (
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault()
              onKey(key.trim())
              setKey('')
            }}
          >
            <label htmlFor={id}>{t('govee.key')}</label>
            <div className="connect-row">
              <input id={id} type="password" autoComplete="off" spellCheck="false" value={key} onChange={(e) => setKey(e.target.value)} />
              <button type="submit" className="btn" disabled={!key.trim()}>{t('key.save')}</button>
            </div>
            <p className="hint">{t('govee.account.how')}</p>
            <p className="hint">{t('govee.account.storage')}</p>
          </form>
        )}
        <div role="status" aria-live="polite">
          {running && <p className="hint">{t('govee.account.running')}</p>}
          {cloud.state === GOVEE_CLOUD.DONE && <Notice>{t(cloud.devices.length ? 'govee.account.done' : 'govee.account.empty', { n: cloud.devices.length })}</Notice>}
          {cloud.state === GOVEE_CLOUD.FAILED && <Notice error>{known(t, `govee.cloudError.${cloud.error}`, t('govee.cloudError.answer'))}</Notice>}
        </div>
      </div>
      {askRemove && (
        <Dialog
          title={t('govee.account.remove')}
          confirmLabel={t('govee.account.remove')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setAskRemove(false)}
          onConfirm={() => {
            setAskRemove(false)
            onKey('')
          }}
        >
          <p>{t('govee.account.removeText')}</p>
        </Dialog>
      )}
    </details>
  )
}
