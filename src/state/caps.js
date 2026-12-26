// What a device can do, derived from /getparamatersasjson.

import { compareVersions, parseVersion } from '../lib/firmware.js'

/** First firmware release that sends the solid Ambient colour (/setcolor) to Hue as well. */
export const HUE_SOLID_COLOR_VERSION = '0.5.233'

/**
 * Whether a bridge can show a solid colour. Firmware before 0.5.233 wrote it
 * only to a LED strip, so the bridge did nothing with it. Every firmware with
 * this UI reports deviceversion; if it is missing or unreadable, the colours
 * are offered rather than hidden on a guess.
 */
export function bridgeSolidColor(version) {
  if (!parseVersion(version)) return true
  return compareVersions(version, HUE_SOLID_COLOR_VERSION) >= 0
}

const has = (params, key) => Object.prototype.hasOwnProperty.call(params, key)

/**
 * `relayTo` is the relay target the user just chose, before a poll confirms
 * it, so the TV tab follows the choice at once. Defaults to the device value.
 */
export function deriveCaps(params, relayTo) {
  if (!params) {
    return { known: false, camera: false, ambient: false, scenes: false, solidColor: false, bridge: false, relay: false, relayTarget: false, hue: false, govee: false, wifiSwitch: false, lights: false, dreamscreen: false, led: false, ownLeds: false, tvPage: true, cameraPage: false, phone: false, lamps: false, camVideo: false, camVideoChoice: false, keyOnAll: false, phoneLicense: false, phoneSetKey: false }
  }
  // A phone running the app "AmbiBack Cam" answers the same API with fewer
  // features: camera mode and off only, no LEDs of its own, no Ambient, no
  // Hue or DreamScreen of the firmware. Its lamps are a section of their own.
  const phone = String(params.phone) === '1'
  const type = String(params.devicetype || '').toLowerCase()
  const bridge = !phone && type.includes('bridge')
  const hue = !phone && (has(params, 'huesupportenabled') || has(params, 'huebridgeip'))
  // Govee lights on the controller itself, from firmware with Govee support
  const govee = !phone && has(params, 'goveesupportenabled')
  const camera = has(params, 'camresolution') || has(params, 'cammode')
  const led = !phone && has(params, 'vertical') && has(params, 'horizontal')
  const relay = !phone && has(params, 'ambibackrelayto')
  const relayTarget = relay && String(relayTo ?? params.ambibackrelayto ?? '').trim() !== ''
  // A camera that sends its colours to another AmbiBack takes LED count,
  // layout and direction from that device when the relay starts, so its own
  // LED settings do nothing. Only a camera driving LEDs itself needs them.
  const ownLeds = led && !(camera && relayTarget)
  return {
    known: true,
    camera,
    // Ambient runs on every device with LEDs, cameras included, and on the
    // bridge: its scenes go through the normal colour path, which also feeds
    // Hue. Since firmware 0.5.233 a solid colour (/setcolor) takes that path
    // too; older firmware sent it only to a LED strip, so an older bridge
    // gets scenes but no solid colours.
    ambient: !phone && (!bridge || has(params, 'ambientpreset')),
    scenes: !phone && has(params, 'ambientpreset'),
    solidColor: !phone && (!bridge || bridgeSolidColor(params.deviceversion)),
    bridge,
    led,
    ownLeds,
    relay,
    relayTarget,
    hue,
    govee,
    // Another Wi-Fi network with a way back (/getwifi, /setwifi)
    wifiSwitch: !phone && String(params.wifiswitch) === '1',
    // Hue and Govee share one tab "Lamps" with a switch between them
    lights: hue && govee,
    dreamscreen: !phone && (has(params, 'dreamscreensupport') || has(params, 'dreamscreengroupid')),
    // The bridge has no LEDs of its own and no camera, so it gets no TV page:
    // its picture layout sits on the Hue page and its relay target on the
    // Device page. A bridge without Hue keeps the TV page for its layout.
    // The TV page is about the LEDs at the TV; a camera gets it only while it
    // drives LEDs itself. Picture, corners and target are on the camera page.
    tvPage: !phone && (!bridge || !hue) && (!camera || ownLeds),
    cameraPage: camera,
    phone,
    // The phone's lamps (/getreceivers), when its app has them.
    lamps: phone && String(params.phonereceivers) === '1',
    // Zones, brightness and colours of the lamps (/getlamps): phonelamps 1 of
    // Hue areas, 2 of every lamp but AmbiBack devices, 3 of these too.
    lampSettings: phone && String(params.phonereceivers) === '1' && ['1', '2', '3'].includes(String(params.phonelamps)),
    allLampSettings: phone && String(params.phonereceivers) === '1' && ['2', '3'].includes(String(params.phonelamps)),
    ambibackSettings: phone && String(params.phonereceivers) === '1' && String(params.phonelamps) === '3',
    // A live video (/cam.mjpeg) instead of single pictures, when the phone's app has it.
    camVideo: phone && String(params.phonestream) === '1',
    // Every camera controller has the video too, but it takes computing time and Wi-Fi
    // from the LEDs: only when the user switches it on.
    camVideoChoice: camera && !phone,
    // A phone with a device key wants the key on every request, the firmware
    // only on protected parameters and actions.
    keyOnAll: phone && String(params.claimed) === '1',
    // Licence (code of the phone, licence key) and device key can be set from here (app 0.3).
    phoneLicense: phone && String(params.phonelicense) === '1',
    phoneSetKey: phone && String(params.phonesetkey) === '1',
  }
}
