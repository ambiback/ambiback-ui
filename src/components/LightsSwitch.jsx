import { useDevice, usePrefs } from '../state/context.js'

/** Switch between the pages of the tab "Lamps", on a controller with Hue and Govee. */
export default function LightsSwitch({ current }) {
  const { caps } = useDevice()
  const { t } = usePrefs()
  if (!caps.lights) return null
  return (
    <nav className="chips lights-switch" aria-label={t('lights.kinds')}>
      {['hue', 'govee'].map((id) => (
        <a key={id} href={`#/${id}`} className={`chip ${id === current ? 'is-on' : ''}`} aria-current={id === current ? 'page' : undefined}>
          <span>{t(`${id}.title`)}</span>
        </a>
      ))}
    </nav>
  )
}
