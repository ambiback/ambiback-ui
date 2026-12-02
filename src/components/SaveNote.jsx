import { useDevice, usePrefs } from '../state/context.js'

/** Inline save feedback for one key: sending, saved, or error with retry. */
export default function SaveNote({ k, id }) {
  const { saveState } = useDevice()
  const { t } = usePrefs()
  const s = saveState[k]
  return (
    <span className={`save-note ${s ? `is-${s.state}` : ''}`} id={id} role="status" aria-live="polite">
      {s && s.state === 'saving' && t('save.saving')}
      {s && s.state === 'saved' && t('save.saved')}
      {s && s.state === 'error' && (
        <>
          {t('save.error', { msg: s.message })}{' '}
          <button type="button" className="link-button" onClick={s.retry}>{t('save.retry')}</button>
        </>
      )}
    </span>
  )
}
