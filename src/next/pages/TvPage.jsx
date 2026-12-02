import OldUiLink from '../components/OldUiLink.jsx'
import { useDevice, usePrefs } from '../state/context.js'

export default function TvPage() {
  const { t } = usePrefs()
  const { caps } = useDevice()
  return (
    <div className="page">
      <h1>{t('tab.tv')}</h1>
      <section className="card">
        <p>{t('tvpage.soon')}</p>
      </section>
      <OldUiLink hash={caps.camera ? 'camera' : 'setup'} />
    </div>
  )
}
