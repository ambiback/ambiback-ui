import { useDevice, usePrefs } from '../state/context.js'
import Toggle from './Toggle.jsx'

/** Switches the live video of a camera controller; a phone always shows its video. */
export default function CamLiveSwitch() {
  const { caps } = useDevice()
  const { t, camLive, setCamLive } = usePrefs()
  if (!caps.camVideoChoice) return null
  return <Toggle label={t('cam.liveSwitch')} hint={t('cam.liveSwitch.hint')} checked={camLive} onChange={setCamLive} param="camlive" />
}
