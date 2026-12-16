import { useEffect, useId, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'

/**
 * Phone: trial, free mode or full version, the code of the phone for a
 * licence and the field for the licence key. Shown when the phone's app has
 * /getlicense (caps.phoneLicense). The shop link comes from the phone, which
 * leaves it out in a copy from Google Play.
 */
export default function PhoneLicense() {
  const { api, keyVersion } = useDevice()
  const { t } = usePrefs()
  const keyId = useId()
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading') // loading, ready, failed
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // { ok, message }
  const [copied, setCopied] = useState(false)

  // Read again after the device key was accepted (keyVersion)
  useEffect(() => {
    let alive = true
    const client = api.client()
    if (!client) return undefined
    client.getLicense().then(
      (d) => {
        if (!alive) return
        setData(d)
        setState('ready')
      },
      () => { if (alive) setState('failed') },
    )
    return () => { alive = false }
  }, [api, keyVersion])

  const check = async (e) => {
    e.preventDefault()
    const key = text.trim()
    if (!key || busy) return
    setBusy(true)
    setResult(null)
    try {
      const d = await api.client().setLicenseKey(key)
      setData(d)
      if (d.result === 'valid') {
        setText('')
        setResult({ ok: true, message: t('license.valid') })
      } else if (d.result === 'otherdevice') {
        setResult({ ok: false, message: t('license.other', { code: d.keydevice || '' }) })
      } else {
        setResult({ ok: false, message: t('license.wrong') })
      }
    } catch (err) {
      setResult({ ok: false, message: err.message })
    }
    setBusy(false)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.devicecode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard (http page): the code can still be selected
    }
  }

  const full = data && data.license === 'purchased'
  let summary = ''
  if (data) {
    if (full) summary = data.keynumber ? t('license.fullKey', { n: data.keynumber }) : t('license.full')
    else if (data.license === 'trial') summary = t('license.trial', { n: data.trialdays || '0' })
    else summary = t('license.limited')
  }
  // Only a shop address that is https opens from here
  const shop = data && typeof data.shop === 'string' && /^https:\/\//.test(data.shop) ? data.shop : ''

  return (
    <section className="card" aria-labelledby="license-h" data-phone-license>
      <h2 id="license-h">{t('license.title')}</h2>
      {state === 'loading' && <p className="hint" role="status">{t('lamps.loading')}</p>}
      {state === 'failed' && <p className="note-error" role="alert">{t('hueOwn.unreachable')}</p>}
      {data && <p>{summary}</p>}
      {data && !full && (
        <>
          <div className="field">
            <span className="hint">{t('license.code')}</span>
            {data.devicecode ? (
              <div className="license-code">
                <code>{data.devicecode}</code>
                <button type="button" className="btn" onClick={copy}>{copied ? t('license.copied') : t('license.copy')}</button>
              </div>
            ) : (
              <p className="note-error">{t('license.noCode')}</p>
            )}
          </div>
          {data.devicecode && shop && (
            <div className="field">
              <a className="btn btn-primary" href={shop} target="_blank" rel="noopener noreferrer">{t('license.shop')}</a>
              <p className="hint">{t('license.shopHint')}</p>
            </div>
          )}
          {data.devicecode && !shop && <p className="hint">{t('license.inApp')}</p>}
          <form className="field" onSubmit={check}>
            <label htmlFor={keyId}>{t('license.key')}</label>
            <textarea
              id={keyId}
              className="license-key"
              rows={3}
              spellCheck={false}
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>{t('license.check')}</button>
          </form>
        </>
      )}
      <div role="status" aria-live="polite">
        {busy && <p className="hint">{t('license.checking')}</p>}
        {result && <p className={result.ok ? 'note-ok' : 'note-error'}>{result.message}</p>}
      </div>
    </section>
  )
}
