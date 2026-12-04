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
    return { known: false, camera: false, ambient: false, scenes: false, solidColor: false, bridge: false, relay: false, relayTarget: false, hue: false, dreamscreen: false, led: false, ownLeds: false, tvPage: true, cameraPage: false }
  }
  const type = String(params.devicetype || '').toLowerCase()
  const bridge = type.includes('bridge')
  const hue = has(params, 'huesupportenabled') || has(params, 'huebridgeip')
  const camera = has(params, 'camresolution') || has(params, 'cammode')
  const led = has(params, 'vertical') && has(params, 'horizontal')
  const relay = has(params, 'ambibackrelayto')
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
    ambient: !bridge || has(params, 'ambientpreset'),
    scenes: has(params, 'ambientpreset'),
    solidColor: !bridge || bridgeSolidColor(params.deviceversion),
    bridge,
    led,
    ownLeds,
    relay,
    relayTarget,
    hue,
    dreamscreen: has(params, 'dreamscreensupport') || has(params, 'dreamscreengroupid'),
    // The bridge has no LEDs of its own and no camera, so it gets no TV page:
    // its picture layout sits on the Hue page and its relay target on the
    // Device page. A bridge without Hue keeps the TV page for its layout.
    // The TV page is about the LEDs at the TV; a camera gets it only while it
    // drives LEDs itself. Picture, corners and target are on the camera page.
    tvPage: (!bridge || !hue) && (!camera || ownLeds),
    cameraPage: camera,
  }
}
