import { useId, useState } from 'react'
import { PARAMS } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { getClaimKey, setClaimKey } from '../state/storage.js'
import Dialog from './Dialog.jsx'
import SaveNote from './SaveNote.jsx'

/** A button that asks before a device action (restart, WPS). */
export function ConfirmAction({ k, label, title, text, confirm, run }) {
  const { action } = useDevice()
  const { t } = usePrefs()
  const [ask, setAsk] = useState(false)
  return (
    <div className="field" data-param={k}>
      <button type="button" className="btn" onClick={() => setAsk(true)}>{label}</button>
      <SaveNote k={k} />
      {ask && (
        <Dialog title={title} confirmLabel={confirm} cancelLabel={t('pulse.cancel')} onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); action(k, run) }}>
          <p>{text}</p>
        </Dialog>
      )}
    </div>
  )
}

/** Device key for claimed devices: shows whether one is stored, lets the user change or remove it. */
export function DeviceKey() {
  const { base } = useDevice()
  const { t } = usePrefs()
  const id = useId()
  const keyId = base || window.location.origin
  const [stored, setStored] = useState(() => Boolean(getClaimKey(keyId)))
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState('')
  return (
    <div className="field" data-param="claimkey">
      <div className="switch-row">
        <span>
          {t('key.label')}
          <span className="hint">{stored ? t('key.stored') : t('key.none')}</span>
        </span>
        {!edit && <button type="button" className="btn" onClick={() => setEdit(true)}>{stored ? t('key.change') : t('key.add')}</button>}
      </div>
      {edit && (
        <form
          className="connect-row"
          onSubmit={(e) => {
            e.preventDefault()
            setClaimKey(keyId, val)
            setStored(Boolean(val.trim()))
            setVal('')
            setEdit(false)
          }}
        >
          <label className="visually-hidden" htmlFor={id}>{t('key.label')}</label>
          <input id={id} type="password" autoComplete="off" value={val} onChange={(e) => setVal(e.target.value)} />
          <button type="submit" className="btn btn-primary">{t('key.save')}</button>
          {stored && (
            <button type="button" className="btn" onClick={() => { setClaimKey(keyId, ''); setStored(false); setEdit(false) }}>{t('key.remove')}</button>
          )}
        </form>
      )}
      <p className="hint">{t('key.hint')}</p>
    </div>
  )
}

/**
 * Phone: sets, changes or removes the device key on the phone itself
 * (/setdevicekey) and remembers it in this browser. The phone never tells its
 * key, so the field starts empty.
 */
export function PhoneDeviceKey() {
  const { api, params, deviceKeyChanged } = useDevice()
  const { t } = usePrefs()
  const id = useId()
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState('')
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { ok, message }
  const claimed = params && String(params.claimed) === '1'

  const send = async (key) => {
    setBusy(true)
    setNote(null)
    try {
      await api.client().setDeviceKey(key)
      deviceKeyChanged(key)
      setNote({ ok: true, message: t(key ? 'phoneKey.saved' : 'phoneKey.removed') })
      setVal('')
      setEdit(false)
    } catch (err) {
      setNote({ ok: false, message: err.message })
    }
    setBusy(false)
  }

  return (
    <div className="field" data-param="phonekey">
      <div className="switch-row">
        <span>
          {t('phoneKey.label')}
          <span className="hint">{t(claimed ? 'phoneKey.set' : 'phoneKey.open')}</span>
        </span>
        {!edit && <button type="button" className="btn" onClick={() => { setEdit(true); setNote(null) }}>{t(claimed ? 'phoneKey.change' : 'phoneKey.add')}</button>}
      </div>
      {edit && (
        <form
          className="connect-row"
          onSubmit={(e) => {
            e.preventDefault()
            const key = val.trim()
            if (!/^[A-Za-z0-9]{4,32}$/.test(key)) {
              setNote({ ok: false, message: t('phoneKey.bad') })
              return
            }
            send(key)
          }}
        >
          <label className="visually-hidden" htmlFor={id}>{t('phoneKey.new')}</label>
          <input id={id} type="text" autoComplete="off" spellCheck={false} maxLength={32} placeholder={t('phoneKey.new')} value={val} onChange={(e) => setVal(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{t('key.save')}</button>
          {claimed && <button type="button" className="btn" disabled={busy} onClick={() => setAsk(true)}>{t('phoneKey.remove')}</button>}
        </form>
      )}
      {edit && <p className="hint">{t('phoneKey.rules')}</p>}
      <div role="status" aria-live="polite">
        {note && <p className={note.ok ? 'note-ok' : 'note-error'}>{note.message}</p>}
      </div>
      {ask && (
        <Dialog title={t('phoneKey.remove')} confirmLabel={t('phoneKey.remove')} cancelLabel={t('pulse.cancel')} onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); send('') }}>
          <p>{t('phoneKey.removeAsk')}</p>
        </Dialog>
      )}
    </div>
  )
}

/** Free parameter setter (Advanced). Names come from the parameter list; any other name can be typed. */
export function ParamSetter() {
  const { api } = useDevice()
  const { t } = usePrefs()
  const [name, setName] = useState('')
  const [val, setVal] = useState('')
  const [result, setResult] = useState(null)
  const names = [...new Set(PARAMS.map((p) => p.write))].sort()
  return (
    <form
      className="paramsetter"
      data-param="paramsetter"
      onSubmit={async (e) => {
        e.preventDefault()
        const c = api.client()
        if (!c || !name.trim()) return
        setResult(null)
        try {
          const text = await c.setParam(name.trim(), val)
          setResult({ ok: true, text })
        } catch (err) {
          setResult({ ok: false, text: err.message })
        }
      }}
    >
      <div className="field">
        <label htmlFor="ps-name">{t('ps.name')}</label>
        <input id="ps-name" type="text" list="ps-names" autoComplete="off" spellCheck="false" value={name} onChange={(e) => setName(e.target.value)} />
        <datalist id="ps-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
      </div>
      <div className="field">
        <label htmlFor="ps-value">{t('ps.value')}</label>
        <input id="ps-value" type="text" autoComplete="off" spellCheck="false" value={val} onChange={(e) => setVal(e.target.value)} />
      </div>
      <button type="submit" className="btn" disabled={!name.trim()}>{t('ps.send')}</button>
      <p className="hint">{t('ps.hint')}</p>
      {result && <p className={result.ok ? 'note-ok' : 'note-error'} role="status">{result.text}</p>}
    </form>
  )
}

/** Raw /getparamatersasjson and /getstatusasjson (Advanced). */
export function RawView() {
  const { params, status } = useDevice()
  const { t } = usePrefs()
  const [copied, setCopied] = useState(false)
  const text = JSON.stringify({ params, status }, null, 2)
  return (
    <div data-param="raw">
      <button
        type="button"
        className="btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
      >
        {copied ? t('raw.copied') : t('raw.copy')}
      </button>
      <pre className="raw" tabIndex={0}>{text}</pre>
    </div>
  )
}
