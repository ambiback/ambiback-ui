import { oldUiHref } from '../routes.js'
import { useDevice, usePrefs } from '../state/context.js'

/** Notice with a link to the current UI for what the preview does not have yet. */
export default function OldUiLink({ hash }) {
  const { base, target } = useDevice()
  const { t } = usePrefs()
  return (
    <div className="notice">
      <strong>{t('preview.title')}</strong>
      <p>{t('preview.text')}</p>
      <a className="btn" href={oldUiHref(base, target, hash)}>{t('preview.open')}</a>
    </div>
  )
}
