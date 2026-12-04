import LedLayoutCard from '../components/LedLayoutCard.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import { useDevice, usePrefs } from '../state/context.js'

/**
 * The LEDs at the TV. Camera settings, and a camera's relay target, are on
 * the camera page; a camera has this page only while it drives LEDs itself.
 */
export default function TvPage() {
  const { caps } = useDevice()
  const { t } = usePrefs()
  const target = caps.relay && !caps.cameraPage

  return (
    <div className="page">
      <h1>{t('tab.tv')}</h1>

      {caps.ownLeds && <LedLayoutCard hueLink />}

      {target && (
        <section className="card" aria-labelledby="target-h">
          <h2 id="target-h">{t('target.heading')}</h2>
          <TargetPicker />
        </section>
      )}

      {!caps.ownLeds && !target && <p className="hint">{t('tvpage.nothing')}</p>}
    </div>
  )
}
